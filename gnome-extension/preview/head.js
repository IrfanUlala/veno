// Kepala Veno saat berbicara: permukaan 3D yang diraster sendiri, lalu ditimpakan ke gambar badannya menurut kedalamannya.
// Satuan bentuknya kira-kira setengah tinggi kepala: x ke kanan, y ke bawah, z ke arah penonton. Geraknya di talk.js.
const PI = Math.PI, CORNER = 1.16, SS = 2; // sudut bibir terhadap arah hadap; gambar kepala dua kali lebih rapat, lalu dirapatkan
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t;
const smooth = x => { const v = clamp(x, 0, 1); return v * v * (3 - 2 * v); };
const LX = -.46, LY = -.62, LZ = .635, HX = -.255, HY = -.343, HZ = .904;
const SKIN = 0, GUM = 1, TOOTH = 2, TONGUE = 3;

// Kurva mulus lewat titik-titik [y, nilai].
const curve = pts => y => {
    let i = 0; while (i < pts.length - 2 && y > pts[i + 1][0]) i++;
    const p = j => pts[clamp(j, 0, pts.length - 1)], a = p(i), b = p(i + 1), u = clamp((y - a[0]) / (b[0] - a[0]), 0, 1), h = b[0] - a[0];
    const m = j => { const l = p(j - 1), r = p(j + 1); return (r[1] - l[1]) / (r[0] - l[0]) * h; }, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * m(i) + (-2 * u3 + 3 * u2) * b[1] + (u3 - u2) * m(i + 1);
};
// Tengkoraknya lonjong ke belakang, wajahnya meruncing ke dagu.
const front = curve([[-1.1, 0], [-1.075, .2], [-1, .4], [-.8, .62], [-.5, .77], [-.2, .82], [.05, .84], [.25, .9], [.45, .9], [.7, .84], [1.05, .74]]);
const back = curve([[-1.1, 0], [-1.075, .27], [-1, .55], [-.8, .86], [-.5, 1.06], [-.2, 1.04], [.1, .86], [.5, .62], [1.05, .5]]);
const wide = curve([[-1.1, 0], [-1.075, .19], [-1, .37], [-.8, .56], [-.5, .68], [-.2, .72], [.05, .69], [.25, .62], [.45, .52], [.7, .37], [1.05, .15]]);
const skull = (a, y, k = 1) => { const c = Math.cos(a); return [wide(y) * Math.sin(a) * k, y, (c > 0 ? front(y) : back(y)) * c * k]; };
const upper = a => .34 - .3 * Math.min(1, Math.abs(a) / CORNER) ** 1.9;
const lower = a => upper(a) + .27 * (1 - Math.min(1, Math.abs(a) / CORNER) ** 2.4) + .015;
const JOWL = 1.95, chin = a => 1.02 - .86 * Math.min(1, Math.abs(a) / JOWL) ** 1.35; // garis rahangnya miring dari dagu ke engsel
const HINGE = [.1, -.02]; // engsel rahang: y, z

