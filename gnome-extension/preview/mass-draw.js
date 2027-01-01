// Menggambar massa serat menjadi piksel RGBA (premultiplied). Setiap serat adalah tabung bulat mengilap
// dengan ketinggian sendiri, jadi serat saling menindih dan meninggalkan celah gelap di antaranya.
import {NEST} from './nest.js';
import {NODES, press, vineAt} from './reach.js';

let W = 0, H = 0, X0 = 0, Y0 = 0, depth = new Float32Array(0), out = new Uint8ClampedArray(0), whole = new Uint32Array(0), keep = new Uint8Array(0); // keep: bagian yang punya warna sendiri, seperti gigi dan mata
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// Arah cahaya dari kiri atas, dan arah pantulannya ke mata.
const LX = -.46, LY = -.62, LZ = .635, HX = -.255, HY = -.343, HZ = .904;

// Pita mendatar yang terisi, dari kolom lo sampai hi. Kotak sebuah tentakel panjang hampir seluruhnya kosong; yang dibersihkan dan dikirim ke desktop hanya isinya.
const BAND = 64, BIG = 150000; // tinggi satu pita, dan luas kanvas yang mulai dipotong menjadi pita, dalam piksel
let lo = [], hi = [];
function mark(x0, y0, x1, y1) { for (let b = Math.max(0, y0 / BAND | 0), e = Math.min(lo.length - 1, y1 / BAND | 0); b <= e; b++) { if (x0 < lo[b]) lo[b] = x0; if (x1 > hi[b]) hi[b] = x1; } }

function begin(x, y, w, h) {
    for (let b = 0; b < lo.length; b++) if (hi[b] >= lo[b]) for (let j = b * BAND, e = Math.min(H, j + BAND); j < e; j++) { const a = j * W + Math.max(0, lo[b]), z = j * W + Math.min(W - 1, hi[b]) + 1; depth.fill(-1e3, a, z); whole.fill(0, a, z); } // bekas gambar sebelumnya
    X0 = x; Y0 = y; W = w; H = h; lo = new Array(Math.ceil(h / BAND)).fill(1e9); hi = new Array(lo.length).fill(-1);
    if (depth.length < w * h) { const n = Math.ceil(w * h * 1.6); depth = new Float32Array(n).fill(-1e3); out = new Uint8ClampedArray(n * 4); whole = new Uint32Array(out.buffer); keep = new Uint8Array(n); } // dilebihkan: tentakel yang sedang memanjang membutuhkan kanvas lebih besar di tiap gambar
}

// lit: terang dasar, wet: kuat kilap. Kilap dipecah oleh pemanggil supaya tampak basah, bukan plastik.
function tube(ax, ay, az, ra, bx, by, bz, rb, lit, wet, wet0 = wet) {
    ax -= X0; bx -= X0; ay -= Y0; by -= Y0;
    const pad = Math.max(ra, rb) + 1;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - pad)), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx) + pad));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - pad)), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by) + pad));
    if (x0 > x1 || y0 > y1) return; mark(x0, y0, x1, y1);
    const dx = bx - ax, dy = by - ay, inv = 1 / (dx * dx + dy * dy + 1e-6), dr = rb - ra, dz = bz - az, dw = wet - wet0;
    const len2 = dx * dx + dy * dy, steep = Math.abs(dy) > .01, slope = steep ? dx / dy : 0, half = steep ? pad * Math.sqrt(1 + slope * slope) : 1e9;
    // Kapsulnya muat dalam satu lingkaran; irisannya dengan pita garis memberi batas tiap baris yang rapat.
    const cx = (ax + bx) / 2, cy = (ay + by) / 2, R = Math.sqrt(len2) / 2 + pad, R2 = R * R, top = Math.max(az, bz) + pad, drop = 1.4 * Math.sqrt(len2) + Math.abs(dz);
    for (let j = y0; j <= y1; j++) {
        const py = j - ay, mid = ax + py * slope, h2 = R2 - (j - cy) * (j - cy);
        if (h2 <= 0) continue;
        const h = Math.sqrt(h2), i0 = Math.max(x0, Math.ceil(Math.max(mid - half, cx - h))), i1 = Math.min(x1, Math.floor(Math.min(mid + half, cx + h)));
        for (let i = i0, n = j * W + i0; i <= i1; i++, n++) {
            const deep = depth[n];
            if (top <= deep) continue; // pasti tertutup serat lain
            const px = i - ax, run = (px * dx + py * dy) * inv;
            const t = run < 0 ? 0 : run > 1 ? 1 : run, ex = px - dx * t, ey = py - dy * t, r = ra + dr * t, e2 = ex * ex + ey * ey, lim = r + .5;
            if (e2 >= lim * lim) continue;
            const k = 1 / (r + .3), n2 = 1 - e2 * k * k, nz = n2 > 0 ? Math.sqrt(n2) : 0, z = az + dz * t + r * nz - (run === t ? 0 : (run < 0 ? -run : run - 1) * drop); // tutup ujungnya selalu di bawah ruas sebelahnya, jadi sambungannya tidak menjadi buku-buku
            if (z <= deep) continue;
            const nx = ex * k, ny = ey * k, dif = nx * LX + ny * LY + nz * LZ, l = (dif > 0 ? dif : 0) * lit + .05;
            let s = nx * HX + ny * HY + nz * HZ, spec = 0;
            if (s > .6) { s *= s; s *= s; s *= s; s *= s; spec = s * (wet0 + dw * t); if (spec > .68) spec = .68; }
            const red = 4.5 + 23 * l + 176 * spec, green = 5.5 + 35 * l + 202 * spec, blue = 10.5 + 72 * l + 232 * spec, inner = lim - 1;
            if (inner > 0 && e2 <= inner * inner) { whole[n] = 0xff000000 | blue << 16 | green << 8 | red; depth[n] = z; continue; }
            const cov = Math.min(1, lim - Math.sqrt(e2)), old = 1 - cov, m = n * 4; // tepi yang dihaluskan
            out[m] = (red - .5) * cov + out[m] * old;
            out[m + 1] = (green - .5) * cov + out[m + 1] * old;
            out[m + 2] = (blue - .5) * cov + out[m + 2] * old;
            out[m + 3] = 255 * cov + out[m + 3] * old;
            if (cov > .6) depth[n] = z;
        }
    }
}

