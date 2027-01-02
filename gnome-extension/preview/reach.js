// Tentakel: bagian tubuh Veno yang memanjang, bukan benda yang ditempelkan.
// Serat tubuh mengumpul jadi satu belalai yang mengalir keluar lewat satu lengkung mulus. Saat ujungnya
// menempel ia menegang dan melurus; sesudahnya massanya mengalir pulang lewat jalur yang sama.
// Hanya memakai posisi baris ketik dan waktu ketukan; isi ketikan tidak pernah diterima di sini.
import {Chain} from './chain.js';
export const NODES = 26;
const TAU = Math.PI * 2;
const EDGE = 60; // sejauh ini sasaran boleh berada di luar layar
const MAX = 4;
const NEAR = 430; // sejauh ini tentakelnya masih ikut mengetik bersama pengguna
const PULL = new Set(['lontar', 'tangkap', 'ronta', 'seize', 'carry', 'tahan']); // yang menegang karena menarik beban
const LOOSE = new Set(['under', 'carry', 'usil', 'cover', 'ronta']); // yang dilepas bila pangkalnya membelakangi sasaran
const FINGERS = 5, ORDER = [2, 0, 3, 1, 4]; // jari yang mengetuk bergantian, tidak berurutan seperti roda
const PRESS = .055, LIFT = .17; // detik turun dan naiknya satu jari
// Lama tentakel sampai di tempat kerjanya, dalam detik sungguhan. Desktop menunggu sentuhannya paling lama setengah detik (WAIT di extension.js), jadi yang jauh harus lebih laju.
export const dash = d => Math.min(.3, .14 + d / 3000);
const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (x * 6 - 15) + 10);

// Seberapa turun sebuah jari, 0 sampai 1, menurut lama sejak ketukannya.
export const press = age => age < PRESS ? smooth(age / PRESS) : age < PRESS + LIFT ? 1 - smooth((age - PRESS) / LIFT) : 0;

// Satu sulur baru. base dan off: tumbuh dari sulur lain, sejauh off dari pangkalnya.
const sprig = (rand, i, more = {}) => ({side: rand() < .66 ? -1 : 1, far: 1.02 - .72 * rand() ** 1.5, lane: beside(i), vein: i % 5 === 0,
    seed: rand() * TAU, late: .42 * rand() ** 1.4, r: i % 5 === 0 ? 3 + 1.1 * rand() : 1.1 + 1.5 * rand(), curl: .5 + rand(), from: (rand() - .5) * 26, fork: rand() < .7 ? .25 + .6 * rand() : 0, out: rand() < .5 ? -1 : 1, drip: rand() < .3 ? 6 + 14 * rand() : 0,
    base: null, off: 0, len: 0, push: 0, peak: 0, span: 0, stiff: 16 + 34 * rand(), ...more});

// Jarak sulur yang mengerumuni dari tepi tulisannya, dalam piksel.
const beside = i => 7 + 15 * ((i * .618) % 1);
const HEAD = 16; // tempat kosong di depan kursor untuk huruf berikutnya

// Titik di lingkaran yang mengitari tulisan. a: jarak dari tengah tulisan ke kiri atau ke kanan (dir), membelok di ujung barisnya lalu kembali lewat sisi seberang; far: jarak dari tepi tulisannya.
export function around(q, dir, a, far) {
    const {x, y, w, h} = q.spot, end = dir < 0 ? x - 6 : x + w + HEAD, run = Math.max(1, Math.abs(end - q.aim[0])), r = h / 2 + far, turn = Math.PI * (h / 2 + 12), mid = y + h / 2, up = q.side > 0 ? 1 : -1;
    if (a <= run) return [q.aim[0] + dir * a, mid + up * r];
    if (a <= run + turn) { const k = (a - run) / turn * Math.PI; return [end + dir * r * Math.sin(k), mid + up * r * Math.cos(k)]; }
    return [end - dir * (a - run - turn), mid - up * r];
}
// Sejauh mana sulurnya boleh merambat. Ujung kanan tulisan terus maju, jadi yang ke kanan hanya melingkari ujungnya; sisi seberang diisi oleh yang membelok di ujung kiri, yang tidak pernah bergeser.
const lap = (q, dir) => { const {x, w, h} = q.spot, turn = Math.PI * (h / 2 + 12); return dir < 0 ? Math.max(1, q.aim[0] - x + 6) + turn + w + 6 : Math.max(1, x + w + HEAD - q.aim[0]) + .8 * turn; };