// Semua permukaan dikumpulkan jadi satu kisi segitiga; bobot jaw menyatakan seberapa titik itu ikut rahang bawah, lip seberapa ikut bibir.
const V = {x: [], y: [], z: [], nx: [], ny: [], nz: [], u: [], v: [], jaw: [], lip: []}, T = [], MAT = [];
function grid(rows, cols, mat, at, {jaw = () => 0, lip = () => 0, out = null, own = null} = {}) {
    const base = V.x.length, P = [];
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) P.push(at(r / rows, c / cols));
    const p = (r, c) => P[clamp(r, 0, rows) * (cols + 1) + clamp(c, 0, cols)];
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
        const q = p(r, c), a = p(r, c + 1), b = p(r, c - 1), d = p(r + 1, c), e = p(r - 1, c), ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2], vx = d[0] - e[0], vy = d[1] - e[1], vz = d[2] - e[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1, o = out ? out(q) : [0, 0, 1], s = (nx * o[0] + ny * o[1] + nz * o[2] < 0 ? -1 : 1) / l;
        nx *= s; ny *= s; nz *= s;
        if (own) [nx, ny, nz] = facing(q[3], q[4]);
        for (const [k, w] of Object.entries({x: q[0], y: q[1], z: q[2], nx, ny, nz, u: q[3], v: q[4], jaw: jaw(r / rows, c / cols), lip: lip(r / rows, c / cols)})) V[k].push(w);
        if (r < rows && c < cols) { const i = base + r * (cols + 1) + c, j = i + cols + 1; T.push(i, i + 1, j, i + 1, j + 1, j); MAT.push(mat, mat); }
    }
}
const facing = (a, y) => { const p = skull(a + .02, y), q = skull(a - .02, y), u = skull(a, Math.min(1.05, y + .02)), v = skull(a, Math.max(-1.1, y - .02)), ax = p[0] - q[0], az = p[2] - q[2], bx = u[0] - v[0], by = u[1] - v[1], bz = u[2] - v[2], n = [-az * by, az * bx - ax * bz, ax * by], k = n[0] * p[0] + n[2] * p[2] < 0 ? -1 : 1, l = (Math.hypot(...n) || 1) * k; return y < -1.09 ? [0, -1, 0] : n.map(w => w / l); };
const near = (a, y, edge) => smooth(1 - Math.abs(y - edge) / .34) * smooth((CORNER + .25 - Math.abs(a)) / .5);
// Atas: dari ubun-ubun ke bibir atas. Belakang: pipi, pelipis, dan tengkuk.
grid(20, 26, SKIN, (r, c) => { const a = mix(-CORNER, CORNER, c), y = mix(-1.1, upper(a), r ** 1.25), [x, , z] = skull(a, y), lipped = 1 + .035 * smooth((r - .88) / .1); return [x * lipped, y, z * lipped, a, y]; }, {own: true, lip: (r, c) => { const a = mix(-CORNER, CORNER, c); return near(a, mix(-1.1, upper(a), r ** 1.25), upper(a)); }});
for (const s of [-1, 1]) grid(18, 16, SKIN, (r, c) => { const a = s * mix(CORNER, PI, c), y = mix(-1.1, mix(.04, .4, smooth(c / .35)), r ** 1.25), [x, , z] = skull(a, y); return [x, y, z, a, y]; }, {own: true});
// Rahang bawah, sampai melipat ke bawah dagu.
grid(12, 32, SKIN, (r, c) => {
    const a = mix(-JOWL, JOWL, c), top = Math.min(lower(a), chin(a) - .03), u = Math.min(1, r / .72), y = mix(top, chin(a), u), f = Math.max(0, r - .72) / .28, [x, , z] = skull(a, y, 1 + .03 * smooth(1 - r * 9));
    return [x * (1 - .75 * f), y - .45 * f ** .8, mix(z, z * .25 - .1, f), a, y];
}, {out: q => [q[0], q[1] - .5, q[2]], jaw: () => 1, lip: (r, c) => near(mix(-JOWL, JOWL, c), r * .6, 0)});
// Gusi dan rongga mulut: dari balik bibir masuk ke tenggorokan yang gelap.
const inside = (edge, dir, deep) => (r, c) => { const a = mix(-CORNER, CORNER, c), k = [.985, .95, .86, .6, .2], q = r * 4, i = Math.min(3, Math.floor(q)), w = mix(k[i], k[i + 1], q - i), e = edge(a), y = mix(e + dir * .05 * Math.sin(PI * Math.min(1, r * 1.6)), .36, smooth((r - deep) / (1 - deep))), [x, , z] = skull(a, e, w); return [x, y, z, a, r]; };
grid(8, 22, GUM, inside(upper, 1, .3), {lip: r => 1 - r}); grid(8, 22, GUM, inside(lower, -1, .68), {jaw: r => 1 - .5 * r, lip: r => 1 - r});
// Selaput di sudut mulut, melar saat rahangnya membuka.
for (const s of [-1, 1]) grid(8, 6, GUM, (r, c) => { const a = s * mix(.86, 1.32, c), top = upper(a) - .03, low = Math.max(top + .02, Math.min(lower(a), chin(a) - .03) + .04), [x, , z] = skull(a, mix(top, low, r), .93 - .05 * Math.sin(PI * r)); return [x, mix(top, low, r), z, a * 2.2, .16 + .3 * Math.sin(PI * r) + .2 * (1 - c)]; }, {jaw: r => r, lip: () => .6});
// Lidahnya lebar di pangkal, meruncing, dan melengkung ke atas di ujung.
grid(10, 8, TONGUE, (r, c) => { const w = c * 2 - 1, half = .36 * (1 - .75 * r ** 2.2), x = w * half; return [x, .53 - .14 * r - .07 * Math.sqrt(Math.max(0, 1 - w * w)) + .05 * Math.exp(-((w / .22) ** 2)) * (1 - r), -.1 + .82 * r, w, r]; }, {jaw: () => .92, out: () => [0, -1, .3]});
// Gigi: kerucut yang sedikit melengkung ke dalam, panjangnya tidak sama.
function teeth(n, edge, dir, long, jaw) {
    for (let i = 0; i < n; i++) {
        const a = (i / (n - 1) * 2 - 1) * CORNER * .93, e = Math.abs(a) / CORNER, odd = Math.sin(i * 7.3 + dir) * .5 + .5, l = long * (1 - .62 * e ** 2.2) * (.78 + .34 * odd), w = .053 * (1 - .25 * e) * (.9 + .2 * odd);
        const [bx, , bz] = skull(a, edge(a), .955), y0 = edge(a) - dir * .035, tx = Math.cos(a), tz = -Math.sin(a) * .8, lean = (Math.sin(i * 3.7) * .02);
        grid(4, 6, TOOTH, (r, c) => { const q = c * 2 * PI, k = w * (r < .3 ? .92 + .25 * r : (1 - ((r - .3) / .7) ** 1.7 * .93)), ox = Math.cos(q) * k, oz = Math.sin(q) * k * 1.1, bend = 1 + .045 * Math.sin(PI * r) - .05 * r; return [bx * bend + tx * ox + Math.sin(a) * oz + lean * r, y0 + dir * l * r, bz * bend + tz * ox + Math.cos(a) * oz, i, r]; }, {out: p => [p[0] - bx, 0, p[2] - bz], jaw: () => jaw, lip: () => 1});
    }
}
teeth(17, upper, 1, .27, 0); teeth(15, lower, -1, .2, 1);

