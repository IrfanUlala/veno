// Tentakel: bagian tubuh Veno yang memanjang, bukan benda yang ditempelkan.
// Serat tubuh mengumpul jadi satu belalai yang mengalir keluar lewat satu lengkung mulus. Saat ujungnya
// menempel ia menegang dan melurus; sesudahnya massanya mengalir pulang lewat jalur yang sama.
// Hanya memakai posisi baris ketik dan waktu ketukan; isi ketikan tidak pernah diterima di sini.
export const NODES = 26;
const TAU = Math.PI * 2;
const EDGE = 60; // sejauh ini sasaran boleh berada di luar layar
const MAX = 4;
const NEAR = 430; // sejauh ini tentakelnya masih ikut mengetik bersama pengguna
const PULL = new Set(['lontar', 'ronta', 'seize', 'carry', 'tahan']); // yang menegang karena menarik beban
const FINGERS = 5, ORDER = [2, 0, 3, 1, 4]; // jari yang mengetuk bergantian, tidak berurutan seperti roda
const PRESS = .055, LIFT = .17; // detik turun dan naiknya satu jari
const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (x * 6 - 15) + 10);

// Seberapa turun sebuah jari, 0 sampai 1, menurut lama sejak ketukannya.
export const press = age => age < PRESS ? smooth(age / PRESS) : age < PRESS + LIFT ? 1 - smooth((age - PRESS) / LIFT) : 0;

// Satu sulur baru. base dan off: tumbuh dari sulur lain, sejauh off dari pangkalnya.
const sprig = (rand, i, more = {}) => ({side: rand() < .66 ? -1 : 1, far: 1.04 - .8 * rand() ** 1.7, lane: ((i * .618) % 1) * 1.3 - .15, vein: i % 5 === 0,
    seed: rand() * TAU, late: .42 * rand() ** 1.4, r: i % 5 === 0 ? 3 + 1.1 * rand() : 1.1 + 1.5 * rand(), curl: .5 + rand(), from: (rand() - .5) * 26, fork: rand() < .7 ? .25 + .6 * rand() : 0, out: rand() < .5 ? -1 : 1, drip: rand() < .3 ? 6 + 14 * rand() : 0,
    base: null, off: 0, len: 0, push: 0, peak: 0, span: 0, stiff: 16 + 34 * rand(), ...more});

// Jalur sulur yang mengerumuni tulisan, dalam tinggi baris: seluruhnya di bawah atau di atas barisnya.
const beside = (side, i) => { const k = (i * .618) % 1; return side > 0 ? 1.6 + 1.5 * k : -.6 - 1.5 * k; };

// Letak titik sejauh d dari pangkal sebuah sulur. Tidak bergantung pada panjang teks, jadi yang sudah menempel tidak pernah bergeser; hanya ujungnya yang memanjang.
export function vineAt(q, s, d, t) {
    const {y, h} = q.spot, lane = y + h * s.lane, [ox, oy] = s.base ? vineAt(q, s.base, s.off, t) : [q.aim[0] + s.from, q.aim[1] + (lane - q.aim[1]) * .55];
    const join = 1 - (1 - Math.min(1, d / 34)) ** 2, amp = h * (s.vein ? .16 : .34) * s.curl, free = s.base ? Math.min(1, d / 14) : .35 + .65 * join;
    return [ox + s.side * d + 3 * (Math.sin(d / 13 + s.seed * 3) - Math.sin(s.seed * 3)),
        oy + (lane - oy) * join + (amp * Math.sin(d / (17 + 13 * s.curl) + s.seed + t * .55) + 1.6 * Math.sin(d / 7 + s.seed * 2)) * free];
}

export class Reach {
    constructor(rand = Math.random) {
        Object.assign(this, {rand, t: 0, arms: [], line: null, lastKey: -9, lastTap: -9, finger: 0, tease: 1.6 + 1.2 * rand(), pranks: 0, trick: null});
    }

    // Ada ujung yang sedang bergerak walau semua tentakelnya menempel.
    get lively() { return this.arms.some(q => q.web || q.waves?.length || q.jolt > .06); }
    get busy() { return this.arms.some(q => q.tag !== 'under' && q.tag !== 'wild'); }
    // Bagian massa yang sedang berada di luar tubuh.
    get drawn() { return Math.min(1, this.arms.reduce((s, q) => s + (q.long ?? 0) * q.fat, 0) / 620); }

