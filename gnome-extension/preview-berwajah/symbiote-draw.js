// Menggambar simbiot menjadi piksel RGBA (premultiplied), tanpa bergantung pada GTK maupun Shell.
// Tubuh disusun dari kapsul meruncing yang disatukan halus; tinggi permukaannya menentukan kilap.
import {REACH} from './symbiote.js';
export const SIZE = 340;
export const N = SIZE;
const M = N * N, TAU13 = Math.PI * 2 / 13;
const dist = new Float32Array(M), rad = new Float32Array(M), fib = new Float32Array(M), high = new Float32Array(M);
const out = new Uint8Array(M * 4);
let bx0, by0, bx1, by1;

// Kapsul dari (ax,ay,ra) ke (bx,by,rb). k: kehalusan sambungan, f: kuatnya serat otot.
function limb(ax, ay, ra, bx, by, rb, k, f = 0, phase = 0) {
    const pad = Math.max(ra, rb) + k + 1;
    const x0 = Math.max(1, Math.floor(Math.min(ax, bx) - pad)), x1 = Math.min(N - 2, Math.ceil(Math.max(ax, bx) + pad));
    const y0 = Math.max(1, Math.floor(Math.min(ay, by) - pad)), y1 = Math.min(N - 2, Math.ceil(Math.max(ay, by) + pad));
    if (x0 > x1 || y0 > y1) return;
    if (x0 < bx0) bx0 = x0; if (x1 > bx1) bx1 = x1; if (y0 < by0) by0 = y0; if (y1 > by1) by1 = y1;
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-6, L = Math.sqrt(L2);
    for (let j = y0; j <= y1; j++) for (let i = x0, n = j * N + x0; i <= x1; i++, n++) {
        const px = i - ax, py = j - ay;
        let t = (px * dx + py * dy) / L2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = px - dx * t, ey = py - dy * t, r = ra + (rb - ra) * t, e2 = ex * ex + ey * ey;
        if (e2 > (r + k + 1) * (r + k + 1)) continue;
        const d = Math.sqrt(e2) - r;
        const o = dist[n];
        if (d > o + k) continue;
        const h = Math.max(0, k - Math.abs(d - o)) / k;
        let w = .5 + .5 * (o - d) / k;
        w = w < 0 ? 0 : w > 1 ? 1 : w;
        dist[n] = Math.min(d, o) - h * h * k * .25;
        rad[n] += (r - rad[n]) * w;
        const s = f ? Math.sin((px * dy - py * dx) / L / r * 6.5 + Math.sin(t * 3 + phase) * 1.5) * f : 0;
        fib[n] += (s - fib[n]) * w;
    }
}

// Rangkaian titik menjadi kurva meruncing.
function whip(pts, r0, r1, k) {
    const n = pts.length - 1;
    for (let i = 0; i < n; i++)
        limb(pts[i][0], pts[i][1], r0 + (r1 - r0) * i / n, pts[i + 1][0], pts[i + 1][1], r0 + (r1 - r0) * (i + 1) / n, k);
}

const smooth = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

function begin() {
    dist.fill(99); rad.fill(1); fib.fill(0); high.fill(0); out.fill(0);
    bx0 = by0 = N; bx1 = by1 = 0;
}

// Sarang digambar hanya saat tumbuh; setelah jadi, teksturnya dipakai ulang tanpa biaya.
export function renderNest(nest, front) {
    begin();
    const {sx, sy} = nest.place({x: 0, y: 0, width: 0, height: 0});
    const X = u => sx > 0 ? u : N - 1 - u, Y = v => sy > 0 ? v : N - 1 - v;
    for (const s of nest.segs) {
        const q = Math.min(1, (nest.grow * 1.06 - s.at) / .06);
        if (s.front !== front || q <= 0) continue;
        limb(X(s.x0), Y(s.y0), s.r0, X(s.x0 + (s.x1 - s.x0) * q), Y(s.y0 + (s.y1 - s.y0) * q), s.r0 + (s.r1 - s.r0) * q, 5, s.f, s.x0 * .1);
    }
    shade();
    return out;
}