const COUNT = V.x.length, F = Object.fromEntries(Object.entries(V).map(([k, v]) => [k, Float32Array.from(v)])), TRI = Uint16Array.from(T), KIND = Uint8Array.from(MAT), {u: FU, v: FV} = F;
const [PX, PY, PZ, QX, QY, QZ] = Array.from({length: 6}, () => new Float32Array(COUNT));
let W = 0, H = 0, depth = new Float32Array(0), who = new Int16Array(0), across = new Float32Array(0), down = new Float32Array(0);

// Mata: ujung dalamnya runcing di dekat hidung, melebar ke pelipis, sisi belakangnya bergerigi. Batas bawah dan atasnya menurut sudut.
const LOW = [[.17, .09], [.3, .115], [.5, .06], [.62, .03], [.7, -.06], [.79, -.05], [.86, -.18], [.94, -.19], [1, -.35], [1.07, -.4], [1.14, -.66]];
const TOP = [[.17, .09], [.3, -.05], [.5, -.2], [.7, -.34], [.9, -.5], [1.14, -.66]];
const along = (t, x) => { let i = 0; while (i < t.length - 2 && x > t[i + 1][0]) i++; const [a, b] = [t[i], t[i + 1]]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); };
const EYE0 = .17, EYE1 = 1.14, FINE = 96, lowAt = Float32Array.from({length: FINE + 2}, (_, i) => along(LOW, EYE0 + (EYE1 - EYE0) * i / FINE)), topAt = Float32Array.from({length: FINE + 2}, (_, i) => along(TOP, EYE0 + (EYE1 - EYE0) * i / FINE));