    // at: () => [x, y], dibaca terus supaya ujungnya menempel pada sasaran yang bergerak.
    // on: dipanggil sekali tepat saat ujungnya mengenai sasaran.
    shoot({at, hold = .4, fat = 1, on = null, tag = '', splay = 0, delay = 0, bend = 0, until = null, root = 2, more = {}}) {
        if (tag === 'tepi' && this.arms.length >= 3) return; // hanya sentuhan sambil lewat
        if (this.arms.length >= MAX) { // yang tanpa tugas mengalah pada yang bekerja
            const i = this.arms.findIndex(q => q.tag === 'wild' || q.tag === 'tepi');
            if (i >= 0) this.arms.splice(i, 1); else if (tag === 'wild') return;
        }
        const {rand} = this;
        this.arms.push({...more, root, at, hold, fat, on, until, tag, splay, delay, phase: 'go', k: 0, f: 0, held: 0, p: null, aim: null, open: 0,
            bend: (bend || (rand() < .5 ? -1 : 1)) * (.55 + .35 * rand()), tense: 0, seed: rand() * TAU, lag: null, jolt: 0, left: null,
            twigs: Array.from({length: 3}, (_, i) => ({u: .3 + .16 * i + .1 * rand(), side: rand() < .5 ? -1 : 1, long: 18 + 20 * rand(), r: .9 + .6 * rand(), curl: 1 + 1.5 * rand(), seed: rand() * TAU})),
            strands: Array.from({length: 17}, (_, i) => ({a: TAU * i / 17 + .3 * rand(), r: 1.5 + 1.5 * rand(), end: .82 + .18 * rand(),
                back: 10 + 26 * rand(), wide: (rand() - .5) * 2, fan: TAU * i / 17 + .5 * rand(), far: .45 + .55 * rand(), seed: rand() * TAU}))});
    }

    strike(x, y, on = null) { this.shoot({at: () => [x, y], hold: .3, on, tag: 'strike', splay: 17}); }

    // Memegang kursor dan membawanya. at adalah letak kursor; genggaman yang masih menempel dipakai lagi.
    get carrying() { return this.arms.some(q => q.tag === 'carry' && !q.rest && q.phase !== 'back'); }
    carry(at, on = null) {
        const q = this.arms.find(a => a.tag === 'carry' && a.phase !== 'back');
        if (!q) { this.shoot({at, hold: Infinity, fat: .8, on, tag: 'carry', splay: 11, root: 1}); return; }
        Object.assign(q, {at, hold: Infinity, rest: null});
        if (q.phase === 'hold') on?.(); else q.on = on;
    }
    // Belum langsung dilepas: klik berikutnya sering segera menyusul. Begitu pengguna menggerakkan tetikusnya, tentakelnya pergi.
    drop(after = 4) { for (const q of this.arms) if (q.tag === 'carry') { q.rest = [...q.at()]; q.hold = after; } }

    // Mencengkeram tepi sebuah kotak dari dua sisi; `on` dipanggil saat keduanya menempel.
    seize(rect, on, hold = .8) {
        let left = 2;
        [.18, .82].forEach((u, i) => this.shoot({at: () => [rect.x + rect.width * u, rect.y + 4], hold, fat: .85, delay: i * .09, bend: i ? 1 : -1,
            tag: 'seize', splay: 22, on: () => { if (--left === 0) on?.(); }}));
    }

    // line: {x, y, w, h} kotak tulisan yang sudah diketik; kursor teks ada di ujung kanannya.
    // from: letak badannya bila yang mengetik adalah pengguna. Tentakelnya lalu datang dari sisi tempat badannya berada dan tidak pernah melintasi tulisannya.
    typed(line, from = null) {
        const gap = this.t - this.lastKey;
        this.line = line; this.lastKey = this.t; this.shy = !!from;
        if (gap < 2) this.tease -= Math.min(gap, .6);
        for (const q of this.arms) {
            if (q.tag === 'cover' && q.phase === 'hold') { q.flinch = 1; if (q.held > 2.4) q.hold = Math.min(q.hold, .2); } // tersentak tiap ketikan, baru mengalah kalau terus diusir
            if (q.tag === 'usil') q.jolt = Math.max(q.jolt, .6);
        }
        const arm = this.arms.find(q => q.tag === 'under' && q.phase !== 'back'), side = from ? this._side(from) : 0, close = !from || Math.hypot(from.x - line.x - line.w, from.y - line.y) < NEAR;
        if (from && (!side || !close || arm && arm.side !== side)) { if (arm) arm.hold = 0; }
        else if (!arm)
            this.shoot({at: () => [this.line.x + this.line.w + 12, side < 0 ? this.line.y - 24 : this.line.y + this.line.h + (side ? 26 : 7)], hold: Infinity, fat: .6, tag: 'under', root: 3, more: {side, tips: Array(FINGERS).fill(9), waves: [], bob: 0, push: 0}});
        this.tap();
        if (from && side && close && this.tease <= 0 && line.w > 40) { this.tease = 3.5 + 3 * this.rand(); this.prank(side); }
    }

