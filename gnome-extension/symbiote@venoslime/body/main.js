// Tubuh Veno, berjalan sebagai proses terpisah supaya desktop tidak pernah menunggu gambarnya.
// Tiap baris masuk (JSON) = satu langkah waktu; tiap baris keluar = keadaan baru. Piksel lewat berkas di folder pribadi.
// Yang diterima hanya letak: penunjuk, jendela, dan kursor teks. Isi ketikan tidak pernah dikirim ke sini.
import Gio from 'gi://Gio';
import GioUnix from 'gi://GioUnix';
import GLib from 'gi://GLib';
import {Symbiote} from './symbiote.js';
import {Mass} from './mass.js';
import {Reach} from './reach.js';
import {draw, drawNest, slices} from './mass-draw.js';
import {tint} from './tint.js';
import {Watcher} from './watcher.js';
import {next, urge} from './play.js';
import {Head} from './head.js';
import {unpack} from './lips.js';
import {Speaker} from './speaker.js';
import {STAY, Talk} from './talk.js';

const FRAME = .04;
const dir = `${GLib.get_user_runtime_dir()}/veno-symbiote-${GLib.uuid_string_random()}`;
if (GLib.mkdir_with_parents(dir, 0o700) !== 0) throw new Error(`Tidak bisa membuat ${dir}`);
const files = new Map();
// Berkas hanya boleh membesar: desktop memetakannya ke memori.
const save = (name, px, size) => {
    if (!files.has(name)) files.set(name, Gio.File.new_for_path(`${dir}/${name}`).create_readwrite(Gio.FileCreateFlags.PRIVATE, null));
    const f = files.get(name);
    f.seek(0, GLib.SeekType.SET, null);
    f.get_output_stream().write_all(new Uint8Array(px.buffer, px.byteOffset, size), null);
};
const out = GioUnix.OutputStream.new(1, false);
const send = o => out.write_all(new TextEncoder().encode(`${JSON.stringify(o)}\n`), null);

let head, speaker, voice = null; // kepala yang berbicara, dan suara yang sedang dibunyikan jendela Veno
const talk = new Talk(), clock = () => GLib.get_monotonic_time() / 1e6;
let bounds = null, rects = [], veno, mass, reach, pointer = [0, 0], before = null, hand = null, frame = 0, grown = '', stirred = false, tearing = null, swipe = 0, power = 0, battery = false, hits = [];
let cfg = {speed: 1, color: 'biru', outings: 'sedang', kinds: null, typing: 'usil', startle: true, social: true, lang: 'id', voice: 'kita'};
let home = null; // jendela Veno yang terlihat dan letak widgetnya
const watcher = Object.assign(new Watcher(), {roams: true}), PACE = {jarang: .35, sedang: 1, sering: 2.5};

// Memakai baterai bila ada adaptor yang tidak tersambung.
function onBattery() {
    try {
        const list = Gio.File.new_for_path('/sys/class/power_supply').enumerate_children('standard::name', 0, null);
        for (let i; (i = list.next_file(null));) {
            const read = n => new TextDecoder().decode(GLib.file_get_contents(`/sys/class/power_supply/${i.get_name()}/${n}`)[1]).trim();
            try { if (read('type') === 'Mains') return read('online') === '0'; } catch { /* perangkat tanpa keterangan */ }
        }
    } catch { /* komputer meja */ }
    return false;
}

