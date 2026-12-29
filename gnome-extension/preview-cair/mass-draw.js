// Menggambar Veno sebagai satu massa cair hitam mengilap, menjadi piksel RGBA (premultiplied).
// Semua bagian (badan, urat, sulur, tentakel) dilebur dalam satu medan jarak dan satu medan ketinggian,
// jadi tidak ada sambungan. Medannya dihitung tiap 2 piksel, lalu dihaluskan saat diwarnai.
import {NEST} from './nest.js';
import {NODES} from './reach.js';

const G = 2;
let W = 0, H = 0, X0 = 0, Y0 = 0, gw = 0, gh = 0;
let D = new Float32Array(0), Z = D, GX = D, GY = D, TD = D, TZ = D, TK = D, out = new Uint8ClampedArray(0), lo = new Int32Array(0), hi = lo; // lo, hi: bagian tiap baris yang tersentuh untaian
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

function begin(x, y, w, h) {
    X0 = x; Y0 = y; W = w; H = h; gw = Math.ceil(w / G) + 2; gh = Math.ceil(h / G) + 2;
    if (D.length < gw * gh) { D = new Float32Array(gw * gh); Z = new Float32Array(gw * gh); GX = new Float32Array(gw * gh); GY = new Float32Array(gw * gh);
        TD = new Float32Array(gw * gh); TZ = new Float32Array(gw * gh); TK = new Float32Array(gw * gh); TD.fill(99); }
    if (lo.length < gh) { lo = new Int32Array(gh); hi = new Int32Array(gh); }
    if (out.length < w * h * 4) out = new Uint8ClampedArray(w * h * 4);
    D.fill(99, 0, gw * gh); Z.fill(-60, 0, gw * gh); out.fill(0, 0, w * h * 4);
}

// Untaian: deretan titik [x, y, tinggi, jari-jari, lebur]. Dihitung utuh dulu, baru dilebur satu kali ke massa,
// supaya permukaannya mulus tanpa benjolan di tiap ruas. kz: kehalusan lipatannya.
function strand(pts, kz, tall = 1) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y, , r, k] of pts) { const m = r + k + 4; x0 = Math.min(x0, x - m); y0 = Math.min(y0, y - m); x1 = Math.max(x1, x + m); y1 = Math.max(y1, y + m); }
    x0 = Math.max(0, Math.floor((x0 - X0) / G)); y0 = Math.max(0, Math.floor((y0 - Y0) / G)); x1 = Math.min(gw - 1, Math.ceil((x1 - X0) / G)); y1 = Math.min(gh - 1, Math.ceil((y1 - Y0) / G));
    if (x0 > x1 || y0 > y1 || pts.length < 2) return;
    lo.fill(1e6, y0, y1 + 1); hi.fill(-1, y0, y1 + 1);
    for (let p = 1; p < pts.length; p++) {
        const a = pts[p - 1], b = pts[p], ax = (a[0] - X0) / G, ay = (a[1] - Y0) / G, bx = (b[0] - X0) / G, by = (b[1] - Y0) / G, pad = (Math.max(a[3], b[3]) + Math.max(a[4], b[4]) + 2) / G;
        const i0 = Math.max(x0, Math.floor(Math.min(ax, bx) - pad)), i1 = Math.min(x1, Math.ceil(Math.max(ax, bx) + pad));
        const j0 = Math.max(y0, Math.floor(Math.min(ay, by) - pad)), j1 = Math.min(y1, Math.ceil(Math.max(ay, by) + pad));
        const dx = bx - ax, dy = by - ay, inv = 1 / (dx * dx + dy * dy + 1e-6), dz = b[2] - a[2], dr = b[3] - a[3], dk = b[4] - a[4];
        for (let j = j0; j <= j1; j++) { if (i0 < lo[j]) lo[j] = i0; if (i1 > hi[j]) hi[j] = i1; }
        for (let j = j0; j <= j1; j++) for (let i = i0, n = j * gw + i0; i <= i1; i++, n++) {
            const px = i - ax, py = j - ay;
            let t = (px * dx + py * dy) * inv;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            const ex = px - dx * t, ey = py - dy * t, e2 = (ex * ex + ey * ey) * G * G, r = a[3] + dr * t, d = Math.sqrt(e2) - r;
            if (d >= TD[n]) continue;
            TD[n] = d; TZ[n] = a[2] + dz * t + (r - e2 / r) * tall; TK[n] = a[4] + dk * t;
        }
    }
    for (let j = y0; j <= y1; j++) for (let i = lo[j], n = j * gw + i; i <= hi[j]; i++, n++) {
        const d = TD[n], k = TK[n], o = D[n];
        if (d > 98) continue;
        TD[n] = 99;
        const h = k - Math.abs(d - o), z = TZ[n], q = Z[n], g = kz - Math.abs(z - q);
        D[n] = (d < o ? d : o) - (h > 0 ? h * h / k * .25 : 0);
        Z[n] = (z > q ? z : q) + (g > 0 ? g * g / kz * .25 : 0);
    }
}

