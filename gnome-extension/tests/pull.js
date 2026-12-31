// Jalankan: gjs -m gnome-extension/tests/pull.js
// Yang memajukan badan hanya tentakel di depan, yang lain menempel dan digilas; dan saat dipegang ia meronta tanpa mengada-adakan gaya.
import System from 'system';
import {Symbiote, slits} from '../preview/symbiote.js';
import {Mass, TRAIL} from '../preview/mass.js';
import {Reach, NODES} from '../preview/reach.js';
import {fine} from '../preview/mass-draw.js';

let bad = 0, n = 0;
const notes = [], ok = (c, name) => { n++; notes.push(name); if (!c) { bad++; print(`GAGAL ${name}`); } };
const seeded = s => () => (s = s * 48271 % 2147483647) / 2147483647;
const DT = .04, bounds = {x: 0, y: 32, width: 1366, height: 736}, turn = a => Math.atan2(Math.sin(a), Math.cos(a));

// Berjalan ke banyak arah, tanpa melesat; gerak cepatnya diperiksa tersendiri di bawah.
let drag = 0, fixed = 0, rolled = 0, stuck = 0, all = 0, across = 0, reach = [], grips = 0, side = 0, slid = 0, moving = 0, held = 0, idle = 0, far = 0;
for (let k = 1; k <= 30; k++) {
    const rand = seeded(k * 7919), v = new Symbiote(683, 400, rand), m = new Mass(v, rand), r = new Reach(rand), was = v.tows.map(() => null), spot = m.clumps.map(() => null); v.gait.swift = false;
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
            const w = spot[j], go = speed > 25 && free && !q.tow && q.state === 'tempel', ahead = q.s < 2.2; // sesudah itu ia membentang ke belakang sampai sejajar
            spot[j] = go ? [q.x, q.y, q.s] : null;
            if (go && w) { const [x, y] = m.at(q.s, q.w); fixed++; if (Math.hypot(q.x - w[0], q.y - w[1]) > .01) drag++; rolled += q.s - w[2]; const [nx, ny] = m.norm[Math.round(q.s)]; reach.push(Math.hypot(q.x - x, q.y - y)); if (!q.probe) { const d = Math.hypot(q.x - x, q.y - y); all++; if (d > 60 && Math.abs((q.x - x) * nx + (q.y - y) * ny) > .75 * d) across++; } } else if (go) stuck++;
        });
    }
}
ok(grips > 200, `tentakel depan bergantian menempel (${grips} kali)`);
ok(side / grips < .03, `selalu menempel di depan kepala (${side} dari ${grips} di samping)`);
ok(slid < .01, `ujung yang menempel tidak bergeser (${slid.toFixed(2)} px)`);
ok(far < 160, `jangkauannya masuk akal (${far.toFixed(0)} px)`);
ok(held / moving > .7, `sebagian besar jalan karena ditarik (${(100 * held / moving).toFixed(0)}%)`);

ok(drag < .002 * fixed, `titik tempelnya diam sampai seratnya lepas (bergeser ${drag} dari ${fixed} bingkai)`);
ok(rolled / stuck > 1.1, `badannya menggulung melewati ujung yang menempel (${(rolled / stuck).toFixed(2)} ruas)`);
ok(across / all < .1, `yang panjang searah badannya, bukan melintang seperti dayung atau kaki (${(100 * across / all).toFixed(1)}%)`);
reach.sort((a, b) => a - b); const most = reach[Math.floor(reach.length * .95)];
ok(most < TRAIL && reach.at(-1) < 1.45 * TRAIL, `yang tertinggal di belakang melar sewajarnya (${most.toFixed(0)} px, terjauh ${reach.at(-1).toFixed(0)})`);