// Isi gelap selalu berada di bawah semua serat, jadi cukup diisi rata per baris.
function fill(ax, ay, ra, bx, by, rb) {
    ax -= X0; bx -= X0; ay -= Y0; by -= Y0;
    const r = Math.max(ra, rb), n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / Math.max(2, r * .25))); mark(Math.max(0, Math.floor(Math.min(ax, bx) - r)), Math.floor(Math.min(ay, by) - r), Math.ceil(Math.max(ax, bx) + r), Math.ceil(Math.max(ay, by) + r));
    for (let k = 0; k <= n; k++) {
        const t = k / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, q = ra + (rb - ra) * t;
        for (let j = Math.max(0, Math.ceil(y - q)); j <= Math.min(H - 1, Math.floor(y + q)); j++) {
            const h = Math.sqrt(Math.max(0, q * q - (j - y) * (j - y))), i0 = Math.max(0, Math.ceil(x - h)), i1 = Math.min(W - 1, Math.floor(x + h));
            if (i0 <= i1) whole.fill(0xff120a07, j * W + i0, j * W + i1 + 1);
        }
    }
}

// Cairan kental: butir-butir [x, y, jari-jari] yang berdekatan melebur menjadi satu permukaan, lengkap dengan leher di antaranya. clear: beningnya bagian tengah; thick: cembungnya.
let pool = new Float32Array(0);
const BLOB = .62, LEVEL = .38; // jari-jari yang terlihat dibanding jangkauan butirnya, dan batas permukaannya
function goo(balls, thick, clear, z, gain = 1.5) { // gain: makin kecil, makin menggembung sampai ke tengahnya
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y, r] of balls) { const R = r / BLOB + 1; x0 = Math.min(x0, x - R); x1 = Math.max(x1, x + R); y0 = Math.min(y0, y - R); y1 = Math.max(y1, y + R); }
    x0 = Math.max(0, Math.floor(x0 - X0)); y0 = Math.max(0, Math.floor(y0 - Y0)); x1 = Math.min(W - 1, Math.ceil(x1 - X0)); y1 = Math.min(H - 1, Math.ceil(y1 - Y0));
    const w = x1 - x0 + 1, h = y1 - y0 + 1; if (w < 3 || h < 3) return; mark(x0, y0, x1, y1);
    if (pool.length < w * h) pool = new Float32Array(w * h); else pool.fill(0, 0, w * h);
    for (const [x, y, r, k = 1] of balls) {
        const R = r / BLOB, i2 = 1 / (R * R), cx = x - X0 - x0, cy = y - Y0 - y0; if (r < .3) continue;
        for (let j = Math.max(0, Math.ceil(cy - R)), jb = Math.min(h - 1, cy + R); j <= jb; j++) { const ry = (j - cy) * (j - cy), a = Math.sqrt(Math.max(0, R * R - ry)); for (let i = Math.max(0, Math.ceil(cx - a)), ib = Math.min(w - 1, cx + a), o = j * w + i; i <= ib; i++, o++) { const q = 1 - ((i - cx) * (i - cx) + ry) * i2; pool[o] += k * q * q; } }
    }
    const dome = o => { const f = (pool[o] - LEVEL) * gain; return f <= 0 ? 0 : f >= 1 ? 1 : Math.sqrt(f * (2 - f)); };
    for (let j = 1; j < h - 1; j++) for (let i = 1, o = j * w + 1; i < w - 1; i++, o++) {
        const f = pool[o]; if (f < LEVEL * .7) continue;
        const gx = pool[o + 1] - pool[o - 1], gy = pool[o + w] - pool[o - w], cov = clamp(.5 + (f - LEVEL) / (.5 * Math.hypot(gx, gy) + .02), 0, 1); if (cov <= 0) continue;
        const n = (j + y0) * W + i + x0, up = dome(o); if (z + up * thick < depth[n]) continue;
        let nx = (dome(o - 1) - dome(o + 1)) * thick * .5, ny = (dome(o - w) - dome(o + w)) * thick * .5; const l = 1 / Math.sqrt(nx * nx + ny * ny + 1); nx *= l; ny *= l;
        const dif = Math.max(0, nx * LX + ny * LY + l * LZ), side = 1 - l; let sp = nx * HX + ny * HY + l * HZ; sp = sp > .6 ? sp ** 26 : 0;
        const wet = Math.min(.8, sp * .62 * (side > .02 ? 1 : .25) + side * side * .16), a = cov * Math.min(1, clear + (1 - clear) * (1 - up) + wet), old = 1 - a, m = n * 4, v = .05 + .85 * dif;
        out[m] = (4.5 + 23 * v + 176 * wet) * a + out[m] * old; out[m + 1] = (5.5 + 35 * v + 202 * wet) * a + out[m + 1] * old; out[m + 2] = (10.5 + 72 * v + 232 * wet) * a + out[m + 2] * old; out[m + 3] = 255 * a + out[m + 3] * old;
        if (a > .95) depth[n] = z + up * thick;
    }
}

const glint = (s, seed) => { const q = Math.sin(s * .13 + seed) * Math.sin(s * .047 + seed * 2.3); return q > .15 ? q * 1.35 : .06; };