function shade() {
    for (let j = 1; j < gh - 1; j++) for (let i = 1, n = j * gw + 1; i < gw - 1; i++, n++) {
        if (D[n] > 5) continue;
        GX[n] = clamp((Z[n + 1] - Z[n - 1]) / (2 * G), -2.6, 2.6); GY[n] = clamp((Z[n + gw] - Z[n - gw]) / (2 * G), -2.6, 2.6);
    }
    for (let cj = 1; cj < gh - 2; cj++) for (let ci = 1; ci < gw - 2; ci++) {
        const n = cj * gw + ci, a = D[n], b = D[n + 1], c = D[n + gw], d = D[n + gw + 1];
        if (a > 1 && b > 1 && c > 1 && d > 1) continue;
        for (let sj = 0; sj < G; sj++) for (let si = 0; si < G; si++) {
            const x = ci * G + si, y = cj * G + sj;
            if (x >= W || y >= H) continue;
            const u = si / G, v = sj / G, wa = (1 - u) * (1 - v), wb = u * (1 - v), wc = (1 - u) * v, wd = u * v;
            const cov = .5 - (a * wa + b * wb + c * wc + d * wd);
            if (cov <= 0) continue;
            const gx = GX[n] * wa + GX[n + 1] * wb + GX[n + gw] * wc + GX[n + gw + 1] * wd, gy = GY[n] * wa + GY[n + 1] * wb + GY[n + gw] * wc + GY[n + gw + 1] * wd;
            const nz = 1 / Math.sqrt(1 + gx * gx + gy * gy), nx = -gx * nz, ny = -gy * nz;
            // Hitam pekat; bentuknya terbaca dari satu kilap tajam, satu pantulan lembut, dan garis tepi kebiruan.
            let s = nx * -.3 + ny * -.45 + nz * .841; s = s > 0 ? s : 0;
            const s4 = s * s * s * s, s16 = s4 * s4 * s4 * s4, hot = s16 * s16 * s4, soft = s4 * s * s, rim = (1 - nz) * (1 - nz);
            let low = nx * .45 + ny * .62 + nz * .3; low = low > 0 ? low * low * low * .5 : 0; // pantulan dari bawah
            const m = (y * W + x) * 4, q = cov > 1 ? 1 : cov;
            out[m] = Math.min(250, 6 + 20 * soft + 205 * hot + 90 * low + 13 * rim) * q;
            out[m + 1] = Math.min(250, 7 + 27 * soft + 214 * hot + 130 * low + 21 * rim) * q;
            out[m + 2] = Math.min(250, 12 + 46 * soft + 232 * hot + 230 * low + 44 * rim) * q;
            out[m + 3] = 255 * q;
        }
    }
}

// Tinggi punggung di (s, w); sama dengan permukaan badan yang digambar di bawah.
const top = (mass, s, w) => mass.half(s) * .72 * mass.high * Math.max(0, 1 - w * w);