// Satu ketukan: tentakel depan menempel saat badan paling panjang, ditarik saat ia mengerut, dan akar melangkah saat gelombangnya lewat.
{
    const foot = [], land = [], gaps = [], TAU = Math.PI * 2, mean = a => a.reduce((s, x) => s + x, 0) / a.length, same = a => Math.hypot(mean(a.map(Math.cos)), mean(a.map(Math.sin)));
    for (let k = 1; k <= 12; k++) {
        const v = new Symbiote(683, 400, seeded(k * 6007)); let feet = v.arms.map(a => a.grip), tows = v.tows.map(t => t.grip), last = -99;
        for (let i = 0; i < 700; i++) {
            v.left = 60; v.next = 9; v.step(DT, {pointer: [20, 60], rects: [], bounds}); v.cast.length = 0;
            const on = v.pace > 25 && v.gait.phase === 'jalan' && v.grips >= 2;
            v.arms.forEach((a, j) => { if (feet[j] && !a.grip && on) foot.push(v.phase - a.node * .95); feet[j] = a.grip; });
            v.tows.forEach((t, j) => { if (!tows[j] && t.grip && on) { land.push(v.phase); if (i - last < 60) gaps.push((i - last) * DT); last = i; } tows[j] = t.grip; });
        }
    }
    const at = (Math.atan2(mean(land.map(Math.sin)), mean(land.map(Math.cos))) + TAU) % TAU, m = mean(gaps), loose = Math.sqrt(mean(gaps.map(g => (g - m) ** 2))) / m;
    ok(same(land) > .75 && Math.abs(at - 2.375) < .6, `penarik menempel saat badan paling panjang (${same(land).toFixed(2)}, fase ${at.toFixed(2)})`);
    ok(same(foot) > .5, `akar melangkah seirama gelombang (${same(foot).toFixed(2)})`);
    ok(loose > .08 && loose < .4, `iramanya hidup, tidak seperti mesin (${(100 * loose).toFixed(0)}%)`);
}

// Merayap seperti symbiote tanpa inang: beberapa rumpun menjulur bersama sebagai satu lidah, dan badannya menggembung ke arahnya.
{
    const spread = [], uneven = []; let walk = 0, lobed = 0;
    for (let k = 1; k <= 8; k++) {
        const rand = seeded(k * 4409), v = new Symbiote(683, 400, rand), m = new Mass(v, rand), r = new Reach(rand);
        for (let i = 0; i < 800; i++) {
            v.left = 60; v.next = 9; v.step(DT, {pointer: [20, 60], rects: [], bounds}); r.step(DT, v); m.step(DT, r.drawn);
            if (v.gait.phase !== 'jalan' || m.flow < .6 || m.ball > .1) continue;
            walk++; uneven.push(Math.max(...m.bulge[0].map((b, n) => Math.abs(b - m.bulge[1][n]))));
            const held = m.clumps.filter(c => c.lobe && c.state === 'tempel'), leads = held.filter(c => c.lead === c && held.filter(o => o.lobe === c.lobe).length > 2);
            if (leads.length) lobed++;
            for (const c of leads) for (const o of held) if (o !== c && o.lobe === c.lobe) spread.push(Math.hypot(o.x - c.x, o.y - c.y));
        }
    }
    const mid = a => a.sort((x, y) => x - y)[a.length >> 1];
    ok(walk > 500 && lobed > walk * .5, `selalu ada lidah yang memegang (${(100 * lobed / walk).toFixed(0)}% waktu berjalan)`);
    ok(mid(spread) < 45, `jari satu lidah berkumpul di ujungnya (${mid(spread).toFixed(0)} px)`);
    ok(mid(uneven) > .05, `badannya menggembung tidak simetris ke arah lidahnya (${(100 * mid(uneven)).toFixed(0)}%)`);
}

// Menikung: bobotnya bergeser ke sisi dalam, makin cepat makin jauh; tentakel dalam memendek, yang luar menjulur menahan.
{
    const shift = {pelan: [], cepat: [], lurus: []}, inner = [], outer = [], mean = a => a.reduce((s, x) => s + x, 0) / a.length;
    for (let k = 1; k <= 24; k++) {
        const rand = seeded(k * 7919), v = new Symbiote(683, 400, rand), m = new Mass(v, rand), r = new Reach(rand);
        for (let i = 0; i < 800; i++) {
            if (k % 2 && i % 90 === 0) v.feed(80 + 1200 * rand(), 90 + 620 * rand());
            v.left = 60; v.next = 9; v.step(DT, {pointer: [20, 60], rects: [], bounds}); r.step(DT, v); m.step(DT, r.drawn);
            if (v.pace < 25 || v.gait.phase !== 'jalan' || v.grips < 2 || m.ball > .1) continue;
            const p = m.at(2.5, 0), [a, b] = [v.spine[2], v.spine[3]], [nx, ny] = m.norm[2], hard = Math.abs(v.bend), side = Math.sign(v.bend);
            const s = ((p[0] - (a.x + b.x) / 2 - m.off.x) * nx + (p[1] - (a.y + b.y) / 2 - m.off.y) * ny) * side;
            if (hard < .1) shift.lurus.push(Math.abs(s)); else if (hard > .7) shift[v.pace > 100 ? 'cepat' : 'pelan'].push(s);
            const open = a.x > 150 && a.x < 1216 && a.y > 182 && a.y < 618; // di dekat batas layar ujungnya menempel di tepi
            if (hard > .7 && open) for (const c of m.clumps) if (!c.tow && c.state === 'tempel' && Math.abs(c.w) > .3 && c.s < 2.4) { const [x, y] = m.at(c.s, c.w); if ((c.x - x) * m.dx + (c.y - y) * m.dy < 0) continue; (Math.sign(c.w) === side ? inner : outer).push(Math.hypot(c.x - x, c.y - y)); }
        }
    }
    const [slow, fast, line] = [shift.pelan, shift.cepat, shift.lurus].map(mean);
    ok(slow > 1.5 && fast > slow * 1.3 && fast < 16, `condong ke dalam, makin cepat makin jauh (${slow.toFixed(1)} dan ${fast.toFixed(1)} px)`);
    ok(line < slow, `lurus: tegak lagi (${line.toFixed(1)} px)`);
    ok(mean(outer) > mean(inner) * 1.12, `sisi luar menjulur lebih panjang (${mean(outer).toFixed(0)} dan ${mean(inner).toFixed(0)} px)`);
}