    // Sisi baris tempat badannya berada: 1 di bawah, -1 di atas, 0 bila badannya sedang menimpa tulisannya.
    _side({x, y}) {
        const {line: l} = this, mid = y >= l.y + l.h / 2 ? 1 : -1;
        return Math.abs(y - l.y - l.h / 2) > 48 || x > l.x + l.w + 90 || x < l.x - 90 ? mid : 0;
    }
    // Menjaga satu titik tentakel tetap di luar tulisan pengguna. Melandai di kedua ujung barisnya, jadi lengkungnya tidak patah.
    _clear(p, side) {
        const {line: l} = this, out = Math.max(l.x - 4 - p.x, p.x - l.x - l.w - 10, 0); if (out >= 40) return;
        const gap = 16 - out / 40 * (l.h + 60);
        p.y = side > 0 ? Math.max(p.y, l.y + l.h + gap) : Math.min(p.y, l.y - gap);
    }

    // Usil di sekitar tulisan pengguna, tidak pernah di atasnya: mencolek kursornya, menghadang di depan lalu kabur, menelusuri barisnya, atau mengerumuninya.
    prank(side = 1, kind = null) {
        const {rand} = this, all = ['colek', 'hadang', 'telusur', 'kerumun'].filter(k => k !== this.trick), t0 = this.t + .4, l = () => this.line, edge = () => l().x + l().w, y = far => side > 0 ? l().y + l().h + far : l().y - far;
        this.trick = kind ?? all[Math.floor(rand() * all.length)]; this.pranks++;
        if (this.trick === 'kerumun') { this.cover(side); return; }
        const more = {side}, base = {tag: 'usil', fat: .55, root: 1, splay: 8, more};
        if (this.trick === 'colek') this.shoot({...base, hold: 2.6, at: () => [edge() + 24, y(26 - 22 * Math.abs(Math.sin((this.t - t0) * 5.5)))]});
        else if (this.trick === 'telusur') this.shoot({...base, hold: 3.2, at: () => [l().x + l().w * (.5 + .5 * Math.cos((this.t - t0) * 2)), y(20 + 3 * Math.sin(this.t * 9))]});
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

    // Mengerumuni tulisan dari satu sisi: menempel di dekatnya, lalu sulurnya merambat sepanjang baris ke dua arah dengan kecepatan masing-masing.
    cover(side = 1) {
        if (!this.line) return;
        const {rand} = this, spot = {...this.line}, web = Array.from({length: Math.round(Math.min(64, 26 + spot.w / 9))}, (_, i) => sprig(rand, i, {lane: beside(side, i)})), at = [spot.x + spot.w * .64, side > 0 ? spot.y + spot.h * 2.5 : spot.y - spot.h * 1.5];
        // Tempat menempelnya tetap. Hanya panjang tulisannya yang diikuti, selama pengguna masih di baris itu.
        const box = () => { if (Math.abs(this.line.y - spot.y) < 4 && Math.abs(this.line.x - spot.x) < 4) spot.w = this.line.w; return spot; };
        this.shoot({at: () => at, hold: 3.6 + 2.2 * rand(), tag: 'cover', more: {side, web, box, spot, edge: null, flinch: 0}});
    }

    // Tiap sulur memanjang sendiri mengejar ujung tulisan. Tulisan yang bertambah juga menumbuhkan tunas baru dari sulur yang sudah menempel.
    _creep(q, dt) {
        const {rand} = this, b = q.box(), [rx] = q.aim, left = Math.max(b.x - 6, rx - 294), right = Math.min(b.x + b.w + 8, rx + 380), going = q.hold > 0;
        q.edge ??= right;
        while (going && q.open > .5 && right - q.edge > 14) {
            const old = q.web.filter(s => s.side > 0 && s.len > 26 && (s.base?.base ?? null) === null), base = old[Math.floor(rand() * old.length)];
            q.edge += 14;
            for (let n = 0; base && n < 2 && q.web.length < 104; n++) q.web.push(sprig(rand, q.web.length, {side: 1, lane: beside(q.side, q.web.length), base, off: base.len * (.72 + .22 * rand()), span: 40 + 60 * rand(), late: 0, from: 0}));
        }
        if (!going) for (let i = q.web.length - 1; i >= 0; i--) { // surut lewat jalan yang sama: tunasnya dulu, dan induknya menunggu sampai tunasnya habis
            const s = q.web[i], deep = s.base ? s.base.base ? 2 : 1 : 0, grow = Math.max(0, Math.min(1, deep ? (q.open - .7 + .2 * (2 - deep)) / (.1 + .2 * (2 - deep)) : q.open * 1.42 - s.late)), g = grow * grow * (3 - 2 * grow);
            s.len = Math.min(s.len, Math.max(s.peak * g, s.keep ?? 0, s.len - 1500 * dt)); s.keep = 0; // yang tadi menunggu tunasnya menyusut cepat, tidak sekaligus
            if (s.base && s.len > .5) s.base.keep = Math.max(s.base.keep ?? 0, s.off);
        } else for (const s of q.web) {
            const grow = Math.max(0, Math.min(1, q.open * 1.42 - s.late)), g = grow * grow * (3 - 2 * grow);
            const root = s.base ? vineAt(q, s.base, s.off, 0)[0] : rx + s.from, far = Math.max(0, s.base ? Math.min(s.span, right - root) : s.side < 0 ? root - rx + (rx - left) * s.far : rx + (right - rx) * s.far - root);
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

    // Lenturnya: tiap ruas menyusul letak semestinya dengan pegas, makin ke ujung makin terlambat, jadi belalainya mencambuk dan masih bergoyang sesudah menempel. Hasil: panjangnya.
    _whip(q, dt, d, ux, uy) {
        const {p} = q, n = NODES - 1, t = this.t, held = q.phase === 'hold', taut = PULL.has(q.tag) ? q.tense : .35 * q.tense, slack = held ? 1 - taut : .4, lag = q.lag ??= p.map(() => [0, 0, 0, 0, 0, 0, false]);
        q.jolt *= Math.exp(-dt * 4.2);
        const flick = q.phase === 'go' ? 1 : q.phase === 'back' ? -.7 : 0, free = Math.sin(Math.PI * q.k), size = Math.min(1, d / 150);
        for (let i = 0; i <= n; i++) {
            const u = i / n, mid = Math.sin(Math.PI * u), s = lag[i], pin = held ? mid : u * Math.min(1, 6 * (1 - q.k)); // ujung yang menempel dan pangkalnya tidak bergeser
            const wave = flick * free * 26 * size * u * Math.sin(u * 5.2 - q.k * 7.5 + 1) * q.bend + (held ? 13 * size * q.jolt * mid * Math.sin(u * 9 + t * 27) * (1 - .5 * u) + slack * 7 * size * mid * (Math.sin(t * 1.5 + q.seed + u * 3) + .5 * Math.sin(t * 2.6 + q.seed * 2 - u * 5)) : 0);
            const x = p[i].x - uy * wave, y = p[i].y + ux * wave + slack * Math.min(16, d * .07) * mid * (held ? 1 : q.k); // yang kendur melendut
            if (!s[6]) { s[0] = x; s[1] = y; s[6] = true; }
            const stiff = 1500 - 1150 * u, damp = 2 * Math.sqrt(stiff) * (.62 + .2 * u);
            for (let k = 0, m = Math.max(1, Math.ceil(dt / .012)), h = dt / m; k < m; k++) { s[2] = (s[2] + (x - s[0]) * stiff * h) / (1 + damp * h); s[3] = (s[3] + (y - s[1]) * stiff * h) / (1 + damp * h); s[0] += s[2] * h; s[1] += s[3] * h; }
            const ex = s[0] - x, ey = s[1] - y, e = Math.hypot(ex, ey), most = 46 * size, k = e > most ? most / e : 1;
            if (k < 1) { s[0] = x + ex * k; s[1] = y + ey * k; }
            p[i].x = x + ex * k * pin; p[i].y = y + ey * k * pin;
        }
        let long = 0; for (let i = 1; i <= n; i++) long += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
        q.thin = 1 - .3 * taut * Math.min(1, d / 160); // menarik beban: menipis
        return long;
    }

    _arm(q, dt, veno) {
        if ((q.delay -= dt) > 0) return;
        q.tune?.(q);
        const c = veno.spine[q.root] ?? veno.spine[2], to = q.at(), b = veno.world?.bounds;
        // Sasaran yang jauh di luar layar membuat belalainya melar jadi batang lurus yang kaku.
        const goal = b ? [Math.max(b.x - EDGE, Math.min(b.x + b.width + EDGE, to[0])), Math.max(b.y - EDGE, Math.min(b.y + b.height + EDGE, to[1]))] : to;
        q.aim ??= [...goal];
        const f = q.tag === 'under' ? 1 - Math.exp(-dt * 9) : 1; // ujungnya merayap mengejar kursor teks
        q.aim[0] += (goal[0] - q.aim[0]) * f; q.aim[1] += (goal[1] - q.aim[1]) * f;
        const dx = q.aim[0] - c.x, dy = q.aim[1] - c.y, d = Math.hypot(dx, dy) || 1;
        const ease = r => 1 - Math.exp(-dt * r);
        if (q.phase === 'go') { // mengumpul pelan, melesat, lalu mengerem sebelum menyentuh
            q.k = Math.min(1, q.k + dt * (q.fast ?? 1) / (.36 + d / 1150)); q.f = smooth(q.k);
            if (q.k >= 1) { q.jolt = 1; q.phase = 'hold'; q.on?.(); q.on = null; }
        } else if (q.phase === 'hold') {
            q.held += dt; q.hold -= dt;
            if (q.web) { q.open = q.hold > 0 ? Math.min(1, q.open + dt / 1.1) : q.open - dt / .75; q.flinch *= 1 - ease(7); this._creep(q, dt); } // merambat pelan, dan surutnya juga sulur demi sulur
            else q.open += (1 - q.open) * ease(10); q.tense += (1 - q.tense) * ease({seize: 5, lontar: 9, ronta: 9}[q.tag] ?? 2.5);
            if (q.tag === 'under' && (this.t - this.lastKey > 1.6 || q.side && this._side(c) !== q.side)) q.hold = 0;
            if (q.until?.() || q.rest && Math.hypot(to[0] - q.rest[0], to[1] - q.rest[1]) > 14) q.hold = 0;
            if (q.hold <= 0 && !(q.web && q.open > 0)) { q.left = [...q.aim]; q.phase = 'back'; q.k = 1; q.open = Math.max(0, q.open); }
        } else {
            q.open *= 1 - ease(14); q.tense *= 1 - ease(3);
            const cling = q.splay && !q.even && !q.tips && !q.web && q.tag !== 'ronta' && q.k > .73 ? .4 : 1.15; // ujungnya enggan lepas, lalu menyentak pulang
            q.k = Math.max(0, q.k - dt * cling * (q.fast ?? 1) / (.3 + d / 1500)); q.f = smooth(q.k);
            if (q.k <= 0) { q.phase = 'gone'; q.long = 0; return; }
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
        // Lengkung kubik: keluar menyamping dari massa, lalu melengkung masuk ke sasaran.
        const bow = q.bend * (1 - (PULL.has(q.tag) ? .85 : .5) * q.tense) * Math.min(1, d / 130), ca = Math.cos(bow), sa = Math.sin(bow);
        const h1 = d * .42, h2 = d * .3, ux = dx / d, uy = dy / d;
        const x1 = c.x + (ux * ca - uy * sa) * h1, y1 = c.y + (uy * ca + ux * sa) * h1;
        const cb = Math.cos(bow * .8), sb = Math.sin(bow * .8), x2 = tx - (ux * cb + uy * sb) * h2, y2 = ty - (uy * cb - ux * sb) * h2;
        const path = q.path?.(); // bentuknya ditentukan sendiri, bukan satu lengkung
        const p = q.p ??= Array.from({length: NODES}, () => ({x: c.x, y: c.y}));
        let long = 0;
        for (let i = 0; i < NODES; i++) {
            const t = i / (NODES - 1) * q.f, s = 1 - t, a = s * s * s, b = 3 * s * s * t, e = 3 * s * t * t, g = t * t * t;
            p[i].x = a * c.x + b * x1 + e * x2 + g * tx; p[i].y = a * c.y + b * y1 + e * y2 + g * ty;
            if (path) [p[i].x, p[i].y] = path(t);
            if (q.waves?.length) { let w = 0; const u = i / (NODES - 1); for (const g of q.waves) w += Math.exp(-(((u - 1 + g * 2.3) / .09) ** 2)) * (1 - 2 * g); w *= 8 * Math.min(1, (1 - u) * 6) * Math.min(1, u * 4); p[i].x -= uy * w; p[i].y += ux * w; }
            if (i) long += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
        }
        if (!path && !q.even && !q.tips && !q.web) long = this._whip(q, dt, d, ux, uy);
        if (q.side) for (const o of p) this._clear(o, q.side); // lengkung dan cambukannya pun tidak menyentuh tulisan pengguna
        q.long = long;
    }
}