// Pola kulit yang tidak pernah berubah, dihitung sekali untuk tiap petak (u, v): BX dan BY lekuk ototnya, GLOW letak kilapnya, GROW urutan menutupnya.
const TU = 1024, TV = 384, V0 = -1.12, KU = (TU - 1) / (2 * PI), KV = (TV - 1) / 2.2, [BX, BY, GLOW, GROW] = Array.from({length: 4}, () => new Float32Array(TU * TV));
for (let j = 0, o = 0; j < TV; j++) for (let i = 0; i < TU; i++, o++) {
    const u = i / KU - PI, v = j / KV + V0, a = Math.abs(u), calm = a < .5 && v < .1 ? .3 + .7 * a / .5 : 1; // lebih halus di antara mata
    const f = Math.sin(u * 10 + 2.2 * Math.sin(v * 4.3) + v * 3), g = Math.sin(v * 17 + 3 * Math.sin(u * 3.1)), q = Math.sin(u * 30 + 2.4 * Math.sin(v * 3.7)), k = Math.sin(v * 7 + u * 5 + 1.5 * f);
    BX[o] = .34 * calm * f; BY[o] = .26 * calm * g * (.4 + .6 * f); GLOW[o] = .1 + (q > .1 && k > -.3 ? .95 * q * (k + .3) : 0);
    GROW[o] = .12 + .5 * smooth(1.1 - a) * smooth((.5 - v) / .5) + .16 * (1 + Math.sin(u * 7 + Math.sin(v * 9) * 2) * Math.sin(v * 13 - u * 4)); // dari belakang ke wajah; matanya terakhir
}
const spotOn = (u, v) => { const i = (u + PI) * KU + .5 | 0, j = (v - V0) * KV + .5 | 0; return (j < 0 ? 0 : j >= TV ? TV - 1 : j) * TU + (i < 0 ? 0 : i >= TU ? TU - 1 : i); };
// Warna satu titik. Kulitnya memakai rumus yang sama dengan serat badan, supaya warna pilihan pengguna juga berlaku di sini.
function shade(mat, nx, ny, nz, u, v, squint) {
    let l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz + 1e-9); nx *= l; ny *= l; nz *= l;
    if (mat === SKIN) {
        const a = Math.abs(u);
        if (nz < 0) return 0xff0a0610;
        let rim = 1;
        if (a > EYE0 - .06 && a < EYE1 + .05 && v < .2) {
            const i = clamp(Math.round((a - EYE0) / (EYE1 - EYE0) * FINE), 0, FINE), lo = lowAt[i], hi = topAt[i] + (lo - topAt[i]) * squint, d = Math.min(a - EYE0, EYE1 - a, v - hi, lo - v);
            if (d > 0) { // putihnya keruh dan basah
                let s = nx * HX + ny * HY + nz * HZ; s = s > .7 ? s ** 38 : 0;
                const k = (.58 + .45 * Math.max(0, nx * LX + ny * LY + nz * LZ)) * (.8 + .2 * Math.min(1, d / .06)) * (.96 + .05 * Math.sin(a * 31 + v * 17)), g = 70 * s;
                return 0x1000000 | Math.min(255, 224 * k + g) | Math.min(255, 228 * k + g) << 8 | Math.min(255, 218 * k + g) << 16;
            }
            if (d > -.07) { rim = .35 + .65 * (-d / .07); ny += .5 * (1 - rim) * (v < hi ? -1 : 1); }
        }
        const o = spotOn(u, v); // otot dan urat di bawah kulit
        nx += BX[o]; ny += BY[o]; l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz); nx *= l; ny *= l; nz *= l;
        const dif = nx * LX + ny * LY + nz * LZ, lit = (dif > 0 ? dif : 0) * .62 * rim + .04; let s = nx * HX + ny * HY + nz * HZ, wet = 0;
        if (s > .6) { s *= s; s *= s; s *= s; s *= s; wet = Math.min(.68, s * GLOW[o] * rim); }
        const edge = nz < .35 ? (.35 - nz) * .22 : 0; // tepi yang tersapu cahaya dari belakang
        return (rim < 1 ? 0xfe000000 : 0xff000000) | (10.5 + 72 * lit + 232 * wet + 60 * edge) << 16 | (5.5 + 35 * lit + 202 * wet + 40 * edge) << 8 | (4.5 + 23 * lit + 176 * wet + 30 * edge);
    }
    if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const dif = Math.max(0, nx * LX + ny * LY + nz * LZ); let s = nx * HX + ny * HY + nz * HZ; s = s > .6 ? s ** 22 : 0;
    let r, g, b;
    if (mat === TOOTH) { const k = (.42 + .62 * dif) * (.5 + .5 * smooth(v / .35)); r = 222 * k + 60 * s; g = (180 + 28 * v) * k + 58 * s; b = (126 + 54 * v) * k + 54 * s; } // akarnya cokelat, ujungnya gading
    else if (mat === TONGUE) { const k = (.25 + .75 * dif) * (.25 + .75 * v); r = 150 * k + 70 * s; g = 48 * k + 45 * s; b = 50 * k + 45 * s; }
    else { const k = (.3 + .7 * dif) * (1 - smooth(v / .75)) ** 1.3, vein = .85 + .15 * Math.sin(u * 40); r = 8 + 122 * k * vein + 60 * s * k; g = 3 + 36 * k * vein + 40 * s * k; b = 5 + 32 * k * vein + 40 * s * k; }
    return 0x1000000 | Math.min(255, r) | Math.min(255, g) << 8 | Math.min(255, b) << 16; // alfa 1: warnanya sendiri, tidak ikut diwarnai
}