// Badannya mengalir, tidak berdenyut: selagi berjalan lurus, laju, panjang, dan tebalnya hampir tetap. Seratnya meraba dulu, dan lendirnya ditarik pulang.
{
    const ripple = {laju: [], panjang: [], tebal: []}; let probes = 0, trail = 0, dry = 0, aside = 0, behind = 0; const held = new Map(); held.at = new Map();
    for (let k = 1; k <= 8; k++) {
        const rand = seeded(k * 3571), v = new Symbiote(200, 400, rand), m = new Mass(v, rand); let to = [1200, 400], run = 0, was = new Set(); const now = {laju: [], panjang: [], tebal: []};
        v._goal = () => to;
        for (let i = 0; i < 700; i++) {
            const h = v.trail?.[0] ?? v.spine[0]; if (Math.abs(h.x - to[0]) < 60) to = [to[0] > 600 ? 160 : 1200, 400];
            v.pause = 0; v.walk = v.next = v.left = 9; v.gait.plan = false; v.mood.feel('netral', 9); v.step(DT, {pointer: [20, 60], rects: [], bounds}); v.cast.length = 0; m.step(DT);
            for (const c of m.clumps) if (c.probe && c.state === 'sembur' && !was.has(c)) { was.add(c); probes++; } else if (!c.probe) was.delete(c);
            { // serat yang lepas selagi berjalan: seberapa menyimpang ia dari arah badannya
                const steady = m.flow > .6 && Math.abs(v.bend) < .5;
                for (const c of m.clumps) { if (held.get(c) === 'tempel' && c.state === 'serap' && steady && !c.probe && c.s > 1.5) { const [x, y] = held.at.get(c), [rx, ry] = m.at(c.s, c.w), ex = x - rx, ey = y - ry, [nx, ny] = m.norm[Math.round(c.s)]; Math.abs(Math.atan2(ex * nx + ey * ny, ey * nx - ex * ny)) < .55 ? behind++ : aside++; } held.set(c, c.state); held.at.set(c, [c.x, c.y]); }
            }
            for (const q of m.slime) trail = Math.max(trail, Math.hypot(q.x - q.ax, q.y - q.ay));
            run = v.gait.phase === 'jalan' && v.gait.boost <= 0 && Math.abs(v.bend) < .3 ? run + 1 : 0;
            if (run < 30) { for (const q in now) now[q].length = 0; continue; }
            let long = 0; for (let j = 1; j < 6; j++) long += Math.hypot(v.spine[j].x - v.spine[j - 1].x, v.spine[j].y - v.spine[j - 1].y);
            now.laju.push(Math.hypot(v.spine[2].vx, v.spine[2].vy)); now.panjang.push(long); now.tebal.push(m.half(2.5));
            if (now.laju.length === 35) for (const q in now) { const a = now[q].splice(0), mid = a.reduce((s, x) => s + x, 0) / a.length; ripple[q].push(1.41 * Math.sqrt(a.reduce((s, x) => s + (x - mid) ** 2, 0) / a.length) / mid); }
        }
        let wait = 0; for (; wait < 6 && m.slime.length; wait += DT) { v.pause = 9; v.walk = 0; v.step(DT, {pointer: [20, 60], rects: [], bounds}); v.cast.length = 0; m.step(DT); }
        dry = Math.max(dry, wait);
    }
    const mid = q => ripple[q].sort((a, b) => a - b)[ripple[q].length >> 1];
    ok(ripple.laju.length > 15 && mid('laju') < .25 && mid('panjang') < .05 && mid('tebal') < .045, `mengalir tanpa denyut: laju ±${(100 * mid('laju')).toFixed(0)}%, panjang ±${(100 * mid('panjang')).toFixed(1)}%, tebal ±${(100 * mid('tebal')).toFixed(1)}% (${ripple.laju.length})`);
    ok(probes > 30, `seratnya meraba sebelum badannya ikut (${probes})`);
    ok(behind > 100 && aside < .1 * behind, `seratnya baru lepas setelah sejajar dengan badannya (${behind}, menyamping ${aside})`);
    ok(trail > 40 && trail < 1.5 * TRAIL && dry < 3, `lendirnya tertinggal lalu ditarik pulang (${trail.toFixed(0)} px, terserap ${dry.toFixed(2)} dtk sesudah berhenti)`);
}
// Celah antarjendela: badannya masuk, memipih, dan keluar di ujung lainnya.
{
    const rects = [{id: 1, x: 300, y: 150, width: 380, height: 450}, {id: 2, x: 722, y: 150, width: 380, height: 450}], gap = slits(rects, bounds)[0]; ok(gap && Math.abs(gap[0][0] - 701) < 1, 'celahnya ditemukan');
    ok(!slits([rects[0], {...rects[1], x: 900}], bounds).length, 'jarak yang lebar bukan celah');
    const rand = seeded(91), v = new Symbiote(701, 90, rand), m = new Mass(v, rand); let thin = 99, wide = 0, fat = 0, through = false; v.slip(gap); const way = v.slit; // sesudah keluar ia boleh saja memilih kembali
    for (let i = 0; i < 700 && v.slit === way; i++) { v.pause = 0; v.walk = v.next = v.left = 9; v.step(DT, {pointer: [20, 60], rects, bounds}); v.cast.length = 0; m.step(DT); const y = v.spine[2].y; if (y > 300 && y < 450) { const [p, q] = [m.at(2.5, 1), m.at(2.5, -1)]; thin = Math.min(thin, Math.hypot(p[0] - q[0], p[1] - q[1]) / 2); fat = Math.max(fat, ...m.clumps.map(c => c.grow > .3 ? Math.abs(c.x - 701) : 0), ...[0, 1, 2, 3, 4, 5].map(s => Math.max(...[-1, 1].map(w => Math.abs(m.at(s, w)[0] - 701))))); through = true; } if (y < 130) wide = Math.max(wide, m.half(2.5)); }
    ok(fat < 24, `badan dan seratnya tetap di dalam celah selebar 42 px (paling jauh ${fat.toFixed(0)} px dari tengahnya)`);
    ok(through && v.slit !== way && thin < wide * .7, `menyelinap di celah (${wide.toFixed(0)} jadi ${thin.toFixed(0)} px)`);
}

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
    ok(off < 75, `tetap di tangan ${k} (${off.toFixed(0)} px)`);
    let swung = 0; go(1.6, t => { v.grab.x = at[0] + 260 * Math.sin(t * 7); if (t > .6) swung = Math.max(swung, v.fight); });
    ok(swung > .7, `melawan saat akan dilempar ${k} (${swung.toFixed(2)})`);
    v.release(); go(2.5); ok(v.fight < .05 && !v.clings.length && !r.arms.some(q => q.tag === 'ronta' && q.phase !== 'back'), `reda setelah dilepas ${k}`);
    ok(v.spine.every(p => Number.isFinite(p.x + p.y + p.vx + p.vy)), `angkanya wajar ${k}`);
}

