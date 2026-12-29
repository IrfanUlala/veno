import Cairo from 'cairo';
import {drawSlime, SIZE} from '../veno@venoslime/draw.js';
import {Slime, pointOnRect, POSE_NAMES} from '../veno@venoslime/sim.js';
import {parseCommand} from '../veno@venoslime/commands.js';
let n = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)}`); };
eq(parseCommand('Buka  Browser'), {type: 'open', query: 'browser'}, 'open');
eq(parseCommand('fokus ke terminal'), {type: 'focus', query: 'terminal'}, 'focus');
eq(parseCommand('pindah ke workspace 2'), {type: 'workspace', index: 1}, 'ws');
eq(parseCommand('desktop kanan'), {type: 'workspace', dir: 'next'}, 'wsdir');
eq(parseCommand('workspace constructor'), null, 'proto');
eq(parseCommand('workspace 0'), null, 'ws0');
eq(parseCommand('tutup jendela ini'), {type: 'close', query: ''}, 'close');
eq(parseCommand('tutup firefox'), {type: 'close', query: 'firefox'}, 'closeq');
eq(parseCommand('rm -rf /'), null, 'unknown');
eq(pointOnRect({x: 0, y: 0, width: 10, height: 5}, 12), [10, 2], 'rect');
const s = new Slime(400, 300), b = {x: 0, y: 32, width: 1366, height: 736};
for (let i = 0; i < 20000; i++) {
    if (i % 3000 === 0) s.feed(1300, 700);
    s.step(.04, {pointer: [Math.random() * 1366, Math.random() * 768], rects: i % 5000 < 2500 ? [] : [{id: 1, x: -50, y: 100, width: 600, height: 400}], bounds: b});
    if (!(s.x >= 30 && s.x <= 1336 && s.y >= 62 && s.y <= 738)) throw new Error(`keluar batas ${s.x},${s.y}`);
    for (const f of s.feet) if (!(Math.hypot(f.x - s.x, f.y - s.y) < 200)) throw new Error('urat terlalu panjang');
}
// Regresi: area kerja GNOME hanya punya getter, bukan properti sendiri.
class Rect { get x() { return 0; } get y() { return 32; } get width() { return 1366; } get height() { return 736; } }
const q = new Slime(400, 300);
for (let i = 0; i < 500; i++) q.step(.04, {pointer: [0, 0], rects: [], bounds: new Rect()});
if (!Number.isFinite(q.x + q.y) || Math.hypot(q.x - 400, q.y - 300) < 20) throw new Error(`tidak bergerak: ${q.x},${q.y}`);
const z = new Slime(400, 300);
for (let i = 0; i < 100; i++) z.step(.04, {pointer: [0, 0], rects: [{id: 1, x: 0, y: 0, width: i < 50 ? 0 : 300, height: i < 50 ? 0 : 200}], bounds: b});
if (!Number.isFinite(z.x + z.y)) throw new Error('jendela 0x0 menghasilkan NaN');
const c = new Slime(300, 300);
c.feed(900, 500);
for (let i = 0; i < 100; i++) c.step(.04, {pointer: [0, 0], rects: [], bounds: b});
if (Math.hypot(c.x - 900, c.y - 500) > 250) throw new Error(`tidak mendatangi makanan: ${c.x},${c.y}`);
// Bentuk harus benar-benar berubah, tetap di dalam kanvas, dan bisa digambar di semua keadaan.
const m = new Slime(600, 400), poses = new Set(), arms = new Set();
const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, SIZE, SIZE);
for (let i = 0; i < 6000; i++) {
    m.sleeping = i > 5000;
    if (i % 900 === 0) { m.x = 200 + i % 700; m.y = 400; } // diseret mendadak
    m.step(m.sleeping ? .2 : .04, {pointer: [0, 0], rects: [], bounds: b});
    if (!m.sleeping) poses.add(m.pose);
    for (const f of m.feet) arms.add(f.l);
    for (const l of m.lumps)
        if (!(Math.hypot(l.x - m.x, l.y - m.y) < 120 && l.r > 0 && l.r < 60)) throw new Error(`gumpalan lepas: ${JSON.stringify(l)}`);
    if (i % 40 === 0) { const cr = new Cairo.Context(surface); drawSlime(cr, m); cr.$dispose(); }
}
eq(poses.size, POSE_NAMES.length, 'semua pose muncul');
if (arms.size < 50) throw new Error(`lengan tidak berganti: ${arms.size}`);
print(`OK: ${n} pemeriksaan + simulasi 20000 langkah`);