// Meraster kepalanya ke penyangga sendiri, berpusat di tengahnya.
function render(talk, size, view, cover) {
    const S = size * SS, R = Math.ceil(size * 1.5) * SS; W = H = R * 2;
    if (depth.length < W * H) { depth = new Float32Array(W * H); who = new Int16Array(W * H); across = new Float32Array(W * H); down = new Float32Array(W * H); }
    depth.fill(-1e3, 0, W * H); who.fill(-1, 0, W * H);
    const {jaw, wide: thin, round, squint} = talk, open = .5 * jaw + .02, cr = Math.cos(view.roll), sr = Math.sin(view.roll), cp = Math.cos(view.pitch), sp = Math.sin(view.pitch), cy = Math.cos(view.yaw), sy = Math.sin(view.yaw);
    const spin = (x, y, z, X, Y, Z, i) => { const x1 = x * cy + z * sy, z1 = z * cy - x * sy, y2 = y * cp + z1 * sp; Z[i] = z1 * cp - y * sp; X[i] = x1 * cr - y2 * sr; Y[i] = x1 * sr + y2 * cr; };
    for (let i = 0; i < COUNT; i++) {
        let x = F.x[i], y = F.y[i], z = F.z[i], ny = F.ny[i], nz = F.nz[i]; const m = F.lip[i], w = F.jaw[i];
        if (m) { x *= 1 + m * (.07 * thin - .2 * round); z += m * .08 * round; y -= m * (w ? 0 : .025 * jaw + .02 * thin); }
        if (w) { const q = open * w, c = Math.cos(q), s = Math.sin(q), a = y - HINGE[0], b = z - HINGE[1]; y = HINGE[0] + a * c + b * s; z = HINGE[1] + b * c - a * s; const o = ny; ny = o * c + nz * s; nz = nz * c - o * s; }
        spin(x, y, z, PX, PY, PZ, i); const k = 1 + .09 * PZ[i]; PX[i] = R + PX[i] * S * k; PY[i] = R + PY[i] * S * k;
        spin(F.nx[i], ny, nz, QX, QY, QZ, i);
    }
    const hollow = cover < 1, mouth = smooth((cover - .1) / .3); // gigi dan gusinya keluar lebih dulu daripada kulitnya
    for (let t = 0, n = 0; t < TRI.length; t += 3, n++) {
        const a = TRI[t], b = TRI[t + 1], c = TRI[t + 2], mat = KIND[n];
        if (mat !== SKIN && mouth <= 0) continue;
        const ax = PX[a], ay = PY[a], bx = PX[b], by = PY[b], qx = PX[c], qy = PY[c], area = (bx - ax) * (qy - ay) - (by - ay) * (qx - ax);
        if (Math.abs(area) < .01 || (mat === TOOTH || mat === SKIN && cover >= 1) && QZ[a] < -.15 && QZ[b] < -.15 && QZ[c] < -.15) continue;
        const inv = 1 / area, x0 = Math.max(0, Math.ceil(Math.min(ax, bx, qx))), x1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, qx))), y0 = Math.max(0, Math.ceil(Math.min(ay, by, qy))), y1 = Math.min(H - 1, Math.floor(Math.max(ay, by, qy)));
        const du = (by - qy) * inv, dv = (qy - ay) * inv, za = PZ[a], zb = PZ[b], zc = PZ[c], dz = (za - zc) * du + (zb - zc) * dv, veil = hollow && mat === SKIN;
        for (let j = y0; j <= y1; j++) {
            let u = ((bx - x0) * (qy - j) - (by - j) * (qx - x0)) * inv, v = ((qx - x0) * (ay - j) - (qy - j) * (ax - x0)) * inv, lo = 0, hi = x1 - x0;
            // Rentang baris ini yang di dalam segitiganya: u, v, dan w harus sama-sama tidak negatif.
            if (du > 1e-9) lo = Math.max(lo, (-1e-4 - u) / du); else if (du < -1e-9) hi = Math.min(hi, (-1e-4 - u) / du); else if (u < -1e-4) continue;
            if (dv > 1e-9) lo = Math.max(lo, (-1e-4 - v) / dv); else if (dv < -1e-9) hi = Math.min(hi, (-1e-4 - v) / dv); else if (v < -1e-4) continue;
            const dw = -du - dv, w0 = 1 - u - v; if (dw > 1e-9) lo = Math.max(lo, (-1e-4 - w0) / dw); else if (dw < -1e-9) hi = Math.min(hi, (-1e-4 - w0) / dw); else if (w0 < -1e-4) continue;
            const from = Math.ceil(lo), end = j * W + x0 + Math.floor(hi); u += du * from; v += dv * from;
            let z = zc + (za - zc) * u + (zb - zc) * v;
            for (let o = j * W + x0 + from; o <= end; o++, u += du, v += dv, z += dz) {
                if (z <= depth[o]) continue;
                if (veil) { const w = 1 - u - v; if (GROW[spotOn(FU[a] * u + FU[b] * v + FU[c] * w, FV[a] * u + FV[b] * v + FV[c] * w)] > cover) continue; }
                depth[o] = z; who[o] = n; across[o] = u; down[o] = v;
            }
        }
    }
    return R / SS;
}