// Dagingnya sering tertinggal dari tulangnya, atau menipis saat ditarik. Pangkal tentakel ikut daging itu, jadi selalu berada di dalam badan; makin ke ujung makin tidak berubah.
function sunk(q, p, mass) {
    const {seat: [i]} = q, bone = mass.veno.spine[i], [x, y] = mass.at(i, 0), most = mass.half(i) * .45;
    let ox = p[0].x - bone.x, oy = p[0].y - bone.y; const d = Math.hypot(ox, oy), k = d > most ? most / d : 1; ox = x + ox * k - p[0].x; oy = y + oy * k - p[0].y;
    let near = 0; return p.map((o, j) => { if (j) near += Math.hypot(o.x - p[j - 1].x, o.y - p[j - 1].y); const w = Math.exp(-near / 42) * (1 - j / (p.length - 1)); return {x: o.x + ox * w, y: o.y + oy * w}; });
}
// Titik fisikanya selalu sama banyak, jadi pada tentakel panjang jaraknya puluhan piksel. Digambar apa adanya, lengkungnya bersudut dan serat yang melilit terputus di tiap ruas.
const FINE = 10; // px, jarak dua titik yang digambar; yang sangat panjang melengkung lebih landai, jadi boleh sampai 15
export function fine(p, long) {
    const last = p.length - 1, n = Math.ceil(long / clamp(long / 75, FINE, 15)); if (n <= last) return p;
    return Array.from({length: n + 1}, (_, j) => {
        const s = j / n * last, i = Math.min(last - 1, Math.floor(s)), u = s - i, b = p[i], c = p[i + 1], a = p[i - 1] ?? {x: 2 * b.x - c.x, y: 2 * b.y - c.y}, d = p[i + 2] ?? {x: 2 * c.x - b.x, y: 2 * c.y - b.y};
        const at = k => .5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u);
        return {x: at('x'), y: at('y')};
    });
}
function trunk(q, mass, t) {
    const {long} = q; if (!q.p || long < 6) return;
    const dense = q.even ? q.p : fine(q.p, long), p = q.seat ? sunk(q, dense, mass) : dense; // benda yang diperagakan memang boleh bersudut
    const thin = Math.sqrt(130 / (long + 90)), base = 15 * q.fat * clamp(thin, .5, 1.05), grow = Math.min(1, long / 60), last = p.length - 1;
    const nx = [], ny = [], rad = [];
    for (let i = 0; i <= last; i++) {
        const a = p[Math.max(0, i - 1)], b = p[Math.min(last, i + 1)], d = Math.hypot(b.x - a.x, b.y - a.y) || 1, u = i / last;
        nx.push(-(b.y - a.y) / d); ny.push((b.x - a.x) / d);
        // Pangkal melebur ke massa; benjolan bergerak ke ujung: isi tubuh yang sedang mengalir.
        const bulge = 1 + .07 * Math.sin(u * long * .05 - t * 3.4 + q.seed);
        const near = u * long, root = q.seat ? 5 * Math.exp(-near / 26) : q.even ? 13 * Math.exp(-near / 30) : 15 * Math.exp(-near / 20) + 8 * Math.exp(-near / 58); // pangkalnya menggunung dari badan, lalu meruncing terus sampai ujung
        rad.push(q.even ? (base * .5 * bulge + 1.6 + root * q.fat * mass.size) * grow : ((base * 1.06 * (1 - .93 * u ** .8) * bulge + .9) * mix(1, q.thin ?? 1, Math.min(1, near / 70)) + root * q.fat * mass.size) * grow);
        if (!q.even) rad[i] = Math.min(rad[i], ((q.seat ? .22 + .5 * Math.min(1, near / 24) : .8) * mass.half(q.seat?.[0] ?? q.root ?? 0) + .12 * near) * (1 + .1 * Math.sin(near * .11 + q.seed))); // pangkalnya tidak pernah lebih gemuk dari badan tempatnya tumbuh
    }
    const z = q.seat ? i => 9 - 22 * Math.exp(-i / last * long / 16) : i => 9 + 12 * Math.exp(-i / last * long / 45); // tumbuh dari dalam badan: kulit badannya menutupi pangkalnya
    for (let i = 0; i < last; i++) tube(p[i].x, p[i].y, z(i) - rad[i], rad[i] * .86, p[i + 1].x, p[i + 1].y, z(i + 1) - rad[i + 1], rad[i + 1] * (q.even && i === last - 1 ? .35 : .86), .22, 0);
    const bx = -ny[0], by = nx[0], tip = p[last];
    for (const s of q.strands) {
        let lx = 0, ly = 0, lz = 0, lr = 0, lg = 0, has = false, along = 0;
        // Serat ini berasal dari permukaan tubuh, lalu tertarik masuk ke belalai.
        const w = s.wide * (q.seat ? 9 : 21) * mass.size, back = q.seat ? .12 * s.back : s.back, from = [p[0].x + bx * back + nx[0] * w, p[0].y + by * back + ny[0] * w];
        const go = (x, y, zz, r, lit) => {
            if (has) along += Math.hypot(x - lx, y - ly);
            const g = glint(along - t * 34, s.seed);
            if (has) tube(lx, ly, lz, lr, x, y, zz, r, lit, g, lg);
            lg = g; lx = x; ly = y; lz = zz; lr = r; has = true;
        };
        go(from[0], from[1], q.seat ? -12 : 14, .6, .8);
        const end = Math.round(last * s.end);
        for (let i = 1; i <= end; i++) {
            const u = i / last, join = Math.min(1, u * long / 34), a = s.a + u * long * (q.even ? .011 : .021) + (q.even ? .35 : .6) * Math.sin(u * 5 + s.seed); // saling melilit
            const c = Math.sin(a) * rad[i] * .88, up = Math.cos(a) * rad[i] * .8;
            if (up < -rad[i] * .45 && join >= 1) { has = false; continue; } // sisi bawah tidak terlihat
            const x = p[i].x + nx[i] * c, y = p[i].y + ny[i] * c, r = s.r * grow * (q.even ? clamp(rad[i] / 7, .45, 1.25) : clamp(rad[i] / 7, .3, 1.35) * (1 + .22 * Math.sin(u * 13 + s.seed * 3)) * (join < 1 ? 1 : clamp((up / rad[i] + .5) * 2.6, .15, 1))); // meruncing saat menyelam ke sisi bawah, jadi tidak berakhir sebagai takik
            go(from[0] + (x - from[0]) * join, from[1] + (y - from[1]) * join, z(i) + up - r, r, .95);
        }
        if (q.even && q.open > .03 && q.splay) { // ujung terurai dan mencengkeram permukaan
            lx = tip.x; ly = tip.y; lz = 7; lr = 1.9; has = true;
            const n = 7, l = q.splay * s.far * q.open;
            for (let i = 1; i <= n; i++) {
                const u = i / n, r = 2 * (1 - u) ** .6 + .35, a = s.fan + .5 * Math.sin(u * 3 + s.seed);
                go(tip.x + Math.cos(a) * l * u, tip.y + Math.sin(a) * l * u, 7 - 5 * u, r, .9);
            }
        }
    }
}

