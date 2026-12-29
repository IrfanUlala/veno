// Mengubah partikel menjadi piksel RGBA (premultiplied). Tidak bergantung pada GTK maupun Shell.
// Ketebalan lendir menentukan warna dan kebeningan; kilap dihitung dari kemiringan permukaan.
export const SIZE = 340;
const CELL = 2;
export const N = SIZE / CELL;
const M = N * N;
const skin = new Float32Array(M);   // tepi badan
const bulk = new Float32Array(M);   // ketebalan yang lebar dan halus
const murk = new Float32Array(M);   // kekeruhan yang hanyut bersama partikel
const film = new Float32Array(M);   // bekas basah di kaca
const high = new Float32Array(M);
const out = new Uint8Array(M * 4);
const ISO = .42;
const smooth = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

function ball(data, x, y, R, w = 1, extra = null, e = 0) {
    x /= CELL; y /= CELL; R /= CELL;
    const x0 = Math.max(0, Math.ceil(x - R)), x1 = Math.min(N - 1, Math.floor(x + R));
    const y0 = Math.max(0, Math.ceil(y - R)), y1 = Math.min(N - 1, Math.floor(y + R)), k = 1 / (R * R);
    for (let j = y0; j <= y1; j++) for (let i = x0, n = j * N + x0; i <= x1; i++, n++) {
        const q = 1 - ((i - x) * (i - x) + (j - y) * (j - y)) * k;
        if (q > 0) { data[n] += w * q * q; if (extra) extra[n] += e * w * q * q; }
    }
}

export function render(g) {
    let bx0 = N, by0 = N, bx1 = 0, by1 = 0;
    const include = (x, y, r) => {
        bx0 = Math.min(bx0, (x - r) / CELL); bx1 = Math.max(bx1, (x + r) / CELL);
        by0 = Math.min(by0, (y - r) / CELL); by1 = Math.max(by1, (y + r) / CELL);
    };
    skin.fill(0); bulk.fill(0); murk.fill(0); film.fill(0); high.fill(0); out.fill(0);
    const ox = SIZE / 2 - g.x, oy = SIZE / 2 - g.y;
    for (const s of g.stains) { ball(film, s.x + ox, s.y + oy, s.r * 1.5, s.life * .4); include(s.x + ox, s.y + oy, s.r * 1.5); }
    for (const a of g.p) {
        include(a.x + ox, a.y + oy, 30); // termasuk lendutan benang
        ball(skin, a.x + ox, a.y + oy, 17, .8, murk, a.seed);
        ball(bulk, a.x + ox, a.y + oy + 3, 36, .075);
    }
    // Ikatan yang teregang tampil sebagai benang: makin panjang makin tipis.
    for (const [key, rest] of g.bonds) {
        const a = g.p[Math.floor(key / g.p.length)], b = g.p[key % g.p.length];
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d < 23) continue;
        const thin = Math.max(3.2, 9.5 - d * .1), sag = (d - 20) * .16, steps = Math.ceil(d / 3);
        for (let k = 0; k <= steps; k++) {
            const t = k / steps, mid = 4 * t * (1 - t);
            ball(skin, a.x + dx * t + ox, a.y + dy * t + sag * mid + oy, thin + 5 * (1 - mid), .5, murk, .4);
        }
    }
    for (const d of g.drops) {
        const hang = d.y - d.y0;
        include(d.x + ox, d.y + oy, 16);
        ball(skin, d.x + ox, d.y + oy, d.r * 1.7, 1.1, murk, .5);
        ball(bulk, d.x + ox, d.y + oy, d.r * 2, .3);
        if (hang < 30) for (let k = 1; k < 8; k++) ball(skin, d.x + ox, d.y0 + hang * k / 8 + oy, 5.5 - hang * .07, .5, murk, .5);
    }
    bx0 = Math.max(1, Math.floor(bx0)); by0 = Math.max(1, Math.floor(by0));
    bx1 = Math.min(N - 2, Math.ceil(bx1)); by1 = Math.min(N - 2, Math.ceil(by1));
    for (let j = by0; j <= by1; j++) for (let i = bx0, n = j * N + bx0; i <= bx1; i++, n++) {
        const s = skin[n];
        if (s > .1) high[n] = Math.sqrt(smooth(.2, 2.6, s)) * 11 + Math.min(1.6, bulk[n]) * 15;
    }
    for (const b of g.bubbles) { // gelembung mendorong permukaan sedikit ke luar
        const a = g.p[b.p];
        b.x = a.x + ox; b.y = a.y + oy;
        ball(high, b.x, b.y, b.r * 2, 2.2 * Math.sin(Math.PI * b.k));
    }
    for (let j = by0; j <= by1; j++) for (let i = bx0; i <= bx1; i++) {
        const n = j * N + i, s = skin[n], o = n * 4;
        const cover = smooth(ISO - .13, ISO + .13, s);
        const f = Math.min(.24, film[n] * .3) * (1 - cover);
        if (cover + f < .004) continue;
        const gx = (high[n + 1] - high[n - 1]) / (2 * CELL), gy = (high[n + N] - high[n - N]) / (2 * CELL);
        const inv = 1 / Math.sqrt(gx * gx + gy * gy + 1), nx = -gx * inv, ny = -gy * inv;
        const thick = smooth(.1, 1.5, bulk[n]) * .75 + smooth(.4, 3, s) * .25;
        const cloud = smooth(.32, .68, murk[n] / (s || 1));
        const lit = .74 + .42 * (-nx * .5 - ny * .75) + .16 * inv;
        // Cahaya menembus dan terkumpul di sisi seberang sumbernya, ciri benda setengah bening.
        const glow = Math.max(0, ny * .8 + nx * .4) * (1 - thick) * .5;
        const spec = Math.max(0, -nx * .36 - ny * .52 + inv * .775), s2 = spec * spec, s8 = s2 * s2 * s2 * s2;
        const shine = Math.min(1, smooth(.955, .992, spec) * .95 + s8 * s8 * .16);
        const rim = 1 - .38 * (1 - smooth(ISO, ISO + .75, s));
        let r = (196 - 62 * thick + 26 * cloud) * lit * rim + 70 * glow;
        let gr = (204 - 48 * thick + 16 * cloud) * lit * rim + 80 * glow;
        let b = (84 - 48 * thick + 46 * cloud) * lit * rim + 20 * glow;
        let al = cover * Math.min(.96, .5 + .42 * thick + .1 * cloud);
        r += (250 - r) * shine; gr += (255 - gr) * shine; b += (236 - b) * shine;
        al += (cover - al) * shine;
        const t = al + f;
        out[o] = Math.min(255, Math.max(0, r)) * al + 190 * f;
        out[o + 1] = Math.min(255, Math.max(0, gr)) * al + 200 * f;
        out[o + 2] = Math.min(255, Math.max(0, b)) * al + 110 * f;
        out[o + 3] = 255 * t;
    }
    return out;
}
