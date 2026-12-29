// Urat simbiot yang bercabang, dan sarang di pojok layar yang dianyam dari urat yang sama.
// Setiap ruas: {x0,y0,x1,y1,r0,r1,s}; `s` adalah jarak dari pangkal, dipakai untuk pertumbuhan.
export const NEST = 340;     // sisi kanvas sarang
export const LAIR = 82;      // jarak tempat berdiam dari kedua tepi layar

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
        this.segs = this._weave(rand);
        // gone: putus, age: sejak putus, q: panjang yang tampak, d: geseran kedua ujung (kini dan tujuan)
        for (const s of this.segs) Object.assign(s, {gone: false, age: 0, lag: [0, 0], q: 1, d: [0, 0, 0, 0], to: [0, 0, 0, 0]});
        this.torn = 0; this.quiet = 99; this.fall = 0; this.busy = false;
    }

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
        this.quiet += dt;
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

    // Koordinat (u, v) dihitung dari pojok ke arah dalam layar. `at` = kapan ruas mulai tumbuh.
    _weave(rand) {
        const segs = [], add = (x0, y0, x1, y1, r0, r1, at, f = 0, front = false) => segs.push({x0, y0, x1, y1, r0, r1, at, f, front});
        // Kerak tebal yang merambat di kedua tepi layar.
        for (let d = 0; d < 225; d += 14) {
            const r = 25 * (1 - d / 245) ** 1.4 + 2.5, at = d / 225 * .4;
            for (const flip of [0, 1]) {
                const w0 = (rand() - .5) * 5, w1 = (rand() - .5) * 5, q = r * (.8 + .45 * rand());
                if (flip) add(w0, d, w1, d + 16, q, q * .92, at, .8);
                else add(d, w0, d + 16, w1, q, q * .92, at, .8);
            }
        }
        // Urat utama membentang dari satu tepi ke tepi lain, melendut ke arah pojok.
        const lines = [];
        for (let i = 0; i < 13; i++) {
            const a = 48 + i * 12.5 + 10 * rand(), b = 48 + i * 12.5 + 10 * rand(), sag = .55 + .5 * rand();
            const cx = a * .5 * sag, cy = b * .5 * sag, pts = [], front = i === 8 || i === 11, w = .7 + 1.5 * rand();
            for (let k = 0; k <= 14; k++) {
                const t = k / 14, u = 1 - t;
                pts.push([u * u * a + 2 * u * t * cx + (rand() - .5) * 3, t * t * b + 2 * u * t * cy + (rand() - .5) * 3]);
            }
            const r = k => w + 5.5 * Math.abs(2 * k / 14 - 1) ** 4;
            for (let k = 0; k < 14; k++) add(...pts[k], ...pts[k + 1], r(k), r(k + 1), .12 + .5 * i / 13 + .15 * k / 14, 0, front);
            lines.push(pts);
        }
        for (let i = 0; i < 12; i++) for (let j = 0; j < 3; j++) { // sambungan silang
            const k = 1 + Math.floor(rand() * 12), m = Math.max(0, Math.min(14, k + Math.floor(rand() * 5) - 2));
            const p = lines[i][k], q = lines[i + 1][m], at = .3 + .5 * i / 13;
            add(...p, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 2.6, .8, at);
            add((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, ...q, .8, 2.6, at + .04);
        }
        for (let i = 0; i < 12; i++) { // akar bercabang menjalar keluar dari kerak
            const d = 70 + 150 * rand(), edge = i % 2;
            const a = edge ? .15 + .9 * rand() : Math.PI / 2 - .15 - .9 * rand();
            for (const s of vein(rand, edge ? 0 : d, edge ? d : 0, a, 35 + 45 * rand(), 3))
                add(s.x0, s.y0, s.x1, s.y1, s.r0, s.r1, .45 + .4 * s.s / 80);
        }
        return segs;
    }
}