const mix = (a, b, k) => a + (b - a) * k;
// Cabang kecil yang menggeliat di sepanjang tentakel yang panjang.
function twigs(q, t) {
    if (!q.p || q.even || q.long < 105) return;
    for (const w of q.twigs) {
        let s = w;
        const i = Math.round(s.u * (NODES - 1)), a = q.p[i], b = q.p[Math.min(NODES - 1, i + 1)], d = Math.hypot(b.x - a.x, b.y - a.y) || 1, dx = (b.x - a.x) / d, dy = (b.y - a.y) / d, l = s.long * smoothly((q.f - s.u) * 5) * Math.min(1, (q.long - 105) / 70), pts = [];
        if (l < 2) continue;
        if (q.side) { if (s.u > .55) continue; s = {...w, side: dx * q.side > 0 ? 1 : -1}; } // di dekat tulisan pengguna rantingnya hanya tumbuh menjauhinya
        let x = a.x, y = a.y, h = Math.atan2(dy, dx) + s.side * (.5 + .15 * Math.sin(t * 2.1 + s.seed));
        for (let j = 0; j <= 7; j++) { const u = j / 7; pts.push([x, y, 9 - 4 * u, s.r * (1.5 - 1.3 * u) + .15]); h += s.side * s.curl * .2 * Math.sin(t * 1.7 + s.seed + u * 2.5); x += Math.cos(h) * l / 7; y += Math.sin(h) * l / 7; }
        vine(pts, s.seed, .9);
    }
}
// Ujung yang menyentuh melebar seperti lendir: satu gumpal pipih dengan juluran tumpul yang tidak sama panjang. Saat lepas ia masih melekat, melar menjadi benang, lalu putus.
function pad(q, t) {
    if (!q.p || q.even || q.tips || q.web || !q.splay) return;
    const tip = q.p[NODES - 1], k = smoothly(q.open), size = Math.abs(q.splay), off = q.phase === 'back' && q.left, far = off ? Math.hypot(tip.x - q.left[0], tip.y - q.left[1]) / (size * 3) : 0, stuck = off ? clamp(1 - far * .62, 0, 1) : 1; // far: 1 = benangnya sudah sepanjang yang ia sanggup
    const away = off ? Math.max(smoothly((far - .85) / .75), smoothly((.8 - q.k) / .4)) : 0, // selalu sampai ke ujungnya sebelum tentakelnya habis
        [cx, cy] = off ? [mix(q.left[0], tip.x, away), mix(q.left[1], tip.y, away)] : [tip.x, tip.y]; // sisanya terbang menyusul ujungnya
    if (k > .02 || q.phase === 'back' && stuck > 0) {
        const m = q.phase === 'back' ? smoothly(stuck * 1.5) : k, pre = q.p[NODES - 4], hx = tip.x - pre.x, hy = tip.y - pre.y, hd = Math.hypot(hx, hy) || 1, balls = [[cx, cy, size * .42 * m + 1.5]];
        for (let i = 0; i < 7; i++) {
            const o = q.strands[i], a = (i + .55 * Math.sin(o.seed)) / 7 * 2 * Math.PI, l = size * (.42 + .72 * o.far ** 1.6) * m * (1 + .05 * Math.sin(t * 2.3 + o.seed)), fat = size * (.34 - .1 * o.far) * (.4 + .6 * m);
            for (let j = 1; j <= 4; j++) { const u = j / 4, w = a + .4 * Math.sin(o.seed * 2) * u; balls.push([cx + Math.cos(w) * l * u, cy + Math.sin(w) * l * u, fat * (1 - .5 * u), .75 - .25 * u]); } // juluran tumpul, pangkalnya lebar
        }
        if (q.phase !== 'back') for (let j = 1; j <= 4; j++) balls.push([tip.x - hx / hd * j * size * .2, tip.y - hy / hd * j * size * .2, size * .26 * m * (1 - j * .17) + 1, .8]); // merayap naik ke belalainya
        goo(balls, 7, 1, 6, .42);
    }
    if (q.phase === 'back' && q.left && stuck > .02) { // benangnya makin tipis selama ditarik, lalu putus dan menyentak pulang
        const dx = tip.x - cx, dy = tip.y - cy, d = Math.hypot(dx, dy); if (d < 3) return;
        for (let i = 0; i < 3; i++) { const o = q.strands[i + 9], snap = far > .8 + .13 * i, side = (i - 1) * size * .22, r = clamp(size * .2 * (1.1 - .75 * far), .7, 3.2), pts = [], end = snap ? .3 : 1;
            for (let j = 0; j <= 9; j++) { const u = 1 - j / 9 * end, thin = snap ? 1 - .7 * j / 9 : .35 + .65 * Math.abs(2 * u - 1) ** 1.6, bow = Math.sin(Math.PI * u) * (side * .6 + 3 * Math.sin(t * 30 + o.seed) * (snap ? 1 : .3)); pts.push([cx + dx * u + (-dy / d) * bow + side * (1 - u) * -dy / d, cy + dy * u + dx / d * bow + side * (1 - u) * dx / d, 7, r * thin + .25]); }
            vine(pts, o.seed, .95); }
    }
}

// Tabung berkelok lewat titik-titik, mengilap terputus-putus seperti serat lainnya.
function vine(points, seed, lit = .9) {
    let l = null, g0 = 0, along = 0;
    for (const p of points) {
        if (l) along += Math.hypot(p[0] - l[0], p[1] - l[1]);
        const g = glint(along, seed);
        if (l) tube(l[0], l[1], l[2], l[3], p[0], p[1], p[2], p[3], lit, g, g0);
        l = p; g0 = g;
    }
}

// Ujung yang mengetik: lima jari berbuku. Jari yang mengetuk menjulur ke huruf yang baru muncul.
function hand(q, mass) {
    const tip = q.p[NODES - 1], [cx, cy] = q.aim, k = q.open, palm = q.palm ?? 1;
    if (k < .03) return;
    q.tips.forEach((age, i) => {
        const hit = press(age), side = i - 2, rx = tip.x + side * 9.5, ry = tip.y + palm * (1 - 7 * press(age - .16) + Math.abs(side) * 2.5) + 1.4 * Math.sin(mass.veno.t * 3 + i * 1.9);
        const ex = tip.x + (rx + (cx - (q.side ? 1 : 15) - rx) * hit - tip.x) * k, ey = tip.y + (ry + (cy + (q.side > 0 ? -15 : q.side ? 12 : -13) - ry) * hit - tip.y) * k; // hurufnya di kiri atas ujung tentakel; side: mengetuk di samping tulisan pengguna, tanpa menyentuh hurufnya
        const mx = (tip.x + ex) / 2 + side * 4, my = (tip.y + ey) / 2 - palm * (Math.abs(tip.y - ey) / 2 + 9 - 6 * hit), pts = []; // buku jarinya menjauhi tulisan, ujungnya menunjuk ke tulisan: ke bawah bila tangannya di atas, ke atas bila di bawah
        for (let j = 0; j <= 7; j++) { const u = j / 7, s = 1 - u; pts.push([s * s * tip.x + 2 * s * u * mx + u * u * ex, s * s * tip.y + 2 * s * u * my + u * u * ey, 9 + 5 * Math.sin(Math.PI * u) + 3 * hit, 3.5 - 1.9 * u + (j === 7 ? .6 + 1.1 * hit : 0)]); }
        vine(pts, i * 1.7 + q.seed, .95);
    });
}