// Berpindah cepat: tentakel berikutnya sudah menempel sebelum tumpuan lama dilepas, jadi lajunya tidak putus di antaranya.
{
    let joins = 0, slow = Infinity, late = 0, back = 0, drag = 0, feet = 0; const trail = [];
    for (let k = 1; k <= 8; k++) {
        const rand = seeded(k * 4241), b = {x: 0, y: 0, width: 1900, height: 900}, v = new Symbiote(200, 200 + 60 * k, rand), r = new Reach(rand), m = new Mass(v, rand), spot = m.clumps.map(() => null); v.feed(1750, 450); let line = null, next = null;
        for (let i = 0; i < 260 && v.food; i++) {
            v.left = 60; v.next = 9; v.step(DT, {pointer: [20, 60], rects: [], bounds: b}); r.step(DT, v); m.step(DT, r.drawn); const g = v.gait;
            m.clumps.forEach((q, j) => { const on = g.slinging && m.flow > .4 && q.k === 1 && !q.tow, w = spot[j]; spot[j] = on ? [q.x, q.y] : null; if (on) { const [x, y] = m.at(q.s, q.w); trail.push(Math.hypot(q.x - x, q.y - y)); } if (on && w) { feet++; if (Math.hypot(q.x - w[0], q.y - w[1]) > .01) drag++; } });
            if (next && g.line === next && g.phase === 'tarik') { joins++; if (!next.hit) late++; slow = Math.min(slow, v.pace); if (line && r.arms.some(q => q.tag === 'lontar' && q.phase === 'back')) back++; }
            line = g.line; next = g.ahead;
        }
    }
    ok(joins >= 8, `tentakelnya menyambung (${joins} kali)`); ok(slow > 120, `lajunya tidak putus saat berganti tumpuan (paling lambat ${slow.toFixed(0)} px/s)`); ok(!late && back > .8 * joins, `tumpuan lama dilepas sesudah yang baru menempel (${back} dari ${joins})`);
    trail.sort((x, y) => x - y); const long = trail[Math.floor(trail.length * .95)]; ok(drag < .002 * feet, `saat melesat pun titik tempelnya tidak terseret (${drag} dari ${feet})`); ok(long < 90, `yang tertinggal saat melesat tetap pendek (${long?.toFixed(0)} px)`);
}

