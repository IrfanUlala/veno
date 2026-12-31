// Jalankan: gjs -m gnome-extension/tests/path.js
import System from 'system';
import {route, signAt} from '../symbiote@venoslime/path.js';
import {Reach, press, vineAt, crossed} from '../preview/reach.js';
import {Symbiote} from '../preview/symbiote.js';
import {Mass} from '../preview/mass.js';
import {draw} from '../preview/mass-draw.js';

let bad = 0, n = 0;
const ok = (c, name) => { n++; if (!c) { bad++; print(`GAGAL ${name}`); } };
const seeded = s => () => (s = s * 16807 % 2147483647) / 2147483647;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const walk = r => Array.from({length: Math.ceil(r.ms / 16) + 1}, (_, i) => r.at(i * 16));

let curved = 0, passed = 0, jump = 0, late = 0, wild = 0, edge = 0;
for (let i = 1; i <= 300; i++) {
    const rand = seeded(i * 7919), from = [rand() * 1900, rand() * 1000], to = [rand() * 1900, rand() * 1000], d = near(from, to), r = route(from, to, {rand}), p = walk(r);
    ok(near(r.at(0), from) < 2.5, `mulai dari letak kursor ${i}`);
    if (near(r.at(r.ms), to) || near(r.at(r.ms + 500), to)) late++;
    if (d < 100) continue;
    const u = [(to[0] - from[0]) / d, (to[1] - from[1]) / d], off = q => Math.abs((q[0] - from[0]) * -u[1] + (q[1] - from[1]) * u[0]), along = q => (q[0] - from[0]) * u[0] + (q[1] - from[1]) * u[1];
    if (Math.max(...p.map(off)) > d * .015) curved++;
    if (Math.max(...p.map(along)) > d + 2) passed++;
    const step = p.slice(1).map((q, k) => near(q, p[k]));
    jump = Math.max(jump, Math.max(...step) / d); wild = Math.max(wild, Math.max(...p.map(off)) / d);
    ok(step[0] < d * .05 && step.at(-1) < d * .05, `berangkat dan berhenti pelan ${i}`);
    if (p.some(q => q[0] < Math.min(2, from[0], to[0]) - 1e-9 || q[1] < Math.min(2, from[1], to[1]) - 1e-9)) edge++;
}
ok(!late, 'selalu berakhir tepat di sasaran');
ok(curved > 240, `jalurnya melengkung (${curved})`);
ok(passed > 60 && passed < 240, `kadang kelewatan, tidak selalu (${passed})`);
ok(jump < .2, `tidak pernah melompat (${jump.toFixed(2)} jarak per langkah)`);
ok(wild < .25, `tidak melenceng jauh (${wild.toFixed(2)})`);
ok(!edge, 'tidak menyentuh tepi layar di tengah jalan');
const mean = (d, size) => Array.from({length: 40}, (_, i) => route([10, 10], [10 + d, 10], {size, rand: seeded(i + 5)}).ms).reduce((a, b) => a + b) / 40;
ok(mean(1200, 30) > mean(200, 30) * 1.4, 'jauh lebih lama daripada dekat');
ok(mean(600, 12) > mean(600, 120) * 1.3, 'sasaran kecil lebih hati-hati');
ok(mean(1800, 10) < 1500, 'tidak pernah terlalu lama');
ok(route([5, 5], [6, 6]).ms === 0, 'sudah di tempatnya: tidak bergerak');

// Tentakel yang membawa kursor.
const veno = {spine: Array.from({length: 5}, () => ({x: 0, y: 0})), cast: []}, run = (r, s) => { for (let t = 0; t < s; t += .016) r.step(.016, veno); };
let hand = [300, 100], got = 0;
const r = new Reach(seeded(3)), tip = () => { const p = r.arms.find(q => q.tag === 'carry').p.at(-1); return near([p.x, p.y], hand); };
r.carry(() => hand, () => got++); run(r, 1);
ok(got === 1 && tip() < 1, 'tentakel memegang kursor dulu');
hand = [500, 260]; run(r, .05); ok(tip() < 1, 'ujungnya ikut kursor');
run(r, 20); ok(r.carrying, 'tetap memegang selama belum dilepas');
r.drop(); run(r, 1); r.carry(() => hand, () => got++);
ok(got === 2 && r.arms.filter(q => q.tag === 'carry').length === 1, 'klik berikutnya memakai genggaman yang sama');
run(r, 8); ok(r.carrying, 'genggaman ulang tidak terlepas sendiri');
r.drop(); run(r, 1); hand = [540, 300]; run(r, 1.5); ok(!r.arms.length, 'pengguna menggerakkan tetikus: langsung dilepas');
r.carry(() => hand, null); run(r, 1); r.drop(); run(r, 8); ok(!r.arms.length, 'lama tidak dipakai: dilepas');