// Letak titik sejauh d dari pangkal sebuah sulur, sebagai [jarak sepanjang lingkarannya, jarak dari tulisannya].
function track(q, s, d, t) {
    const [a0, f0] = s.base ? track(q, s.base, s.off, t) : [0, 12], join = 1 - (1 - Math.min(1, d / 34)) ** 2, free = s.base ? Math.min(1, d / 14) : join;
    return [a0 + d, f0 + (s.lane - f0) * join + (s.vein ? 4 : 8) * s.curl * (.5 + .5 * Math.sin(d / (17 + 13 * s.curl) + s.seed + t * .55)) * free];
}
export function vineAt(q, s, d, t) { return around(q, s.side, ...track(q, s, d, t)); }

// Pangkal belalai dipilih sekali, sebelum ia keluar: di sisi badan yang menghadap sasarannya, jadi ia tidak melintang di atas badannya sendiri. Sesudah itu ia tertanam di sana dan hanya ikut bergerak bersama dagingnya.
// prefer: ruas yang disukai, supaya dua belalai tidak bertumpuk. others: [pangkal, ujung] belalai yang sudah keluar; yang baru tidak menyilangnya. Hasil: [ruas, letak sepanjang badan, letak ke samping, arah keluar sepanjang badan, arah keluar ke samping].
const THICK = [15, 24, 30, 30, 24, 15];
const facing = (spine, i) => { const a = spine[Math.max(0, i - 1)], b = spine[Math.min(spine.length - 1, i + 1)], d = Math.hypot(a.x - b.x, a.y - b.y) || 1; return [(a.x - b.x) / d, (a.y - b.y) / d]; };
const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
export const crossed = (a, b, c, d) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;
export function exit(spine, to, prefer, others = []) {
    const c = spine[2], dx = to[0] - c.x, dy = to[1] - c.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, spots = [];
    spine.forEach((p, i) => { for (const lean of [0, -.9, .9]) { // tepat menghadap sasarannya, atau agak ke samping bila tempat itu sudah dipakai
        const far = Math.min(THICK[i] * .38, d * .4), vx = ux * Math.cos(lean) - uy * Math.sin(lean), vy = uy * Math.cos(lean) + ux * Math.sin(lean), x = p.x + vx * far - c.x, y = p.y + vy * far - c.y, at = [c.x + x, c.y + y], [tx, ty] = facing(spine, i), front = x * ux + y * uy;
        let score = front - .4 * Math.abs(x * uy - y * ux) - 3 * Math.abs(i - prefer);
        for (const [root, tip] of others) { if (crossed(at, to, root, tip)) score -= 30; score -= Math.max(0, 16 - Math.hypot(at[0] - root[0], at[1] - root[1])); }
        const w = Math.hypot(to[0] - at[0], to[1] - at[1]) || 1, ox = vx + (to[0] - at[0]) / w, oy = vy + (to[1] - at[1]) / w, o = Math.hypot(ox, oy) || 1;
        spots.push({score, front, seat: [i, far * (vx * tx + vy * ty), far * (vy * tx - vx * ty), (ox * tx + oy * ty) / o, (oy * tx - ox * ty) / o]});
    } });
    const edge = Math.max(...spots.map(s => s.front)); // yang jauh di belakang tepi badannya tidak dipakai: dari sana tentakelnya melintang di atas badan
    return spots.filter(s => s.front > edge - 14).reduce((a, b) => b.score > a.score ? b : a).seat;
}
export function rooted(spine, [i, along, across]) { const [tx, ty] = facing(spine, i); return {x: spine[i].x + tx * along - ty * across, y: spine[i].y + ty * along + tx * across}; }

// Arah keluarnya terkunci pada badan sejak awal, sama seperti pangkalnya.
export function outward(spine, [i, , , along, across]) { const [tx, ty] = facing(spine, i); return [tx * along - ty * across, ty * along + tx * across]; }

export class Reach {
    constructor(rand = Math.random) {
        Object.assign(this, {rand, t: 0, arms: [], line: null, lastKey: -9, rate: 0, lastTap: -9, finger: 0, pace: 1, tease: 1.6 + 1.2 * rand(), pranks: 0, trick: null});
    }