// Tentakel selalu keluar dari sisi badan yang menghadap sasarannya, tidak melintang di atas badannya sendiri.
for (let k = 1; k <= 6; k++) {
    const rand = seeded(k * 613), b = {x: 0, y: 0, width: 1366, height: 768}, v = new Symbiote(683, 384, rand), r = new Reach(rand); let back = 0, over = 0, all = 0;
    for (let i = 0; i < 30; i++) { v.pause = 1; v.next = 9; v.step(DT, {pointer: [20, 60], rects: [], bounds: b}); r.step(DT, v); }
    for (let n = 0; n < 24; n++) {
        const c = v.spine[2], a = n / 24 * Math.PI * 2, at = [c.x + 170 * Math.cos(a), c.y + 170 * Math.sin(a)]; if (at[0] < 0 || at[0] > 1366 || at[1] < 0 || at[1] > 768) continue; r.arms.length = 0; r.shoot({at: () => at, hold: 9, root: n % 4}); v.pause = 1; v.step(DT, {pointer: [20, 60], rects: [], bounds: b}); r.step(DT, v);
        const s = r.arms.find(o => !o.tag), m = v.spine[2], ux = at[0] - m.x, uy = at[1] - m.y; all++; if ((s.p[0].x - m.x) * ux + (s.p[0].y - m.y) * uy < 0) back++;
        for (let i = 0; i < 40; i++) { v.pause = 1; v.next = 9; v.step(DT, {pointer: [20, 60], rects: [], bounds: b}); r.step(DT, v); }
        const q = r.arms.find(o => !o.tag), end = q.p.at(-1); if (Math.hypot(end.x - at[0], end.y - at[1]) > 12) over++;
    }
    ok(all >= 12, `cukup banyak arah dicoba ${k} (${all})`); ok(!back, `pangkal tentakel menghadap sasarannya ${k} (${back} dari ${all} di sisi yang salah)`); ok(!over, `ujungnya tetap sampai ${k} (${over} dari ${all} meleset)`);
}

// Sesudah keluar, pangkalnya tertanam: tidak menggeser di sepanjang badan walau sasarannya berpindah mengelilinginya.
for (let k = 1; k <= 6; k++) {
    const rand = seeded(k * 389), b = {x: 0, y: 0, width: 1366, height: 768}, v = new Symbiote(683, 384, rand), r = new Reach(rand); let a = k, slip = 0, was = null, still = 0, seat = 0;
    const go = () => { v.pause = 1; v.next = 9; v.step(DT, {pointer: [20, 60], rects: [], bounds: b}); r.step(DT, v); };
    for (let i = 0; i < 30; i++) go();
    r.shoot({at: () => [v.spine[2].x + 170 * Math.cos(a), v.spine[2].y + 170 * Math.sin(a)], hold: 9, root: 1});
    for (let i = 0; i < 90; i++) {
        a += .035; go(); const q = r.arms.find(o => !o.tag); if (!q?.p) continue;
        const near = v.spine.map(p => Math.hypot(p.x - q.p[0].x, p.y - q.p[0].y)); if (!was) { was = near; seat = near.indexOf(Math.min(...near)); } // terhadap daging di sekitarnya: ruas yang jauh boleh menekuk
        slip = Math.max(slip, Math.abs(near[seat] - was[seat])); still++;
    }
    ok(still > 60 && slip < 9, `pangkal tentakel tertanam di badannya ${k} (bergeser ${slip.toFixed(1)} px)`);
}

