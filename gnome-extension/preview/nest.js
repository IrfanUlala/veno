// Urat simbiot yang bercabang, dan sarang di pojok layar yang dianyam dari urat yang sama.
// Setiap ruas: {x0,y0,x1,y1,r0,r1,s}; `s` adalah jarak dari pangkal, dipakai untuk pertumbuhan.
export const NEST = 340;     // sisi kanvas sarang
export const LAIR = 82;      // jarak tempat berdiam dari kedua tepi layar
export const WEAVE = 12.5, SWALLOW = 7.5; // detik menganyam dan menelannya
const CORDS = 12;     // urat utama
const THROW = .24, BITE = .3; // bagian awal sebuah urat: tentakel melempar; dan saat ditelan: menggigit dan menarik sebelum tercabut
const REST = 1.3;     // detik sampai urat yang baru menempel atau dipetik tenang lagi
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

export function vein(rand, x, y, a, len, r, out = [], s = 0, depth = 0) {
    const n = Math.max(2, Math.ceil(len / 9));
    for (let i = 0; i < n; i++) {
        a += (rand() - .5) * .55;
        const nx = x + Math.cos(a) * 9, ny = y + Math.sin(a) * 9;
        out.push({x0: x, y0: y, x1: nx, y1: ny, r0: r * (1 - i / n) + .3, r1: r * (1 - (i + 1) / n) + .3, s});
        x = nx; y = ny; s += 9;
        if (depth < 2 && i > 0 && i < n - 1 && rand() < .42)
            vein(rand, x, y, a + (rand() < .5 ? -1 : 1) * (.45 + .6 * rand()), (len - i * 9) * (.45 + .4 * rand()), r * .7 * (1 - i / n) + .3, out, s, depth + 1);
    }
    return out;
}

// Letak pojok: titik sudut, arah ke dalam layar, dan kiri atas kanvas sarangnya.
export function spot(corner, b) {
    const right = corner & 1, low = corner & 2, x = right ? b.x + b.width : b.x, y = low ? b.y + b.height : b.y;
    return {x, y, sx: right ? -1 : 1, sy: low ? -1 : 1, left: right ? x - NEST : x, top: low ? y - NEST : y};
}

export class Nest {
    // corner: 0 kiri atas, 1 kanan atas, 2 kiri bawah, 3 kanan bawah
    constructor(corner, rand = Math.random) {
        this.corner = corner;
        this.grow = 0;
        this.eaten = 0; // 0 utuh .. 1 habis tersedot
        Object.assign(this, {rand, t: 0, live: -9, news: [], mouth: [LAIR, LAIR], seen: 0, itch: 5});
        this.segs = this._weave(rand);
        // gone: putus, age: sejak putus, q: panjang yang tampak, d: geseran kedua ujung (kini dan tujuan)
        for (const s of this.segs) Object.assign(s, {gone: false, age: 0, lag: [0, 0], q: 1, d: [0, 0, 0, 0], to: [0, 0, 0, 0]});
        this.torn = 0; this.quiet = 99; this.fall = 0; this.busy = false;
    }

    // Ada yang bergerak, jadi gambarnya perlu diperbarui.
    get stirring() { return this.busy || this.t - this.live < REST + .1; }
    get broken() { return this.torn > 0 || this.fall > 0 || this.busy; }

    place(b) {
        return spot(this.corner, b);
    }

    // Jarak titik layar ke urat terdekat yang masih utuh.
    near(x, y, b) {
        const p = this.place(b), u = (x - p.x) * p.sx, v = (y - p.y) * p.sy;
        let best = Infinity;
        for (const s of this.segs) if (!s.gone && s.at < this.grow) best = Math.min(best, Math.hypot((s.x0 + s.x1) / 2 - u, (s.y0 + s.y1) / 2 - v) - s.r0);
        return best;
    }