const work = () => { veno.sleeping = false; veno.work = veno.t + 1.4; };
let ours = 0; // sampai kapan ketikan dianggap buatan Veno
const typing = () => veno.t < ours;
const lineOf = area => ({x: area.x + area.width / 2 - 60, y: area.y + area.height * .8, w: 60, h: 16}); // letak kursor teksnya tidak diketahui: kira-kira di bagian bawah jendelanya
const strike = (id, x, y) => { work(); reach.strike(x, y, () => { if (id) hits.push(id); }, !!id); };
let hover = null; // tentakel yang menunggu sebuah jendela muncul
// Sebagian aplikasi melaporkan letak kursor teks yang ngawur, jauh di luar layar.
const onScreen = (x, y) => x >= bounds.x && x <= bounds.x + bounds.width && y >= bounds.y && y <= bounds.y + bounds.height;
const DO = {
    strike, work,
    // Memegang kursor selama Veno memindahkannya, lalu melepasnya.
    carry: id => { work(); reach.carry(() => hand ?? pointer, () => hits.push(id), true); },
    drop: secs => reach.drop(secs),
    seize: (id, rect) => { work(); hover = null; reach.seize(rect, () => hits.push(id), .8, true); },
    // Menjulur ke tempat jendela baru akan muncul dan bertahan di sana. Begitu jendelanya terlihat, seize mencengkeramnya.
    hover: (id, x, y) => { work(); const mine = hover = {}; reach.strike(x, y, () => hits.push(id), true, 16, () => hover !== mine); },
    unhover: () => { hover = null; },
    // Mendekat ke tempat ia bekerja di layar.
    near: (x, y) => { if (!veno.grab && onScreen(x, y)) veno.near(x, y, bounds); },
    sleep: on => { if (on) DO.quiet(true); veno.sleeping = on; },
    // Mengucapkan satu potong suara. Kepalanya keluar dulu; id dijawab saat ia siap, lalu jendela Veno membunyikannya dan mengabarkan letaknya lewat heard.
    speak: (id, track) => {
        const mine = voice = {at: 0, mark: 0, heard: false}, {seconds} = track; head.ready();
        speaker.say(unpack(track), {begin: () => { mine.mark = clock(); hits.push(id); }, clock: () => {
            if (voice !== mine) return null;
            const s = clock() - mine.mark; if (!mine.heard) return s < 6 ? 0 : null; // jendelanya tidak jadi membunyikannya
            return mine.at + s < seconds + .1 ? mine.at + s : null;
        }});
    },
    heard: at => { if (voice) Object.assign(voice, {at, mark: clock(), heard: true}); },
    // Berhenti bersuara. gone: kepalanya juga langsung masuk.
    quiet: (gone = false) => { voice = null; if (gone) speaker.stop(); else speaker.hush(); },
    // Mikrofonnya mendengarkan pengguna. Bila kepalanya sedang di luar, kepalanya yang memperhatikan; bila tidak, tentakelnya membentuk telinga.
    hear: (on, level = 0) => { if (on && !watcher.hearing) veno.sleeping = false; if (on !== watcher.hearing && talk.on) { if (on) talk.hush(60); else Object.assign(talk, {stay: STAY, idle: 0}); } watcher.listen(on, level); },
    forget: () => { veno.mood.forget(); veno.news = 'lupa'; },
    feed: (x, y) => veno.feed(x, y),
    grab: (x, y) => veno.grabAt(x, y) || veno.grabAt(veno.spine[2].x, veno.spine[2].y),
    release: () => veno.release(),
    nest: () => { if (veno.mode === 'nest') veno.eat(); else veno.goHome(); },
    lash: () => { veno.lash(); reach.thrash(veno, 2, 230); },
    feel: (name, secs) => veno.mood.feel(name, secs),
    // Menyapa orangnya: baru kembali, atau sudah terlalu lama bekerja.
    greet: what => { if (!watcher.on) veno.bond.greet(veno, what, what === 'istirahat' ? 'meregang' : 'gembira'); },
    tickle: () => veno.bond.tickle(veno),
    typed: line => { if (!onScreen(line.x + line.w, line.y)) return; if (cfg.typing === 'diam' && !typing()) return; veno.type(line.x + line.w, line.y, line.x); if (veno.sleeping && !typing()) return; if (watcher.on && !typing()) return; veno.curious = cfg.typing === 'usil' && !typing(); if (!veno.curious) reach.tease = Math.max(reach.tease, 4); reach.typed(line, typing() ? null : veno.spine[3]); },
    // Veno sendiri yang mengetik, satu kali per huruf. area: jendelanya, dipakai bila letak kursor teksnya tidak diketahui.
    tap: area => {
        ours = veno.t + .8; work();
        if (reach.line && reach.t - reach.lastKey < 1.2 && reach.arms.some(q => q.tag === 'under')) reach.tap();
        else if (!reach.line || reach.t - reach.lastKey >= 1.2) reach.typed(lineOf(area));
    },
    // Sebelum mengetik: tentakelnya menyentuh dulu. line: letak kursor teksnya bila diketahui.
    ready: (id, area, line = null) => { ours = veno.t + 2; work(); reach.ready(line && onScreen(line.x + line.w, line.y) ? line : lineOf(area), () => hits.push(id)); },
    // Agent sedang bekerja: Veno keluar dari sarangnya dan menirukan pekerjaannya.
    watch: (on, ok = true) => { if (on) { watcher.start(); return; } veno.post = hover = null; const secs = watcher.t, was = watcher.on, last = watcher.stop(ok); if (was && secs > 6) veno.mood.remember(ok, secs); says = last ?? says; },
    stage: name => { watcher.stage = name; if (name && !/^(layar|pikir|jawab)$/.test(name)) veno.post = null; }, // tahap lain: pekerjaan layarnya selesai
    asked: () => { says = watcher.ask(); veno.mood.feel('penasaran', 3); },
    // Ctrl ditekan di layar: merobek bila di atas sarang, selain itu tentakel menyambar titik itu.
    down: (x, y) => { if (veno.nest && veno.nest.near(x, y, bounds) < 14) tearing = {x, y, moved: 0, from: [x, y]}; else if (!veno.sleeping) strike(0, x, y); },
    up: () => { if (tearing && tearing.moved < 6) strike(0, ...tearing.from); tearing = null; },
};