// Tentakelnya benda bermassa: tidak patah, tidak melar, tidak meloncat, terlambat menyusul, lalu tenang; dan sama di laju gambar berapa pun.
{
    const world = {pointer: [20, 60], rects: [], bounds: {x: 0, y: 0, width: 1366, height: 768}}, ends = [];
    for (let k = 1; k <= 8; k++) for (const dt of k <= 2 ? [.0125, .025, .05] : [.03]) {
        const rand = seeded(k * 271), v = new Symbiote(683, 384, rand), r = new Reach(rand); let kink = 0, stretch = 0, leap = 0, late = 0, miss = 0, body = 0, calm = Infinity, was = null, n = 0;
        for (let i = 0; i < 40; i++) { v.pause = 1; v.next = 9; v.step(.03, world); r.step(.03, v); }
        const c0 = [v.spine[2].x, v.spine[2].y]; let a = k; const at = () => [c0[0] + 180 * Math.cos(a), c0[1] + 180 * Math.sin(a)]; r.shoot({at, hold: 3.6, root: 1}); const q = r.arms[0];
        for (let t = 0; t < 5; t += dt) { // sasarannya bergeser antara detik 1,2 dan 1,8
            a = k + .9 * Math.max(0, Math.min(1, (t - 1.2) / .6)); r.step(dt, v); if (!q.p || q.phase === 'gone') continue;
            const p = q.p, seg = (i, j) => Math.atan2(p[j].y - p[i].y, p[j].x - p[i].x), turn = (x, y) => Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y))), d = Math.hypot(at()[0] - p[0].x, at()[1] - p[0].y);
            if (q.long > 60) for (let i = 2; i < p.length; i++) kink = Math.max(kink, turn(seg(i - 2, i - 1), seg(i - 1, i)));
            if (was && q.phase !== 'back') for (let i = 0; i < p.length; i++) leap = Math.max(leap, Math.hypot(p[i].x - was[i][0], p[i].y - was[i][1]) / dt);
            was = p.map(o => [o.x, o.y]);
            if (q.phase === 'hold') { n++; stretch = Math.max(stretch, q.long / d); if (Math.hypot(p.at(-1).x - at()[0], p.at(-1).y - at()[1]) > 2) miss++; }
            const bow = () => { const m = p[13], x = at()[0] - p[0].x, y = at()[1] - p[0].y; return ((m.x - p[0].x) * -y + (m.y - p[0].y) * x) / d; };
            if (t > 1 && t <= 1.2) body = bow(); if (t > 1.2 && t < 1.9) late = Math.max(late, Math.abs(bow() - body)); if (q.phase === 'hold' && t > 3.2) calm = Math.min(calm, q.chain.speed);
            if (k <= 2 && Math.abs(t - 3) < dt / 2 + 1e-9) ends.push([k, dt, p[13].x, p[13].y]);
        }
        ok(kink < .5, `tidak ada siku yang patah ${k} (${(kink * 57.3).toFixed(0)} derajat)`); ok(stretch < 1.2, `dagingnya tidak melar ${k} (${stretch.toFixed(2)} kali)`); ok(leap < 2600, `tidak meloncat ${k} (${leap.toFixed(0)} px/dtk)`);
        ok(late > 5, `tengahnya terlambat menyusul ${k} (${late.toFixed(0)} px)`); ok(n && !miss, `ujungnya tetap menempel ${k}`); ok(calm < 25, `tenang sesudahnya ${k} (${calm.toFixed(0)} px/dtk)`); ok(!r.arms.length, `kembali masuk seluruhnya ${k}`);
    }
    for (const k of [1, 2]) { const e = ends.filter(o => o[0] === k), off = Math.max(...e.map(o => Math.hypot(o[2] - e[0][2], o[3] - e[0][3]))); ok(e.length === 3 && off < 8, `sama di laju gambar berapa pun ${k} (selisih ${off.toFixed(1)} px)`); }
}

