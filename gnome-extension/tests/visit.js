// gjs -m gnome-extension/tests/visit.js : Veno sering keluar sarang dan berinteraksi dengan jendela yang fokus.
import {Symbiote} from '../preview/symbiote.js';
import {Mass} from '../preview/mass.js';
import {Reach} from '../preview/reach.js';
const DT = .04, bounds = {x: 0, y: 32, width: 1366, height: 736};
let seed = 1;
const rand = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const ok = (c, m) => { if (!c) throw new Error(m); };
const scenes = {
    biasa: [{id: 1, x: 400, y: 180, width: 560, height: 360}, {id: 2, x: 60, y: 90, width: 500, height: 500}],
    penuh: [{id: 1, x: 0, y: 32, width: 1366, height: 736}], kosong: [], kecil: [{id: 1, x: 500, y: 300, width: 170, height: 130}],
    keluar: [{id: 1, x: -300, y: 500, width: 700, height: 500}],
};
const only = ARGV[0]; // satu adegan saja, supaya bisa dijalankan bersamaan: biasa penuh kosong kecil keluar seret fokus ketik
for (const [name, rects] of Object.entries(scenes)) {
    if (only && only !== name) continue;
    const v = new Symbiote(683, 400, rand), m = new Mass(v, rand), r = new Reach(rand), time = {}, kinds = {}, ends = {};
    let last = null, stuck = 0, drift = 0, seen = 0, n = 0;
    for (let i = 0; i < 25 * 1200; i++) {
        v.step(DT, {pointer: [20, 60], rects, bounds}); r.step(DT, v); m.step(DT, r.drawn);
        ok([...v.spine, ...m.clumps].every(p => Number.isFinite(p.x + p.y)), `${name}: NaN`);
        ok(v.spine.every(p => p.x >= 15 && p.x <= 1351 && p.y >= 47 && p.y <= 753), `${name}: keluar layar`);
        const k = v.mode === 'nest' || v.mode === 'weave' || v.mode === 'eat' ? 'sarang' : v.act?.attached ? 'menempel' : 'jalan';
        time[k] = (time[k] ?? 0) + DT;
        if (v.act !== last) { if (last) { ends[last.phase] = (ends[last.phase] ?? 0) + 1; } if (v.act) kinds[v.act.kind] = (kinds[v.act.kind] ?? 0) + 1; last = v.act; }
        if (v.act?.wall && v.act.phase === 'diam' && v.act.age > 1) { const w = v.act.wall; n++; for (const p of v.spine) drift += Math.abs((p.x - w.x) * w.nx + (p.y - w.y) * w.ny - 21) / 6; }
        ok(r.arms.length <= 6 && r.arms.filter(q => q.phase !== 'back').length <= 4, 'tentakel menumpuk'); // yang mengalah digulung masuk dulu, jadi sekejap masih terlihat
    }
    const all = Object.values(time).reduce((a, b) => a + b);
    print(name, Object.entries(time).map(([k, t]) => `${k} ${(100 * t / all).toFixed(0)}%`).join(', '), JSON.stringify(kinds), JSON.stringify(ends), `selisih dari dinding ${(drift / n).toFixed(1)}px`);
    ok(time.sarang / all < .5, `${name}: terlalu lama di sarang`);
    ok(time.menempel / all > .15, `${name}: jarang menempel`);
    ok(!ends.datang, `${name}: tidak sampai ke dinding`);
    ok(drift / n < 14, `${name}: tidak rapat ke dinding`);
}
// Jendela diseret: tubuhnya ikut. Jendela hilang: ia lepas dengan wajar.
for (const kind of only && only !== 'seret' ? [] : ['tempel', 'gantung', 'cengkeram']) {
    const w = {id: 1, x: 300, y: 150, width: 500, height: 300}, v = new Symbiote(500, 300, rand), m = new Mass(v, rand), r = new Reach(rand);
    const go = rects => { v.step(DT, {pointer: [20, 60], rects, bounds}); r.step(DT, v); m.step(DT, r.drawn); };
    for (let i = 0; i < 25000 && !(v.act?.kind === kind && v.act.id === 1 && v.act.phase === 'diam' && v.act.age > 1); i++) go([w]);
    ok(v.act?.kind === kind, `${kind} tidak pernah terjadi`);
    v.act.left = 9;
    const x0 = v.x - w.x;
    let flat = 0; // langkah berturut-turut bandulnya tertahan mendatar
    for (let i = 0; i < 25; i++) {
        w.x += 12; go([w]);
        ok(v.act?.kind === kind, `${kind}: lepas saat diseret`);
        const s = v.act.swing, lag = s ? v.x - v.act.point(v.act.grip, 0)[0] : v.x - w.x - x0;
        ok(Math.abs(lag) < (s ? 140 : 70), `${kind}: tertinggal ${lag}`); // bila ia sedang berayun lebar saat jendelanya digeser, kedua ayunannya menumpuk: sampai 131 px
        flat = s && Math.abs(s.a) > 1.5 ? flat + 1 : 0;
        ok(flat < 12, `${kind}: tertahan mendatar`);
    }
    go([]);
    ok(!v.act, `${kind}: masih memegang jendela yang hilang`);
    for (let i = 0; i < 60; i++) go([]);
    ok(!r.arms.some(q => q.tag === 'tahan'), `${kind}: tentakelnya tertinggal`);
}
const A = {id: 1, x: 500, y: 150, width: 450, height: 350}, B = {id: 2, x: 150, y: 260, width: 450, height: 350};
const world = () => {
    const v = new Symbiote(683, 400, rand), m = new Mass(v, rand), r = new Reach(rand);
    return {v, r, go: (rects, secs, each = () => {}) => { for (let i = 0; i < secs / DT; i++) { v.step(DT, {pointer: [20, 60], rects, bounds}); r.step(DT, v); m.step(DT, r.drawn); each(); } }};
};
if (!only || only === 'fokus') {
    const seen = {keluar: 0, tentakel: 0, cuek: 0};
    for (let k = 0; k < 40; k++) {
        const {v, r, go} = world();
        v.goHome();
        for (let i = 0; i < 100 && v.mode !== 'nest'; i++) go([A, B], .5);
        ok(v.mode === 'nest', 'tidak sampai ke sarang');
        v.left = 60; go([A, B], 2);
        for (let i = 0; i < 4; i++) { go([B, A], 1); go([A, B], 1); } // bolak-balik
        go([A, B], 4, () => ok(v.mode === 'nest' && !r.arms.length, 'terpancing bolak-balik'));
        let arm = false;
        go([B, A], 4, () => { arm ||= r.arms.some(q => q.tag === 'intip'); });
        seen[v.mode === 'roam' ? 'keluar' : arm ? 'tentakel' : 'cuek']++;
        if (v.mode === 'roam' && v.act) ok(v.act.id === 2, 'mendatangi jendela yang salah');
    }
    print('reaksi dari sarang', JSON.stringify(seen));
    ok(Object.values(seen).every(n => n > 2), 'reaksinya tidak beragam');
    for (let k = 0; k < 15; k++) { // sedang menempel: menunggu menetap, lalu menyusul
        const {v, go} = world();
        for (let i = 0; i < 400 && !v.act?.attached; i++) go([A, B], .1);
        v.act.left = 60;
        go([B, A], 2.5); ok(v.act?.id === 1, 'menyusul terlalu cepat');
        let got = false;
        go([B, A], 30, () => { got ||= v.act?.id === 2 && v.act.attached; });
        ok(got, 'tidak menyusul');
    }
}
if (!only || only === 'ketik') for (let k = 0; k < 15; k++) {
    const {v, r, go} = world(), type = () => v.type(700, 300);
    go([A, B], 5 + 2 * k);
    go([A, B], 25, type); // cukup untuk mengakhiri gaya sebelumnya
    let still = 0;
    go([A, B], 20, () => { type(); ok(!v.act?.swing && !r.arms.some(q => q.tag === 'ketuk'), 'tidak tenang saat mengetik'); if (v.act?.kind === 'tempel' && v.act.phase === 'diam') still++; });
    ok(v.mode !== 'roam' || still > 100, `tidak diam menempel saat mengetik: ${v.mode} ${v.act?.kind} ${still}`);
}
print(`Kunjungan: ${only ?? 'semua'} lulus`);