// Bidang gelap di dalam sebuah bentuk, di atas badan tetapi di bawah serat bendanya.
function flood(pts) {
    let y0 = Infinity, y1 = -Infinity;
    for (const [, y] of pts) { y0 = Math.min(y0, y - Y0); y1 = Math.max(y1, y - Y0); }
    const xs = pts.map(q => q[0] - X0); mark(Math.max(0, Math.floor(Math.min(...xs))), y0, Math.min(W - 1, Math.ceil(Math.max(...xs))), y1);
    for (let j = Math.max(0, Math.ceil(y0)); j <= Math.min(H - 1, Math.floor(y1)); j++) {
        const cut = [];
        for (let i = 0; i < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length], a = ay - Y0, b = by - Y0; if (a <= j !== b <= j) cut.push(ax - X0 + (bx - ax) * (j - a) / (b - a)); }
        cut.sort((a, b) => a - b);
        for (let i = 0; i + 1 < cut.length; i += 2) for (let x = Math.max(0, Math.ceil(cut[i])), n = j * W + x; x <= Math.min(W - 1, Math.floor(cut[i + 1])); x++, n++) if (depth[n] < 2) { whole[n] = 0xff20120c; depth[n] = 2; }
    }
}

// Isi benda yang sedang diperagakan: bidang gelapnya, lalu tulisan dan bagian-bagiannya.
function decor({on, z, fill, ink, thin = 1}, f) { // thin: selagi berganti bentuk, bidang gelapnya menghilang sebentar
    const k = Math.min(on > 0 ? 1 : 0, clamp(f * 1.6 - .6, 0, 1));
    if (k <= 0) return;
    if (on > .75 && thin > .8) for (const p of fill) flood(p);
    for (const {p, r, r1 = r, lit = 1, z: high = 10} of ink) for (let i = 0, n = Math.max(1, p.length - 1); i < n; i++) {
        const a = p[i], b = p[Math.min(p.length - 1, i + 1)], w = u => Math.max(.7, (r + (r1 - r) * u) * k * Math.max(z, .6)), g = lit > 1.4 ? .18 : .5 * glint(i * 9 + r * 40, r * 7) + .1;
        tube(a[0], a[1], high, w(i / n), b[0], b[1], high, w((i + 1) / n), lit, g);
    }
}

// Bercak tempat tentakelnya mendarat: massanya memipih dan menjulurkan akar pendek ke segala arah.
function splat(q, off) {
    const [rx, ry] = q.aim, k = smoothly(q.open * 2.6) * (1 - .1 * q.flinch);
    for (let i = 0; i < 26; i++) {
        const a = i * 2.4 + q.seed, l = (13 + 15 * Math.abs(Math.sin(i * 5.3 + q.seed))) * k, pts = [];
        for (let j = 0; j <= 5; j++) { const u = j / 5, w = a + .9 * Math.sin(u * 2.4 + i) * u; pts.push([rx + Math.cos(w) * l * u * 1.35, ry + Math.sin(w) * Math.min(l, 13) * u, 8.5 - 3 * u, (3.4 * (1 - u) ** .5 + .4) * k]); }
        vine(off(pts), i + q.seed, .85);
    }
}
// Sulur yang merambat mengitari tulisan: tiap sulur punya jalur, jangkauan, dan kelambatannya sendiri.
function creep(q, mass) {
    const b = q.box(), t = mass.veno.t, open = q.open, mid = b.y + b.h / 2;
    if (open <= 0) return;
    // Yang hampir menyentuh tulisannya didorong ke sisi terdekat.
    const off = p => { for (const o of p) if (o[0] > b.x - 5 && o[0] < b.x + b.w + 5) { const r = o[3] + 2; o[1] = o[1] < mid ? Math.min(o[1], b.y - r) : Math.max(o[1], b.y + b.h + r); } return p; };
    splat(q, off);
    q.web.forEach((s, i) => {
        const long = s.len, first = s.first ?? long;
        if (long < 4) return;
        const n = Math.max(4, Math.min(64, Math.ceil(long / 8))), jerk = 2.2 * q.flinch * Math.sin(t * 46 + i), pts = [];
        const at = d => { const [x, y] = vineAt(q, s, d, t); return [x, y + jerk * Math.min(1, d / 34)]; };
        for (let j = 0; j <= n; j++) { const v = j / n, [x, y] = at(v * long); pts.push([x, y, 6 + 3 * Math.sin(v * long / 24 + s.seed) - 2 * v, s.r * (s.base ? .8 : 1) * (1.15 - .7 * v) * (j === n ? 1.25 : 1) + .3]); } // ujungnya menggembung: bagian yang sedang mencari jalan
        vine(off(pts), s.seed, .85);
        const side = (long - s.fork * first) / 40; // cabang tumbuh setelah sulur induknya lewat, selalu menjauhi tulisannya
        if (s.fork && side > 0) {
            const d0 = s.fork * first, [x, y] = at(d0), [x1, y1] = at(d0 + 4), d = Math.hypot(x1 - x, y1 - y) || 1, ux = (x1 - x) / d, uy = (y1 - y) / d, o = ux * (y - mid) < 0 ? -1 : 1, l = (8 + 11 * s.curl) * Math.min(1, side), c = [];
            for (let j = 0; j <= 7; j++) { const u = j / 7, a = o * (.95 - .9 * u * s.curl); c.push([x + l * u * (ux * Math.cos(a) - uy * Math.sin(a)) * 1.2, y + l * u * (uy * Math.cos(a) + ux * Math.sin(a)) * 1.2, 7 - 3 * u, s.r * .72 * (1 - .75 * u) + .25]); }
            vine(off(c), s.seed * 1.3, .85);
        }
    });
}
const smoothly = x => { const v = clamp(x, 0, 1); return v * v * (3 - 2 * v); };

// Lapisan lendir yang tertinggal di belakang badannya: tipis dan bening di tengah, menebal di pinggir, dan ujungnya menggumpal karena sedang ditarik pulang. Digambar paling bawah, jadi badannya selalu menutupinya.
function slime(mass) {
    const balls = [], t = mass.veno.t;
    for (const q of mass.slime) {
        const ex = q.x - q.ax, ey = q.y - q.ay, d = Math.hypot(ex, ey), n = Math.ceil(d / 1.5), thin = clamp(Math.sqrt(75 / (d + 12)), .62, 1.15) * q.size * q.grow * smoothly((d - 30) / 45); if (d < 6 || thin < .05) continue;
        for (let i = 0; i <= n; i++) { // hanya pada serat yang sudah membentang: tebal di pangkalnya, melar tipis berbutir, dan sedikit melebar lagi di titik tempelnya
            const k = i / n, o = 1 - k, x = o * o * q.ax + 2 * o * k * q.mx + k * k * q.x, y = o * o * q.ay + 2 * o * k * q.my + k * k * q.y, bead = 1 + .32 * Math.sin(k * d * .17 + q.seed - t * 1.6) + .16 * Math.sin(k * d * .39 + q.seed * 2);
            const r = ((2.3 * (1 - .45 * k) + 7 * Math.exp(-k * d / 22)) * bead + 1.1 * Math.exp(-(((o * d - 3) / 8) ** 2))) * thin + .75;
            balls.push([x, y, r, Math.max(.3, 1.5 / (r / BLOB) * .95)]);
        }
    }
    if (!balls.length) return;
    goo(balls, 4, .58, 0);
}