    // Ada ujung yang sedang bergerak walau semua tentakelnya menempel.
    get lively() { return this.arms.some(q => q.web || q.waves?.length || q.jolt > .06 || q.phase === 'hold' && q.chain?.speed > 30); }
    get busy() { return this.arms.some(q => q.tag !== 'under' && q.tag !== 'wild'); }
    // Bagian massa yang sedang berada di luar tubuh.
    get drawn() { return Math.min(1, this.arms.reduce((s, q) => s + (q.long ?? 0) * q.fat, 0) / 620); }

    // at: () => [x, y], dibaca terus supaya ujungnya menempel pada sasaran yang bergerak.
    // on: dipanggil sekali tepat saat ujungnya mengenai sasaran.
    shoot({at, hold = .4, fat = 1, on = null, tag = '', splay = 0, delay = 0, bend = 0, until = null, root = 2, more = {}}) {
        const out = this.arms.filter(q => q.phase !== 'back');
        if (tag === 'tepi' && this.arms.length >= 3) return; // hanya sentuhan sambil lewat
        if (out.length >= MAX) { // yang tanpa tugas mengalah pada yang bekerja: ditarik masuk, tidak pernah lenyap begitu saja
            const q = out.find(q => q.tag === 'wild' || q.tag === 'tepi');
            if (q) this._recall(q); else if (tag === 'wild') return;
        }
        const {rand} = this;
        this.arms.push({...more, root, at, hold, fat, on, until, tag, splay, delay, phase: 'go', k: 0, f: 0, held: 0, p: null, aim: null, open: 0,
            bend: (bend || (rand() < .5 ? -1 : 1)) * (.55 + .35 * rand()), tense: 0, seed: rand() * TAU, chain: null, jolt: 0, left: null,
            twigs: Array.from({length: 3}, (_, i) => ({u: .3 + .16 * i + .1 * rand(), side: rand() < .5 ? -1 : 1, long: 18 + 20 * rand(), r: .9 + .6 * rand(), curl: 1 + 1.5 * rand(), seed: rand() * TAU})),
            strands: Array.from({length: 17}, (_, i) => ({a: TAU * i / 17 + .3 * rand(), r: 1.5 + 1.5 * rand(), end: .82 + .18 * rand(),
                back: 10 + 26 * rand(), wide: (rand() - .5) * 2, fan: TAU * i / 17 + .5 * rand(), far: .45 + .55 * rand(), seed: rand() * TAU}))});
    }

    // Digulung masuk ke badan dari sejauh mana pun ia sedang terjulur.
    _recall(q) { q.hold = 0; q.on = null; q.fast = Math.max(q.fast ?? 1, 2.6); if (q.phase === 'go') { q.phase = 'back'; q.full = (q.chain?.long ?? 1) / Math.max(.02, q.f); } }

    // work: Veno sedang mengerjakan sesuatu di sana, jadi aksinya menunggu sentuhan ini.
    strike(x, y, on = null, work = false, hold = .3, until = null) { this.shoot({at: () => [x, y], hold, on, until, tag: 'strike', splay: 17, more: {work}}); }

    // Memegang kursor dan membawanya. at adalah letak kursor; genggaman yang masih menempel dipakai lagi.
    get carrying() { return this.arms.some(q => q.tag === 'carry' && !q.rest && q.phase !== 'back'); }
    carry(at, on = null, work = false) {
        const q = this.arms.find(a => a.tag === 'carry' && a.phase !== 'back');
        if (!q) { this.shoot({at, hold: Infinity, fat: .8, on, tag: 'carry', splay: 11, root: 1, more: {work}}); return; }
        Object.assign(q, {at, hold: Infinity, rest: null});
        if (q.phase === 'hold') on?.(); else q.on = on;
    }
    // Belum langsung dilepas: klik berikutnya sering segera menyusul. Begitu pengguna menggerakkan tetikusnya, tentakelnya pergi.
    drop(after = 4) { for (const q of this.arms) if (q.tag === 'carry') { q.rest = [...q.at()]; q.hold = after; } }

    // Mencengkeram tepi sebuah kotak dari dua sisi; `on` dipanggil saat keduanya menempel.
    seize(rect, on, hold = .8, work = false) {
        let left = 2;
        [.18, .82].forEach((u, i) => this.shoot({at: () => [rect.x + rect.width * u, rect.y + 4], hold, fat: .85, delay: i * (work ? .03 * this.pace : .09), bend: i ? 1 : -1,
            tag: 'seize', splay: 22, more: {work}, on: () => { if (--left === 0) on?.(); }}));
    }