function tear([x, y]) {
    if (x === tearing.x && y === tearing.y) return;
    const n = veno.tear(tearing.x, tearing.y, x, y, bounds);
    tearing.moved += Math.hypot(x - tearing.x, y - tearing.y); tearing.x = x; tearing.y = y;
    if (n && veno.rage > 0 && veno.t > swipe && reach.arms.length < 2) { // menggertak: berhenti sebelum penunjuk
        swipe = veno.t + .8;
        reach.strike(veno.x + (x - veno.x) * .72, veno.y + (y - veno.y) * .72);
    }
}

let says = null;
function watch(dt) {
    says = watcher.step(dt) ?? says;
    veno.watching = watcher.on;
    // Selama bekerja ia bermain di jendela Veno, bukan di jendela lain. Aturan pengguna tentang mendatangi jendela tetap berlaku.
    if (veno.post && (veno.t > veno.post.until || speaker.spot)) veno.post = null;
    watcher.still = !!speaker.spot || !!veno.post; // bekerja di layar: tidak bermain dan tidak memeragakan
    const host = watcher.on && !battery && !watcher.still && home && (!cfg.kinds || cfg.kinds.length) ? home : null, c = veno.spine[2];
    if (host && !veno.plan) { veno.next = Math.min(veno.next, .2); if (veno.act && !veno.act.home) veno.act.over = true; }
    if (!host && veno.act?.home) veno.act.over = true;
    veno.plan = host ? world => next(() => home, watcher.stage, veno, world, Math.random) : null;
    watcher.far = !!host && Math.hypot(Math.max(host.rect.x - c.x, 0, c.x - host.rect.x - host.rect.width), Math.max(host.rect.y - c.y, 0, c.y - host.rect.y - host.rect.height)) > 60;
    watcher.card = !!host && urge(host, veno);
    if (battery && !watcher.hearing) watcher.result = null; // tanda akhirnya tidak diperagakan, jadi tidak ditunggu
    if (watcher.showing && (!battery || watcher.hearing)) watcher.act(veno, bounds, dt);
    if (watcher.hearing && !watcher.still && !veno.sleeping) veno.attend(); // mendengarkan di luar sarangnya, supaya terlihat
    if (veno.post && !veno.sleeping) veno.attend();
    if (!watcher.on || watcher.still || veno.sleeping || veno.grab || veno.food || veno.bond.busy) return; // diajak bermain sambil menonton tetap terasa
    if (!battery) veno.attend();
    else if (veno.mode === 'roam') veno.goHome(); // dengan baterai ia menonton dari sarangnya, supaya ringan
    else if (veno.mode === 'nest') veno.left = Math.max(veno.left, 8);
    if (!(veno.act?.home && veno.act.attached)) veno.mood.feel(watcher.mood, .3); // sedang bermain: suasananya mengikuti permainannya
}