// Daging lidahnya: satu selaput basah yang lebar di pangkal dan terurai menjadi jari di ujungnya. Serat-seratnya menjadi urat di atasnya.
function flesh(mass) {
    const balls = [], {vx, vy} = mass.veno.spine[2], fast = 1 - .9 * smoothly((Math.hypot(vx, vy) - 170) / 160); // melaju: selaputnya terurai menjadi serat, tidak menjadi papan
    for (const c of mass.clumps) {
        const film = c.lobe ? 1 : c.fringe ? 0 : c.aft; if (!(film > .05) || c.tow || c.grow < .06 || !c.fibres[0].set) continue;
        const [ax, ay] = mass.at(c.s, c.w * .8), lead = c.lead === c; let mx = 0, my = 0; for (const f of c.fibres) { mx += f.mx / c.fibres.length; my += f.my / c.fibres.length; }
        if (fast < .25) continue; const d = Math.hypot(c.x - ax, c.y - ay), thin = clamp((64 / (d + 14)) ** .75, .34, 1.15) * Math.min(1, c.grow * 1.6) * film * fast, wide = Math.min(lead ? 14 : 10, mass.half(c.s) * .6, 2 + .34 * d); // yang sedang memendek tidak menjadi bola
        for (let k = 0, step = 0; k <= d; k += step) { // butirnya renggang di pangkal yang tebal, rapat di jari yang tipis
            const u = k / (d || 1), v = 1 - u, r = Math.max(1.1, (wide * v ** .8 + 1.8) * thin); step = Math.max(1.6, r * .7);
            balls.push([v * v * ax + 2 * v * u * mx + u * u * c.x, v * v * ay + 2 * v * u * my + u * u * c.y, r, Math.min(.9, step / (r / BLOB) * .85)]);
        }
    }
    // Tapak: ujung lidah yang baru menempel memipih melintang, lalu menyatu lagi dengan jarinya. Selalu bersambung dengan jarinya, jadi tidak pernah tampak sebagai bercak.
    for (const c of mass.clumps) {
        const hit = (c.hit ?? 0) * (fast > .6 ? 1 : 0); if (!c.lobe || c.tow || c.state !== 'tempel' || hit < .05 || c.aft > .3) continue;
        const f = c.fibres[0], ex = c.x - f.mx, ey = c.y - f.my, d = Math.hypot(ex, ey) || 1, ux = ex / d, uy = ey / d, r = 1.8 + 2.6 * Math.sin(Math.PI * Math.min(1, hit * 1.1) ** .8);
        for (let k = 0; k <= 4; k++) { const w = (k - 2) * r * .75, back = Math.abs(k - 2) * r * .5; balls.push([c.x - ux * (back + r * .6) - uy * w, c.y - uy * (back + r * .6) + ux * w, r * (1 - .16 * Math.abs(k - 2)), .7]); }
        balls.push([c.x - ux * r * 2, c.y - uy * r * 2, r * .9, .7], [c.x - ux * r * 3.4, c.y - uy * r * 3.4, r * .75, .7]);
    }
    if (balls.length) goo(balls, 7, 1, 3, .8);
}

