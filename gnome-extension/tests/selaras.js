// gjs -m gnome-extension/tests/selaras.js : tentakel sampai sebelum aksinya dijalankan, dan badannya menunggu di dekat tempat kerjanya.
import System from 'system';
import {Symbiote} from '../preview/symbiote.js';
import {Mass} from '../preview/mass.js';
import {Reach} from '../preview/reach.js';

let bad = 0, n = 0;
const ok = (c, name) => { n++; if (!c) { bad++; print(`GAGAL ${name}`); } };
const seeded = s => () => (s = s * 48271 % 2147483647) / 2147483647;
const FRAME = .04, LATE = .4, bounds = {x: 0, y: 32, width: 1920, height: 1048}; // LATE: sisanya dari setengah detik habis untuk antrean gambar
const body = (seed, x, y, speed = 1) => {
    const rand = seeded(seed), v = new Symbiote(x, y, rand), m = new Mass(v, rand), r = new Reach(rand);
    r.pace = speed; v.left = 99; v.next = 99;
    const go = () => { v.left = 99; v.step(FRAME * speed, {pointer: [20, 60], rects: [], bounds}); r.step(FRAME * speed, v); m.step(FRAME * speed, r.drawn); };
    for (let i = 0; i < 10; i++) go();
    return {v, m, r, go};
};

// Semua jenis pekerjaan, dekat dan jauh, di setiap laju tubuh.
let worst = 0;
for (const speed of [.5, 1, 1.5]) for (const [i, [x, y]] of [[300, 200], [960, 560], [1850, 1000], [120, 1000]].entries()) for (const [name, run] of Object.entries({
    klik: (r, on) => r.carry(() => [x, y], on, true), sambar: (r, on) => r.strike(x, y, on, true), tarik: (r, on) => r.seize({x: x - 90, y, width: 180, height: 90}, on, .8, true), ketik: (r, on) => r.ready({x: x - 60, y, w: 60, h: 16}, on),
})) {
    const b = body(7 + i, 200, 900, speed); let hit = 0;
    run(b.r, () => { hit++; });
    let t = 0;
    while (!hit && t < 3) { b.go(); t += FRAME; ok(b.r.arms.every(q => !q.p || q.p.every(p => Number.isFinite(p.x + p.y))), `${name}: NaN`); }
    worst = Math.max(worst, t);
    ok(hit === 1 && t <= LATE, `${name} ke ${x},${y} laju ${speed}: ${t.toFixed(2)} detik`);
    for (let k = 0; k < 60; k++) b.go();
    ok(hit === 1, `${name}: hanya menyentuh sekali`);
}

// Kolom yang sama dipakai lagi tanpa menunggu; kolom lain didatangi dulu.
{
    const b = body(3, 400, 500), line = {x: 700, y: 500, w: 60, h: 16}, hits = [];
    b.r.ready(line, () => hits.push('a')); for (let i = 0; i < 12; i++) b.go();
    b.r.ready(line, () => hits.push('b')); ok(hits.join() === 'a,b', `yang masih menempel langsung dipakai (${hits})`);
    b.r.ready({...line, y: 200}, () => hits.push('c')); ok(hits.length === 2, 'kolom lain: menjulur dulu'); for (let i = 0; i < 12; i++) b.go(); ok(hits.at(-1) === 'c', 'lalu menyentuh');
}

// Menunggu jendela muncul: bertahan di tempatnya sampai dilepas.
{
    const b = body(5, 400, 500); let wait = true; b.r.strike(960, 560, null, true, 16, () => !wait);
    for (let i = 0; i < 100; i++) b.go(); ok(b.r.arms.some(q => q.tag === 'strike' && q.phase === 'hold'), 'masih menunggu sesudah 4 detik');
    wait = false; for (let i = 0; i < 50; i++) b.go(); ok(!b.r.arms.some(q => q.tag === 'strike'), 'dilepas');
}

// Badannya mendekat selagi modelnya berpikir, berhenti di samping titiknya, dan menetap di sana.
const took = [];
for (let k = 1; k <= 12; k++) {
    const b = body(k * 101, k % 2 ? 200 : 1700, 200 + 60 * k), x = 300 + 110 * k, y = k % 3 ? 560 : 1040, far = () => Math.hypot(b.v.x - x, b.v.y - y);
    b.v.near(x, y, bounds); const from = Math.hypot(b.v.post.at[0] - b.v.x, b.v.post.at[1] - b.v.y); let t = 0;
    while (Math.hypot(b.v.post.at[0] - b.v.x, b.v.post.at[1] - b.v.y) > 60 && t < 20) { b.go(); t += FRAME; }
    took.push([from, t]); ok(t < 1.5 + from / 170, `sampai (${from.toFixed(0)} px dalam ${t.toFixed(1)} detik)`);
    for (let i = 0; i < 50; i++) b.go();
    ok(far() > 50 && far() < 260, `menunggu di samping titiknya, bukan di atasnya (${far().toFixed(0)} px)`);
}
print(`${n - bad} dari ${n} pemeriksaan selaras lolos; sentuhan terlama ${worst.toFixed(2)} detik; badan ${took.map(([d, t]) => `${d.toFixed(0)}px/${t.toFixed(1)}dtk`).join(' ')}`);
System.exit(bad ? 1 : 0);