export function render(g) {
    begin();
    const ox = SIZE / 2 - g.x, oy = SIZE / 2 - g.y, {t, curl} = g;
    for (const v of g.vines) {
        const o = v.hand ?? g.spine[v.node], z = v.back ? Math.min(1, v.front / 40) : 1; // menipis habis saat ditarik
        if (!v.hand) limb(o.x + ox, o.y + oy, v.r + 2, v.x + ox, v.y + oy, v.r * z, 4);
        for (const s of v.segs) {
            const q = Math.min(1, (v.front - s.s) / 9);
            if (q > 0 && s.r0 * z > .25) limb(s.x0 + ox, s.y0 + oy, s.r0 * z, s.x0 + (s.x1 - s.x0) * q + ox, s.y0 + (s.y1 - s.y0) * q + oy, (s.r0 + (s.r1 - s.r0) * q) * z, 4);
        }
    }
    // Untaian cengkeram: pangkal melebar seperti ter yang ditarik, lalu menipis dan terurai jadi benang.
    // Lengkungnya hanya berasal dari kendurnya; begitu tertarik ia lurus.
    for (const m of g.arms) {
        const r = g.spine[m.node], x0 = r.x + ox, y0 = r.y + oy, dx = m.x - r.x, dy = m.y - r.y, d = Math.hypot(dx, dy) || 1;
        const slack = Math.max(0, 1 - d / REACH), f = m.fat * Math.min(1.1, 70 / (d + 12)), n = 7;
        let px = x0, py = y0, pr = 15 * f;
        for (let k = 1; k <= n; k++) {
            const u = k / n, w = Math.sin(Math.PI * u) * m.side * 24 * slack;
            const x = x0 + dx * u - dy / d * w, y = y0 + dy * u + dx / d * w, q = (14 * (1 - u) ** 2.4 + 1.5) * f;
            limb(px, py, pr, x, y, q, 13 - 9 * u, .3 * (1 - u), m.seed + k);
            if (k === 5) for (const c of [-.3, .26]) { // terurai sebelum ujung
                const a = Math.atan2(y - py, x - px) + c, l = (14 + 8 * Math.sin(m.seed * 9 + c)) * (m.grip ? 1 : .4);
                limb(x, y, 1.6 * f, x + Math.cos(a) * l, y + Math.sin(a) * l, .3, 5);
            }
            px = x; py = y; pr = q;
            if (k === 3) m.mid = [x, y];
        }
    }
    // Benang lengket melendut di antara akar yang bersebelahan; putus bila terlalu regang.
    for (const [i, j] of [[0, 1], [0, 2], [1, 3], [2, 4], [3, 5], [4, 6], [5, 6]]) {
        const a = g.arms[i].mid, b = g.arms[j].mid, d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (d > 92) continue;
        const c = g.spine[2], mx = (a[0] + b[0]) * .36 + (c.x + ox) * .28, my = (a[1] + b[1]) * .36 + (c.y + oy) * .28 + 4, r = Math.max(.8, 5 - d * .05);
        limb(...a, r + 2, mx, my, r, 9); limb(mx, my, r, ...b, r + 2, 9);
    }
    const breath = 1 + .04 * Math.sin(t * (g.sleeping ? 1.3 : 2.4));
    const R = [12, 18, 21, 20, 17, 12].map((r, i) => (r + curl * [2, 1, 2, 3, 4, 5][i]) * breath);
    for (let i = 5; i > 0; i--) {
        const a = g.spine[i], b = g.spine[i - 1];
        limb(a.x + ox, a.y + oy, R[i], b.x + ox, b.y + oy, R[i - 1], 14, .35, t * .8 + i);
    }
    // Tepi genangan: lidah-lidah merembes dengan panjang tak beraturan, tertinggal di belakang arah gerak.
    const core = g.spine[2], lx = Math.max(-26, Math.min(26, -core.vx * .16)), ly = Math.max(-26, Math.min(26, -core.vy * .16));
    for (let i = 0; i < 13; i++) {
        const n = g.spine[1 + i % 5], q = i * TAU13 + .5 * Math.sin(i * 5.1), z = .5 + .5 * Math.sin(i * 2.7 + t * .35);
        const l = (25 + 34 * z * z) * (1 - .35 * curl), side = Math.sin(i * 3.3) * .5, x = n.x + ox, y = n.y + oy;
        const ax = x + Math.cos(q) * l * .55 + lx * .35, ay = y + Math.sin(q) * l * .55 + ly * .35;
        const bx = ax + Math.cos(q + side) * l * .4 + lx * .4, by = ay + Math.sin(q + side) * l * .4 + ly * .4;
        limb(x, y, 12, ax, ay, 6.5 - 2.5 * z, 12, .3, i); limb(ax, ay, 6.5 - 2.5 * z, bx, by, 2.2, 7);
        limb(bx, by, 2.2, bx + Math.cos(q + side * 2) * l * .35 + lx * .3, by + Math.sin(q + side * 2) * l * .35 + ly * .3, .3, 4);
    }
    const e = g.mood.now, h = g.spine[0], hx = h.x + ox + e.shake * 1.6 * Math.sin(t * 47), hy = h.y + oy + e.shake * 1.3 * Math.sin(t * 39);
    const roll = e.roll + .05 * Math.sin(t * 1.3) + (g.mood.name === 'gatal' ? .16 * Math.sin(t * 17) : 0) + (g.mood.name === 'ngantuk' ? .1 * Math.sin(t * .9) : 0);
    const cs = Math.cos(roll) * 1.08, sn = Math.sin(roll) * 1.08, gx = g.gaze[0] * 4.5, gy = g.gaze[1] * 3.5;
    const at = ([u, v]) => [hx + cs * u - sn * v, hy + sn * u + cs * v];
    const jaw = 13 + 13 * e.gape, n1 = g.spine[1];
    limb(n1.x + ox, n1.y + oy, 17, hx, hy, 18, 12, .3, t);                       // leher
    limb(...at([gx * .4, -11]), 23, ...at([gx * .4, 4]), 22, 7);               // tempurung
    limb(...at([gx * .6, 4]), 21, ...at([gx * .8, jaw]), 14 + e.wide * .12, 6); // rahang turun saat menganga
    if (g.mood.name === 'gatal') { // sulur menggaruk kepala
        const c = g.spine[2], k = Math.sin(t * 21), p = at([27 + 3 * k, -14 + 8 * k]), bx = c.x + ox + 46, by = c.y + oy - 6;
        limb(c.x + ox, c.y + oy, 9, bx, by, 5.5, 6); limb(bx, by, 5.5, ...p, 2.6, 3); limb(...p, 2.6, ...at([19 + 3 * k, -18 + 8 * k]), .8, 2);
    }
    shade();
    face(g, e, at, gx, gy);
    return out;
}

