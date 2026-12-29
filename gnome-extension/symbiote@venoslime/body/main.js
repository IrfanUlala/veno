// Tubuh Veno, berjalan sebagai proses terpisah supaya desktop tidak pernah menunggu gambarnya.
// Tiap baris masuk (JSON) = satu langkah waktu; tiap baris keluar = keadaan baru. Piksel lewat berkas di folder pribadi.
// Yang diterima hanya letak: penunjuk, jendela, dan kursor teks. Isi ketikan tidak pernah dikirim ke sini.
import Gio from 'gi://Gio';
import GioUnix from 'gi://GioUnix';
import GLib from 'gi://GLib';
import {Symbiote} from './symbiote.js';
import {Mass} from './mass.js';
import {Reach} from './reach.js';
import {draw, drawNest} from './mass-draw.js';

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

let bounds = null, rects = [], veno, mass, reach, pointer = [0, 0], frame = 0, grown = '', stirred = false, tearing = null, swipe = 0, power = 0, battery = false, hits = [], shown = null;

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
const strike = (id, x, y) => { work(); reach.strike(x, y, () => { if (id) hits.push(id); }); };
const DO = {
    strike, work,
    seize: (id, rect) => { work(); reach.seize(rect, () => hits.push(id)); },
    sleep: on => { veno.sleeping = on; },
    feed: (x, y) => veno.feed(x, y),
    grab: (x, y) => veno.grabAt(x, y) || veno.grabAt(veno.spine[2].x, veno.spine[2].y),
    release: () => veno.release(),
    nest: () => { if (veno.mode === 'nest') veno.eat(); else veno.goHome(); },
    lash: () => { veno.lash(); reach.thrash(veno, 2, 230); },
    feel: (name, secs) => veno.mood.feel(name, secs),
    typed: line => { veno.type(line.x + line.w, line.y); if (!veno.sleeping) reach.typed(line); },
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

function step(q) {
    if (q.b) bounds = q.b;
    if (q.r) rects = q.r;
    if (q.p) pointer = q.p;
    if (!veno) {
        veno = new Symbiote(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
        mass = new Mass(veno); reach = new Reach();
    }
    for (const [name, ...a] of q.a ?? []) DO[name]?.(...a);
    if (tearing) tear(pointer);
    if (veno.grab) { veno.grab.x = pointer[0]; veno.grab.y = pointer[1]; }
    const covers = reach.covers, n = Math.max(1, Math.min(5, Math.round(q.dt / FRAME)));
    for (let i = 0; i < n; i++) {
        veno.step(FRAME, {pointer, rects, bounds}); reach.step(FRAME, veno); mass.step(FRAME, reach.drawn);
    }
    const reply = {}, slot = frame++ % 2, core = veno.spine[2];
    // Diam menempel di dinding: digambar separuh waktu, selama jendelanya juga diam.
    const still = veno.act?.phase === 'diam' && !veno.act.swing && !q.r && !q.a && !veno.grab && Math.hypot(core.vx, core.vy) < 6 && reach.arms.every(a => a.phase === 'hold');
    if (!shown || shown.old || !still) {
        const d = draw(mass, reach, bounds);
        save(`body${slot}`, d.px, d.width * d.height * 4);
        shown = {img: [slot, d.x, d.y, d.width, d.height], old: false};
    } else shown.old = true;
    reply.img = shown.img;
    const nest = veno.ruin ?? veno.nest, key = nest ? `${nest.corner} ${Math.floor(nest.grow * 70 + nest.eaten * 90)}` : '', stir = !!nest?.busy;
    if (!nest) { if (grown !== '') reply.nest = null; }
    else if (key !== grown || stir || stirred) {
        for (const front of [false, true]) { const o = drawNest(nest, front); save(`${front ? 'front' : 'back'}${slot}`, o.px, o.width * o.height * 4); }
        const at = nest.place(bounds);
        reply.nest = [slot, at.left, at.top];
    }
    grown = key; stirred = stir;
    if (veno.t > power) { power = veno.t + 10; battery = onBattery(); }
    Object.assign(reply, {
        at: [veno.x, veno.y], sleeping: veno.sleeping, mode: veno.mode, battery,
        calm: (veno.sleeping || veno.mode === 'nest' && !stir && !veno.food && veno.rage <= 0) && !veno.grab && !reach.arms.length && !tearing,
        near: !!tearing || !!veno.nest && Math.hypot(pointer[0] - veno.nest.place(bounds).x, pointer[1] - veno.nest.place(bounds).y) < 420 && veno.nest.near(...pointer, bounds) < 14,
    });
    if (hits.length) { reply.hits = hits; hits = []; }
    if (veno.news) { reply.news = veno.news; veno.news = null; }
    if (reach.covers > covers) { reply.news = 'usil'; veno.mood.feel('usil', 2.6); }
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