function body(mass) {
    const t = mass.veno.t, buzz = mass.veno.mood.now.shake;
    strand(Array.from({length: 11}, (_, i) => { const r = mass.half(i / 2) * .95; return [...mass.at(i / 2, 0), 0, r, 10]; }), 7, .72 * mass.high);
    // Urat: tersisir searah gerak dan terbenam di bawah kulit, bergulung ke depan sejauh tubuh berpindah.
    for (const m of mass.mats) {
        const span = 6.4 + m.len, ph = (((m.phase + mass.travel / 330) % 1) + 1) % 1, s0 = 5.7 - ph * span;
        const pts = [];
        for (let i = 0; i <= 9; i++) {
            const u = i / 9, s = s0 + u * m.len;
            if (s < .1 || s > 4.9) continue;
            const w = clamp(m.w + m.drift * Math.sin(s * 1.5 + m.seed + t * .4), -.86, .86);
            const r = m.r * Math.min(1, (s - .1) * 1.5, (4.9 - s) * 1.5) * Math.sin(Math.PI * clamp(.04 + .92 * u, 0, 1)) ** .8 + .6;
            pts.push([...mass.at(s, w), top(mass, s, w) - r * .45, r, 2]);
        }
        strand(pts, 8);
    }
    // Sulur: satu garis utuh yang muncul dari punggung, menebal di tepi badan, lalu meruncing ke ujungnya.
    for (const c of mass.clumps) for (const f of c.fibres) {
        const pts = [], go = (x, y, z, r, k) => { pts.push([x, y, z, r, k]); };
        for (let i = 0; i <= 4; i++) {
            const u = i / 4, s0 = 2.4 + (f.s - 2.4) * .45, s = s0 + (f.s - s0) * u, w = f.w * (.3 + .7 * u), [x, y] = mass.at(s, w), r = f.r * (.35 + .65 * u);
            go(x, y, top(mass, s, w) - r * (.75 - .35 * u), r, 6 + 11 * u);
        }
        const ex = f.x1 - f.x0, ey = f.y1 - f.y0, el = Math.hypot(ex, ey) || 1, z0 = pts.at(-1)[2], j = buzz ? buzz * 2.2 * Math.sin(t * 47 + f.seed) : 0;
        for (let i = 1; i <= 8; i++) {
            const u = i / 8, v = 1 - u, q = f.wave * Math.sin(u * 5 + f.seed) * u + j * u;
            go(v * v * f.x0 + 2 * v * u * f.mx + u * u * f.x1 - ey / el * q, v * v * f.y0 + 2 * v * u * f.my + u * u * f.y1 + ex / el * q,
                z0 * v * v + c.lift * u * (1.4 - u) * .6, f.r * (.12 + .88 * v ** 1.25) + .5, 2 + 15 * v * v);
        }
        strand(pts, 8);
    }
}