    // line: {x, y, w, h} kotak tulisan yang sudah diketik; kursor teks ada di ujung kanannya.
    // from: letak badannya bila yang mengetik adalah pengguna. Tentakelnya lalu datang dari sisi tempat badannya berada dan tidak pernah melintasi tulisannya.
    typed(line, from = null) {
        const gap = this.t - this.lastKey;
        const more = this.line && Math.abs(this.line.y - line.y) < 4 && Math.abs(this.line.x - line.x) < 4 ? line.w - this.line.w : 0;
        this.rate = gap > 2 ? 0 : this.rate + (Math.max(0, Math.min(150, more / Math.max(gap, .03))) - this.rate) * (1 - Math.exp(-gap * 1.5)); // laju memanjangnya tulisan, px/dtk
        this.line = line; this.lastKey = this.t; this.shy = !!from;
        if (gap < 2) this.tease -= Math.min(gap, .6);
        for (const q of this.arms) {
            if (q.tag === 'cover' && q.phase === 'hold') { q.flinch = 1; if (q.held > 2.4) q.hold = Math.min(q.hold, .2); } // tersentak tiap ketikan, baru mengalah kalau terus diusir
            if (q.tag === 'usil') q.jolt = Math.max(q.jolt, .6);
        }
        const arm = this.arms.find(q => q.tag === 'under' && q.phase !== 'back'), side = from ? this._side(from) : 0, close = !from || Math.hypot(from.x - line.x - line.w, from.y - line.y) < NEAR;
        if (from && (!side || !close || arm && arm.side !== side)) { if (arm) arm.hold = 0; }
        else if (!arm)
            this.shoot({at: () => [this.line.x + this.line.w + (side ? 1 : 12), side < 0 ? this.line.y - 17 : this.line.y + this.line.h + (side ? 21 : 7)], hold: Infinity, fat: .6, tag: 'under', root: 3, more: {side, tips: Array(FINGERS).fill(9), waves: [], bob: 0, push: 0}});
        this.tap();
        if (from && side && close && this.tease <= 0 && line.w > 40) { this.tease = 3.5 + 3 * this.rand(); this.prank(side); }
    }

    // Veno akan mengetik di baris ini: tentakel pengetiknya menjulur dulu, dan `on` dipanggil saat ia menyentuh. Yang sudah menempel di dekat sana dipakai lagi.
    ready(line, on) {
        const old = this.arms.find(q => q.tag === 'under' && q.phase !== 'back'), near = old && !old.side && old.aim && Math.hypot(old.aim[0] - line.x - line.w - 12, old.aim[1] - line.y - line.h - 7) < 60;
        if (old && !near) { this._recall(old); if (old.phase === 'hold') Object.assign(old, {phase: 'back', k: 1, left: [...old.aim]}); }
        this.typed(line);
        const q = this.arms.find(a => a.tag === 'under' && a.phase !== 'back');
        q.work = true;
        if (q.phase === 'hold') on(); else q.on = () => { this.lastKey = this.t; on(); };
    }

    // Sisi baris tempat badannya berada: 1 di bawah, -1 di atas, 0 bila badannya sedang menimpa tulisannya.
    _side({x, y}) {
        const {line: l} = this, mid = y >= l.y + l.h / 2 ? 1 : -1;
        return Math.abs(y - l.y - l.h / 2) > 48 || x > l.x + l.w + 90 || x < l.x - 90 ? mid : 0;
    }
    // Menjaga satu titik tentakel tetap di luar tulisan pengguna. Melandai di kedua ujung barisnya, jadi lengkungnya tidak patah.
    _clear(p, side) {
        const {line: l} = this, out = Math.max(l.x - 4 - p.x, p.x - l.x - l.w - 6, 0); if (out >= 24) return;
        const gap = 16 - Math.max(0, out - 9) / 15 * (l.h + 16); // baru turun sesudah melewati huruf terakhirnya
        p.y = side > 0 ? Math.max(p.y, l.y + l.h + gap) : Math.min(p.y, l.y - gap);
    }