    // Gesekan dari satu titik layar ke titik lain memutus urat yang dilewatinya. Hasil: banyaknya yang putus.
    cut(xa, ya, xb, yb, b) {
        const p = this.place(b), ua = (xa - p.x) * p.sx, va = (ya - p.y) * p.sy, ub = (xb - p.x) * p.sx, vb = (yb - p.y) * p.sy;
        const dx = ub - ua, dy = vb - va, inv = 1 / (dx * dx + dy * dy + 1e-6), hits = [];
        const from = (u, v) => { const t = Math.max(0, Math.min(1, ((u - ua) * dx + (v - va) * dy) * inv)); return Math.hypot(u - ua - dx * t, v - va - dy * t); };
        for (const s of this.segs) {
            if (s.gone || s.at > this.grow) continue;
            const u = (s.x0 + s.x1) / 2, v = (s.y0 + s.y1) / 2;
            if (from(u, v) < 6 + Math.max(s.r0, s.r1) * .4) { s.gone = true; s.age = 0; hits.push([u, v]); }
        }
        if (!hits.length) return 0;
        for (const s of this.segs) if (!s.gone) for (let e = 0; e < 2; e++) { // ujung yang baru putus mengerut menjauhi lukanya
            const u = e ? s.x1 : s.x0, v = e ? s.y1 : s.y0;
            for (const [hu, hv] of hits) {
                const x = u - hu, y = v - hv, d = Math.hypot(x, y) || 1;
                if (d < 34) { const f = 9 * (1 - d / 34) ** 2 / d; s.to[e * 2] += x * f; s.to[e * 2 + 1] += y * f; }
            }
            const l = Math.hypot(s.to[e * 2], s.to[e * 2 + 1]);
            if (l > 14) { s.to[e * 2] *= 14 / l; s.to[e * 2 + 1] *= 14 / l; }
        }
        this._loosen();
        this.quiet = 0; this.busy = true;
        return hits.length;
    }

    // Urat yang tidak lagi tersambung ke tepi layar ikut jatuh.
    _loosen() {
        const key = (u, v) => `${Math.round(u * 4)},${Math.round(v * 4)}`, at = new Map(), queue = [];
        for (const s of this.segs) {
            s.held = false;
            if (s.gone) continue;
            for (const k of [key(s.x0, s.y0), key(s.x1, s.y1)]) { if (!at.has(k)) at.set(k, []); at.get(k).push(s); }
            if (Math.min(s.x0, s.y0, s.x1, s.y1) < 7) { s.held = true; queue.push(s); }
        }
        while (queue.length) { const s = queue.pop(); for (const k of [key(s.x0, s.y0), key(s.x1, s.y1)]) for (const o of at.get(k)) if (!o.held) { o.held = true; queue.push(o); } }
        let gone = 0, all = 0;
        for (const s of this.segs) {
            if (!s.gone && !s.held) { s.gone = true; s.age = 0; }
            if (s.at <= this.grow) { all++; if (s.gone) gone++; }
        }
        this.torn = all ? gone / all : 0;
    }

    // Hasil: true selama masih ada yang tersisa. Yang runtuh jatuh dan mencair.
    step(dt) {
        this.quiet += dt; this.t += dt;
        if (this.seen !== this.grow + this.eaten) { this.seen = this.grow + this.eaten; this.live = this.t; for (const c of this.cords) if (c.landed < 0 && this.grow >= c.at + c.span) { // mendarat: urat di sebelahnya ikut bergetar
            c.landed = this.t; if (c.kind === 'main' && this.grow < 1) { this.news.push(c); for (const o of this.cords) if (o.kind === 'main' && o.i === c.i - 1 && this.t - o.landed > .6) this.twang(o); }
        } }
        for (const c of this.cords) if (c.pull > 0 && !c.held) { c.pull = c.pull < .02 ? 0 : c.pull * Math.exp(-dt * 16); this.live = this.t; }
        if (!this.busy) return true;
        this.busy = this.fall > 0;
        if (this.fall > 0) this.fall += dt;
        for (const s of this.segs) {
            if (s.gone) { if (s.age < 2) { s.age += dt; this.busy = true; } }
            else if (s.q < 1) { s.q = Math.min(1, s.q + dt / .35); this.busy = true; }
            for (let i = 0; i < 4; i++) { const g = s.to[i] - s.d[i]; if (Math.abs(g) > .05) { s.d[i] += g * (1 - Math.exp(-dt * 14)); this.busy = true; } }
        }
        return this.fall < 2;
    }