// Poligon berantialias langsung ke piksel keluaran: 3 garis pindai per baris, cakupan mendatar eksak.
const cov = new Float32Array(N + 1);
function fill(pts, r, gr, b, al = 1) {
    let y0 = N, y1 = 0;
    for (const p of pts) { if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
    y0 = Math.max(0, Math.floor(y0)); y1 = Math.min(N - 1, Math.ceil(y1));
    for (let j = y0; j <= y1; j++) {
        let lo = N, hi = -1;
        for (let s = 0; s < 3; s++) {
            const y = j + (s - 1) / 3, xs = [];
            for (let p = 0, q = pts.length - 1; p < pts.length; q = p++) {
                const a = pts[p], c = pts[q];
                if (a[1] > y !== c[1] > y) xs.push((c[0] - a[0]) * (y - a[1]) / (c[1] - a[1]) + a[0]);
            }
            xs.sort((a, c) => a - c);
            for (let k = 0; k + 1 < xs.length; k += 2) {
                const a = Math.max(0, xs[k] + .5), c = Math.min(N, xs[k + 1] + .5);
                for (let i = Math.floor(a); i < c; i++) {
                    cov[i] += (Math.min(c, i + 1) - Math.max(a, i)) / 3;
                    if (i < lo) lo = i; if (i > hi) hi = i;
                }
            }
        }
        for (let i = lo; i <= hi; i++) {
            const a = Math.min(1, cov[i]) * al, o = (j * N + i) * 4;
            cov[i] = 0;
            out[o] += (r - out[o]) * a; out[o + 1] += (gr - out[o + 1]) * a; out[o + 2] += (b - out[o + 2]) * a; out[o + 3] += (255 - out[o + 3]) * a;
        }
    }
}

// Mata kanan (cermin untuk kiri), y ke bawah: ujung dalam di dekat hidung, sudut luar runcing dan bergerigi.
const EYE = [[3, 5], [4.5, -2], [9, -8.5], [15, -13], [21, -16.5], [27.5, -20], [25, -13], [28, -11.5], [23, -6.5], [24, -2], [18.5, 1], [17, 5.5], [11.5, 5], [8, 7.5]];
function face(g, e, at, gx, gy) {
    const {t} = g, [cx, cy] = at([gx, 2]);
    // Kilap di wajah diredam supaya mata dan gigi tidak kalah terang; dahinya tetap basah.
    for (let j = Math.max(0, Math.floor(cy - 27)); j <= Math.min(N - 1, cy + 27); j++) for (let i = Math.max(0, Math.floor(cx - 27)); i <= Math.min(N - 1, cx + 27); i++) {
        const q = 1 - ((i - cx) * (i - cx) + (j - cy) * (j - cy)) / 729;
        if (q <= 0) continue;
        const o = (j * N + i) * 4, k = Math.min(.8, q * 1.5), m = out[o + 3] / 255;
        out[o] += (9 * m - out[o]) * k; out[o + 1] += (10 * m - out[o + 1]) * k; out[o + 2] += (15 * m - out[o + 2]) * k;
    }
    // Seringai lebar bertaring.
    const pant = g.mood.name === 'capek' ? .18 * Math.sin(t * 9) : g.mood.name === 'marah' ? .12 * Math.sin(t * 13) : .03 * Math.sin(t * 2);
    const gape = Math.max(.08, e.gape + pant), w = e.wide, n = 12, my = 13 + gy * .6;
    const lip = q => my - e.curve * q * q + e.skew * q * .5;
    const top = [], low = [];
    for (let i = 0; i <= n; i++) {
        const q = i / n * 2 - 1, x = gx + w * q + e.skew * .4;
        top.push([x, lip(q)]); low.push([x, lip(q) + (2.5 + 20 * gape) * Math.sqrt(Math.max(0, 1 - q * q))]);
    }
    fill([...top, ...low.toReversed()].map(at), 82, 8, 20);
    const deep = low.map(([x, y], i) => [x, top[i][1] + (y - top[i][1]) * .62]);
    if (gape > .4) fill([...top, ...deep.reverse()].map(at), 34, 3, 10);
    if (e.tongue > .05) { // melecut saat marah, terkulai saat capek
        const L = [], R = [], len = 44 * e.tongue, y0 = my + 9 * gape;
        for (let i = 0; i <= 12; i++) {
            const u = i / 12, r = 5.2 * (1 - u) ** .7 + .5;
            const x = gx + (1 - e.loll) * (Math.sin(t * 8 - u * 5) * 13 * u + 9 * u) + e.loll * (Math.sin(t * 2.2 - u * 2) * 3 * u + 5 * u);
            const y = y0 + len * (u - (1 - e.loll) * .28 * u * u);
            L.push([x - r, y]); R.push([x + r, y]);
        }
        fill([...L, ...R.toReversed()].map(at), 188, 38, 58);
        fill([...L.slice(0, 11).map(([x, y], i) => [x + 4.2 * (1 - i / 11) + .6, y]), ...L.slice(0, 11).map(([x, y], i) => [x + 5.6 * (1 - i / 11) + .8, y]).reverse()].map(at), 120, 16, 34);
    }
    const bite = Math.min(10, 3.4 + 7.5 * gape);
    for (let i = 0; i < n; i++) { // taring tak beraturan; yang di pinggir paling panjang
        const q = Math.abs((i + .5) / n * 2 - 1), room = low[i][1] - top[i][1] + low[i + 1][1] - top[i + 1][1];
        const k = Math.min(bite * (.62 + .38 * Math.abs(Math.sin(i * 2.3 + .7))) * (q > .4 && q < .75 ? 1.3 : 1), room * .42 + 1);
        const a = top[i], b = top[i + 1], c = low[i], d = low[i + 1];
        fill([a, b, [(a[0] + b[0]) / 2 + (q - .5) * .6, (a[1] + b[1]) / 2 + k]].map(at), 240, 238, 222);
        if (gape > .22) fill([[c[0] + .4, c[1]], [d[0] - .4, d[1]], [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2 - k * .72]].map(at), 224, 221, 202);
    }
    if (e.drool > .15) for (const [q, s] of [[-.45, 0], [.3, 2], [.62, 4]]) { // liur meregang lalu menetes
        const i = Math.round((q + 1) / 2 * n), [x, y] = low[i], l = (6 + 15 * ((t * .35 + s * .31) % 1)) * e.drool;
        fill([[x - 1.1, y - 1], [x + 1.1, y - 1], [x + .5, y + l], [x + 1.5, y + l + 2.5], [x, y + l + 4], [x - 1.5, y + l + 2.5], [x - .5, y + l]].map(at), 205, 222, 226, .75);
    }
    // Mata tanpa pupil: seluruh emosinya datang dari bentuk dan ukurannya.
    for (const side of [1, -1]) {
        const raw = e.open * (1 - .94 * g.blink) * (1 + e.lop * side), open = Math.max(.17, raw * 1.55), fold = Math.min(1, raw + .15);
        const size = e.size * (1 + .22 * e.lop * side) * (.76 + .2 * fold); // kelopak menutup: mata mengecil, tidak keluar dari kepala
        const ca = Math.cos(e.slant * .8), sa = Math.sin(e.slant * .8);
        fill(EYE.map(([x, y]) => {
            let u = (x - 14) * size, v = (y + 5) * size;
            const axis = -(.12 + .5 * fold) * u; // sumbu miring tempat kelopak bertemu
            v = axis + (v - axis) * open;
            const lift = e.lid * 9 * Math.max(0, 1 - (u / 13) ** 2);
            if (v > axis - lift) v = Math.min(v, Math.max(axis - lift, axis - 6)); // kelopak bawah terangkat
            return at([side * (13 + u * ca + v * sa) + gx, -5 + v * ca - u * sa + gy]);
        }), 241, 245, 251);
    }
}

function shade() {
    for (let j = by0; j <= by1; j++) for (let i = bx0, n = j * N + bx0; i <= bx1; i++, n++) {
        const s = -dist[n];
        if (s <= 0) continue;
        const r = Math.max(1, rad[n]), q = 1 - Math.min(1, s / r), depth = Math.min(1, s / 5);
        high[n] = r * .9 * Math.sqrt(1 - q * q) + fib[n] * 1.15 * depth;
    }
    for (let j = by0; j <= by1; j++) for (let i = bx0; i <= bx1; i++) {
        const n = j * N + i, D = dist[n];
        if (D >= .75) continue;
        const cover = D <= -.75 ? 1 : .5 - D / 1.5;
        const gx = (high[n + 1] - high[n - 1]) * .5, gy = (high[n + N] - high[n - N]) * .5;
        const inv = 1 / Math.sqrt(gx * gx + gy * gy + 1), nx = -gx * inv, ny = -gy * inv;
        const lit = Math.max(0, -nx * .5 - ny * .7 + inv * .5);
        const spec = -nx * .36 - ny * .5 + inv * .787;
        const back = Math.max(0, nx * .62 + ny * .5 + inv * .25); // pantulan dingin dari sisi bawah
        const rim = (1 - inv) * (1 - inv), b3 = back * back * back;
        const shine = smooth(.93, .985, spec), s2 = spec > 0 ? spec * spec : 0, s4 = s2 * s2, sheen = s4 * s4 * s2;
        const edge = D > -2.2 ? 1 - Math.abs(D + .8) / 1.6 : 0, glint = edge > 0 ? edge * (.35 + .65 * back) : 0; // garis tepi dingin agar terbaca di latar gelap
        const o = n * 4;
        out[o] = Math.min(255, 7 + 20 * lit + 34 * sheen + 34 * b3 + 26 * rim + 58 * glint + 205 * shine) * cover;
        out[o + 1] = Math.min(255, 8 + 23 * lit + 40 * sheen + 42 * b3 + 32 * rim + 70 * glint + 212 * shine) * cover;
        out[o + 2] = Math.min(255, 12 + 32 * lit + 56 * sheen + 74 * b3 + 48 * rim + 104 * glint + 222 * shine) * cover;
        out[o + 3] = 255 * cover;
    }
}
