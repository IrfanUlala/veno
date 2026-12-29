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

export class Nest {
    // corner: 0 kiri atas, 1 kanan atas, 2 kiri bawah, 3 kanan bawah
    constructor(corner, rand = Math.random) {
        this.corner = corner;
        this.grow = 0;
        this.segs = this._weave(rand);
    }

    place(b) {
        const right = this.corner & 1, low = this.corner & 2;
        const x = right ? b.x + b.width : b.x, y = low ? b.y + b.height : b.y;
        const sx = right ? -1 : 1, sy = low ? -1 : 1;
        return {x, y, sx, sy, left: right ? x - NEST : x, top: low ? y - NEST : y};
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
