// Membuka halaman server lokal di peramban tersembunyi: galat konsolnya dibaca, tombolnya dicoba, lalu dipotret.
// Firefox dikendalikan lewat WebDriver BiDi, Chrome lewat DevTools. Profilnya kosong, dan layar serta tetikus pengguna tidak dipakai.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';
import {looksSecret} from '../store.js';
import {sleep} from './run.js';

Gio._promisify(Gio.Subprocess.prototype, 'wait_async', 'wait_finish');
Gio._promisify(Gio.DataInputStream.prototype, 'read_line_async', 'read_line_finish_utf8');
Gio._promisify(Soup.Session.prototype, 'websocket_connect_async', 'websocket_connect_finish');

// START, ANSWER, LOAD: detik paling lama menunggu perambannya menyala, menjawab, dan memuat halaman. CALM: milidetik tanpa perubahan sampai dianggap tenang; REST: paling lama menunggunya.
const START = 20, ANSWER = 15, LOAD = 25, CALM = 500, REST = 6000, LINES = 12, NAMES = 30, SIZE = 64e6;
const TALL = {lebar: 800, ponsel: 844};
export const WIDTH = {lebar: 1280, ponsel: 390};

// Yang dijalankan di halamannya. Semuanya mengembalikan teks JSON.
const LOOK = `JSON.stringify({url: location.href, diam: document.readyState === 'complete', html: (h => { let n = 0; for (let i = 0; i < h.length; i++) n = (n * 31 + h.charCodeAt(i)) | 0; return h.length + ':' + n; })(document.documentElement.outerHTML), isi: [...document.querySelectorAll('input,select,textarea')].map(e => e.checked + '' + e.value).join('|').length + ':' + document.querySelectorAll(':checked').length, y: Math.round(scrollY), tinggi: Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0)})`;
const TEXT = `JSON.stringify((document.body?.innerText ?? '').replace(/\\n{3,}/g, '\\n\\n').slice(0, 4000))`;
// Mencari unsur menurut namanya yang terlihat, atau pemilih CSS bila diawali # . atau [. Digulir ke tengah, dan titiknya dipastikan tidak tertutup.
function find(wanted) {
    const tidy = s => String(s ?? '').replace(/\s+/g, ' ').trim(), low = s => tidy(s).toLowerCase(), want = low(wanted);
    const seen = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none'; };
    const names = e => [...new Set([e.getAttribute('aria-label'), e.innerText, /^(submit|button|reset)$/.test(e.type) && e.tagName === 'INPUT' ? e.value : '', e.labels?.[0]?.innerText, e.title, e.placeholder, e.querySelector('img[alt]')?.alt].map(tidy).filter(Boolean))];
    const PUSH = 'a[href],button,summary,select,label,input:not([type=hidden]),textarea,[role=button],[role=tab],[role=link],[role=menuitem],[role=checkbox],[role=switch],[role=option],[role=radio],[onclick],[tabindex]:not([tabindex="-1"])';
    const all = [...document.querySelectorAll(PUSH)].filter(seen);
    let hits;
    if (/^[#.[]/.test(wanted)) { try { hits = [...document.querySelectorAll(wanted)].filter(seen); } catch { hits = []; } } else {
        hits = all.filter(e => names(e).some(n => low(n) === want));
        if (!hits.length) hits = [...document.querySelectorAll('body *')].filter(e => seen(e) && low(e.innerText) === want).reverse().slice(0, 1); // div yang dipasangi klik
        if (!hits.length) hits = all.filter(e => names(e).some(n => low(n).includes(want)));
    }
    const e = hits[0];
    if (!e) return {ada: [...new Set(all.map(x => names(x)[0]).filter(Boolean).map(n => n.slice(0, 60)))]};
    const near = e.closest('a[href],button,summary,label,[role]') ?? e, link = e.closest('a[href]'), role = near.getAttribute('role') ?? '', box = near.control ?? near;
    const out = {nama: [...new Set([...names(near), ...names(e)])].join(' / ').slice(0, 200), banyak: hits.length, jenis: link ? 'tautan' : role === 'tab' ? 'tab' : /^(checkbox|radio)$/.test(box.type) || /^(checkbox|switch|radio)$/.test(role) ? 'centang' : /^(TEXTAREA|SELECT)$/.test(box.tagName) || box.tagName === 'INPUT' && !/^(submit|button|reset|image|file)$/.test(box.type) ? 'kolom' : 'tombol'};
    if (e.matches(':disabled') || near.matches(':disabled') || near.getAttribute('aria-disabled') === 'true') return {...out, mati: true};
    if (link && /^(https?:)?$/.test(link.protocol) ? link.origin !== location.origin : link && link.protocol !== 'javascript:') return {...out, luar: (link.host || link.protocol).slice(0, 80)};
    if (link?.hasAttribute('download')) return {...out, luar: 'unduhan'};
    if (link?.target) link.removeAttribute('target'); // tab baru tidak akan terpotret
    e.scrollIntoView({block: 'center', inline: 'center', behavior: 'instant'});
    const r = e.getClientRects()[0] ?? e.getBoundingClientRect(), x = Math.round(r.x + r.width / 2), y = Math.round(r.y + r.height / 2);
    let top = document.elementFromPoint(x, y);
    while (top?.shadowRoot?.elementFromPoint(x, y) && top.shadowRoot.elementFromPoint(x, y) !== top) top = top.shadowRoot.elementFromPoint(x, y);
    if (!top || !(e.contains(top) || top.contains(e) && top.closest('a[href],button,label') || near.contains(top) || e.getRootNode().host === top)) return {...out, tutup: top ? `<${top.tagName.toLowerCase()}${top.id ? ` id="${top.id}"` : ''}> ${tidy(top.innerText).slice(0, 60)}`.trim() : 'di luar layar'};
    return {...out, x, y};
}

// Satu sambungan WebSocket: permintaan bernomor, dan kabar yang datang sendiri.
class Wire {
    constructor(conn, hear) {
        Object.assign(this, {conn, last: 0, wait: new Map()});
        conn.max_incoming_payload_size = SIZE;
        conn.connect('message', (_c, _type, bytes) => {
            let m;
            try { m = JSON.parse(new TextDecoder().decode(bytes.toArray())); } catch { return; }
            const w = this.wait.get(m.id);
            if (!w) { if (m.method) try { hear(m.method, m.params ?? {}); } catch (e) { logError(e, 'Veno'); } return; }
            this.wait.delete(m.id);
            if (m.error) w.no(new Error(String(m.message ?? m.error.message ?? m.error).slice(0, 300))); else w.yes(m.result ?? {});
        });
        conn.connect('closed', () => this._end('Peramban tersembunyinya berhenti.'));
    }
    _end(why) { for (const w of this.wait.values()) w.no(new Error(why)); this.wait.clear(); this.shut = true; }
    send(method, params = {}, more = {}, secs = ANSWER) {
        if (this.shut) return Promise.reject(new Error('Peramban tersembunyinya berhenti.'));
        const id = ++this.last;
        return new Promise((yes, no) => {
            const late = GLib.timeout_add(GLib.PRIORITY_DEFAULT, secs * 1000, () => { if (this.wait.delete(id)) no(new Error(`Halamannya tidak menjawab dalam ${secs} detik.`)); return GLib.SOURCE_REMOVE; });
            const done = f => v => { if (GLib.MainContext.default().find_source_by_id(late)) GLib.source_remove(late); f(v); };
            this.wait.set(id, {yes: done(yes), no: done(no)});
            this.conn.send_text(JSON.stringify({id, method, params, ...more}));
        });
    }
}

// Catatan dari halamannya. Isinya ditulis orang lain, jadi dipendekkan dan yang mirip kunci ditutup.
const bare = u => String(u ?? '').replace(/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(?=\/)/, '').replace(/[?#].*$/, '').slice(0, 160);
export class Notes {
    constructor() { this.all = new Map(); this.busy = new Set(); this.asked = 0; this.talks = []; }
    add(kind, text, at = '') {
        const clean = String(text ?? '').replace(/\u001b\[[\d;]*m|%[csdoOi]/g, '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400);
        if (/\/favicon\.ico$/.test(bare(at)) || !clean) return;
        const line = looksSecret(`${clean} ${bare(at)}`) ? `${kind}: (disembunyikan, mirip kunci)` : `${kind}: ${clean}${bare(at) ? ` (${bare(at)})` : ''}`;
        this.all.set(line, (this.all.get(line) ?? 0) + 1);
    }
    get size() { return this.all.size; }
    // from: lewati yang sudah ada sebelumnya.
    list(from = 0) { const l = [...this.all].slice(from); return [...l.slice(0, LINES).map(([t, n]) => `- ${t}${n > 1 ? ` [${n} kali]` : ''}`), ...l.length > LINES ? [`- dan ${l.length - LINES} lagi`] : []]; }
}

// Kedua peramban memberi empat hal yang sama: open, ask (menjalankan kode), press, dan shoot.
const firefox = {
    args: (dir, wide) => ['--headless', '--no-remote', '--profile', `${dir}/profil`, `--window-size=${wide}`, '--remote-debugging-port=0', 'about:blank'],
    ready: /WebDriver BiDi listening on (ws:\/\/[\w.:[\]]+)/, path: '/session',
    hear: notes => (method, p) => {
        const id = p.request?.request;
        if (method === 'log.entryAdded' && p.level === 'error') { const f = p.stackTrace?.callFrames?.[0]; notes.add(p.type === 'javascript' ? 'Galat' : 'Konsol', p.text, f ? f.url : ''); }
        else if (method === 'network.beforeRequestSent') { notes.busy.add(id); notes.asked++; }
        else if (method === 'network.responseCompleted') { notes.busy.delete(id); if (p.response.status >= 400) notes.add('Permintaan gagal', `${p.request.method} kode ${p.response.status}`, p.response.url); }
        else if (method === 'network.fetchError') { notes.busy.delete(id); if (!/ABORT/i.test(p.errorText)) notes.add('Permintaan gagal', `${p.request.method} ${p.errorText}`, p.request.url); }
        else if (method === 'browsingContext.userPromptOpened') notes.talks.push(p.message ?? '');
    },
    async connect(wire, size) {
        await wire.send('session.new', {capabilities: {alwaysMatch: {unhandledPromptBehavior: {default: 'dismiss', beforeUnload: 'accept'}}}});
        const context = (await wire.send('browsingContext.getTree')).contexts[0].context;
        await wire.send('session.subscribe', {events: ['log.entryAdded', 'network.beforeRequestSent', 'network.responseCompleted', 'network.fetchError', 'browsingContext.userPromptOpened']});
        await wire.send('browsingContext.setViewport', {context, viewport: {width: size[0], height: size[1]}, devicePixelRatio: 1});
        return {
            open: url => wire.send('browsingContext.navigate', {context, url, wait: 'none'}, {}, LOAD),
            ask: async code => {
                const r = await wire.send('script.evaluate', {expression: code, target: {context}, awaitPromise: false});
                if (r.type !== 'success') throw new Error(r.exceptionDetails?.text ?? 'Halamannya tidak bisa dibaca.');
                return r.result.value;
            },
            press: (x, y) => wire.send('input.performActions', {context, actions: [{type: 'pointer', id: 'tetikus', actions: [{type: 'pointerMove', x, y}, {type: 'pointerDown', button: 0}, {type: 'pointerUp', button: 0}]}]}),
            shoot: async clip => (await wire.send('browsingContext.captureScreenshot', {context, ...clip ? {origin: 'document', clip: {type: 'box', ...clip}} : {}})).data,
        };
    },
};
const chrome = {
    args: (dir, wide) => ['--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--hide-scrollbars', `--user-data-dir=${dir}/profil`, `--window-size=${wide},800`, '--remote-debugging-port=0', 'about:blank'],
    ready: /DevTools listening on (ws:\/\/\S+)/, path: '',
    hear: notes => (method, p) => {
        if (method === 'Runtime.exceptionThrown') { const d = p.exceptionDetails; notes.add('Galat', d.exception?.description?.split('\n')[0] ?? `${d.text} ${d.exception?.value ?? ''}`, d.url ?? d.stackTrace?.callFrames?.[0]?.url); }
        else if (method === 'Runtime.consoleAPICalled' && /^(error|assert)$/.test(p.type)) notes.add('Konsol', p.args.map(a => a.value ?? a.description?.split('\n')[0] ?? a.type).join(' '), p.stackTrace?.callFrames?.[0]?.url);
        else if (method === 'Log.entryAdded' && p.entry.level === 'error' && p.entry.source !== 'network') notes.add('Peramban', p.entry.text, p.entry.url);
        else if (method === 'Network.requestWillBeSent') { notes.busy.add(p.requestId); notes.asked++; notes.urls ??= new Map(); notes.urls.set(p.requestId, p.request); }
        else if (method === 'Network.responseReceived' && p.response.status >= 400) notes.add('Permintaan gagal', `${notes.urls?.get(p.requestId)?.method ?? ''} kode ${p.response.status}`, p.response.url);
        else if (method === 'Network.loadingFinished') notes.busy.delete(p.requestId);
        else if (method === 'Network.loadingFailed') { notes.busy.delete(p.requestId); const q = notes.urls?.get(p.requestId); if (!p.canceled && !/ABORTED/.test(p.errorText)) notes.add('Permintaan gagal', `${q?.method ?? ''} ${p.blockedReason ?? p.errorText}`, q?.url); }
        else if (method === 'Page.javascriptDialogOpening') { notes.talks.push(p.message ?? ''); notes.dialog?.(p.type); }
    },
    async connect(wire, size, notes) {
        const {targetId} = await wire.send('Target.createTarget', {url: 'about:blank'}), {sessionId} = await wire.send('Target.attachToTarget', {targetId, flatten: true}), send = (method, params = {}, secs) => wire.send(method, params, {sessionId}, secs);
        notes.dialog = type => { send('Page.handleJavaScriptDialog', {accept: type === 'beforeunload'}).catch(() => {}); }; // dijawab Batal, dan alamat boleh ditinggalkan
        for (const d of ['Page', 'Runtime', 'Log', 'Network']) await send(`${d}.enable`);
        await send('Emulation.setDeviceMetricsOverride', {width: size[0], height: size[1], deviceScaleFactor: 1, mobile: false});
        const mouse = (type, x, y, more = {}) => send('Input.dispatchMouseEvent', {type, x, y, ...more});
        return {
            open: async url => { const r = await send('Page.navigate', {url}, LOAD); if (r.errorText) throw new Error(`Halamannya tidak bisa dibuka: ${r.errorText}`); },
            ask: async code => {
                const r = await send('Runtime.evaluate', {expression: code, returnByValue: true});
                if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
                return r.result.value;
            },
            press: async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y, {button: 'left', clickCount: 1}); await mouse('mouseReleased', x, y, {button: 'left', clickCount: 1}); },
            shoot: async clip => (await send('Page.captureScreenshot', {format: 'png', ...clip ? {clip: {...clip, scale: 1}, captureBeyondViewport: true} : {}})).data,
        };
    },
};
export const BROWSERS = {firefox, 'google-chrome': chrome, chromium: chrome, 'chromium-browser': chrome};
export const browser = () => Object.keys(BROWSERS).find(n => GLib.find_program_in_path(n)) ?? null;

// Alamat pengendalinya ditulis perambannya ke stderr. Sesudahnya tetap dibaca, supaya salurannya tidak penuh.
async function address(proc, ready, cancel) {
    const input = new Gio.DataInputStream({base_stream: proc.get_stderr_pipe()});
    let found = null, ended = false;
    (async () => { for (;;) { const [l] = await input.read_line_async(GLib.PRIORITY_DEFAULT, null); if (l === null) return; found ??= ready.exec(l)?.[1] ?? null; } })().catch(() => {}).finally(() => { ended = true; });
    for (let i = 0; i < START * 20 && !found && !ended; i++) { await sleep(50); cancel?.set_error_if_cancelled(); }
    return found;
}

// Kesalahan ini berarti perambannya sendiri tidak bisa dikendalikan, bukan halamannya yang rusak.
export class Mute extends Error {}
const home = u => { try { const g = GLib.Uri.parse(u, GLib.UriFlags.NONE); return `${/^(localhost|127\.0\.0\.1|\[?::1\]?)$/.test(g.get_host()) ? 'sini' : g.get_host()}:${g.get_port()}`; } catch { return null; } };

// clicks: nama unsur yang diklik berurutan. may(unsur): boleh diklik atau tidak. part: {n, tall} potongan dari atas; kosong = yang terlihat di layar sesudah kliknya.
// Hasil: {shot, high, top, notes, steps, text, url, away}
export async function visit(dir, url, {name = browser(), layar = 'lebar', clicks = [], may = async () => true, part = null, photo = true, cancel = null} = {}) {
    const kind = BROWSERS[name], size = [WIDTH[layar], TALL[layar]], notes = new Notes();
    if (!kind) throw new Error('Tidak ada Firefox atau Chrome untuk membuka halaman.');
    GLib.mkdir_with_parents(`${dir}/profil`, 0o700);
    const proc = Gio.Subprocess.new(['timeout', '-k', '2', '900', 'nice', '-n', '10', name, ...kind.args(dir, size[0])], Gio.SubprocessFlags.STDERR_PIPE | Gio.SubprocessFlags.STDOUT_SILENCE); // lama, karena persetujuan pengguna bisa ditunggu di tengahnya
    let conn;
    try {
        let wire, page;
        try {
            const at = await address(proc, kind.ready, cancel);
            if (!at) throw new Error('tidak menyebut alamat pengendalinya');
            conn = await new Soup.Session({proxy_resolver: null}).websocket_connect_async(Soup.Message.new('GET', at.replace(/^ws:/, 'http:') + kind.path), null, [], GLib.PRIORITY_DEFAULT, cancel);
            wire = new Wire(conn, kind.hear(notes));
            page = await kind.connect(wire, size, notes);
        } catch (e) { cancel?.set_error_if_cancelled(); throw new Mute(e.message); }
        const look = async () => { try { return JSON.parse(await page.ask(LOOK)); } catch (e) { if (wire.shut) throw e; return null; } }; // kosong selama berpindah halaman
        // Menunggu sampai tidak ada permintaan yang berjalan dan isinya tidak berubah lagi.
        const settle = async () => {
            let old = null, since = Date.now();
            for (const end = Date.now() + REST; ;) {
                await sleep(100); cancel?.set_error_if_cancelled();
                const now = await look();
                if (Date.now() > end && now) return now;
                if (Date.now() > end + LOAD * 1000) throw new Error('Halamannya tidak selesai dimuat.');
                if (!now?.diam || notes.busy.size || now.html !== old?.html || now.url !== old.url) { since = Date.now(); old = now; continue; }
                if (Date.now() - since >= CALM) return now;
            }
        };
        const away = s => s.url !== 'about:blank' && home(s.url) !== home(url) ? s.url.replace(/[?#].*$/, '').slice(0, 160) : null;
        const steps = [];
        await page.open(url);
        for (let i = 0; i < 50 && ((await look())?.url ?? 'about:blank') === 'about:blank'; i++) await sleep(100);
        let state = await settle(), gone = away(state);
        for (const want of clicks) {
            if (gone) break;
            const seek = async () => JSON.parse(await page.ask(`JSON.stringify((${find})(${JSON.stringify(want)}))`)), step = {want};
            steps.push(step);
            let e = await seek();
            if (e.x !== undefined) {
                const ok = await may(e), again = ok && await seek(); // halamannya bisa berubah selama menunggu jawaban
                cancel?.set_error_if_cancelled();
                if (!ok) { step.why = 'ditolak'; break; }
                if (again.x === undefined || again.nama !== e.nama) { step.why = 'berubah'; break; }
                e = again;
            }
            Object.assign(step, e);
            if (e.x === undefined) { step.why = e.ada ? 'tidak ada' : e.mati ? 'mati' : e.luar ? 'luar' : 'tutup'; step.ada = e.ada?.slice(0, NAMES); break; }
            const before = await look(), said = notes.size, asked = notes.asked, talks = notes.talks.length;
            await page.press(e.x, e.y);
            await sleep(150);
            state = await settle(); gone = away(state);
            Object.assign(step, {ok: true, news: notes.list(said), talks: notes.talks.slice(talks).map(t => t.replace(/\s+/g, ' ').slice(0, 200)), same: !!before && before.html === state.html && before.isi === state.isi && before.url === state.url && before.y === state.y && asked === notes.asked && talks === notes.talks.length, moved: before?.url !== state.url ? bare(state.url) : null});
        }
        const out = {notes, steps, url: state.url, away: gone, high: state.tinggi, wide: size[0]};
        if (gone) return out;
        if (!photo) return {...out, text: JSON.parse(await page.ask(TEXT))};
        const whole = part || !steps.some(s => s.ok), tall = part?.tall ?? 1500, parts = Math.max(1, Math.ceil((state.tinggi - 60) / tall)), n = Math.max(1, Math.min(parts, part?.n ?? 1)), y = (n - 1) * tall;
        const data = await page.shoot(whole ? {x: 0, y, width: size[0], height: Math.max(8, Math.min(tall, state.tinggi - y))} : null);
        GLib.file_set_contents(`${dir}/a.png`, GLib.base64_decode(data));
        return {...out, shot: `${dir}/a.png`, ...whole ? {n, parts} : {top: state.y}};
    } finally {
        try { conn?.close(1000, null); } catch { /* sudah putus */ }
        proc.send_signal(15);
        await Promise.race([proc.wait_async(null).catch(() => {}), sleep(4000)]); // profilnya baru bisa dihapus sesudah perambannya berhenti
    }
}