// Tentakel pengetik: terpisah dari yang memegang mouse, satu ketukan per huruf.
{
    const q = new Reach(seeded(5)), line = {x: 100, y: 200, w: 60, h: 20}, arm = tag => q.arms.find(a => a.tag === tag), hits = () => arm('under').tips.filter(a => a < .2).length;
    q.tease = 99; q.carry(() => [400, 50]); run(q, 1); q.typed({...line}); run(q, 1);
    ok(arm('carry') && arm('under') && arm('carry').root !== arm('under').root, 'mouse dan mengetik memakai dua tentakel');
    ok(hits() === 0, 'jarinya diam saat tidak ada ketikan');
    const used = new Set();
    for (let i = 1; i <= 5; i++) { q.typed({...line, w: 60 + 9 * i}); ok(hits() === 1, `satu jari per huruf ${i}`); used.add(arm('under').tips.indexOf(0)); run(q, .25); }
    ok(used.size === 5, 'jarinya bergantian');
    q.typed({...line, w: 120}); q.tap(); q.tap(); ok(arm('under').waves.length <= 5 && hits() === 1, 'ketikan yang terlalu rapat tidak menumpuk');
    run(q, 1); ok(Math.abs(arm('under').bob) < .5 && !arm('under').waves.length, 'kembali tenang'); ok(near([arm('carry').p.at(-1).x, arm('carry').p.at(-1).y], [400, 50]) < 1, 'ketikan tidak menggoyang tentakel mouse');
    ok(press(0) === 0 && press(.055) === 1 && press(1) === 0, 'jari turun lalu naik');

    // Pengguna yang mengetik: Veno datang, ikut mengetuk, dan usil, tetapi tidak satu piksel pun menimpa tulisannya.
    const tricks = new Set(); let inked = 0, frames = 0, stuck = 0, runs = 0, away = 0, arms = 0, pairs = 0, cross = 0, over = 0, met = 0, slowest = 0;
    for (let k = 1; k <= 16; k++) {
        const rand = seeded(k * 977), text = {x: 300 + 500 * rand(), y: k % 4 === 0 ? 700 : 120 + 560 * rand(), w: 30, h: 18}, bounds = {x: 0, y: 32, width: 1366, height: 736};
        const v = new Symbiote(k % 2 ? text.x + 40 : 1366 * rand(), k % 2 ? clamp(text.y + 10, 80, 720) : 80 + 640 * rand(), rand), e = new Reach(rand), m = new Mass(v, rand); v.left = 60; v.next = 1; v.curious = true;
        let first = Infinity;
        for (let i = 0; i < 330; i++) {
            if (i % 5 === 0) { text.w = Math.min(330, text.w + 5); v.type(text.x + text.w, text.y, text.x); e.typed({...text}, v.spine[3]); if (e.trick) tricks.add(e.trick); }
            v.step(.04, {pointer: [-999, -999], rects: [{id: 1, x: 250, y: 90, width: 800, height: 640}], bounds}); e.step(.04, v); m.step(.04, e.drawn);
            if (first === Infinity && e.arms.some(q => q.tag === 'under' && q.phase === 'hold')) first = i * .04;
            for (const q of e.arms) if (q.phase === 'hold' && q.p) { const c = v.spine[2], end = q.p.at(-1), x = end.x - c.x, y = end.y - c.y; arms++; { let l = 0, on = 0; for (let j = 1; j < q.p.length; j++) { const o = q.p[j], w = Math.hypot(o.x - q.p[j - 1].x, o.y - q.p[j - 1].y); l += w; if (l > 30 && v.spine.some(p => Math.hypot(p.x - o.x, p.y - o.y) < 18)) on += w; } if (on > 12) over++; } if ((q.p[0].x - c.x) * x + (q.p[0].y - c.y) * y < -8 * Math.hypot(x, y)) away++; }
            { const a = e.arms.filter(q => q.p && q.phase === 'hold').map(q => [[q.p[0].x, q.p[0].y], [q.p.at(-1).x, q.p.at(-1).y]]); if (a.length > 1) { pairs++; if (crossed(...a[0], ...a[1]) && Math.hypot(a[0][1][0] - a[1][1][0], a[0][1][1] - a[1][1][1]) > 45) cross++; } }
            if (i > 150) { runs++; if (v.spine.some(p => p.x > text.x - 20 && p.x < text.x + text.w + 20 && Math.abs(p.y - text.y - 9) < 45)) stuck++; }
            if (i > 150 && i % 9 === 0) { // tulisannya sendiri, dari huruf pertama sampai kursornya
                const o = draw(m, e, bounds); let ink = 0; frames++;
                for (let y = Math.max(0, Math.ceil(text.y - o.y)); y < Math.min(o.height, text.y + text.h - o.y); y++) for (let x = Math.max(0, Math.ceil(text.x - o.x)); x < Math.min(o.width, text.x + text.w - o.x); x++) if (o.px[(y * o.width + x) * 4 + 3] > 40) ink++;
                if (ink) { inked++; if (ARGV[0]) print(k, i, ink, e.arms.map(q => `${q.tag} ${q.phase} ${q.side}`).join(', '), v.spine[2].x - text.x | 0, v.spine[2].y - text.y | 0, text.w); }
            }
        }
        if (first < Infinity) met++; slowest = Math.max(slowest, first);
    }
    ok(met === 16, `ia selalu ikut mengetik (${met} dari 16, paling lambat ${slowest.toFixed(1)} dtk)`); ok(tricks.size === 4, `semua keusilannya muncul (${[...tricks]})`);
    ok(away < .03 * arms, `tentakelnya tidak melintang di atas badannya (${away} dari ${arms})`); ok(cross < .15 * pairs, `kedua tentakelnya tidak bersilang (${cross} dari ${pairs})`); ok(over < .05 * arms, `tentakelnya tidak menimpa badannya (${over} dari ${arms})`); if (ARGV[0]) print('menimpa', over, 'melintang', away, arms, 'bersilang', cross, pairs);
    ok(!inked, `tulisannya tidak pernah tertutup (${inked} dari ${frames} gambar)`); ok(stuck < .01 * runs, `badannya tidak menutupi tulisan yang sedang diketik (${stuck} dari ${runs})`);
    print(`mengetik: tentakelnya ikut paling lambat ${slowest.toFixed(1)} dtk, ${frames} gambar diperiksa`);

    // Penutup teks: merambat bertahap, bertahan beberapa detik walau terus diketik, lalu surut.
    const c = new Reach(seeded(8)); c.tease = 99; c.typed({...line, w: 300}); run(c, 1); c.cover(); const lid = () => c.arms.find(a => a.tag === 'cover');
    let shown = 0, first = 0, top = 0, w = 300, drop = 0, last = 0;
    for (let i = 0; i < 700 && lid(); i++) { if (i % 12 === 0) { c.tease = 99; c.typed({...line, w: w += 2}); } run(c, .015); const o = lid()?.open ?? 0; if (o > 0) shown += .016; if (o > 0 && o < 1 && !top) first += .016; if (o === 1) top = 1; drop = Math.max(drop, last - o); last = o; }
    ok(top && shown > 3 && shown < 9, `bertahan cukup lama (${shown.toFixed(1)} dtk)`); ok(first > .8, `merambat, tidak muncul seketika (${first.toFixed(1)} dtk)`); ok(drop < .1, 'surut bertahap'); ok(!lid(), 'akhirnya pergi');

    // Kerumunannya terpusat pada tulisannya: menempel di tengah, lalu sama jauh ke kiri dan ke kanan, di atas dan di bawah.
    for (let k = 1; k <= 8; k++) {
        const e = new Reach(seeded(k * 53)), side = k % 2 ? 1 : -1, wide = 120 + 40 * k; let q; e.tease = 99; e.typed({...line, w: wide}); run(e, 1); e.cover(side);
        for (let i = 0; i < 400 && !((q = e.arms.find(a => a.tag === 'cover'))?.open === 1 && q.hold < 1.6); i++) run(e, .015);
        const mid = line.x + wide / 2, y = line.y + line.h / 2, all = q.web.flatMap(s => Array.from({length: Math.floor(s.len / 6)}, (_, i) => vineAt(q, s, i * 6, 0))), xs = all.map(p => p[0]), far = all.filter(p => (p[1] - y) * side < 0).length / all.length;
        const off = xs.reduce((a, x) => a + x, 0) / xs.length - mid;
        ok(Math.abs(q.aim[0] - mid) < 2, `menempel di tengah tulisan ${k} (${(q.aim[0] - mid).toFixed(0)} px)`); ok(Math.abs(off) < .12 * wide, `kerumunannya terpusat ${k} (${off.toFixed(0)} dari ${wide} px)`);
        ok(Math.min(...xs) < line.x && Math.max(...xs) > line.x + wide, `sampai ke kedua ujungnya ${k}`); ok(far > .2 && far < .55, `kedua sisi barisnya terisi ${k} (${(100 * far).toFixed(0)}% di seberang)`);
    }

    // Yang sudah menempel tidak bergeser saat tulisannya bertambah; sulurnyalah yang memanjang mengejar ujungnya.
    for (let k = 1; k <= 12; k++) {
        const e = new Reach(seeded(k * 31)); let w = 180, slid = 0, fell = 0, reached = 0, loose = 0, jump = 0; e.tease = 99; e.typed({...line, w}); run(e, 1); e.cover();
        const lid = () => e.arms.find(a => a.tag === 'cover'), old = new Map(); let foot = null;
        for (let i = 0; i < 700 && lid(); i++) {
            if (i % 8 === 0) { e.tease = 99; e.typed({...line, w: w += 4}); }
            run(e, .015); const q = lid(); if (!q || q.phase !== 'hold') continue;
            foot ??= [...q.aim]; slid = Math.max(slid, near(foot, q.aim));
            for (const s of q.web) {
                if (s.len > 30) { const at = vineAt(q, s, 25, 0), was = old.get(s); if (was) slid = Math.max(slid, near(was, at)); else if (at[0] < line.x + w) old.set(s, at); } // yang masih melingkari ujung tulisan ikut maju bersamanya
                if (s.base && s.len > 4 && s.base.len < s.off - 1) loose++;
                jump = Math.max(jump, Math.abs(s.len - (s.last ?? s.len))); s.last = s.len;
            }
            if (q.hold > 0 && q.open === 1) { reached = Math.max(...q.web.map(s => vineAt(q, s, s.len, 0)[0])); fell = Math.max(fell, line.x + w - reached); }
        }
        ok(slid < .01, `titik yang menempel tetap di tempatnya ${k} (${slid.toFixed(2)} px)`); ok(fell < 60, `sulurnya mengejar ujung tulisan ${k} (tertinggal ${fell.toFixed(0)} px)`);
        ok(!loose, `tidak ada sulur yang melayang lepas ${k} (${loose})`); ok(jump < 40, `panjangnya tidak melompat ${k} (${jump.toFixed(0)} px)`);
    }
}
// Gelembung ucapan tidak pernah menutupi badan atau benda yang sedang diperagakan, dan selalu di dalam layar
const box = {x: 0, y: 30, width: 1000, height: 700};
for (const x of [5, 200, 500, 995]) for (const y of [40, 100, 160, 400, 650, 725]) for (const prop of [-1, 0, 1]) {
    const w = 150, h = 45, [l, t] = signAt([x, y], w, h, box, prop), name = `gelembung ${x},${y},${prop}: ${l},${t}`;
    ok(l >= 0 && l + w <= 1000 && t >= 30 && t + h <= 730, `${name} di dalam layar`);
    if (prop) ok(prop < 0 ? t >= y - 54 : t + h <= y + 54, `${name} tidak menutupi bendanya`);
    ok(l > x + 40 || l + w < x - 40 || t > y + 40 || t + h < y - 40, `${name} tidak menutupi badannya`);
}
print(bad ? `${bad} dari ${n} gagal` : `path: ${n} lulus`);
System.exit(bad ? 1 : 0);