    // Usil di sekitar tulisan pengguna, tidak pernah di atasnya: mencolek kursornya, menghadang di depan lalu kabur, menelusuri barisnya, atau mengerumuninya.
    prank(side = 1, kind = null) {
        const {rand} = this, all = ['colek', 'hadang', 'telusur', 'kerumun'].filter(k => k !== this.trick), t0 = this.t + .4, l = () => this.line, edge = () => l().x + l().w, y = far => side > 0 ? l().y + l().h + far : l().y - far;
        this.trick = kind ?? all[Math.floor(rand() * all.length)]; this.pranks++;
        if (this.trick === 'kerumun') { this.cover(side); return; }
        const more = {side}, base = {tag: 'usil', fat: .55, root: 1, splay: 8, more};
        if (this.trick === 'colek') this.shoot({...base, hold: 2.6, at: () => [edge() + 46 - 20 * Math.abs(Math.sin((this.t - t0) * 5.5)), l().y + l().h / 2]});
        else if (this.trick === 'telusur') this.shoot({...base, more: {side, toward: () => [l().x + l().w * .3, y(17)]}, hold: 3.2, at: () => [l().x + l().w * (.5 + .5 * Math.cos((this.t - t0) * 2)), y(17 + 2 * Math.sin(this.t * 9))]});
        else { // menunggu tempat huruf berikutnya akan muncul; begitu tulisannya mendekat ia tersentak dan pindah lebih jauh
            const s = {x: edge() + 78, want: edge() + 78, runs: 0, t: this.t};
            more.tune = q => { if (s.want - edge() < 34) { s.want = edge() + 74 + 26 * rand(); s.runs++; q.jolt = 1.4; } s.x += (s.want - s.x) * (1 - Math.exp(-(this.t - s.t) * 10)); s.t = this.t; };
            this.shoot({...base, hold: 5.5, at: () => [s.x, l().y + l().h / 2 + 6 * Math.sin(this.t * 6)], until: () => s.runs > 3 || this.t - this.lastKey > 2.4});
        }
    }

    // Satu huruf, satu ketukan: satu jari menekan hurufnya, ujungnya tersentak, dan getarannya merambat ke pangkal.
    tap() {
        const q = this.arms.find(a => a.tag === 'under' && a.phase !== 'back');
        if (!q || this.t - this.lastTap < .045) return; // lebih cepat dari ini jarinya hanya tampak bergetar
        this.lastTap = this.t; this.lastKey = this.t;
        q.tips[ORDER[this.finger++ % FINGERS]] = 0;
        q.push += 150;
        q.waves.push(0); if (q.waves.length > 5) q.waves.shift();
    }

    // Mengerumuni tulisan: menempel di tengahnya, sedikit di depan bila tulisannya masih memanjang, lalu sulurnya merambat ke kiri dan ke kanan sampai mengitari barisnya. Tulisannya sendiri tetap kosong.
    cover(side = 1) {
        if (!this.line) return;
        const {rand} = this, spot = {...this.line}, web = Array.from({length: Math.round(Math.min(64, 26 + spot.w / 9))}, (_, i) => sprig(rand, i, {side: i % 9 < 5 ? 1 : -1})), at = [spot.x + spot.w / 2 + Math.min(.4 * spot.w, 2.2 * this.rate), side > 0 ? spot.y + spot.h + 16 : spot.y - 16];
        // Tempat menempelnya tetap. Hanya panjang tulisannya yang diikuti, selama pengguna masih di baris itu.
        const box = () => { if (Math.abs(this.line.y - spot.y) < 4 && Math.abs(this.line.x - spot.x) < 4) spot.w = this.line.w; return spot; };
        this.shoot({at: () => at, hold: 3.6 + 2.2 * rand(), tag: 'cover', more: {side, web, box, spot, edge: null, flinch: 0}});
    }