// Diseret ke sana kemari: pegangannya di sisi yang menghadap tumpuannya, tidak terlipat saat mendadak kendur, dan tidak menyeberangi badannya.
{
    let all = 0, wrong = 0, over = 0, fold = 0, grips = 0;
    for (let k = 1; k <= 10; k++) {
        const rand = seeded(k * 7177), v = new Symbiote(683, 384, rand), r = new Reach(rand), w = {pointer: [683, 384], rects: [], bounds: {x: 0, y: 0, width: 1366, height: 768}}, known = new Set();
        for (let i = 0; i < 40; i++) { v.next = 9; v.step(.02, w); r.step(.02, v); }
        v.grabAt(v.x, v.y); const x0 = v.x, y0 = v.y, f = 2 + .25 * k;
        for (let i = 0; i < 400; i++) {
            const t = i * .02; v.grab.x = x0 + 190 * Math.sin(t * f) * Math.min(1, t); v.grab.y = y0 + 110 * Math.sin(t * f * 1.4 + k) * Math.min(1, t); w.pointer = [v.grab.x, v.grab.y]; v.step(.02, w); r.step(.02, v);
            for (const q of r.arms) if (q.tag === 'ronta' && q.phase === 'hold') {
                const c = v.spine[2], p = q.p, e = p.at(-1), x = e.x - c.x, y = e.y - c.y, d = Math.hypot(e.x - p[0].x, e.y - p[0].y); known.add(q); all++;
                if ((p[0].x - c.x) * x + (p[0].y - c.y) * y < -8 * Math.hypot(x, y)) wrong++; if (q.held > .08 && q.long > 1.12 * d + 6) fold++; // sesaat setelah menancap lengkung lemparannya masih diluruskan
                let l = 0, on = 0; for (let j = 1; j < p.length; j++) { const s = Math.hypot(p[j].x - p[j - 1].x, p[j].y - p[j - 1].y); l += s; if (l > 34 && v.spine.some(o => Math.hypot(o.x - p[j].x, o.y - p[j].y) < 16)) on += s; } if (on > 14) over++;
            }
        }
        grips += known.size;
    }
    ok(grips > 60, `tetap berpegangan saat diseret (${grips} kali)`); ok(wrong < .06 * all, `pegangannya di sisi yang benar (${wrong} dari ${all})`); ok(over < .06 * all, `tidak menyeberangi badannya (${over} dari ${all})`); ok(fold < .05 * all, `tidak terlipat saat kendur (${fold} dari ${all})`);
}

// Ditarik cepat ke satu arah badannya tertahan tentakelnya, lalu kalah; tetikus diam pun ia menarik diri. Pegangannya tidak lepas begitu menancap.
{
    let lag = 0, away = 0, n = 0; const held = [];
    for (let k = 1; k <= 10; k++) for (const pull of [true, false]) {
        const rand = seeded(k * 7919), v = new Symbiote(350, 380, rand), r = new Reach(rand), w = {pointer: [-999, -999], rects: [], bounds: {x: 0, y: 0, width: 1366, height: 768}}, go = () => { v.next = 9; v.step(.02, w); r.step(.02, v); };
        for (let i = 0; i < 40; i++) go();
        const x0 = v.spine[2].x, y0 = v.spine[2].y, seen = new Set(); let far = 0, end = 0; v.grabAt(x0, y0);
        for (let i = 0; i < 200; i++) {
            const u = pull ? Math.max(0, Math.min(1, (i * .02 - .5) / .5)) : 0; v.grab.x = x0 + 600 * u * u * (3 - 2 * u); v.grab.y = y0; go(); for (const q of v.clings) seen.add(q);
            const p = v.spine[v.grab.node]; end = Math.hypot(p.x - v.grab.x, p.y - v.grab.y); if (i > 30) far = Math.max(far, end);
        }
        for (const q of seen) if (q.held) held.push(q.held);
        if (pull) lag += far; else away += far; n += .5; ok(end < 90, `akhirnya tetap ikut tetikus ${k} (${end.toFixed(0)} px)`);
    }
    held.sort((a, b) => a - b); const mid = held[held.length >> 1];
    ok(lag / n > 100, `ditarik cepat, badannya tertahan (${(lag / n).toFixed(0)} px)`); ok(away / n > 35, `tetikus diam pun ia menarik diri (${(away / n).toFixed(0)} px)`); ok(mid > .25, `pegangannya sempat menahan (${mid.toFixed(2)} dtk)`);
}

