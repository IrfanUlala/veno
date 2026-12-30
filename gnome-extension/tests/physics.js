// gjs -m physics.js: tubuh Veno tidak boleh melawan fisika. Tanpa pegangan ia jatuh bebas, dan dilempar ia meluncur dulu.
import {Symbiote} from '../preview/symbiote.js';
import {Visit} from '../preview/visit.js';

const world = {pointer: [20, 60], rects: [{id: 1, x: 400, y: 180, width: 560, height: 360}], bounds: {x: 0, y: 32, width: 1366, height: 736}};
let seed = 7;
const rand = () => (seed = seed * 48271 % 2147483647) / 2147483647;
const mean = (v, k) => v.spine.reduce((s, p) => s + p[k], 0) / v.spine.length;
const must = (ok, what) => { if (!ok) throw new Error(what); };

// Jatuh bebas: pusat massanya hanya dipercepat gravitasi, tidak ada dorongan dari dalam tubuh.
let side = 0, down = 0;
for (let k = 0; k < 12; k++) {
    const v = new Symbiote(683, 300, rand);
    for (let i = 0; i < 60; i++) v.step(.04, world);
    const dx = 683 - v.spine[2].x, dy = 130 - v.spine[2].y;
    v.spine.forEach((p, i) => { p.x += dx; p.y += dy; p.vx = 200 + 40 * (rand() - .5) * i; p.vy = -100 + 40 * (rand() - .5) * i; });
    v.act = null; v.trail = v.last = v.mid = null;
    for (let i = 0; i < 12; i++) {
        for (const a of v.arms) { a.grip = false; a.wait = 9; a.k = 0; }
        v.next = 9;
        const x = mean(v, 'vx'), y = mean(v, 'vy');
        v._sub(.02, world);
        side = Math.max(side, Math.abs(mean(v, 'vx') - x) / .02);
        down = Math.max(down, Math.abs((mean(v, 'vy') - y) / .02 - 900));
    }
}
must(side < 20 && down < 20, `jatuh bebas menyimpang: mendatar ${side.toFixed(1)}, tegak ${down.toFixed(1)} px/s²`);

// Dilempar ke kanan: meluncur terbawa lajunya, tidak berhenti mendadak.
const slides = [];
for (let k = 0; k < 101; k++) { // jaraknya sangat beragam, jadi contohnya harus banyak
    const v = new Symbiote(400, 300, rand);
    for (let i = 0; i < 60; i++) v.step(.04, world);
    v.grabAt(v.spine[2].x, v.spine[2].y);
    for (let i = 0; i < 15; i++) { v.grab.x += 24; v.step(.04, world); }
    v.release();
    const x = v.spine[2].x;
    for (let i = 0; i < 40; i++) v._sub(.02, world);
    slides.push(v.spine[2].x - x);
}
const slide = slides.sort((a, b) => a - b)[50];
must(slide > 160, `lemparan berhenti mendadak: hanya ${slide.toFixed(0)} px`);

// Bandul: berayun sendiri tidak menambah tenaga.
const s = {a: 1, w: 0, rope: 14, t: 0, from: Array.from({length: 6}, () => [0, 0])}, body = {swing: s, point: () => [0, 0], grip: 0};
let before = null;
for (let i = 0; i < 800; i++) {
    Visit.prototype.hang.call(body, .02);
    if (s.t < 4) continue;
    const l = s.rope + 55, e = .5 * (l * s.w) ** 2 + 900 * l * (1 - Math.cos(s.a));
    must(before === null || e < before * 1.03 + 1, `bandul bertambah tenaga: ${before} → ${e}`);
    before = e;
}
print(`Fisika lulus: jatuh bebas ${side.toFixed(1)}/${down.toFixed(1)} px/s², lemparan ${slide.toFixed(0)} px`);