function pixel(o, squint) {
    const n = who[o]; if (n < 0) return 0;
    const t = n * 3, a = TRI[t], b = TRI[t + 1], c = TRI[t + 2], u = across[o], v = down[o], w = 1 - u - v;
    return shade(KIND[n], QX[a] * u + QX[b] * v + QX[c] * w, QY[a] * u + QY[b] * v + QY[c] * w, QZ[a] * u + QZ[b] * v + QZ[c] * w, FU[a] * u + FU[b] * v + FU[c] * w, FV[a] * u + FV[b] * v + FV[c] * w, squint);
}

const HIGH = 74; // kepala berada di atas semua serat badan
// Letak titik pada kulit kepala di layar; dipakai pangkal serat yang mengalir ke leher.
function onSkin(a, y, k, at, size, v, open = 0) {
    let [x, q, z] = skull(a, y, k); if (open) { const c = Math.cos(open), s = Math.sin(open), b = q - HINGE[0], d = z - HINGE[1]; q = HINGE[0] + b * c + d * s; z = HINGE[1] + d * c - b * s; }
    const cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), cp = Math.cos(v.pitch), sp = Math.sin(v.pitch), cr = Math.cos(v.roll), sr = Math.sin(v.roll);
    const x1 = x * cy + z * sy, z1 = z * cy - x * sy, y2 = q * cp + z1 * sp, z2 = z1 * cp - q * sp, p = 1 + .09 * z2;
    return [at[0] + (x1 * cr - y2 * sr) * size * p, at[1] + (x1 * sr + y2 * cr) * size * p, HIGH + z2 * size];
}

export class Head {
    constructor(talk, rand = Math.random) {
        this.talk = talk;
        this.strands = Array.from({length: 22}, (_, i) => ({a: 2 * PI * (i + rand()) / 22, r: 1.9 + 1.8 * rand(), seed: rand() * 9, twist: .8 + .7 * rand()}));
        this.cords = Array.from({length: 16}, (_, i) => ({a: (i % 2 ? 1 : -1) * (.25 + 1.45 * ((i >> 1) + rand()) / 8), end: .66 + .2 * rand(), turn: 2 * PI * rand(), r: 1.6 + 1.5 * rand(), seed: rand() * 9}));
        this.hair = Array.from({length: 30}, (_, i) => ({a: (i % 2 ? 1 : -1) * (1.3 + 1.5 * rand()), y: -1 + 1.25 * rand(), r: 1.5 + 1.6 * rand(), seed: rand() * 9, far: .3 + .6 * rand()}));
    }
    get on() { return this.talk.on && !!this.talk.at; }