function body(mass) {
    const {veno} = mass, t = veno.t, now = veno.mood.now, buzz = now.shake;
    // Isi yang gelap di bawah serat, supaya tidak ada lubang di tengah tubuh.
    const head = mass.at(0, 0), tail = mass.at(5, 0), curl = mass.ball;
    const bent = s => { const k = Math.min(4, Math.floor(s)), a = mass.norm[k], b = mass.norm[k + 1]; return .6 + .4 * Math.max(0, a[0] * b[0] + a[1] * b[1]); };
    const short = Math.min(1, .25 + .75 * veno.gait.long); // badan yang memampat: seratnya merapat, isinya ikut mengecil
    const along = ([x, y]) => x * mass.dx + y * mass.dy, reach = [0, 1, 2, 3, 4, 5].map(s => along(mass.at(s, 0))), front = Math.max(...reach), back = Math.min(...reach);
    const core = (s, [x, y]) => { // tidak pernah menonjol melewati ujung kepala atau ekor
        const side = veno.touch.slot ? Math.min(...[-1, 1].map(w => { const [u, v] = mass.at(s, w); return Math.hypot(u - x, v - y); })) * 1.1 : Infinity; // di celah intinya ikut terjepit
        const r = Math.min(mass.half(s), side) * (.6 + .24 * Math.sin(Math.PI * s / 5)), far = Math.min(Math.hypot(x - head[0], y - head[1]), Math.hypot(x - tail[0], y - tail[1]));
        const q = along([x, y]), room = 2 + .8 * Math.min(far, Math.max(.4 * far, Math.min(front - q, q - back))); // ujung yang terlipat balik tidak menambah ruang
        return Math.min(r * bent(s) * (1 - .24 * curl) * short, room * short + 20 * curl ** 3); // mengecil di tikungan tajam, supaya tetap tertutup serat
    };
    for (let i = 0; i < 10; i++) {
        const s = i / 2, a = mass.at(s, 0), b = mass.at(s + .5, 0), ra = core(s, a), rb = core(s + .5, b);
        fill(a[0], a[1], ra, b[0], b[1], rb);
    }
    // Serat punggung tersisir searah gerak dan bergulung ke depan sejauh tubuh berpindah.
    const slim = mass.flow * (1 - curl) * short, end = 1.5 * slim, taper = s => 1 - .82 * slim * clamp((s - 3.3) / 3.3, 0, 1) ** 1.3; // merayap: ekornya memanjang dan meruncing, seratnya berkumpul ke satu ujung
    const full = mass.size * (1 + .16 * mass.puddle); // kulitnya ikut menebal saat perutnya penuh atau badannya melebar
    for (const m of mass.mats) {
        const roll = m.turn + mass.travel / 210; // sekaligus memuntir pelan; yang sedang di bawah tidak terlihat
        if (Math.cos(roll) < -.12) continue;
        const span = 6.4 + end + m.len, ph = (((m.phase + mass.travel / 178) % 1) + 1) % 1, s0 = 5.7 + end - ph * span;
        let has = false, lx, ly, lz, lr, lg;
        const n = Math.ceil(m.len * 3.4);
        for (let i = 0; i <= n; i++) {
            const u = i / n, s = s0 + u * m.len;
            if (s < -.75 || s > 5.75 + end) { has = false; continue; }
            const w = clamp(1.18 * Math.asin(.97 * Math.sin(roll + .16 * (s - 2.5))) * .62 * clamp((Math.min(s + 1.2, 5.7 + end - s) + 1.1) / 1.6, .3, 1) * taper(s) + // tersebar rata, merapat di ujung
                m.drift * taper(s) * Math.sin(s * 1.5 + m.seed + t * .45) + .12 * Math.sin(s * 3.1 + m.seed * 3 - t * .3), -.99, .99);
            const up = mass.raised(s), climb = up > 0 ? mass.rise.k * (.95 + .95 * Math.sin(m.seed * 7)) : 0; // ujung yang menjadi leher: tiap seratnya habis di ketinggian sendiri, jadi tidak ada garis batas
            const brow = Math.min(s - (1.05 * w * w - .45) - (mass.rise?.tail ? 0 : climb), 5.55 + end * (.55 + .45 * Math.sin(m.seed * 7)) - .9 * w * w - s - (mass.rise?.tail ? climb : 0)); // kedua ujungnya tumpul membulat: tiap serat berakhir di lengkungnya, bukan di satu titik
            if (brow < 0) { has = false; continue; }
            const [x, y] = mass.at(s, w), lift = 3.5 * Math.sin(s * 2.3 + m.seed * 5);
            const z = mass.dome(s, w) + lift, r = m.r * full * clamp(.35 + Math.cos(roll) * 2.4, .1, 1) * Math.sin(Math.PI * clamp(.06 + .9 * u, 0, 1)) ** .6
                * clamp(climb ? .1 + brow * 1.1 : .3 + brow * 2.2, .1, 1) * (.35 + .65 * taper(s));
            const jx = buzz ? buzz * 1.6 * Math.sin(t * 51 + m.seed + s) : 0;
            const g = glint(s * 17 + m.seed * 9, m.seed);
            if (has) tube(lx, ly, lz, lr, x + jx, y, z, r, .45 + .55 * clamp(z / 26, 0, 1), g, lg);
            lg = g; lx = x + jx; ly = y; lz = z; lr = r; has = true;
        }
    }
    flesh(mass);
    for (const c of mass.clumps) for (const f of c.fibres) {
        if (c.grow < .02 || !f.set) continue;
        let thick = f.r * f.thin * Math.min(1, .15 + c.grow * 1.7) * (!c.fringe && !c.tow && f !== c.fibres[0] ? 1 - c.aft : 1); if (thick < .3) continue; // lidah yang tertinggal menyatu: tinggal selaputnya dengan satu urat
        let lx = f.x0, ly = f.y0, lz = f.z0, lr, lg = 0;
        const ex = f.x1 - f.x0, ey = f.y1 - f.y0, el = Math.hypot(ex, ey) || 1;
        lr = thick *= Math.min(1, .3 + el / 20); lr *= 1.3; // yang hampir terserap menipis, tidak menjadi bola
        const j = buzz ? buzz * 2.2 * Math.sin(t * 47 + f.seed) : 0;
        const n = clamp(Math.ceil(el / 6), 5, 16); // serat pendek cukup beberapa ruas
        for (let i = 1; i <= n; i++) {
            const u = i / n, v = 1 - u, q = Math.min(f.wave * f.bend, el * .085) * Math.sin(u * 5.5 + f.turn) * Math.min(1, u * 2) + j * u; // menggeliat saat bergerak, diam saat menempel
            const x = v * v * f.x0 + 2 * v * u * f.mx + u * u * f.x1 - ey / el * q, y = v * v * f.y0 + 2 * v * u * f.my + u * u * f.y1 + ex / el * q;
            const z = f.z0 * v * v + 1.5 + c.lift * u * (1.4 - u), r = thick * (1.3 - 1.15 * u ** 1.5) + .15;
            const g = glint(u * 60 - mass.travel * .3, f.seed) * .8;
            tube(lx, ly, lz, lr, x, y, z, r, .5 + .4 * v, g, lg);
            lg = g; lx = x; ly = y; lz = z; lr = r;
        }
    }
}

// Menggambar tubuh beserta semua tentakelnya. Hasil: {x, y, width, height, px, keep}, dibatasi di dalam `view`. head: kepala yang sedang berbicara (head.js).
export function draw(mass, reach, view, head = null) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (x, y, m) => { x0 = Math.min(x0, x - m); y0 = Math.min(y0, y - m); x1 = Math.max(x1, x + m); y1 = Math.max(y1, y + m); };
    const extras = new Map();
    for (const q of reach.arms) if (q.p && q.extra) { const e = q.extra(); extras.set(q, e); for (const l of e.ink) for (const p of l.p) add(p[0], p[1], 9); }
    for (const p of mass.veno.spine) add(p.x, p.y, 54);
    for (const c of mass.clumps) add(c.x, c.y, 16);
    for (const q of mass.slime) { add(q.x, q.y, 14); add(q.mx, q.my, 14); }
    for (const q of reach.arms) if (q.p) { for (const p of q.p) add(p.x, p.y, 28); add(q.p.at(-1).x, q.p.at(-1).y, Math.abs(q.splay) * 1.4 * q.open + (q.tips ? 40 : 14)); if (q.phase === 'back' && q.left && q.k > .5) add(...q.left, Math.abs(q.splay) * 1.4 + 6); if (q.web) { const b = q.box(); add(b.x, b.y, 56); add(b.x + b.w, b.y + b.h, 72); add(...q.aim, 48); } }
    const speaks = !!head?.on; if (speaks) head.bounds(add);
    x0 = Math.floor(clamp(x0, view.x, view.x + view.width - 1)); y0 = Math.floor(clamp(y0, view.y, view.y + view.height - 1));
    x1 = Math.ceil(clamp(x1, x0 + 1, view.x + view.width)); y1 = Math.ceil(clamp(y1, y0 + 1, view.y + view.height));
    begin(x0, y0, x1 - x0, y1 - y0);
    slime(mass); body(mass);
    for (const q of reach.arms) { trunk(q, mass, mass.veno.t); twigs(q, mass.veno.t); pad(q, mass.veno.t); const e = q.p && extras.get(q); if (e) decor(e, q.f); if (q.p && q.tips) hand(q, mass); if (q.p && q.web && q.phase !== 'go') creep(q, mass); }
    if (speaks) { mark(0, 0, W - 1, H - 1); keep.fill(0, 0, W * H); head.paint({W, H, X0, Y0, depth, out, keep}); }
    return {x: x0, y: y0, width: W, height: H, px: out.subarray(0, W * H * 4), keep: speaks ? keep : null};
}