    // Tiap sulur memanjang sendiri mengejar ujung tulisan. Tulisan yang bertambah juga menumbuhkan tunas baru dari sulur yang sudah menempel.
    _creep(q, dt) {
        const {rand} = this, b = q.box(), right = b.x + b.w, going = q.hold > 0;
        q.edge ??= right;
        while (going && q.open > .5 && right - q.edge > 14) {
            const old = q.web.filter(s => s.side > 0 && s.len > 26 && (s.base?.base ?? null) === null), base = old[Math.floor(rand() * old.length)];
            q.edge += 14;
            for (let n = 0; base && n < 2 && q.web.length < 104; n++) q.web.push(sprig(rand, q.web.length, {side: 1, base, off: base.len * (.72 + .22 * rand()), span: 40 + 60 * rand(), late: 0, from: 0}));
        }
        if (!going) for (let i = q.web.length - 1; i >= 0; i--) { // surut lewat jalan yang sama: tunasnya dulu, dan induknya menunggu sampai tunasnya habis
            const s = q.web[i], deep = s.base ? s.base.base ? 2 : 1 : 0, grow = Math.max(0, Math.min(1, deep ? (q.open - .7 + .2 * (2 - deep)) / (.1 + .2 * (2 - deep)) : q.open * 1.42 - s.late)), g = grow * grow * (3 - 2 * grow);
            s.len = Math.min(s.len, Math.max(s.peak * g, s.keep ?? 0, s.len - 1500 * dt)); s.keep = 0; // yang tadi menunggu tunasnya menyusut cepat, tidak sekaligus
            if (s.base && s.len > .5) s.base.keep = Math.max(s.base.keep ?? 0, s.off);
        } else for (const s of q.web) {
            const grow = Math.max(0, Math.min(1, q.open * 1.42 - s.late)), g = grow * grow * (3 - 2 * grow);
            const full = lap(q, s.side), far = Math.max(0, s.base ? Math.min(s.span, full - track(q, s.base, s.off, 0)[0]) : full * (s.side < 0 ? 1 - .72 * (1.02 - s.far) : s.far));
            s.first ??= far; // letak cabang dan tetesannya tidak ikut memanjang
            s.push = (s.push + (far * g - s.len) * s.stiff * dt) / (1 + 2 * Math.sqrt(s.stiff) * dt); s.len = Math.max(0, s.len + s.push * dt);
            s.peak = g > .05 ? s.len / g : s.len;
        }
    }

    thrash(veno, n = 1, reach = 170) {
        const a0 = TAU * this.rand(), c = veno.spine[2];
        for (let i = 0; i < n; i++) {
            const a = a0 + TAU * i / n + this.rand() * .7, l = reach * (.7 + .5 * this.rand()), x = c.x + Math.cos(a) * l, y = c.y + Math.sin(a) * l;
            this.shoot({at: () => [x, y], tag: 'wild', hold: .2 + .3 * this.rand(), splay: 14});
        }
    }

    step(dt, veno) {
        this.t += dt;
        for (const o of veno.cast.splice(0)) this.shoot(o); // yang diminta tubuhnya sendiri
        for (const q of [...this.arms]) this._arm(q, dt, veno);
        this.arms = this.arms.filter(q => q.phase !== 'gone');
    }

    // Belalainya digerakkan oleh gaya. Yang ditentukan di sini hanya niatnya: ke mana ujungnya, sepanjang apa ototnya, dan setegang apa.
    _pull(q, dt, veno, c, tx, ty, d, ux, uy) {
        const t = this.t, [ox, oy] = outward(veno.spine, q.seat), pull = PULL.has(q.tag), taut = pull ? q.tense : .3 * q.tense, give = .5 + .35 * taut; // kulitnya ikut tertarik ke arah tegangannya
        let dx = ox * (1 - give) + ux * give, dy = oy * (1 - give) + uy * give; const o = Math.hypot(dx, dy) || 1; dx /= o; dy /= o;
        const chain = q.chain ??= new Chain(NODES, c.x, c.y), size = Math.min(1, d / 150); let tip = null, long;
        if (q.phase === 'go') { // ujungnya dilempar keluar menurut arah pangkalnya, lalu membelok ke sasaran; badannya terseret di belakangnya
            const f = q.f, g = 1 - f, bx = c.x + dx * d * .5, by = c.y + dy * d * .5;
            tip = [g * g * c.x + 2 * f * g * bx + f * f * tx, g * g * c.y + 2 * f * g * by + f * f * ty];
            long = Math.max(1, Math.hypot(tip[0] - c.x, tip[1] - c.y) * (1 + .06 * f), (chain.long ?? 0) * .98);
        } else if (q.phase === 'hold') { // ototnya mengencang pelan sampai hampir lurus; bila tempat tumpuannya menjauh ia memanjang
            tip = [tx, ty]; const want = d * (pull ? 1.004 : 1.035);
            chain.long = Math.min(chain.long, d * (q.tag === 'ronta' ? 1.02 : pull ? 1.06 : 1.16)); // yang mendadak kendur segera dikencangkan, tidak terlipat-lipat
            long = Math.max(d * 1.002, chain.long + (want - chain.long) * (1 - Math.exp(-dt * (pull ? 12 : 6)))); q.full = long;
        } else long = Math.max(1, (q.full ?? d) * q.f); // ujungnya lepas, dan dagingnya digulung masuk dari pangkal
        q.jolt *= Math.exp(-dt * 4.2);
        const nx = -uy, ny = ux, free = q.phase === 'hold' ? 1 - .8 * taut : .5;
        const push = u => { const mid = Math.sin(Math.PI * u), f = mid * size * ((q.phase === 'back' ? 0 : 150 * q.bend * free) + 3800 * q.jolt * Math.sin(u * 9 + t * 27) + 130 * free * Math.sin(t * 1.5 + q.seed + u * 3)); return [nx * f, ny * f]; };
        chain.step(dt, {root: [c.x, c.y], dir: [dx, dy], tip, long, stiff: .42 + (q.lost ? .3 : .1) * taut, weight: 170 * free, push, clear: q.side ? o => this._clear(o, q.side) : null});
        if (q.phase === 'back') { const k = 1 - Math.exp(-dt * 45); chain.p.forEach((p, i) => { const x = p.x - c.x, y = p.y - c.y, e = Math.hypot(x, y), top = long * i / (NODES - 1) + 3; if (e > top) { const m = 1 - (1 - top / e) * k; p.x = c.x + x * m; p.y = c.y + y * m; } }); } // tidak ada yang lebih jauh dari pangkalnya daripada sisa dagingnya: ia tersedot masuk, tidak terlempar melewati badannya
        q.thin = 1 - .3 * taut * Math.min(1, d / 160); // menarik beban: menipis
        return chain.p;
    }