    // Garis tengah leher: naik dari badan di sisi belakang kepala, melengkung di atas, lalu turun ke tengkuk. Hasilnya juga batas gambarnya.
    plan() {
        const {talk} = this, {root, at, out} = talk, v = talk.view, cover = clamp((out - .36) / .6, 0, 1), size = v.size * (.5 + .5 * smooth(cover * 1.5)), dir = Math.sign(v.yaw) || 1;
        const nape = onSkin(PI, -.3, .62, at, size, v), far = onSkin(PI, -.55, 1.75, at, size, v), l = Math.hypot(at[0] - root[0], at[1] - root[1]), bow = Math.min(1, l / 150);
        const c1 = [root[0] - dir * 92 * bow, root[1] - 34 * bow], c2 = [far[0] - dir * 34 * bow, far[1] - 26 * bow], line = [];
        for (let i = 0; i <= 18; i++) {
            const u = i / 18, w = 1 - u, f = k => w * w * w * root[k] + 3 * w * w * u * c1[k] + 3 * w * u * u * c2[k] + u * u * u * nape[k];
            line.push([f(0), f(1), mix(20, HIGH - size * .5, smooth(u * 1.1)), (24 * Math.exp(-u * 5) + 17 + (size * .5 - 17) * smooth((u - .55) / .45)) * Math.min(1, out * 3) * (.55 + .45 * cover)]);
        }
        return this.shape = {line, size, cover, v, at};
    }
    bounds(add) { const {line, size, at} = this.plan(); for (const [x, y, , r] of line) add(x, y, r + 14); add(at[0], at[1], size * 1.55 + 6); }

