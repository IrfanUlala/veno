// Massa serat: seluruh tubuh Veno adalah tali-tali basah, tanpa wajah dan tanpa anggota tubuh.
// Rumpun serat di tepi menempel di permukaan; massa bergulung melewatinya, lalu rumpun yang
// tertinggal lepas dan dilempar lagi ke depan. Tidak bergantung pada GTK maupun Shell.
const TAU = Math.PI * 2;
export const CLUMPS = 34, PER = 5, MATS = 96;
const HALF = [17, 28, 34, 34, 28, 17];  // setengah lebar tubuh di tiap ruas punggung
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export class Mass {
    constructor(veno, rand = Math.random) {
        Object.assign(this, {veno, rand, travel: 0, size: 1, dx: Math.cos(veno.face), dy: Math.sin(veno.face), cx: veno.x, cy: veno.y, spread: 1, high: 1, fat: [1, 1, 1, 1, 1, 1], norm: []});
        this._frame(1);
        this.mats = Array.from({length: MATS}, (_, i) => ({
            phase: rand(), w: ((i + .5) / MATS * 2 - 1) * .97, len: 2 + 2.4 * rand(), r: 1.7 + 2.7 * rand() ** 2,
            seed: rand() * TAU, drift: .05 + .17 * rand()}));
        this.clumps = Array.from({length: CLUMPS}, (_, i) => {
            const a = TAU * (i + .7 * rand()) / CLUMPS, c = {a, s: clamp(2.5 - 2.3 * Math.cos(a), 0, 5), w: Math.sin(a) * .85, bend: rand() < .5 ? -1 : 1,
                len: 30 + 30 * rand() ** 2, seed: rand() * TAU, x: 0, y: 0, ox: 0, oy: 0, tx: 0, ty: 0, k: 1, time: .2, lift: 0, ahead: 0, pace: .8 + .4 * rand()};
            c.fibres = Array.from({length: PER}, () => ({ds: (rand() - .5) * 1.1, dw: (rand() - .5) * .5, ex: (rand() - .5) * 19, ey: (rand() - .5) * 19,
                cut: .62 + .5 * rand(), r: 1.5 + 2.1 * rand() ** 1.6, side: .5 + .9 * rand(), wave: 1.5 + 3 * rand(), seed: rand() * TAU, mx: 0, my: 0, set: false}));
            const [rx, ry] = this.at(c.s, c.w), [ux, uy] = this.out(c);
            c.x = rx + ux * c.len; c.y = ry + uy * c.len;
            return c;
        });
    }

    // Arah melintang tiap ruas, dan volume yang tetap: bagian yang memendek menggembung, yang memanjang menipis.
    _frame(k) {
        const {spine: p, curl} = this.veno;
        for (let i = 0; i < 6; i++) {
            const a = p[Math.max(0, i - 1)], b = p[Math.min(5, i + 1)], x = a.x - b.x, y = a.y - b.y, d = Math.hypot(x, y) || 1, n = i % 5 ? 2 : 1;
            const m = Math.min(1, curl * 1.6), tx = x / d * (1 - m) + this.dx * m, ty = y / d * (1 - m) + this.dy * m, l = Math.hypot(tx, ty) || 1;
            this.norm[i] = [-ty / l, tx / l];
            this.fat[i] += ((1 + (clamp(Math.sqrt(19 / Math.max(6, d / n)), .8, 1.24) - 1) * (1 - m)) - this.fat[i]) * k;
        }
    }

    // Titik pada tubuh: s sepanjang punggung (0 depan, 5 belakang), w melintang (-1..1).
    at(s, w) {
        const p = this.veno.spine, k = clamp(Math.floor(s), 0, 4), f = s - k, curl = this.veno.curl;
        const g = 14 * (2.5 - s), bx = this.cx + this.dx * g, by = this.cy + this.dy * g;
        let x = p[k].x + (p[k + 1].x - p[k].x) * f, y = p[k].y + (p[k + 1].y - p[k].y) * f;
        x += (bx - x) * curl; y += (by - y) * curl;
        const h = this.half(s) * w, a = this.norm[k], b = this.norm[k + 1]; // melintang terhadap lekuk tubuh di titik itu
        return [x + (a[0] + (b[0] - a[0]) * f) * h, y + (a[1] + (b[1] - a[1]) * f) * h];
    }

    half(s) {
        const q = clamp(s, 0, 5), k = Math.min(4, Math.floor(q)), over = Math.max(0, -s, s - 5);
        return (HALF[k] * this.fat[k] + (HALF[k + 1] * this.fat[k + 1] - HALF[k] * this.fat[k]) * (q - k)) * this.size * this.breath * (1 - .55 * Math.min(1, over));
    }

    dome(s, w) {
        const over = Math.max(0, -s, s - 5);
        return this.half(s) * .85 * this.high * Math.sqrt(Math.max(0, 1 - w * w)) * Math.max(0, 1 - over * over * 1.3);
    }

    out(c) {
        const v = this.veno.spine[2], sp = Math.hypot(v.vx, v.vy), push = Math.min(.55, sp / 220) / (sp || 1);
        const a = Math.cos(c.a), b = Math.sin(c.a);
        const back = a - .8; // tersisir ke belakang; hanya sedikit yang menjulur ke depan
        const x = this.dx * back - this.dy * b + v.vx * push, y = this.dy * back + this.dx * b + v.vy * push, d = Math.hypot(x, y) || 1;
        return [x / d, y / d];
    }

    get breath() { return 1 + .035 * Math.sin(this.veno.t * (this.veno.sleeping ? 1.2 : 2.2)); }

    // drawn: berapa banyak massa yang sedang mengalir keluar menjadi tentakel (0..1)
    step(dt, drawn = 0) {
        const {veno, rand} = this, p = veno.spine, now = veno.mood.now, c2 = p[2];
        const ease = r => 1 - Math.exp(-dt * r);
        this.size += (1 - .26 * drawn - this.size) * ease(5);
        this.spread += (now.spread - this.spread) * ease(9); this.high += (now.high - this.high) * ease(5);
        this.cx = p.reduce((s, q) => s + q.x, 0) / 6; this.cy = p.reduce((s, q) => s + q.y, 0) / 6;
        const hx = p[0].x + p[1].x - p[4].x - p[5].x, hy = p[0].y + p[1].y - p[4].y - p[5].y, h = Math.hypot(hx, hy);
        if (h > 14 && veno.curl < .6) { this.dx += (hx / h - this.dx) * ease(9); this.dy += (hy / h - this.dy) * ease(9); }
        const n = Math.hypot(this.dx, this.dy);
        if (n > .05) { this.dx /= n; this.dy /= n; } else { this.dx = Math.cos(veno.face); this.dy = Math.sin(veno.face); }
        this._frame(ease(14));
        this.travel += (c2.vx * this.dx + c2.vy * this.dy) * dt + now.churn * dt * 5;

        const v = Math.hypot(c2.vx, c2.vy), loose = !!veno.grab || veno.grips < 2;
        for (const c of this.clumps) {
            const [rx, ry] = this.at(c.s, c.w), len = c.len * this.spread * (1 - .35 * veno.curl);
            const [ux, uy] = this.out(c);
            if (loose) { // tercabut dari permukaan: serat terseret dan menggantung oleh beratnya
                const gx = rx + ux * len * .55 - clamp(c2.vx * .05, -38, 38), gy = ry + uy * len * .55 - clamp(c2.vy * .05, -38, 38) + 16;
                c.x += (gx - c.x) * ease(13); c.y += (gy - c.y) * ease(13); c.k = 1; c.lift = 9;
            } else {
                const ax = c.x - rx, ay = c.y - ry, d = Math.hypot(ax, ay) || 1;
                if (c.k >= 1) {
                    c.lift *= .6;
                    const along = (ax * ux + ay * uy) / d;
                    // Tertinggal sejauh satu langkah, dan ruasnya sedang menjulur: angkat dan lempar ke depan.
                    const lag = v > 6 ? ((rx + ux * len - c.x) * c2.vx + (ry + uy * len - c.y) * c2.vy) / v : 0, stride = clamp(10 + v * .16, 12, 40) * c.pace;
                    const q = p[Math.round(c.s)], swing = Math.hypot(q.vx, q.vy) > v * .85;
                    if (d > len * 1.5 + 8 || along < .1 || d < len * .3 || lag > stride && (swing || lag > stride * 1.6) || rand() < dt * now.restless * (v < 15 ? 1 : .3)) {
                        c.k = 0; c.ox = c.x; c.oy = c.y; c.time = clamp(30 / (v + 45), .11, .42) * (.85 + .35 * rand()); c.ahead = v > 6 ? clamp(8 + v * .13, 0, 34) * c.pace / v : 0;
                    }
                }
                if (c.k < 1) {
                    c.k = Math.min(1, c.k + dt / c.time);
                    const l = len, u = c.k * c.k * (3 - 2 * c.k), j = .3 * Math.sin(c.seed + this.travel * .05);
                    c.tx = rx + (ux * Math.cos(j) - uy * Math.sin(j)) * l + c2.vx * c.ahead; c.ty = ry + (uy * Math.cos(j) + ux * Math.sin(j)) * l + c2.vy * c.ahead;
                    c.x = c.ox + (c.tx - c.ox) * u; c.y = c.oy + (c.ty - c.oy) * u;
                    c.lift = 13 * Math.sin(Math.PI * c.k);
                }
            }
            const ex = c.x - rx, ey = c.y - ry, e = Math.hypot(ex, ey), max = len * 1.65 + 14;
            if (e > max) { c.x = rx + ex / e * max; c.y = ry + ey / e * max; }
            for (const f of c.fibres) { // satu titik tengah yang tertinggal: serat kental, tidak pernah memantul
                const [fx, fy] = this.at(clamp(c.s + f.ds, 0, 5), c.w + f.dw * .5);
                f.x0 = fx; f.y0 = fy; f.z0 = 5 + this.dome(clamp(c.s + f.ds, 0, 5), c.w + f.dw * .5) * .6;
                const lx = c.x + f.ex - fx, ly = c.y + f.ey - fy, ll = Math.hypot(lx, ly) || 1, full = len * 1.25;
                const slack = Math.sqrt(Math.max(0, full * full - ll * ll)) * .34 * f.side * c.bend;
                f.x1 = fx + lx * f.cut; f.y1 = fy + ly * f.cut;
                const qx = fx + lx * .5 - ly / ll * slack + ux * 5, qy = fy + ly * .5 + lx / ll * slack + uy * 5;
                if (!f.set) { f.mx = qx; f.my = qy; f.set = true; }
                f.mx += (qx - f.mx) * ease(15); f.my += (qy - f.my) * ease(15);
                const gx = f.mx - qx, gy = f.my - qy, gd = Math.hypot(gx, gy), lim = 18;
                if (gd > lim) { f.mx = qx + gx / gd * lim; f.my = qy + gy / gd * lim; }
            }
        }
    }
}
