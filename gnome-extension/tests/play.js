// gjs -m gnome-extension/tests/play.js : selama agent bekerja Veno bermain di jendela Veno, tidak diam dan tidak menutupi tombolnya.
import {Symbiote} from '../preview/symbiote.js';
import {Mass} from '../preview/mass.js';
import {Reach} from '../preview/reach.js';
import {Watcher} from '../preview/watcher.js';
import {Play, urge, next} from '../preview/play.js';
const DT = .04, bounds = {x: 0, y: 32, width: 1366, height: 736};
let seed = 5, count = 0;
const rand = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const ok = (c, m) => { if (!c) throw new Error(m); count++; };
const homes = {
    biasa: {id: 9, rect: {x: 200, y: 50, width: 980, height: 700}, places: {tulis: {x: 510, y: 640, width: 640, height: 90}, status: {x: 510, y: 610, width: 640, height: 22}, kirim: {x: 1108, y: 690, width: 34, height: 34}, pesan: {x: 520, y: 380, width: 420, height: 120}}},
    penuh: {id: 9, rect: {x: 0, y: 32, width: 1366, height: 736}, places: {tulis: {x: 460, y: 660, width: 700, height: 90}, status: {x: 460, y: 630, width: 700, height: 22}, kirim: {x: 1118, y: 712, width: 34, height: 34}, pesan: {x: 470, y: 100, width: 690, height: 500}}},
    kosong: {id: 9, rect: {x: 400, y: 200, width: 500, height: 400}, places: {}},
};
function scene(home) {
    const v = new Symbiote(100, 700, rand), m = new Mass(v, rand), r = new Reach(rand), k = Object.assign(new Watcher(rand), {roams: true}), w = {v, r, k, home, kinds: {}, props: new Set(), pointer: [20, 60]};
    let last = null;
    k.start();
    w.go = (secs, each = () => {}) => {
        for (let i = 0; i < Math.round(secs / DT); i++) {
            each(i * DT);
            const h = w.home, c = v.spine[2];
            v.plan = h && k.on ? world => next(() => w.home, k.stage, v, world, rand) : null;
            k.far = !!h && (c.x < h.rect.x - 60 || c.x > h.rect.x + h.rect.width + 60 || c.y < h.rect.y - 60 || c.y > h.rect.y + h.rect.height + 60);
            if (!h && v.act?.home) v.act.over = true;
            v.step(DT, {pointer: w.pointer, rects: h ? [{id: h.id, ...h.rect}] : [], bounds}); r.step(DT, v); m.step(DT, r.drawn);
            k.card = !!h && k.on && urge(h, v); k.step(DT); if (k.showing) k.act(v, bounds, DT); if (k.on) v.attend();
            if (k.prop) w.props.add(k.prop.name);
            if (v.act !== last) { last = v.act; if (last) w.kinds[last.kind] = (w.kinds[last.kind] ?? 0) + 1; }
            if (!v.spine.every(p => Number.isFinite(p.x + p.y) && p.x >= 15 && p.x <= 1351 && p.y >= 47 && p.y <= 753)) throw new Error('keluar layar atau NaN');
            if (r.arms.length > 5) throw new Error(`tentakel menumpuk: ${r.arms.map(q => q.tag)}`);
        }
    };
    return w;
}
const seen = new Set();
for (const [name, home] of Object.entries(homes)) {
    const w = scene(home), stages = ['pikir', 'baca', 'cari', 'tulis', 'jawab', 'perintah', 'ringkas'];
    let still = 0, all = 0, longest = 0, run = 0, near = 0, block = 0, games = 0; const trail = [];
    w.go(420, t => {
        w.k.stage = stages[Math.floor(t / 12) % stages.length];
        const {x, y} = w.v, h = home.rect, b = home.places.kirim; trail.push([x, y]); if (trail.length > 50) trail.shift();
        all++;
        const moved = Math.max(...trail.map(p => Math.hypot(p[0] - x, p[1] - y))) > 9 || w.r.arms.some(q => q.tag === 'main' || q.tag === 'ketuk');
        run = moved ? 0 : run + DT; longest = Math.max(longest, run); if (!moved) still++;
        if (x > h.x - 70 && x < h.x + h.width + 70 && y > h.y - 70 && y < h.y + h.height + 70) near++;
        if (w.v.act instanceof Play && w.v.act.attached) { games++; if (b && x > b.x - 28 && x < b.x + b.width + 28 && y > b.y - 28 && y < b.y + b.height + 28) block++; }
    });
    print(name, `diam ${(100 * still / all).toFixed(0)}% (terlama ${longest.toFixed(1)} dtk), di jendela ${(100 * near / all).toFixed(0)}%, bermain ${(100 * games / all).toFixed(0)}%, menutupi tombol ${(100 * block / all).toFixed(1)}%`, JSON.stringify(w.kinds), [...w.props].join());
    ok(near > all * .9, `${name}: jauh dari jendelanya`); ok(longest < 16, `${name}: diam terlalu lama`); ok(still < all * .6, `${name}: terlalu sering diam`);
    ok(stages.filter(s => w.props.has(s)).length >= 5, `${name}: bendanya jarang tampil`);
    if (name === 'kosong') continue;
    ok(games > all * .15, `${name}: jarang bermain`); for (const g of Object.keys(w.kinds)) seen.add(g); ok(block < all * .03, `${name}: menutupi tombol`);
}
ok(['ketuk', 'telusur', 'peluk', 'lari', 'intip'].every(g => seen.has(g)), `ada permainan yang tidak pernah muncul: ${[...seen]}`);
const playing = w => { for (let i = 0; i < 4000 && !(w.v.act instanceof Play && w.v.act.attached); i++) w.go(DT); ok(w.v.act instanceof Play, 'tidak pernah bermain'); };
const free = w => !(w.v.act instanceof Play);
{ // jendelanya digeser: ikut; tertutup: bubar dan tentakelnya pulang
    const w = scene(JSON.parse(JSON.stringify(homes.biasa))); w.k.stage = 'jawab'; playing(w); w.v.act.left = 9;
    const x = w.v.act.spot[0]; w.go(.4, () => { for (const p of [w.home.rect, ...Object.values(w.home.places)]) p.x -= 6; }); ok(!free(w) && Math.abs(w.v.act.spot[0] - x + 60) < 1, 'tidak ikut jendelanya');
    w.home = null; w.go(.2); ok(free(w), 'masih bermain di jendela yang tertutup'); w.go(3); ok(!w.r.arms.some(q => q.tag === 'main'), 'tentakelnya tertinggal');
}
{ // pengguna mengetik, atau tubuhnya dipakai mengklik: mengalah
    let w = scene(homes.biasa); playing(w); w.v.type(700, 680); w.go(.1); ok(free(w), 'bermain selagi pengguna mengetik');
    w = scene(homes.biasa); playing(w); w.go(6, () => { w.v.work = w.v.t + 1; }); ok(free(w), 'bermain selagi dipakai bekerja');
}
{ // menunggu izin: menunjuk kartunya
    const h = JSON.parse(JSON.stringify(homes.biasa)); h.places.kartu = {x: 510, y: 470, width: 640, height: 110}; h.places.pesan = h.places.kartu;
    const w = scene(h); w.k.stage = 'izin'; let over = 0, all = 0; const q = h.places.kartu;
    w.go(120, () => { const a = w.v.act; if (!(a instanceof Play && a.attached)) return; all++; if (w.v.x > q.x - 20 && w.v.x < q.x + q.width + 20 && w.v.y > q.y - 20 && w.v.y < q.y + q.height + 20) over++; });
    ok(w.kinds.tunjuk > 1, 'kartu izinnya tidak ditunjuk'); { const s = scene(homes.biasa); s.k.stage = 'tulis'; s.go(20); s.home = h; s.k.stage = 'izin'; let first = null; s.go(12, t => { if (s.v.act?.kind === 'tunjuk' && s.v.act.attached) first ??= t; }); ok(first !== null && first < 9, `lama sekali baru menunjuk kartunya: ${first}`); } ok(over < all * .05, `menutupi kartu izinnya: ${over}/${all}`);
}
{ const w = scene(homes.biasa); w.k.stage = 'baca'; w.go(20); w.k.stop(true); w.go(2); ok(w.props.has('selesai'), 'tanpa tanda selesai'); w.go(10); ok(free(w) && !w.r.arms.some(q => q.tag === 'main' || q.tag === 'benda'), 'masih bermain sesudah selesai'); }
print(`Bermain di jendela: ${count} lulus`);
