// Daging tentakel sebagai rantai bermassa. Bentuknya tidak pernah digambar dengan rumus: ia muncul dari gaya yang bekerja,
// yaitu kelembaman, panjangnya sendiri, kekakuan lentur, berat, gesekan, pangkal yang tertanam di badan, dan ujung yang menempel.
const STEP = .01, ROUNDS = 12; // langkah tetap: geraknya sama di laju gambar berapa pun
const TOP = 2600; // px/dtk

export class Chain {
    constructor(n, x, y) { this.n = n; this.p = Array.from({length: n}, () => ({x, y, vx: 0, vy: 0, ox: x, oy: y})); this.root = [x, y]; this.tip = null; this.speed = 0; }

    // root: pangkalnya; dir: arah keluar yang disukai kulit di sekitarnya; tip: tempat ujungnya menempel, atau null bila lepas;
    // long: panjang dagingnya; stiff: kekakuan lenturnya; weight: berat, px/dtk²; push(u, i): gaya otot; clear(p): rintangan.
    step(dt, {root, dir, tip = null, long, stiff = .3, weight = 0, push = null, clear = null}) {
        const {p, n} = this, m = Math.max(1, Math.ceil(dt / STEP - 1e-6)), h = dt / m, last = n - 1, from = this.root, start = tip && (this.tip ?? [p[last].x, p[last].y]), long0 = this.long ?? long;
        const drag = Math.exp(-3.2 * h), rub = 1 - Math.exp(-26 * h); let fast = 0;
        for (let k = 1; k <= m; k++) {
            const w = k / m, rx = from[0] + (root[0] - from[0]) * w, ry = from[1] + (root[1] - from[1]) * w, gap = Math.max(.01, (long0 + (long - long0) * w) / last);
            let ax = p[0].vx, ay = p[0].vy;
            for (let i = 1; i <= last; i++) {
                const o = p[i], b = p[Math.min(last, i + 1)], u = i / last, bx = o.vx, by = o.vy;
                o.vx += ((ax + b.vx) / 2 - o.vx) * rub; o.vy += ((ay + b.vy) / 2 - o.vy) * rub; ax = bx; ay = by; // daging yang berdampingan saling meredam
                const f = push?.(u, i); if (f) { o.vx += f[0] * h; o.vy += f[1] * h; }
                o.vx *= drag; o.vy = o.vy * drag + weight * h;
                const v = Math.hypot(o.vx, o.vy); if (v > TOP) { o.vx *= TOP / v; o.vy *= TOP / v; }
                o.ox = o.x; o.oy = o.y; o.x += o.vx * h; o.y += o.vy * h;
            }
            p[0].vx = (rx - p[0].x) / h; p[0].vy = (ry - p[0].y) / h; p[0].x = rx; p[0].y = ry;
            const pin = () => { if (tip) { p[last].x = start[0] + (tip[0] - start[0]) * w; p[last].y = start[1] + (tip[1] - start[1]) * w; } };
            for (let r = 0; r < ROUNDS; r++) {
                pin();
                for (let i = 1; i <= 4; i++) { const k = .34 / i, x = rx + dir[0] * gap * i, y = ry + dir[1] * gap * i; p[i].x += (x - p[i].x) * k; p[i].y += (y - p[i].y) * k; } // kulit di pangkalnya lentur, bukan engsel dan bukan pipa
                for (let i = 1; i < last; i++) { // menolak ditekuk; makin ke ujung makin lemas
                    const a = p[i - 1], o = p[i], b = p[i + 1], s = stiff * (1 - .3 * i / last), x = ((a.x + b.x) / 2 - o.x) * s, y = ((a.y + b.y) / 2 - o.y) * s;
                    o.x += x; o.y += y; if (i > 1) { a.x -= x / 2; a.y -= y / 2; } if (i < last - 1 || !tip) { b.x -= x / 2; b.y -= y / 2; }
                }
                for (let j = 0; j < last; j++) { // panjangnya tetap; bergantian dari pangkal dan dari ujung
                    const i = r % 2 ? last - 1 - j : j, a = p[i], b = p[i + 1], wa = i ? 1 : 0, wb = tip && i + 1 === last ? 0 : 1; if (!(wa + wb)) continue;
                    let x = b.x - a.x, y = b.y - a.y, d = Math.hypot(x, y); if (d < 1e-6) { x = dir[0]; y = dir[1]; d = 1; const e = gap / (wa + wb); a.x -= x * e * wa; a.y -= y * e * wa; b.x += x * e * wb; b.y += y * e * wb; continue; }
                    const e = (d - gap) / d / (wa + wb); a.x += x * e * wa; a.y += y * e * wa; b.x -= x * e * wb; b.y -= y * e * wb;
                }
                if (clear) for (let i = 1; i <= last; i++) clear(p[i]);
            }
            pin();
            for (let i = 1; i <= last; i++) { const o = p[i]; o.vx = (o.x - o.ox) / h; o.vy = (o.y - o.oy) / h; if (k === m && i < last) fast = Math.max(fast, Math.hypot(o.vx, o.vy)); }
        }
        this.root = [...root]; this.tip = tip && [...tip]; this.long = long; this.speed = fast;
    }
}