    paint({W: w, H: h, X0, Y0, depth: deep, out, keep, tube, vine}) {
        const {talk, shape: {line, size, cover, v, at}} = this, t = talk.t, last = line.length - 1, side = [];
        for (let i = 0; i <= last; i++) { const a = line[Math.max(0, i - 1)], b = line[Math.min(last, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; side.push([-(b[1] - a[1]) / d, (b[0] - a[0]) / d]); }
        for (let i = 0; i < last; i++) { const a = line[i], b = line[i + 1]; tube(a[0], a[1], a[2] - a[3], a[3] * .86, b[0], b[1], b[2] - b[3], b[3] * .86, .2, 0); }
        const round = (i, a, k = 1) => { const [x, y, z, r] = line[i], c = Math.cos(a) * r * .9 * k; return [x + side[i][0] * c, y + side[i][1] * c, z + Math.sin(a) * r * .8 - r * .5]; };
        const loose = 1 - smooth(cover * 1.2);
        for (const s of this.strands) { // berpilin di sepanjang leher; selagi keluar masih longgar dan menggeliat
            const pts = [];
            for (let i = 0; i <= last; i++) { const u = i / last, a = s.a + u * 2.6 * s.twist + .3 * Math.sin(u * 5 + s.seed + t * .8), q = round(i, a, 1 + loose * (.5 + .9 * u) * (1 + .4 * Math.sin(t * 9 + s.seed + u * 4))); if (Math.sin(a) < -.35) { if (pts.length > 1) vine(pts, s.seed, .9); pts.length = 0; continue; } pts.push([...q, s.r * (1.25 - .3 * u)]); }
            if (pts.length > 1) vine(pts, s.seed, .9);
        }
        // Kepalanya.
        if (cover > 0) {
            const {squint} = talk, R = render(talk, size, v, cover), ox = Math.round(at[0]) - R - X0, oy = Math.round(at[1]) - R - Y0;
            for (let j = Math.max(0, -oy); j < 2 * R && j + oy < h; j++) for (let i = Math.max(0, -ox), o = (j * W + i) * SS; i < 2 * R && i + ox < w; i++, o += SS) {
                const o1 = o + 1, o2 = o + W, o3 = o2 + 1, n = (who[o] >= 0) + (who[o1] >= 0) + (who[o2] >= 0) + (who[o3] >= 0);
                if (!n) continue;
                const m = (j + oy) * w + i + ox, z = HIGH + Math.max(depth[o], depth[o1], depth[o2], depth[o3]) * size;
                if (z <= deep[m]) continue;
                // Kulit yang rata cukup satu contoh, bagian lain dua yang bersilang; tepi gigi dan mata memakai keempatnya.
                const kind = KIND[who[o]], p = pixel(o, squint), flat = n === 4 && p >>> 24 === 255 && kind === SKIN && KIND[who[o1]] === SKIN && KIND[who[o2]] === SKIN && KIND[who[o3]] === SKIN, e = flat ? p : pixel(o3, squint), all = n < 4 || p >>> 24 !== e >>> 24 || kind !== KIND[who[o3]], f = all ? pixel(o1, squint) : 0, l = all ? pixel(o2, squint) : 0, k = all ? 1 : 2;
                const r = k * ((p & 255) + (e & 255) + (f & 255) + (l & 255)), g = k * ((p >> 8 & 255) + (e >> 8 & 255) + (f >> 8 & 255) + (l >> 8 & 255)), b = k * ((p >> 16 & 255) + (e >> 16 & 255) + (f >> 16 & 255) + (l >> 16 & 255));
                const own = k * ((p >>> 24 === 1) + (e >>> 24 === 1) + (f >>> 24 === 1) + (l >>> 24 === 1)), c = n / 4, old = 1 - c, q = m * 4;
                out[q] = r / 4 + out[q] * old; out[q + 1] = g / 4 + out[q + 1] * old; out[q + 2] = b / 4 + out[q + 2] * old; out[q + 3] = 255 * c + out[q + 3] * old;
                if (c > .5) deep[m] = z;
                keep[m] = own * 64 > 255 ? 255 : own * 64;
            }
        }
        // Urat dari garis rahang ke leher; ikut tertarik setiap kali mulutnya membuka.
        if (cover > .3) for (const s of this.cords) {
            const open = .5 * talk.jaw + .02, k = smooth((cover - .3) / .5), p = onSkin(s.a, chin(s.a) - .05, .93, at, size, v, open), q = onSkin(s.a * 1.25, chin(s.a) + .06, .5, at, size, v, open * .6), e = round(Math.round(last * s.end), s.turn, .8), pts = [];
            for (let i = 0; i <= 9; i++) { const u = i / 9 * k, w = 1 - u; pts.push([w * w * p[0] + 2 * w * u * q[0] + u * u * e[0], w * w * p[1] + 2 * w * u * q[1] + u * u * e[1], mix(p[2], e[2], u) - 6, s.r * (.55 + .9 * u)]); }
            vine(pts, s.seed, .8);
        }
        // Serat dari kulit kepala yang mengalir ke belakang dan masuk ke leher. Selagi kepalanya terbentuk, serat inilah yang membungkusnya.
        const wrap = smooth(cover * 1.4);
        for (const s of this.hair) {
            const pts = [], sign = Math.sign(s.a), a0 = Math.abs(s.a);
            for (let i = 0; i <= 6; i++) { const u = i / 6, a = sign * mix(a0, Math.min(PI * .97, a0 + 1.2), u * s.far * 1.4), y = mix(s.y, -.35, u * .8), q = onSkin(a, y, 1.02 + .7 * (1 - wrap) * (.6 + .4 * Math.sin(t * 8 + s.seed + u * 3)), at, size, v); pts.push([...q, s.r * (.35 + .75 * Math.sin(PI * Math.min(.62, .08 + u * .55)))]); }
            const e = pts.at(-1), b = pts.at(-2), end = round(Math.round(last * (.86 - .3 * s.far)), s.seed), q = [e[0] * 2 - b[0], e[1] * 2 - b[1], e[2]];
            for (let i = 1; i <= 5; i++) { const u = i / 5, k = 1 - u; pts.push([k * k * e[0] + 2 * k * u * q[0] + u * u * end[0], k * k * e[1] + 2 * k * u * q[1] + u * u * end[1], mix(e[2], end[2], u), s.r * (1 - .35 * u)]); }
            vine(pts, s.seed, .85);
        }
    }
}