// Jari yang mengetuk menghadap ke tulisannya: ke bawah bila tangannya di atas baris, ke atas bila di bawahnya.
for (const up of [true, false]) {
    const rand = seeded(5), v = new Symbiote(600, 380, rand), r = new Reach(rand), line = {x: 520, y: 380, w: 60, h: 18}; for (const p of v.spine) p.y += up ? -120 : 140;
    for (let i = 0; i < 120; i++) { if (i % 9 === 0) { line.w += 5; r.typed({...line}, v.spine[3]); } r.tease = 9; r.step(.02, v); }
    const q = r.arms.find(o => o.tag === 'under'); ok(q && (up ? q.palm > .9 : q.palm < -.9), `jarinya menghadap tulisan ${up ? 'dari atas' : 'dari bawah'} (${q?.palm?.toFixed(2)})`);
}

// Sasaran yang ngawur, misalnya letak kursor teks yang salah, tidak boleh melarkan belalainya keluar layar.
for (const y of [1e4, 2147483647, -1e6]) {
    const rand = seeded(77), v = new Symbiote(683, 400, rand), r = new Reach(rand);
    let hit = false, most = 0;
    v.step(DT, {pointer: [20, 60], rects: [], bounds});
    r.strike(700, y, () => { hit = true; });
    for (let i = 0; i < 75; i++) { v.step(DT, {pointer: [20, 60], rects: [], bounds}); r.step(DT, v); for (const q of r.arms) most = Math.max(most, q.long ?? 0); }
    ok(hit && most < 1200, `sasaran di y=${y} tidak melarkan belalai (${most.toFixed(0)} px)`);
}

// Tentakel mengetik tetap di dekat tulisannya pada semua laju tubuh yang bisa dipilih.
for (const speed of [.5, 1, 1.25, 1.5]) {
    const rand = seeded(78), v = new Symbiote(683, 400, rand), r = new Reach(rand), dt = .04 * speed;
    let most = 0;
    for (let i = 0; i < 300; i++) {
        if (i % 4 === 0) { r.tease = 99; r.typed({x: 500, y: 300, w: 60 + i, h: 18}); }
        v.step(dt, {pointer: [20, 60], rects: [], bounds}); r.step(dt, v);
        for (const q of r.arms) if (q.tag === 'under') most = Math.max(most, Math.abs(q.bob));
    }
    ok(most > .5 && most < 15, `laju ${speed}: ujung pengetik tersentak wajar (${most.toPrecision(3)} px)`);
}
// Tentakel ke tempat yang jauh digambar mulus: tidak bersudut di titik fisikanya, dan ruasnya cukup rapat untuk serat yang melilit.
{
    let gap = 0, bent = 0, seen = 0, ends = 0;
    for (let k = 1; k <= 12; k++) {
        const rand = seeded(k * 131), wide = {x: 0, y: 32, width: 1920, height: 1048}, v = new Symbiote(1300, 100, rand), r = new Reach(rand);
        v.step(DT, {pointer: [20, 60], rects: [], bounds: wide}); r.strike(100 + 1600 * rand(), 900);
        for (let i = 0; i < 60; i++) {
            v.step(DT, {pointer: [20, 60], rects: [], bounds: wide}); r.step(DT, v);
            for (const q of r.arms) if (q.tag === 'strike' && q.p && q.long > 600) {
                const p = fine(q.p, q.long), a = p.at(-1), b = q.p.at(-1); seen++; ends = Math.max(ends, Math.hypot(a.x - b.x, a.y - b.y), Math.hypot(p[0].x - q.p[0].x, p[0].y - q.p[0].y));
                for (let j = 1; j < p.length; j++) { gap = Math.max(gap, Math.hypot(p[j].x - p[j - 1].x, p[j].y - p[j - 1].y)); if (j > 1) bent = Math.max(bent, Math.abs(turn(Math.atan2(p[j].y - p[j - 1].y, p[j].x - p[j - 1].x) - Math.atan2(p[j - 1].y - p[j - 2].y, p[j - 1].x - p[j - 2].x)))); }
            }
        }
    }
    ok(seen > 50 && gap < 16 && bent < .35 && ends < .01, `tentakel jauh digambar mulus (ruas ${gap.toFixed(1)} px, belokan ${bent.toFixed(2)} rad, ${seen} bingkai)`);
    const short = Array.from({length: NODES}, (_, i) => ({x: i * 5, y: 0})); ok(fine(short, 125) === short, 'tentakel pendek digambar apa adanya');
}
if (ARGV[0]) print(notes.join('\n'));
print(bad ? `${bad} dari ${n} gagal` : `Tarikan dan rontaan: ${n} lulus`);
System.exit(bad ? 1 : 0);