function step(q) {
    if (q.c) { if (q.c.color !== cfg.color) grown = ''; cfg = q.c; watcher.lang = cfg.lang; watcher.voice = cfg.voice; }
    if (q.b) bounds = q.b;
    if (q.r) rects = q.r;
    if (q.v !== undefined) home = q.v;
    if (q.p) pointer = q.p;
    hand = q.h ?? null;
    if (hand && veno) veno.work = Math.max(veno.work, veno.t + .5);
    if (!veno) {
        veno = new Symbiote(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
        mass = new Mass(veno); reach = new Reach(); speaker = new Speaker(veno, talk); head = new Head(talk);
    }
    for (const [name, ...a] of q.a ?? []) DO[name]?.(...a);
    if (tearing) tear(pointer);
    if (veno.grab) { veno.grab.x = pointer[0]; veno.grab.y = pointer[1]; }
    const hidden = reach.carrying || !cfg.startle && cfg.social === false, from = hidden ? null : before ?? pointer;
    before = hidden ? null : pointer;
    const pranks = reach.pranks, n = Math.max(1, Math.min(5, Math.round(q.dt / FRAME))), each = Math.max(.02, Math.min(.05, q.dt / n)); // langkahnya sepanjang waktu yang benar-benar lewat, supaya lajunya rata walau gambarnya datang tidak rata
    for (let i = 0; i < n; i++) {
        const t = each * cfg.speed; reach.pace = cfg.speed;
        if (veno.mode === 'nest') veno.left -= t * (PACE[cfg.outings] - 1);
        const cling = !cfg.kinds || cfg.kinds.length > 0;
        if (!cling && !veno.act) veno.next = Math.max(veno.next, 5); // tidak mendatangi jendela
        const u = (i + 1) / n, at = from ? [from[0] + (pointer[0] - from[0]) * u, from[1] + (pointer[1] - from[1]) * u] : [-9999, -9999]; // geraknya dibagi rata, supaya lajunya tidak terbaca berlipat
        speaker.before(bounds, !!watcher.result && !talk.on);
        veno.step(t, {pointer: at, startle: cfg.startle, social: cfg.social, rects: cling ? rects : [], bounds, kinds: cfg.kinds}); reach.step(t, veno); mass.step(t, reach.drawn); speaker.after(q.dt / n, mass, bounds);
    }
    watch(q.dt);
    const reply = {}, slot = frame++ % 2;
    // Digambar di setiap langkah, juga saat ia diam menempel: seratnya tetap hidup, dan laju yang berganti-ganti terlihat tersendat.
    head.color = cfg.color;
    const d = draw(mass, reach, bounds, head), cut = slices(d), px = cut?.px ?? d.px; // tentakel yang jauh: hanya pita yang berisi yang diwarnai dan dikirim
    save(`body${slot}`, tint(px, cfg.color, cut ? null : d.keep), px.length);
    reply.img = [slot, d.x, d.y, d.width, d.height]; if (cut) reply.parts = cut.parts;
    const nest = veno.ruin ?? veno.nest, key = nest ? `${nest.corner} ${nest.grow + nest.eaten}` : '', stir = !!nest?.stirring;
    if (!nest) { if (grown !== '') reply.nest = null; }
    else if (key !== grown || stir || stirred) {
        for (const front of [false, true]) { const o = drawNest(nest, front); save(`${front ? 'front' : 'back'}${slot}`, tint(o.px, cfg.color), o.width * o.height * 4); }
        const at = nest.place(bounds);
        reply.nest = [slot, at.left, at.top];
    }
    grown = key; stirred = stir;
    if (veno.t > power) { power = veno.t + 10; battery = onBattery(); const now = new Date(); veno.mood.hour = now.getHours() + now.getMinutes() / 60; }
    Object.assign(reply, {
        at: [veno.x, veno.y], sleeping: veno.sleeping, mode: veno.mode, battery, prop: watcher.prop?.up ?? 0,
        calm: (veno.sleeping || veno.mode === 'nest' && !stir && !veno.food && veno.rage <= 0) && !veno.grab && !reach.arms.length && !tearing && !veno.lively && !speaker.busy && !watcher.hearing,
        near: !!tearing || !!veno.nest && Math.hypot(pointer[0] - veno.nest.place(bounds).x, pointer[1] - veno.nest.place(bounds).y) < 420 && veno.nest.near(...pointer, bounds) < 14,
    });
    if (hits.length) { reply.hits = hits; hits = []; }
    if (veno.news) { reply.news = veno.news; veno.news = null; }
    if (says) { reply.say = says; says = null; }
    if (reach.pranks > pranks) { reply.news = 'usil'; veno.mood.feel('usil', 2.6); reach.tease += 6; } // di desktop orangnya sedang bekerja: lebih jarang daripada di pratinjau
    return reply;
}

const loop = new GLib.MainLoop(null, false);
Gio._promisify(Gio.DataInputStream.prototype, 'read_line_async', 'read_line_finish_utf8');
(async () => {
    const input = new Gio.DataInputStream({base_stream: GioUnix.InputStream.new(0, false)});
    send({dir});
    for (;;) {
        const [line] = await input.read_line_async(GLib.PRIORITY_DEFAULT, null);
        if (line === null) break; // desktop menutup salurannya: selesai
        send(step(JSON.parse(line)));
    }
})().catch(e => printerr(`Veno: ${e}\n${e.stack}`)).finally(() => {
    for (const [name, f] of files) { try { f.close(null); GLib.unlink(`${dir}/${name}`); } catch { /* sudah tidak ada */ } }
    GLib.rmdir(dir);
    loop.quit();
});
loop.run();