    collapse() { // yang jauh dari pojok lepas lebih dulu
        // Tundaannya dihitung per ujung, bukan per ruas, supaya uratnya melar sebagai satu lendir dan tidak pecah.
        const late = (u, v) => .75 * Math.max(0, 1 - Math.hypot(u, v) / 300) + .12 * Math.sin(u * .045) * Math.sin(v * .06 + 1);
        for (const s of this.segs) if (!s.gone) { s.gone = true; s.age = 0; s.lag = [late(s.x0, s.y0), late(s.x1, s.y1)]; }
        this.fall = .001; this.busy = true;
    }

    // Menambal: urat yang putus tumbuh lagi, mulai dari pojok.
    mend(dt) {
        if (this.torn <= 0) return false;
        this.fix = (this.fix ?? 0) + dt * 130;
        const lost = this.segs.filter(s => s.gone && s.age > .7).sort((a, b) => a.at - b.at);
        for (const s of lost.slice(0, Math.floor(this.fix))) { s.gone = false; s.q = 0; s.age = 0; }
        this.fix %= 1; this.busy = true;
        for (const s of this.segs) for (let i = 0; i < 4; i++) s.to[i] *= Math.exp(-dt * 2);
        this.torn = this.segs.filter(s => s.gone).length / this.segs.length;
        return true;
    }

