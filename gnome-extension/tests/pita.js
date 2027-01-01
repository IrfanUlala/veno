// Jalankan: gjs -m gnome-extension/tests/pita.js
// Gambar tentakel yang jauh dikirim ke desktop sebagai pita-pita. Yang dikirim harus sama persis dengan gambar utuhnya, tanpa bekas gambar sebelumnya.
import System from 'system';
import {Symbiote} from '../preview/symbiote.js';
import {Mass} from '../preview/mass.js';
import {Reach} from '../preview/reach.js';
import {Nest} from '../preview/nest.js';
import {draw, drawNest, slices} from '../preview/mass-draw.js';

const must = (c, m) => { if (!c) throw new Error(m); };
let s = 77; const rand = () => (s = s * 48271 % 2147483647) / 2147483647;
const bounds = {x: 0, y: 0, width: 2560, height: 1440}, v = new Symbiote(1280, 700, rand), m = new Mass(v, rand), r = new Reach(rand), nest = new Nest(1, rand); nest.grow = .5;
let cut = 0, whole = 0, sent = 0, full = 0;
for (let i = 0; i < 260; i++) {
    if (i % 50 === 5) for (let j = 0; j < 2; j++) r.strike(2560 * rand(), 1440 * rand());
    v.left = 60; v.step(.04, {pointer: [-999, -999], rects: [], bounds}); r.step(.04, v); m.step(.04, r.drawn);
    if (i % 4) continue;
    if (i % 24 === 0) drawNest(nest, true); // kanvasnya dipakai bergantian
    const d = draw(m, r, bounds), p = slices(d), W = d.width, all = new Uint32Array(d.px.slice().buffer);
    if (!p) { whole++; continue; }
    cut++; sent += p.px.length / 4; full += all.length; const a = new Uint32Array(p.px.slice().buffer); let inside = 0, under = 0;
    for (const [x, y, w, h, at] of p.parts) { must(y - d.y >= under, 'pitanya bertumpuk'); under = y - d.y + h; for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) { const q = a[at / 4 + j * w + k]; must(q === all[(y - d.y + j) * W + x - d.x + k], `piksel pita berbeda di bingkai ${i}`); if (q) inside++; } }
    let ink = 0; for (const q of all) if (q) ink++; must(ink === inside, `bingkai ${i}: ${ink - inside} piksel di luar pita`);
    const again = slices(draw(m, r, bounds)), b = new Uint32Array(again.px.slice().buffer); must(b.length === a.length && b.every((q, k) => q === a[k]), 'ada bekas gambar sebelumnya');
}
must(cut > 15 && whole > 5, `kedua caranya dicoba (${cut}, ${whole})`); must(sent < full * .45, `pitanya jauh lebih ringan (${(100 * sent / full).toFixed(0)}%)`);
print(`Pita lulus: ${cut} gambar sama persis, yang dikirim ${(100 * sent / full).toFixed(0)}% dari kotaknya`);
System.exit(0);