    _arm(q, dt, veno) {
        if ((q.delay -= dt) > 0) return;
        q.tune?.(q);
        const core = veno.spine[2], to = q.at(), b = veno.world?.bounds;
        // Sasaran yang jauh di luar layar membuat belalainya melar jadi batang lurus yang kaku.
        const goal = b ? [Math.max(b.x - EDGE, Math.min(b.x + b.width + EDGE, to[0])), Math.max(b.y - EDGE, Math.min(b.y + b.height + EDGE, to[1]))] : to;
        q.aim ??= [...goal];
        const f = q.tag === 'under' ? 1 - Math.exp(-dt * 9) : 1; // ujungnya merayap mengejar kursor teks
        q.aim[0] += (goal[0] - q.aim[0]) * f; q.aim[1] += (goal[1] - q.aim[1]) * f;
        q.seat ??= q.path ? null : exit(veno.spine, q.toward?.() ?? q.aim, q.root, PULL.has(q.tag) ? [] : this.arms.filter(o => o !== q && o.seat && o.aim && o.phase !== 'back').map(o => { const r = rooted(veno.spine, o.seat); return [[r.x, r.y], o.aim]; }));
        const c = q.seat ? rooted(veno.spine, q.seat) : {x: core.x, y: core.y}, dx = q.aim[0] - c.x, dy = q.aim[1] - c.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
        const ease = r => 1 - Math.exp(-dt * r);
        // Badannya berputar sampai pangkalnya membelakangi sasaran: pegangannya tercabut dan ditarik masuk; yang baru keluar dari sisi yang benar.
        if (q.seat && q.phase !== 'back' && q.hold > 0 && LOOSE.has(q.tag)) {
            const tx = q.aim[0] - core.x, ty = q.aim[1] - core.y;
            if (q.lost) { // menahan beban: kulit di sekitar pangkalnya tertarik ke arah tegangannya. Letak pangkalnya sendiri tetap
                const [ax, ay] = facing(veno.spine, q.seat[0]), s = q.seat, k = ease(9), a = s[3] + (ux * ax + uy * ay - s[3]) * k, b = s[4] + (uy * ax - ux * ay - s[4]) * k, o = Math.hypot(a, b) || 1; s[3] = a / o; s[4] = b / o;
            }
            const [fx, fy] = outward(veno.spine, q.seat);
            q.turned = (c.x - core.x) * tx + (c.y - core.y) * ty < (q.lost ? -8 : -7) * Math.hypot(tx, ty) || fx * ux + fy * uy < (q.lost ? -.7 : -.2) ? (q.turned ?? 0) + dt : 0;
            if (q.turned > (q.lost ? .07 : .25) && (q.phase === 'hold' || q.lost)) {
                if (q.tag === 'carry') this.shoot({at: q.at, hold: q.hold, fat: .8, tag: 'carry', splay: 11, root: 1, more: {rest: q.rest}});
                q.lost?.(); this._recall(q);
            }
        }
        if (q.phase === 'go') { // mengumpul pelan, melesat, lalu mengerem sebelum menyentuh
            q.k = Math.min(1, q.k + dt * (q.fast ?? 1) / (q.work ? dash(d) * this.pace : .36 + d / 1150)); q.f = smooth(q.k);
            if (q.k >= 1) { q.jolt = q.lost ? .35 : 1; q.phase = 'hold'; q.on?.(); q.on = null; }
        } else if (q.phase === 'hold') {
            q.held += dt; q.hold -= dt;
            if (q.web) { q.open = q.hold > 0 ? Math.min(1, q.open + dt / 1.1) : q.open - dt / .75; q.flinch *= 1 - ease(7); this._creep(q, dt); } // merambat pelan, dan surutnya juga sulur demi sulur
            else q.open += (1 - q.open) * ease(10); q.tense += (1 - q.tense) * ease({seize: 5, lontar: 9, ronta: 16}[q.tag] ?? 2.5);
            if (q.tips) { const up = q.side ? q.side < 0 : core.y < q.aim[1]; q.palm = (q.palm ?? (up ? 1 : -1)) + ((up ? 1 : -1) - (q.palm ?? (up ? 1 : -1))) * ease(7); } // telapaknya menghadap tulisan: 1 dari atas, -1 dari bawah
            if (q.tag === 'under' && (this.t - this.lastKey > 1.6 || q.side && this._side(core) !== q.side)) q.hold = 0;
            if (q.until?.() || q.rest && Math.hypot(to[0] - q.rest[0], to[1] - q.rest[1]) > 14) q.hold = 0;
            if (q.hold <= 0 && !(q.web && q.open > 0)) { q.left = [...q.aim]; q.phase = 'back'; q.k = 1; q.open = Math.max(0, q.open); }
        } else {
            q.open *= 1 - ease(14); q.tense *= 1 - ease(3);
            const cling = q.splay && !q.even && !q.tips && !q.web && q.tag !== 'ronta' && q.k > .73 ? .4 : 1.15; // ujungnya enggan lepas, lalu menyentak pulang
            q.k = Math.max(0, q.k - dt * cling * (q.fast ?? 1) / (.3 + d / 1500)); q.f = smooth(q.k);
            if (q.k <= 0 && (q.path || !(q.long > 14) || (q.reel = (q.reel ?? 0) + dt) > .6)) { q.phase = 'gone'; q.long = 0; return; } // baru dilepas sesudah dagingnya benar-benar habis di dalam badan
        }
        let tx = q.aim[0], ty = q.aim[1];
        if (q.tips) { // mengetik
            for (let i = 0; i < FINGERS; i++) q.tips[i] += dt;
            for (let i = 0; i < q.waves.length; i++) q.waves[i] += dt;
            q.waves = q.waves.filter(a => a < .5);
            // Dihitung dalam langkah kecil: dengan langkah di atas .04 (laju tubuh tinggi) pegas ini meledak dan ujungnya terlempar ke luar layar.
            for (let i = 0, n = Math.ceil(dt / .016), h = dt / n; i < n; i++) { q.push += (-620 * q.bob - 26 * q.push) * h; q.bob += q.push * h; }
            ty += q.bob;
        }
        const path = q.path?.(), from = path ? null : this._pull(q, dt, veno, c, tx, ty, d, ux, uy); // benda punya bentuknya sendiri; selebihnya ditentukan gayanya
        const p = q.p ??= Array.from({length: NODES}, () => ({x: c.x, y: c.y}));
        let long = 0;
        for (let i = 0; i < NODES; i++) {
            const u = i / (NODES - 1); if (path) [p[i].x, p[i].y] = path(u * q.f); else { p[i].x = from[i].x; p[i].y = from[i].y; }
            if (q.waves?.length) { let w = 0; for (const g of q.waves) w += Math.exp(-(((u - 1 + g * 2.3) / .09) ** 2)) * (1 - 2 * g); w *= 8 * Math.min(1, (1 - u) * 6) * Math.min(1, u * 4); p[i].x -= uy * w; p[i].y += ux * w; }
            if (q.side && i) this._clear(p[i], q.side); // denyutnya pun tidak menyentuh tulisan pengguna
            if (i) long += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
        }
        q.long = long;
    }
}
