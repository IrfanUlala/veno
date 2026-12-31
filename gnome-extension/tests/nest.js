// Jalankan: gjs -m gnome-extension/tests/nest.js
import System from 'system';
import {Symbiote} from '../preview/symbiote.js';
import {Reach} from '../preview/reach.js';
import {drawNest} from '../preview/mass-draw.js';

let bad = 0, n = 0;
const ok = (c, name) => { n++; if (!c) { bad++; print(`GAGAL ${name}`); } };
const seeded = s => () => (s = s * 16807 % 2147483647) / 2147483647;

// Sarang: dianyam dan ditelan oleh tentakelnya sendiri, tanpa lompatan dan tanpa potongan yang melayang.
{
    for (let corner = 0; corner < 4; corner++) {
        const rand = seeded(700 + corner), v = new Symbiote(500, 350, rand), r = new Reach(rand), world = {pointer: [-999, -999], rects: [], bounds: {x: 0, y: 0, width: 1000, height: 700}};
        v.corner = corner; v.goHome();
        const step = () => { v.step(.04, world); r.step(.04, v); }, hold = {weave: 0, eat: 0}, old = new Map();
        let jump = 0, loose = 0, off = 0, calm = false, same = true, tested = 0;
        for (let i = 0; i < 2500 && !(v.mode === 'roam' && hold.eat); i++) {
            step();
            const n = v.nest; if (!n) continue;
            if (v.mode in hold && r.arms.some(q => q.tag === 'anyam' && q.phase === 'hold')) hold[v.mode]++;
            for (const c of n.cords) {
                const runs = n.shape(c);
                if (c.kind === 'main' && runs?.length) {
                    const mid = runs[0][n.eaten > c.eat ? 0 : 7], was = old.get(c);
                    if (was && n.grow > c.at + c.span * .5) jump = Math.max(jump, Math.hypot(mid[0] - was[0], mid[1] - was[1]));
                    old.set(c, mid);
                }
                if (c.kind === 'root' && runs?.length && c.from > 0 && !n.cords.some(o => o !== c && o.kind === 'root' && n.shape(o)?.some(q => q.some(p => Math.hypot(p[0] - c.pts[0][0], p[1] - c.pts[0][1]) < 9.5)))) loose++;
            }
            if (v.mode === 'weave' || v.mode === 'eat') { const q = n.place(world.bounds), c = v.spine[2]; if ((c.x - q.x) * q.sx < 30 || (c.y - q.y) * q.sy < 30) off++; }
            if (v.mode === 'nest') {
                calm ||= !n.stirring;
                if (calm && same === true) { for (const front of [false, true]) { const a = drawNest(n, front).px.slice(), b = drawNest(Object.create(n), front).px; same = same && a.every((x, k) => x === b[k]); } same = same ? 'sama' : false; }
                tested = Math.max(tested, ...n.cords.map(c => c.pull)); if (calm && same && (corner % 2 ? tested > .5 : n.proof > 1 && !n.testing && !n.stirring)) v.eat(); // separuhnya disela di tengah pengujian uratnya
            }
        }
        ok(hold.weave > 40 && hold.eat > 15, `tentakelnya yang menganyam dan menelan (${hold.weave}, ${hold.eat})`);
        ok(jump < 26, `uratnya tidak melompat (${jump.toFixed(1)})`); ok(!loose, `tidak ada akar yang melayang (${loose})`); ok(!off, `badannya tidak terjepit di pojok (${off})`);
        ok(tested > .9 || corner % 2 && tested > .5, `uratnya diuji sesudah jadi (${tested.toFixed(2)})`); ok(calm, 'sarangnya tenang lagi, jadi gambarnya bisa dihemat'); ok(same === 'sama', 'gambar tersimpan sama dengan gambar penuh'); ok(v.mode === 'roam' && !v.nest, 'sarangnya habis tertelan');
    }
}

print(bad ? `nest: ${bad} dari ${n} gagal` : `nest: ${n} lulus`);
System.exit(bad ? 1 : 0);
