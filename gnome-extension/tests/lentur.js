// Jalankan: gjs -m gnome-extension/tests/lentur.js
// Kehalusan geraknya: badan dan ekor melengkung mulus, tentakel selalu masuk dulu sebelum hilang, tidak ada untaian panjang
// saat meluncur turun, lemparan direm bertahap, dan sarang yang robek berayun lalu pulih.
import System from 'system';
import {Symbiote} from '../preview/symbiote.js';
import {Mass} from '../preview/mass.js';
import {Reach} from '../preview/reach.js';
import {Nest, NEST} from '../preview/nest.js';

let bad = 0, n = 0;
const ok = (c, name) => { n++; if (!c) bad++; print(`${c ? 'lulus' : 'GAGAL'} ${name}`); };
const seeded = s => () => (s = s * 48271 % 2147483647) / 2147483647, turn = a => Math.atan2(Math.sin(a), Math.cos(a));
const DT = .04, bounds = {x: 0, y: 32, width: 1366, height: 736}, world = {pointer: [20, 60], rects: [], bounds};
const born = (x, y, k) => { const rand = seeded(k * 7919), v = new Symbiote(x, y, rand), m = new Mass(v, rand), r = new Reach(rand); return {rand, v, m, r, go: () => { v.next = 9; v.left = 60; v.step(DT, world); r.step(DT, v); m.step(DT, r.drawn); }}; };
const share = (a, u) => a.sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))];

{ // berbelok dan bergulung: garis tengah badannya tidak bersudut, dan ekornya melengkung
    const kink = [], tail = [];
    for (let k = 1; k <= 6; k++) {
        const {rand, v, m, go} = born(683, 400, k); v.gait.swift = false;
        for (let i = 0; i < 260; i++) {
            if (i % 60 === 0) v.feed(150 + 1060 * rand(), 120 + 560 * rand());
            go(); if (i < 40 || v.curl > .1) continue;
            const at = s => { const [a, b] = [m.at(s, 0), m.at(s + .125, 0)]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
            let most = 0; for (let s = .25; s < 6.5; s += .125) most = Math.max(most, Math.abs(turn(at(s + .125) - at(s)))); kink.push(most); tail.push(Math.abs(turn(at(6.8) - at(4.6))));
        }
    }
    const a = share(kink, .99), b = share(tail, .5);
    ok(a < .32, `badan yang berbelok tidak bersudut (${a.toFixed(2)} rad tiap seperdelapan ruas)`); ok(b > .12, `ekornya lentur (melengkung ${b.toFixed(2)} rad)`);
}
{ // tentakel yang dilepas masuk ke badan sebelum hilang
    let gone = 0, long = 0;
    for (let k = 1; k <= 6; k++) {
        const {rand, v, r, go} = born(300 + 70 * k, 300, k); let old = new Map();
        for (let i = 0; i < 500; i++) {
            if (i % 100 === 20) for (let j = 0; j < 2; j++) r.strike(80 + 1200 * rand(), 700 * rand());
            if (i % 100 === 50) v.feed(1300 * rand(), 700 * rand());
            if (i % 100 === 80) { v.lash(); r.thrash(v, 3, 230); }
            go(); for (const [q, l] of old) if (!r.arms.includes(q)) { gone++; long = Math.max(long, l); }
            old = new Map(r.arms.map(q => [q, q.long ?? 0]));
        }
    }
    ok(gone > 60 && long < 30, `tentakel masuk dulu baru hilang (sisa paling panjang ${long.toFixed(0)} px dari ${gone})`);
}
{ // turun cepat: tidak ada untaian yang terseret panjang
    const drawn = [];
    for (let k = 1; k <= 12; k++) {
        const {v, m, go} = born(300 + 60 * k, 110, k); for (let i = 0; i < 20; i++) go(); v.feed(320 + 60 * k, 690);
        for (let i = 0; i < 90; i++) { go(); const c = v.spine[2]; if (c.vy > 330) for (const q of m.clumps) if (!q.tow && q.grow > .2) { const [x, y] = m.at(q.s, q.w); drawn.push(Math.hypot(q.x - x, q.y - y)); } }
    }
    const top = share(drawn, .99); ok(drawn.length > 300 && top < 90, `meluncur turun tanpa untaian panjang (${top.toFixed(0)} px)`);
}
{ // dilempar: dua tentakel menangkap di depan, dan lajunya turun bertahap
    let caught = 0, jerk = 0, finite = true;
    for (let k = 1; k <= 8; k++) {
        const {v, r, go} = born(350, 350, k); for (let i = 0; i < 50; i++) go(); v.grabAt(v.x, v.y);
        for (let i = 0; i < 10; i++) { v.grab.x = Math.min(900, v.grab.x + 45); v.grab.y -= 6; go(); } v.release(); let hit = false, was = null;
        for (let i = 0; i < 60; i++) { go(); hit ||= r.arms.some(q => q.tag === 'tangkap' && q.phase === 'hold'); const c = v.spine[2], s = Math.hypot(c.vx, c.vy); if (was !== null && v.fling && c.x < 1300) jerk = Math.max(jerk, was - s); was = s; finite &&= v.spine.every(p => Number.isFinite(p.x + p.y)); }
        if (hit) caught++;
    }
    ok(caught >= 7 && finite, `dilempar ia menangkap dirinya (${caught} dari 8)`); ok(jerk < 220, `remnya bertahap (paling tajam ${jerk.toFixed(0)} px/dtk tiap bingkai)`);
}
{ // sarang: robek, berayun, ditambal, tenang lagi; dan runtuhannya habis sebelum tepi gambarnya
    const b = {x: 0, y: 0, width: 1366, height: 768}, make = () => { const q = new Nest(1, seeded(5)); for (let i = 0; i <= 100; i++) { q.grow = i / 100; q.step(DT); } q.grow = 1; for (let i = 0; i < 60; i++) q.step(DT); return q; };
    const a = make(); for (let i = 0; i < 9; i++) a.cut(1366 - 150 + i * 9, -5 + i * 12, 1366 - 141 + i * 9, 7 + i * 12, b);
    let jump = 0, i = 0, old = null; ok(a.torn > 0, 'sarangnya robek');
    for (; i < 400 && (a.torn > 0 || a.stirring); i++) { if (i > 30) a.mend(DT); a.step(DT); const now = a.knots?.map(k => k.free ? null : [k.x, k.y]); if (old && now) now.forEach((q, j) => { if (q && old[j]) jump = Math.max(jump, Math.hypot(q[0] - old[j][0], q[1] - old[j][1])); }); old = now; }
    ok(a.torn === 0 && !a.stirring && !a.broken, `ditambal sampai tenang lagi (${(i * DT).toFixed(1)} dtk)`); ok(jump < 30, `uratnya berayun, tidak melompat (${jump.toFixed(0)} px)`);
    const c = make(); c.collapse(); let t = 0, out = 0; for (; t < 5 && c.step(DT); t += DT) for (const q of c.cords) for (const run of c.shape(q) ?? []) for (const [, y, w] of run) if (y > NEST - 2 && w > .6) out++;
    ok(t < 3 && !out, `runtuh dan mencair sampai habis (${t.toFixed(1)} dtk, ${out} terpotong di tepi)`);
}
print(bad ? `lentur: ${bad} dari ${n} gagal` : `lentur: ${n} lulus`);
System.exit(bad ? 1 : 0);