// Gambar terakhir dipotong menjadi pita yang pas dengan isinya, berurutan di satu larik. Hasil: {px, parts: [[x, y, lebar, tinggi, letaknya dalam larik]]}, atau null bila kanvasnya kecil.
let strip = new Uint32Array(0);
export function slices(d) {
    if (d.keep || W !== d.width || H !== d.height || W * H < BIG) return null;
    const parts = []; let size = 0;
    for (let b = 0; b < lo.length; b++) { if (hi[b] < lo[b]) continue; const x = Math.max(0, lo[b]), y = b * BAND, w = Math.min(W - 1, hi[b]) - x + 1, h = Math.min(H, y + BAND) - y; parts.push([x, y, w, h, size]); size += w * h; }
    if (strip.length < size) strip = new Uint32Array(Math.ceil(size * 1.3));
    for (const [x, y, w, h, at] of parts) for (let j = 0; j < h; j++) { const n = (y + j) * W + x; strip.set(whole.subarray(n, n + w), at + j * w); }
    return {px: new Uint8ClampedArray(strip.buffer, 0, size * 4), parts: parts.map(([x, y, w, h, at]) => [x + d.x, y + d.y, w, h, at * 4])};
}

// Sarang dianyam dari serat yang sama. Hanya digambar saat tumbuh; setelah jadi teksturnya dipakai ulang.
export function drawNest(nest, front) {
    const {sx, sy} = nest.place({x: 0, y: 0, width: 0, height: 0}), X = u => sx > 0 ? u : NEST - 1 - u, Y = v => sy > 0 ? v : NEST - 1 - v;
    const cords = nest.cords.filter(c => c.front === front), size = NEST * NEST, store = (saved.get(nest) ?? saved.set(nest, [[], []]).get(nest))[+front];
    // Urat yang sudah tenang tidak digambar ulang: gambarnya disimpan tiap beberapa urat, dan dipakai lagi saat sarangnya ditelan dari luar ke dalam.
    let still = 0; if (!nest.broken) while (still < cords.length && nest.settled(cords[still])) still++;
    let from = still; while (from > 0 && !store[from]) from--;
    begin(0, 0, NEST, NEST); mark(0, 0, NEST - 1, NEST - 1);
    if (from) { whole.set(store[from].ink); depth.set(store[from].deep); }
    const keepIt = n => { for (const k in store) if (+k !== n && +k % 9) delete store[k]; store[n] = {ink: whole.slice(0, size), deep: depth.slice(0, size)}; };
    cords.forEach((c, i) => {
        if (i < from) return;
        for (const run of nest.shape(c) ?? []) strand(c, run.map(([u, v, r]) => [X(u), Y(v), r]));
        if (i + 1 <= still && ((i + 1) % 9 === 0 || i + 1 === still)) keepIt(i + 1);
    });
    return {width: NEST, height: NEST, px: out.subarray(0, size * 4)};
}
const saved = new WeakMap();
// Satu urat sarang: selaput, kerak daging yang dililit serat, atau tali basah dari beberapa serat yang saling memilin.
function strand(c, p) {
    if (c.kind === 'web') { const balls = p.filter(q => q[2] > .6).map(q => [...q, .8]); if (balls.length) goo(balls, 3, .6, -4); return; }
    const n = p.length - 1; if (n < 1) return;
    let long = 0; const at = p.map((q, i) => i ? long += Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0); if (long < 2) return;
    // Titik di jarak d, dihaluskan supaya lengkungnya tidak bersudut.
    const spotAt = d => { let i = 0; while (i < n - 1 && at[i + 1] < d) i++; const f = clamp((d - at[i]) / (at[i + 1] - at[i] || 1), 0, 1), q = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(n, i + 2)]]; return [0, 1, 2].map(k => { const [a, b, e, g] = q.map(o => o[k]); return .5 * (2 * b + (e - a) * f + (2 * a - 5 * b + 4 * e - g) * f * f + (3 * b - a - 3 * e + g) * f * f * f); }); };
    const crust = c.kind === 'crust', m = Math.max(3, Math.ceil(long / (crust ? 7 : 6))), line = Array.from({length: m + 1}, (_, i) => spotAt(long * i / m)), side = line.map((_, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(m, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / d, (b[0] - a[0]) / d]; });
    if (crust) { const balls = []; for (let d = 0; d <= long; d += 5) { const [x, y, r] = spotAt(d); if (r > .8) balls.push([x, y, r * 1.12, .62]); } if (balls.length) goo(balls, 8, 1, -6, .8); }
    else for (let i = 0; i < m; i++) tube(...line[i].slice(0, 2), -1, Math.max(.4, line[i][2]) * .9, ...line[i + 1].slice(0, 2), -1, Math.max(.4, line[i + 1][2]) * .9, .4, .12);
    const count = crust ? 9 : c.kind === 'main' ? 4 : 2;
    for (let j = 0; j < count; j++) { // serat-seratnya memilin di permukaan
        let l = null;
        for (let i = 0; i <= m; i++) {
            const [x, y, r0] = line[i], r = Math.max(.4, r0), u = i / m * long, a = c.seed + j * 6.283 / count + u * (crust ? .018 : .045) + .5 * Math.sin(u * .05 + j * 2 + c.seed), w = Math.sin(a) * r * (crust ? .95 : .85), z = Math.cos(a) * r * .8;
            if (z < -r * .3) { l = null; continue; }
            const q = [x + side[i][0] * w, y + side[i][1] * w, z + (crust ? 0 : 2), (crust ? clamp(r * .17, .5, 2.9) : clamp(r * .42, .45, 2.4)) * (1 + .2 * Math.sin(u * .09 + j * 1.7))], g = glint(u * 1.6 + j * 23, c.seed + j);
            if (l) tube(...l.slice(0, 4), ...q, .9, g, l[4]);
            l = [...q, g];
        }
    }
}