    // Koordinat (u, v) dihitung dari pojok ke arah dalam layar. Urutan uratnya sama dengan urutan menganyam; menelannya dari yang terakhir.
    // Tiap urat: pts titik-titiknya saat tenang, at dan span: kapan dan berapa lama ia dibuat (menurut grow), eat dan chew: ditelan (menurut eaten).
    _weave(rand) {
        const cords = [], add = (kind, pts, r, at, span, eat, chew, more = {}) => { const c = {kind, pts, r, at, span, eat, chew, seed: rand() * 9, front: false, landed: -9, pluck: -9, pull: 0, held: false, ...more}; cords.push(c); return c; };
        for (const flip of [0, 1]) { // kerak: daging tebal yang merembes di kedua tepi layar
            const pts = [], r = []; for (let d = 0; d <= 238; d += 14) { const w = 1 + 3 * rand(); pts.push(flip ? [w, d] : [d, w]); r.push((24 * (1 - d / 262) ** 1.3 + 2) * (.8 + .4 * rand())); }
            add('crust', pts, r, 0, .3, .64, .36);
        }
        // Urat utama membentang dari satu tepi ke tepi lain, melendut ke arah pojok. Dilempar bergantian dari kiri dan kanan.
        const mains = [];
        for (let i = 0; i < CORDS; i++) {
            const a = 46 + i * 14.5 + 11 * rand(), b = 46 + i * 14.5 + 11 * rand(), sag = .5 + .5 * rand(), cx = a * .5 * sag, cy = b * .5 * sag, w = .9 + 1.7 * rand(), pts = [], r = [];
            for (let k = 0; k <= 14; k++) { const t = k / 14, u = 1 - t, j = k % 14 ? 2 : 0; pts.push([u * u * a + 2 * u * t * cx + (rand() - .5) * j, t * t * b + 2 * u * t * cy + (rand() - .5) * j]); r.push(w + 5.5 * Math.abs(2 * t - 1) ** 4); }
            if (i % 2) { pts.reverse(); r.reverse(); }
            const at = .14 + .6 * i / (CORDS - 1), eat = .02 + .52 * (CORDS - 1 - i) / (CORDS - 1), c = add('main', pts, r, at, .13, eat, .2, {i, front: i === 7 || i === 10}), old = mains.at(-1);
            mains.push(c);
            if (!old) continue;
            const side = (c, k) => c.i % 2 ? c.pts[14 - k] : c.pts[k]; // k dihitung dari tepi yang sama untuk keduanya
            for (const end of [0, 1]) { // selaput di antara dua urat, dekat tempat menempelnya
                const web = [], r = []; for (let k = 0; k < 3; k++) { const p = side(old, end ? 14 - k : k), q = side(c, end ? 14 - k : k), d = Math.hypot(p[0] - q[0], p[1] - q[1]); for (const t of [.12, .5, .88]) { web.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); r.push(d * (.36 - .06 * k) * (t === .5 ? .85 : 1)); } }
                add('web', web, r, at + .15, .08, eat, .07);
            }
            for (let j = 0; j < 2; j++) { // sambungan silang
                const k = 2 + Math.floor(rand() * 10), m = Math.max(1, Math.min(13, k + Math.floor(rand() * 5) - 2)), p = side(old, k), q = side(c, m), bend = 5 * (rand() - .5);
                add('link', [p, [(p[0] + q[0]) / 2 + bend, (p[1] + q[1]) / 2 - bend], q], [2.5, .9, 2.5], at + .15 + .02 * j, .06, eat, .035);
            }
        }
        for (let i = 0; i < 10; i++) { // akar bercabang menjalar keluar dari kerak
            const d = 80 + 140 * rand(), edge = i % 2, a = edge ? .15 + .9 * rand() : Math.PI / 2 - .15 - .9 * rand();
            const twig = vein(rand, edge ? 0 : d, edge ? d : 0, a, 32 + 40 * rand(), 2.8), runs = [];
            for (const q of twig) { const last = runs.at(-1); if (last && last.pts.at(-1)[0] === q.x0 && last.pts.at(-1)[1] === q.y0) { last.pts.push([q.x1, q.y1]); last.r.push(q.r1); } else runs.push({pts: [[q.x0, q.y0], [q.x1, q.y1]], r: [q.r0, q.r1], s: q.s}); }
            const total = Math.max(...twig.map(q => q.s)) + 9; for (const q of runs) add('root', q.pts, q.r, .8, .19, 0, .12, {from: q.s, total}); // satu akar tumbuh dan menyusut menurut jarak dari pangkalnya, jadi cabangnya tidak pernah lepas
        }
        cords.sort((a, b) => a.at - b.at || b.eat - a.eat);
        this.cords = cords;
        const segs = [];
        for (const c of cords) if (c.kind !== 'web') c.segs = c.pts.slice(1).map((p, k) => { const o = c.pts[k], g = {x0: o[0], y0: o[1], x1: p[0], y1: p[1], r0: c.r[k], r1: c.r[k + 1], at: c.at + c.span}; segs.push(g); return g; });
        return segs;
    }

    // Ujung urat yang sedang ditarik tentakelnya: dari titik tempel pertama, melewati badannya, ke tepi seberang.
    tip(c) {
        const [a, b] = [c.pts[0], c.pts.at(-1)], u = clamp((this.grow - c.at) / c.span, 0, 1), t = smooth((u - THROW) / (1 - THROW)), o = 1 - t, m = this.mouth, x = 1.5 * m[0] - .25 * (a[0] + b[0]), y = 1.5 * m[1] - .25 * (a[1] + b[1]);
        return [o * o * a[0] + 2 * o * t * Math.max(8, x) + t * t * b[0], o * o * a[1] + 2 * o * t * Math.max(8, y) + t * t * b[1]];
    }
    // Ujung kerak yang sedang dioleskan sepanjang salah satu tepi layar.
    smear(flip) { const c = this.cords.filter(q => q.kind === 'crust')[flip], n = c.pts.length - 1, far = (1 - (1 - clamp((this.grow - c.at) / c.span, 0, 1)) ** 1.6) * n, [u, v] = c.pts[Math.min(n, Math.round(far))]; return flip ? [u + 9, far * 14 + 8] : [far * 14 + 8, v + 9]; }
    // Tengah urat yang sedang diuji kekuatannya.
    middle(c) { const p = c.pts[7]; return [p[0] + 17 * c.pull, p[1] + 17 * c.pull]; } // selalu menjauhi pojok
    // Tengah urat yang sedang ditarik ke mulut.
    grip(c) { const p = c.pts[7], t = smooth((this.eaten - c.eat) / c.chew / BITE), m = this.mouth; return [p[0] + (m[0] - p[0]) * t, p[1] + (m[1] - p[1]) * t]; }

    // Tidak berubah lagi sampai ada yang mengganggunya, jadi gambarnya boleh disimpan.
    settled(c) { return !c.pull && c.landed >= 0 && this.grow >= c.at + c.span && this.t - c.landed > REST && this.t - c.pluck > REST && !(this.eaten > c.eat); }
    // Dipetik: bergetar sebentar.
    twang(c) { c.pluck = this.t; this.live = this.t; }

    // Bentuk urat saat ini: daftar potongan [[u, v, jari-jari], …], atau null bila belum ada atau sudah tertelan.
    shape(c) {
        const g = (this.grow - c.at) / c.span, e = this.eaten > c.eat ? (this.eaten - c.eat) / c.chew : 0;
        if (g <= 0 || e >= 1) return null;
        const n = c.pts.length - 1, t = this.t;
        if (c.kind === 'web') { const k = smooth(g) * (1 - smooth(e)); return this.broken ? null : [c.pts.map((p, i) => [p[0], p[1], c.r[i] * k]).filter((p, i) => p[2] > .7 * c.r[i])]; } // butir yang mengecil dibuang, supaya tidak tertinggal sebagai bercak
        if (this.broken) return this._pieces(c);
        if (c.kind === 'main') {
            const at = u => { const q = clamp(u, 0, 1) * n, k = Math.min(n - 1, Math.floor(q)), f = q - k, [a, b] = [c.pts[k], c.pts[k + 1]]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, c.r[k] + (c.r[k + 1] - c.r[k]) * f]; };
            const [A, B] = [c.pts[0], c.pts[n]], len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
            if (g < 1) { // ditarik: tegang dari titik tempelnya ke ujung tentakel, makin panjang makin tipis
                if (g <= THROW) return null;
                const E = this.tip(c), dx = E[0] - A[0], dy = E[1] - A[1], d = Math.hypot(dx, dy) || 1, thin = clamp(Math.sqrt(70 / (d + 20)), .55, 1.2);
                return [c.pts.map((_, i) => { const u = i / n, w = Math.sin(Math.PI * u) * (4 * Math.sin(t * 17 + u * 5) * (1 - g) + 5); return [A[0] + dx * u - dy / d * w * (c.i % 2 ? 1 : -1), A[1] + dy * u + dx / d * w * (c.i % 2 ? 1 : -1), (2.3 + (5 + 4 * Math.exp(-9 * Math.max(0, g - THROW))) * (1 - u) ** 5 + 1.6 * u ** 4) * thin * (1 + .55 * Math.exp(-(((u - (t * 1.5 + c.seed) % 1.3 + .15) / .1) ** 2)))]; })]; // gumpalan bahannya mengalir dari badan ke ujung urat
            }
            if (!e) { // baru menempel: melecut, lalu mengendur ke bentuk tenangnya
                const a = c.landed < 0 ? 0 : t - c.landed, b = t - c.pluck, slack = a > REST ? 1 : 1 - Math.exp(-4.6 * a) * Math.cos(13 * a), hum = b > REST ? 0 : 6 * Math.exp(-3.6 * b) * Math.sin(21 * b);
                return [c.pts.map((p, i) => { const u = i / n, m = Math.sin(Math.PI * u) * hum, splash = 1 + (a > REST ? 0 : 1.3 * Math.exp(-5 * a) * u ** 6), give = Math.sin(Math.PI * u) ** 1.5 * 17 * c.pull, x = A[0] + (B[0] - A[0]) * u, y = A[1] + (B[1] - A[1]) * u; return [x + (p[0] - x) * slack - (B[1] - A[1]) / len * m + give, y + (p[1] - y) * slack + (B[0] - A[0]) / len * m + give, c.r[i] * splash]; })];
            }
            // Ditelan: tengahnya digigit dan ditarik ke mulut, ujungnya tercabut satu per satu, lalu kedua kakinya terseruput sambil melecut.
            const M = this.grip(c), mid = c.pts[7], out = [];
            for (const [side, rip] of [[-1, BITE], [1, BITE + .14]]) {
                const k = clamp((e - rip) / (1 - rip), 0, 1) ** 1.35, left = 1 - k, leg = [], stretch = 1 - .3 * smooth(e / BITE) * (1 - k);
                if (left < .04) continue;
                for (let i = 0; i <= 9; i++) {
                    const u = i / 9 * left, p = at(.5 + side * .5 * u), w = (1 - u) ** 1.4, whip = 15 * Math.sin(Math.PI * Math.min(1, k * 1.15)) * (i / 9) ** 1.5 * Math.sin(i * .75 - e * 24), lump = 1 + .75 * Math.exp(-(((i / 9 - ((1 - e * 2.6 % 1))) / .13) ** 2)); // lump: gumpalan yang mengalir ke mulutnya
                    const x = p[0] + (M[0] - mid[0]) * w, y = p[1] + (M[1] - mid[1]) * w;
                    leg.push([x + whip * (B[1] - A[1]) / len * side, y - whip * (B[0] - A[0]) / len * side, (k > 0 ? Math.min(p[2], 2.7) * (1 - .8 * (i / 9) ** 3) : p[2]) * stretch * lump]);
                }
                out.push(leg);
            }
            return out;
        }
        // Kerak merembes keluar dari pojok dan ditelan dari ujungnya; akar dan sambungan memanjang lalu menyusut di jalurnya sendiri.
        const crust = c.kind === 'crust', far = c.kind === 'root' ? Math.min(n, (smooth(g) * (1 - smooth(e)) * c.total - c.from) / 9) : (g < 1 ? crust ? 1 - (1 - g) ** 1.6 : smooth(g) : 1) * (1 - (crust ? smooth(e / .8) : smooth(e))) * n, pts = [];
        for (let i = 0; far > 0 && i <= n && i - far < 1; i++) { const f = Math.min(1, far - i + 1), o = c.pts[Math.max(0, i - 1)], p = c.pts[i], k = i ? f : 1, end = crust ? smooth((far - i + 1.2) / 3) : 1; pts.push([o[0] + (p[0] - o[0]) * k, o[1] + (p[1] - o[1]) * k, c.r[i] * end * (crust && g < 1 ? 1 + .14 * Math.sin(i * 1.3 - t * 6) : 1) * (crust ? 1 - smooth((e - .55) / .45) : 1)]); }
        const runs = pts.length > 1 ? [pts] : [];
        if (crust && e > .04) { // isinya mengalir ke mulut lewat satu untaian tebal
            const k = smooth(e / .22), m = this.mouth, o = pts[Math.min(pts.length - 1, Math.round(2 + far * .35))] ?? c.pts[0], w = 7.5 * k * (1 - smooth((e - .72) / .28)), h = c.pts[n][0] > c.pts[n][1] ? 1 : -1;
            if (w > .4) runs.push(Array.from({length: 10}, (_, i) => { const u = i / 9 * k, b = 12 * Math.sin(Math.PI * u) * h; return [o[0] + (m[0] - o[0]) * u + b, o[1] + (m[1] - o[1]) * u - b, w * (1 + .4 * Math.sin(u * 9 - t * 15)) * (1 - .25 * Math.sin(Math.PI * u)) + .4]; }));
        }
        return runs;
    }
    // Sarang yang robek: potongan yang masih tersambung, dengan ujung yang mengerut.
    _pieces(c) {
        const runs = []; let run = null;
        for (const s of c.segs) {
            if (s.gone || s.at > this.grow) { run = null; continue; }
            if (!run) runs.push(run = [[s.x0 + s.d[0], s.y0 + s.d[1], s.r0]]);
            const [x, y] = run.at(-1); run.push([x + (s.x1 + s.d[2] - x) * s.q, y + (s.y1 + s.d[3] - y) * s.q, s.r0 + (s.r1 - s.r0) * s.q]);
            if (s.q < 1) run = null;
        }
        return runs;
    }
}
