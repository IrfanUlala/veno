// Jalankan: gjs -m gnome-extension/tests/pull.js
// Yang memajukan badan hanya tentakel di depan, yang lain menempel dan digilas; dan saat dipegang ia meronta tanpa mengada-adakan gaya.
import System from 'system';
import {Symbiote} from '../preview/symbiote.js';
import {Mass} from '../preview/mass.js';
import {Reach} from '../preview/reach.js';

let bad = 0, n = 0;
const ok = (c, name) => { n++; if (!c) { bad++; print(`GAGAL ${name}`); } };
const seeded = s => () => (s = s * 48271 % 2147483647) / 2147483647;
const DT = .04, bounds = {x: 0, y: 32, width: 1366, height: 736}, turn = a => Math.atan2(Math.sin(a), Math.cos(a));

// Berjalan ke banyak arah.
let drag = 0, rolled = 0, stuck = 0, long = [], grips = 0, side = 0, slid = 0, moving = 0, held = 0, idle = 0, far = 0;
for (let k = 1; k <= 12; k++) {
    const rand = seeded(k * 7919), v = new Symbiote(683, 400, rand), m = new Mass(v, rand), r = new Reach(rand), was = v.tows.map(() => null), spot = m.clumps.map(() => null);
    for (let i = 0; i < 500; i++) {
        if (i % 120 === 0) v.feed(80 + 1200 * rand(), 90 + 620 * rand());
        v.left = 60; v.next = 9; v.step(DT, {pointer: [20, 60], rects: [], bounds}); r.step(DT, v); m.step(DT, r.drawn);
        const h = v.spine[0], free = v.gait.phase === 'jalan' && v.grips >= 2;
        v.tows.forEach((t, j) => {
            if (!t.grip) { was[j] = null; return; }
            if (was[j]) slid = Math.max(slid, Math.hypot(t.x - was[j][0], t.y - was[j][1])); else { grips++; far = Math.max(far, Math.hypot(t.x - h.x, t.y - h.y)); if (Math.abs(turn(Math.atan2(t.y - h.y, t.x - h.x) - v.heading)) > 1.4) side++; }
            was[j] = [t.x, t.y];
        });
        if (free && v.pace > 20) { moving++; if (v.tug > .05) held++; else idle += v.pace; }
        const c = v.spine[2], speed = Math.hypot(c.vx, c.vy);
        // Rumpun lain menempel dan digilas badan yang berguling; terlalu panjang atau teregang, ia tampak seperti dayung.
m.clumps.forEach((q, j) => {
            const w = spot[j], go = speed > 25 && free && !q.tow && q.state === 'tempel'; spot[j] = go ? [q.x, q.y, q.s] : null;
            if (go && w) { const [x, y] = m.at(q.s, q.w); drag = Math.max(drag, Math.hypot(q.x - w[0], q.y - w[1])); rolled += q.s - w[2]; long.push(Math.hypot(q.x - x, q.y - y)); } else if (go) stuck++;
        });
    }
}
ok(grips > 200, `tentakel depan bergantian menempel (${grips} kali)`);
ok(side / grips < .03, `selalu menempel di depan kepala (${side} dari ${grips} di samping)`);
ok(slid < .01, `ujung yang menempel tidak bergeser (${slid.toFixed(2)} px)`);
ok(far < 160, `jangkauannya masuk akal (${far.toFixed(0)} px)`);
ok(held / moving > .7, `sebagian besar jalan karena ditarik (${(100 * held / moving).toFixed(0)}%)`);
long.sort((a, b) => a - b); const top = long[Math.floor(long.length * .95)];
ok(drag < .01, `ujung samping menempel, tidak mengambang (${drag.toFixed(2)} px)`);
ok(rolled / stuck > 1.1, `badannya menggulung melewati ujung yang menempel (${(rolled / stuck).toFixed(2)} ruas)`);
ok(top < 75, `yang samping tetap pendek, bukan dayung (${top.toFixed(0)} px)`);

// Dipegang diam lalu diayun.
for (let k = 1; k <= 8; k++) {
    const rand = seeded(k * 104729), v = new Symbiote(683, 400, rand), r = new Reach(rand), w = {pointer: [683, 400], rects: [], bounds};
    const go = (s, f = () => {}) => { for (let t = 0; t < s; t += DT) { f(t); v.left = 60; v.next = 9; v.step(DT, w); r.step(DT, v); } };
    go(2); v.grabAt(v.x, v.y); const at = [v.x, v.y - 60]; v.grab.x = at[0]; v.grab.y = at[1];
    let top = 0, rest = 1, lash = 0, off = 0, early = 0, late = 0;
    go(3, () => { early = Math.max(early, v.fight); });
    go(20, t => { top = Math.max(top, v.fight); if (t > 1) rest = Math.min(rest, v.fight); lash = Math.max(lash, r.arms.filter(q => q.tag === 'ronta').length); const p = v.spine[v.grab.node]; off = Math.max(off, Math.hypot(p.x - at[0], p.y - at[1])); });
    go(3, () => { late = Math.max(late, v.fight); });
    ok(early > .8 && rest < .5, `meronta dalam sentakan, tidak terus-menerus ${k} (${early.toFixed(2)}, ${rest.toFixed(2)})`);
    ok(late < early, `makin lama makin lelah ${k}`); ok(lash > 0 && lash <= 4, `menyambar permukaan ${k} (${lash})`);
    ok(off < 60, `tetap di tangan ${k} (${off.toFixed(0)} px)`);
    let swung = 0; go(1.6, t => { v.grab.x = at[0] + 260 * Math.sin(t * 7); if (t > .6) swung = Math.max(swung, v.fight); });
    ok(swung > .7, `melawan saat akan dilempar ${k} (${swung.toFixed(2)})`);
    v.release(); go(2.5); ok(v.fight < .05 && !v.clings.length && !r.arms.some(q => q.tag === 'ronta' && q.phase !== 'back'), `reda setelah dilepas ${k}`);
    ok(v.spine.every(p => Number.isFinite(p.x + p.y + p.vx + p.vy)), `angkanya wajar ${k}`);
}
print(bad ? `${bad} dari ${n} gagal` : `Tarikan dan rontaan: ${n} lulus`);
System.exit(bad ? 1 : 0);