function trunk(q, mass, t) {
    const {p, long} = q;
    if (!p || long < 6) return;
    const thin = Math.sqrt(130 / (long + 90)), base = 14 * q.fat * clamp(thin, .5, 1.05), grow = Math.min(1, long / 60), last = NODES - 1;
    const nx = [], ny = [], rad = [], z = [];
    for (let i = 0; i <= last; i++) {
        const a = p[Math.max(0, i - 1)], b = p[Math.min(last, i + 1)], d = Math.hypot(b.x - a.x, b.y - a.y) || 1, u = i / last;
        nx.push(-(b.y - a.y) / d); ny.push((b.x - a.x) / d);
        const bulge = 1 + .12 * Math.sin(u * long * .05 - t * 7 + q.seed); // isi tubuh mengalir ke ujung
        rad.push((base * (1 - u) ** .62 * bulge + 1.7 + 9 * q.fat * mass.size * Math.exp(-u * long / 30)) * grow);
        z.push(2 - 9 * Math.exp(-u * long / 26)); // pangkalnya terbenam, muncul dari dalam badan
    }
    strand(p.map((c, i) => [c.x, c.y, z[i], rad[i], 3 + 13 * Math.exp(-i / last * long / 40)]), 6);
    for (const s of q.strands) { // urat memuntir pelan sepanjang tentakel
        let pts = [];
        for (let i = 2; i <= last - 2; i++) {
            const a = s.a + i / last * long * .012, up = Math.cos(a), side = Math.sin(a);
            if (up < .05 || rad[i] < 3) { strand(pts, 3); pts = []; continue; }
            const r = rad[i] * .3 * Math.min(1, up * 2.5), c = side * rad[i] * .6;
            pts.push([p[i].x + nx[i] * c, p[i].y + ny[i] * c, z[i] + rad[i] * (1 - .36 * side * side) - r * .6, r + .2, 1.5]);
        }
        strand(pts, 3);
    }
    if (q.open < .03 || !q.splay) return;
    const tip = p[last], wide = q.splay < 0; // ujungnya melebar dan melekat di permukaan
    for (const s of q.strands) {
        const side = Math.sin(s.seed * 7) < 0 ? -1 : 1, l = Math.abs(q.splay) * s.far * q.open;
        const pts = [[tip.x, tip.y, 1, wide ? 5 : 2.2, wide ? 7 : 3]];
        for (let i = 1; i <= 6; i++) {
            const u = i / 6, a = s.fan + .5 * Math.sin(u * 3 + s.seed), r = (wide ? 5 : 2.2) * (1 - u) ** .7 + .5;
            const x = wide ? tip.x + side * l * u * 1.15 : tip.x + Math.cos(a) * l * u, y = wide ? tip.y + (s.fan / 6.3 - .5) * 12 * Math.min(1, u * 3) + 1.8 * Math.sin(u * 8 + s.seed) : tip.y + Math.sin(a) * l * u;
            pts.push([x, y, 1, r, (wide ? 7 : 3) * (1 - u) + 1]);
        }
        strand(pts, 3);
    }
}

// Menggambar tubuh beserta semua tentakelnya. Hasil: {x, y, width, height, px}, dibatasi di dalam `view`.
export function draw(mass, reach, view) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (x, y, m) => { x0 = Math.min(x0, x - m); y0 = Math.min(y0, y - m); x1 = Math.max(x1, x + m); y1 = Math.max(y1, y + m); };
    for (const p of mass.veno.spine) add(p.x, p.y, 54);
    for (const c of mass.clumps) add(c.x, c.y, 16);
    for (const q of reach.arms) if (q.p) { for (const p of q.p) add(p.x, p.y, 28); add(q.p.at(-1).x, q.p.at(-1).y, Math.abs(q.splay) * 1.2 * q.open + 14); }
    x0 = Math.floor(clamp(x0, view.x, view.x + view.width - 1)); y0 = Math.floor(clamp(y0, view.y, view.y + view.height - 1));
    x1 = Math.ceil(clamp(x1, x0 + 1, view.x + view.width)); y1 = Math.ceil(clamp(y1, y0 + 1, view.y + view.height));
    begin(x0 - G, y0 - G, x1 - x0 + 2 * G, y1 - y0 + 2 * G); // satu sel cadangan di tiap tepi
    body(mass);
    for (const q of reach.arms) trunk(q, mass, mass.veno.t);
    shade();
    return {x: X0, y: Y0, width: W, height: H, px: out.subarray(0, W * H * 4)};
}

// Sarang dari massa cair yang sama. Hanya digambar saat tumbuh; setelah jadi teksturnya dipakai ulang.
export function drawNest(nest, front) {
    begin(0, 0, NEST, NEST);
    const {sx, sy} = nest.place({x: 0, y: 0, width: 0, height: 0});
    const X = u => sx > 0 ? u : NEST - 1 - u, Y = v => sy > 0 ? v : NEST - 1 - v;
    for (const s of nest.segs) {
        const q = Math.min(1, (nest.grow * 1.06 - s.at) / .06);
        if (s.front !== front || q <= 0) continue;
        strand([[X(s.x0), Y(s.y0), 0, s.r0, 7], [X(s.x0 + (s.x1 - s.x0) * q), Y(s.y0 + (s.y1 - s.y0) * q), 0, s.r0 + (s.r1 - s.r0) * q, 7]], 2, .8);
    }
    shade();
    return {width: NEST, height: NEST, px: out.subarray(0, NEST * NEST * 4)};
}
