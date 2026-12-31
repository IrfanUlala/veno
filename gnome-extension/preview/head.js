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
// Mata: ujung dalamnya runcing di dekat hidung, melebar ke pelipis, sisi belakangnya bergerigi. Batas bawah dan atasnya menurut sudut.
const LOW = [[.17, .1], [.24, .125], [.32, .115], [.4, .125], [.47, .07], [.56, .075], [.63, .0], [.72, .005], [.78, -.1], [.87, -.1], [.92, -.24], [1, -.26], [1.05, -.42], [1.14, -.66]];
const TOP = [[.17, .1], [.3, -.06], [.5, -.22], [.7, -.37], [.9, -.51], [1.14, -.66]];
const along = (t, x) => { let i = 0; while (i < t.length - 2 && x > t[i + 1][0]) i++; const [a, b] = [t[i], t[i + 1]]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); };
const EYE0 = .17, EYE1 = 1.14, FINE = 96, lowAt = Float32Array.from({length: FINE + 2}, (_, i) => along(LOW, EYE0 + (EYE1 - EYE0) * i / FINE)), topAt = Float32Array.from({length: FINE + 2}, (_, i) => along(TOP, EYE0 + (EYE1 - EYE0) * i / FINE));
const hump = (x, m, w) => { const d = (x - m) / w; return d * d > 9 ? 0 : Math.exp(-d * d); };
// Lekuk wajah di atas tengkoraknya: alis menaungi mata, moncong menonjol, tulang pipi, pelipis cekung, dan batang hidung.
function relief(a, y) {
    const b = Math.abs(a); if (b > 2) return 1;
    const brow = b < 1.35 ? hump(y, along(TOP, clamp(b, EYE0, EYE1)) - .075, .065) * smooth((b - .08) / .15) * smooth((1.3 - b) / .25) : 0;
    return 1 + .075 * brow + .1 * hump(b, 0, .6) * hump(y, .2, .2) + .06 * hump(b, 0, .13) * hump(y, -.03, .11) + .075 * hump(b, .88, .24) * hump(y, .14, .12) - .055 * hump(b, 1.3, .24) * hump(y, -.3, .24) - .03 * hump(b, .55, .3) * hump(y, -.13, .13);
}
const skull = (a, y, k = 1) => { const c = Math.cos(a); k *= relief(a, y); return [wide(y) * Math.sin(a) * k, y, (c > 0 ? front(y) : back(y)) * c * k]; };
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
grid(30, 40, SKIN, (r, c) => { const a = mix(-CORNER, CORNER, c), y = mix(-1.1, upper(a), r ** 1.25), [x, , z] = skull(a, y), lipped = 1 + .05 * smooth((r - .86) / .1) - .03 * smooth((r - .97) / .03); return [x * lipped, y, z * lipped, a, y]; }, {own: true, lip: (r, c) => { const a = mix(-CORNER, CORNER, c); return near(a, mix(-1.1, upper(a), r ** 1.25), upper(a)); }});
for (const s of [-1, 1]) grid(18, 16, SKIN, (r, c) => { const a = s * mix(CORNER, PI, c), y = mix(-1.1, mix(.04, .4, smooth(c / .35)), r ** 1.25), [x, , z] = skull(a, y); return [x, y, z, a, y]; }, {own: true});
// Rahang bawah, sampai melipat ke bawah dagu.
grid(12, 32, SKIN, (r, c) => {
    const a = mix(-JOWL, JOWL, c), top = Math.min(lower(a), chin(a) - .03), u = Math.min(1, r / .72), y = mix(top, chin(a), u), f = Math.max(0, r - .72) / .28, [x, , z] = skull(a, y, 1 + .045 * smooth(1 - r * 8));
    return [x * (1 - .75 * f), y - .45 * f ** .8, mix(z, z * .25 - .1, f), a, y];
}, {out: q => [q[0], q[1] - .5, q[2]], jaw: () => 1, lip: (r, c) => near(mix(-JOWL, JOWL, c), r * .6, 0)});
// Gusi dan rongga mulut: dari balik bibir masuk ke tenggorokan yang gelap.
const inside = (edge, dir, deep) => (r, c) => { const a = mix(-CORNER, CORNER, c), k = [.985, .95, .86, .6, .2], q = r * 4, i = Math.min(3, Math.floor(q)), w = mix(k[i], k[i + 1], q - i), e = edge(a), y = mix(e + dir * .05 * Math.sin(PI * Math.min(1, r * 1.6)), .36, smooth((r - deep) / (1 - deep))), [x, , z] = skull(a, e, w); return [x, y, z, a, r]; };
grid(8, 30, GUM, inside(upper, 1, .3), {lip: r => 1 - r}); grid(8, 30, GUM, inside(lower, -1, .68), {jaw: r => 1 - .5 * r, lip: r => 1 - r});
// Selaput di sudut mulut, melar saat rahangnya membuka.
for (const s of [-1, 1]) grid(8, 6, GUM, (r, c) => { const a = s * mix(.86, 1.32, c), top = upper(a) - .03, low = Math.max(top + .02, Math.min(lower(a), chin(a) - .03) + .04), [x, , z] = skull(a, mix(top, low, r), .93 - .05 * Math.sin(PI * r)); return [x, mix(top, low, r), z, a * 2.2, .16 + .3 * Math.sin(PI * r) + .2 * (1 - c)]; }, {jaw: r => r, lip: () => .6});
// Lidahnya lebar di pangkal, meruncing, dan melengkung ke atas di ujung.
grid(10, 8, TONGUE, (r, c) => { const w = c * 2 - 1, half = .36 * (1 - .75 * r ** 2.2), x = w * half; return [x, .53 - .14 * r - .07 * Math.sqrt(Math.max(0, 1 - w * w)) + .05 * Math.exp(-((w / .22) ** 2)) * (1 - r), -.1 + .82 * r, w, r]; }, {jaw: () => .92, out: () => [0, -1, .3]});
// Gigi: kerucut runcing yang melengkung ke dalam. Panjang, tebal, dan condongnya tidak ada yang sama. FANG: ujungnya, tempat air liur bergantung.
const FANG = {atas: [], bawah: []};
const odd = (i, k) => { const q = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return q - Math.floor(q); };
function teeth(n, edge, dir, long, jaw) {
    for (let i = 0; i < n; i++) {
        const small = odd(i, dir + 4) < .2 ? .62 : 1, a = ((i + .34 * (odd(i, dir) - .5)) / (n - 1) * 2 - 1) * CORNER * .93, e = Math.min(1, Math.abs(a) / CORNER), l = long * (1 - .6 * e ** 2.4) * (.74 + .46 * odd(i, dir + 1)) * small, w = .054 * (1 - .28 * e) * (.82 + .3 * odd(i, dir + 2)) * (.6 + .4 * small), set = .955 + .03 * (odd(i, dir + 5) - .5);
        const [bx, , bz] = skull(a, edge(a), set), y0 = edge(a) - dir * .04, tx = Math.cos(a), tz = -Math.sin(a) * .8, lean = (odd(i, dir + 3) - .5) * .075, hook = .06 + .07 * odd(i, dir + 6);
        FANG[dir > 0 ? 'atas' : 'bawah'].push(V.x.length + 5 * 9 - 1);
        grid(5, 8, TOOTH, (r, c) => { const q = c * 2 * PI, k = w * (r < .2 ? .9 + .5 * r : (1 - ((r - .2) / .8) ** 1.12 * .97)), ox = Math.cos(q) * k, oz = Math.sin(q) * k * 1.15, bend = 1 + .05 * Math.sin(PI * r) - hook * r * r; return [bx * bend + tx * ox + Math.sin(a) * oz + lean * r * tx, y0 + dir * l * r, bz * bend + tz * ox + Math.cos(a) * oz + lean * r * tz, i, r]; }, {out: p => [p[0] - bx, 0, p[2] - bz], jaw: () => jaw, lip: () => 1});
    }
}
teeth(20, upper, 1, .37, 0); teeth(18, lower, -1, .31, 1);

// Semua segitiga diputar supaya urutan titiknya searah dengan arah hadapnya: yang membelakangi penonton langsung ketahuan dari luasnya.
for (let t = 0; t < T.length; t += 3) {
    const [a, b, c] = [T[t], T[t + 1], T[t + 2]], p = (i, j) => [V.x[j] - V.x[i], V.y[j] - V.y[i], V.z[j] - V.z[i]], [ux, uy, uz] = p(a, b), [vx, vy, vz] = p(a, c), sum = k => V[k][a] + V[k][b] + V[k][c];
    if ((uy * vz - uz * vy) * sum('nx') + (uz * vx - ux * vz) * sum('ny') + (ux * vy - uy * vx) * sum('nz') < 0) { T[t + 1] = c; T[t + 2] = b; }
}
const COUNT = V.x.length, F = Object.fromEntries(Object.entries(V).map(([k, v]) => [k, Float32Array.from(v)])), TRI = Uint16Array.from(T), KIND = Uint8Array.from(MAT), {u: FU, v: FV} = F;
const [PX, PY, PZ, QX, QY, QZ] = Array.from({length: 6}, () => new Float32Array(COUNT));
let W = 0, H = 0, depth = new Float32Array(0), who = new Int16Array(0), across = new Float32Array(0), down = new Float32Array(0);

// Pantulan ruangan pada permukaan basah. Arah pandangnya tetap, jadi pantulan hanya bergantung pada arah hadap permukaannya dan cukup dihitung sekali.
const MN = 256, ROOM = new Float32Array(MN * MN), DULL = new Float32Array(MN * MN); // DULL: kilap lembut untuk gigi dan gusi
const panel = (x, y, z, d, up, w, h, soft) => { // lampu persegi yang tepinya lembut
    const f = x * d[0] + y * d[1] + z * d[2]; if (f <= .05) return 0;
    const r = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]], l = Math.hypot(...r), a = (x * r[0] + y * r[1] + z * r[2]) / l / f, b = (x * (r[1] * d[2] - r[2] * d[1]) + y * (r[2] * d[0] - r[0] * d[2]) + z * (r[0] * d[1] - r[1] * d[0])) / l / f;
    return smooth((w - Math.abs(a)) / soft) * smooth((h - Math.abs(b)) / soft);
};
const unit = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, KEY = unit([-.46, -.62, .635]), SIDE = unit([.9, -.28, .12]), BACK = unit([-.75, -.2, -.45]), LOWER = unit([.35, .75, .45]);
for (let j = 0, o = 0; j < MN; j++) for (let i = 0; i < MN; i++, o++) {
    let x = (i + .5) / MN * 2 - 1, y = (j + .5) / MN * 2 - 1; const l = Math.hypot(x, y); if (l > .999) { x *= .999 / l; y *= .999 / l; }
    const z = Math.sqrt(1 - x * x - y * y), rx = 2 * z * x, ry = 2 * z * y, rz = 2 * z * z - 1, f = .06 + .94 * (1 - z) ** 5;
    let e = 17 * panel(rx, ry, rz, KEY, [0, 1, 0], .42, .3, .3) + 2.2 * panel(rx, ry, rz, LOWER, [0, 0, 1], .8, .14, .2) + 5 * panel(rx, ry, rz, SIDE, [0, 1, 0], .2, .95, .22) + 1.6 * panel(rx, ry, rz, BACK, [0, 1, 0], .5, .8, .3) + .3 * smooth((.25 - ry) / 1.1) + .05;
    ROOM[o] = Math.min(1.05, f * e);
    const h = Math.max(0, x * HX + y * HY + z * HZ); DULL[o] = h ** 26 + .22 * Math.max(0, x * .5 - y * .2 + z * .15) ** 4 + .12 * (1 - z) ** 3;
}
const lit = (map, nx, ny) => map[((ny * .5 + .5) * MN | 0) * MN + ((nx * .5 + .5) * MN | 0)];

// Kulitnya: serat otot yang membungkus tengkorak, urat, dan bintil basah. NX, NY, NZ: penyimpangan arah hadapnya di ruang kepala; PIT: gelapnya sela-sela; GROW: urutan menutupnya.
const TU = 1024, TV = 400, V0 = -1.12, KU = (TU - 1) / (2 * PI), KV = (TV - 1) / 2.24, [NX, NY, NZ, PIT, GROW] = Array.from({length: 5}, () => new Float32Array(TU * TV));
const spotOn = (u, v) => { const i = (u + PI) * KU + .5 | 0, j = (v - V0) * KV + .5 | 0; return (j < 0 ? 0 : j >= TV ? TV - 1 : j) * TU + (i < 0 ? 0 : i >= TU ? TU - 1 : i); };
let baked = false;
function bake() {
    if (baked) return; baked = true;
    let n = 77; const rand = () => (n = n * 48271 % 2147483647) / 2147483647, lattice = Float32Array.from({length: 65536}, rand), hgt = new Float32Array(TU * TV);
    const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = smooth(x - i), b = smooth(y - j), p = (i & 255) + ((j & 255) << 8), q = (i + 1 & 255) + ((j & 255) << 8), r = (i & 255) + ((j + 1 & 255) << 8), t = (i + 1 & 255) + ((j + 1 & 255) << 8); return mix(mix(lattice[p], lattice[q], a), mix(lattice[r], lattice[t], a), b); };
    // Di mana serat boleh menumpang: tidak di mata, bibir, dan tidak tebal di dahi.
    const free = (u, v) => {
        const a = Math.abs(u), x = clamp(a, EYE0, EYE1), i = Math.round((x - EYE0) / (EYE1 - EYE0) * FINE), away = Math.max(topAt[i] - v, v - lowAt[i], EYE0 - a, a - EYE1), lips = a < CORNER ? Math.min(Math.abs(v - upper(a)), Math.abs(v - lower(a))) : 1;
        return smooth((away - .015) / .07) * smooth(lips / .07);
    };
    const stroke = (u, v, du, dv, w, high, steps, wave) => { // satu serat, dicap sepanjang jalannya
        const phase = rand() * 9, f = .5 + rand(), dt = .012;
        for (let s = 0; s < steps; s++) {
            u += du * dt; v += (dv + wave * Math.sin(s * dt * 6 * f + phase)) * dt; if (Math.abs(u) > PI - .02 || v < -1.09 || v > 1.05) return;
            const k = Math.sin(PI * Math.min(1, (s + 1) / steps)) ** .5, r = w * (.45 + .55 * k), h = high * k * free(u, v); if (h < .001) continue;
            const ci = (u + PI) * KU, cj = (v - V0) * KV, ri = r * KU / Math.max(.35, wide(v)), rj = r * KV;
            for (let j = Math.max(0, Math.ceil(cj - rj)); j <= Math.min(TV - 1, cj + rj); j++) for (let i = Math.max(0, Math.ceil(ci - ri)); i <= Math.min(TU - 1, ci + ri); i++) { const q = 1 - ((i - ci) / ri) ** 2 - ((j - cj) / rj) ** 2; if (q > 0) { const o = j * TU + i, z = h * Math.sqrt(q); if (z > hgt[o]) hgt[o] = z; } }
        }
    };
    for (const s of [-1, 1]) {
        for (let i = 0; i < 70; i++) stroke(s * (.95 + 1.5 * rand()), mix(-.85, .3, rand()), s * .9, -.12 + .3 * (rand() - .5), .02 + .035 * rand() ** 1.5, .025 + .035 * rand(), 70 + 140 * rand(), .5); // pipi dan pelipis, mengalir ke tengkuk
        for (let i = 0; i < 40; i++) stroke(s * (.12 + 1.1 * rand()), -.62 - .3 * rand(), s * (.45 + .3 * rand()), -.5 * rand(), .018 + .03 * rand(), .014 + .022 * rand(), 60 + 100 * rand(), .5); // ubun-ubun
        for (let i = 0; i < 34; i++) { const a = .1 + 1.2 * rand(); stroke(s * a, mix(lower(a), chin(a), .25 + .7 * rand()), s, -.62 * (.6 + .5 * rand()), .017 + .024 * rand(), .018 + .024 * rand(), 60 + 90 * rand(), .35); } // rahang
        for (let i = 0; i < 9; i++) stroke(s * (.2 + .06 * i), .17 + .012 * i, s * .8, .06 - .05 * i, .014, .014, 70, .15); // kerut di atas bibir
    }
    for (let j = 0, o = 0; j < TV; j++) for (let i = 0; i < TU; i++, o++) {
        const u = i / KU - PI, v = j / KV + V0, a = Math.abs(u), m = free(u, v), wet = noise(u * 6 + 40, v * 9 + 40), fine = noise(u * 22 + 9, v * 26 + 80), drop = Math.max(0, noise(u * 11 + 3, v * 13 + 120) - .62);
        hgt[o] += m * (.045 * wet + .004 * fine + .05 * drop) - .05 * hump(a, .085, .035) * hump(v, .045 + .25 * (a - .085), .028); // terakhir: lubang hidung
        GROW[o] = .12 + .5 * smooth(1.1 - a) * smooth((.5 - v) / .5) + .16 * (1 + Math.sin(u * 7 + Math.sin(v * 9) * 2) * Math.sin(v * 13 - u * 4)); // dari belakang ke wajah
    }
    const row = Float32Array.from({length: 6 * TV}); for (let j = 0; j < TV; j++) { const v = Math.min(1.05, Math.max(-1.09, j / KV + V0)), e = .01, w = f => [f(v), (f(Math.min(1.05, v + e)) - f(Math.max(-1.1, v - e))) / (2 * e)]; row.set([...w(wide), ...w(front), ...w(back)], j * 6); }
    // Rincian yang lebih kecil dari satu piksel hanya menjadi bintik berkelip, jadi diratakan dulu.
    for (let n = 0; n < 2; n++) { const a = Float32Array.from(hgt); for (let o = 2 * TU; o < a.length - 2 * TU; o++) hgt[o] = (a[o] * 2 + a[o - 1] + a[o + 1] + a[o - 2] + a[o + 2] + a[o - TU] + a[o + TU] + a[o - 2 * TU] + a[o + 2 * TU]) / 10; }
    const blur = Float32Array.from(hgt), R = 9; // rata-rata sekitarnya; yang lebih rendah dari itu adalah sela
    for (let j = 0; j < TV; j++) { let s = 0; const at = j * TU; for (let i = -R; i < TU + R; i++) { s += hgt[at + clamp(i + R, 0, TU - 1)] - hgt[at + clamp(i - R - 1, 0, TU - 1)]; if (i >= 0 && i < TU) blur[at + i] = s / (2 * R + 1); } }
    for (let j = 0, o = 0; j < TV; j++) for (let i = 0; i < TU; i++, o++) {
        const u = i / KU - PI, c = Math.cos(u), s = Math.sin(u), w = Math.max(.12, row[j * 6]), dw = row[j * 6 + 1], f = Math.max(.12, c > 0 ? row[j * 6 + 2] : row[j * 6 + 4]), df = c > 0 ? row[j * 6 + 3] : row[j * 6 + 5];
        const hu = i && i < TU - 1 ? (hgt[o + 1] - hgt[o - 1]) * KU / 2 : 0, hv = j && j < TV - 1 ? (hgt[o + TU] - hgt[o - TU]) * KV / 2 : 0, ax = w * c, az = -f * s, bx = clamp(dw, -2, 2) * s, bz = clamp(df, -2, 2) * c, p = hu / (ax * ax + az * az), q = hv / (bx * bx + 1 + bz * bz);
        NX[o] = clamp(-(p * ax + q * bx), -1.3, 1.3); NY[o] = clamp(-q, -1.3, 1.3); NZ[o] = clamp(-(p * az + q * bz), -1.3, 1.3);
        PIT[o] = clamp(1 + (hgt[o] - blur[o]) * 34, .25, 1.15);
    }
}

let PALE = 0; // 1 untuk warna badan yang terang: kulitnya lebih cerah, dan mata serta mulutnya dibingkai hitam supaya tidak tenggelam
let M = new Float32Array(9); // putaran kepala saat ini
const RED = 176, GREEN = 202, BLUE = 232;
// Warna satu titik. Kulitnya memakai perbandingan warna yang sama dengan serat badan, supaya warna pilihan pengguna juga berlaku di sini. ao: terbukanya terhadap cahaya.
function shade(mat, nx, ny, nz, u, v, squint, ao) {
    let l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz + 1e-9); nx *= l; ny *= l; nz *= l;
    if (mat === SKIN) {
        const a = Math.abs(u); let rim = 1;
        if (a > EYE0 - .06 && a < EYE1 + .05 && v < .2) {
            const i = clamp(Math.round((a - EYE0) / (EYE1 - EYE0) * FINE), 0, FINE), lo = lowAt[i], hi = topAt[i] + (lo - topAt[i]) * squint, d = Math.min((a - EYE0) * .8, EYE1 - a, v - hi, lo - v);
            if (d > 0) { // putihnya seperti porselen basah: cembung, keruh ke tepi, dan ternaungi alis
                const t = clamp((v - hi) / (lo - hi + 1e-3), 0, 1), dome = 1 - smooth(d / .075); ny += dome * (t < .5 ? -.55 : .5); l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz); nx *= l; ny *= l;
                const dif = Math.max(0, nx * LX + ny * LY + nz * l * LZ), k = (.66 + .42 * dif) * (.5 + .5 * smooth(d / .035)) * (.74 + .26 * smooth(t * 2.6)) * (.4 + .6 * ao) * (1 - .1 * smooth(1 - d / .09) * (.5 + .5 * Math.sin(a * 61 + 3 * Math.sin(v * 37)))), at = a - .6 + .45 * M[2] * Math.sign(u), g = 70 * hump(t, .27 + .5 * at * at, .13) * smooth((.2 - Math.abs(at)) / .06) + 26 * hump(t, .8, .1) * smooth((.3 - Math.abs(at)) / .1) + 60 * Math.min(1, lit(ROOM, nx, ny));
                return 0x1000000 | Math.min(255, 226 * k + g) | Math.min(255, 231 * k + g) << 8 | Math.min(255, 226 * k + g) << 16;
            }
            if (d > -.06) { rim = .45 + .55 * (-d / .06); ny += .55 * (1 - rim) * (v < hi ? -1 : 1); } // kelopaknya menebal di tepi mata
        }
        const o = spotOn(u, v); let mask = false;
        if (PALE && a < 1.45 && v < .75) { // tepinya bergerigi mengikuti serat kulitnya
            const x = clamp(a, EYE0, EYE1), i = clamp(Math.round((x - EYE0) / (EYE1 - EYE0) * FINE), 0, FINE), away = Math.max(topAt[i] - v, v - lowAt[i], (a - EYE1) * .55, (EYE0 - a) * 1.4), lips = a < CORNER + .1 ? Math.min(Math.abs(v - upper(a)), Math.abs(v - lower(a))) : 1, jag = .022 * (PIT[o] - 1) + .016 * Math.sin(a * 37 + v * 9) * Math.sin(v * 29);
            mask = away < .062 + .05 * smooth((a - .75) / .4) + jag || lips < .03 + jag * .6;
        }
        const dx = NX[o], dy = NY[o], dz = NZ[o];
        nx += M[0] * dx + M[1] * dy + M[2] * dz; ny += M[3] * dx + M[4] * dy + M[5] * dz; nz += M[6] * dx + M[7] * dy + M[8] * dz; if (nz < .02) nz = .02;
        l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz); nx *= l; ny *= l; nz *= l;
        const pit = PIT[o] * rim, dif = nx * LX + ny * LY + nz * LZ, d = PALE ? (dif > 0 ? dif * dif * .85 : 0) * pit * pit * ao : (dif > 0 ? dif * .4 : 0) * pit * ao + .025, s = Math.min(1, lit(ROOM, nx, ny) * pit * (.25 + .75 * ao)) * (mask ? 1 : 1 - .5 * PALE);
        if (mask) return 0x1000000 | Math.min(255, 9 + 22 * d + 215 * s) | Math.min(255, 9 + 23 * d + 220 * s) << 8 | Math.min(255, 12 + 28 * d + 230 * s) << 16;
        return (rim < 1 ? 0xfe000000 : 0xff000000) | Math.min(255, 7 + 72 * d + BLUE * s) << 16 | Math.min(255, 4 + 36 * d + GREEN * s) << 8 | Math.min(255, 3.5 + 25 * d + RED * s);
    }
    if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    let r, g, b;
    if (mat === TOOTH) { // akarnya cokelat, badannya gading beralur, ujungnya agak bening
        const dif = Math.max(0, nx * LX + ny * LY + nz * LZ), root = smooth(v / .42), k = (.3 + .78 * dif + .1 * (1 - nz)) * (.45 + .55 * root) * (.2 + .8 * ao) * (.95 + .05 * Math.sin(nx * 14 + u)), s = 90 * Math.min(1, lit(ROOM, nx, ny) + .5 * lit(DULL, nx, ny)) * (.3 + .7 * ao), tip = smooth((v - .7) / .3), hue = .5 + .5 * Math.sin(u * 5.1);
        r = (228 - 12 * hue) * k + s; g = (172 + 34 * root - 12 * hue + 8 * tip) * k + s; b = (108 + 50 * root - 18 * hue + 24 * tip) * k + s * .95;
    } else if (mat === TONGUE) {
        const groove = Math.exp(-((u / .1) ** 2)), bud = Math.sin(u * 34 + 2 * Math.sin(v * 27)) * Math.sin(v * 41); nx += .13 * bud; ny += .1 * bud; const dif = Math.max(0, nx * LX + ny * LY + nz * LZ), k = (.22 + .8 * dif) * (.25 + .75 * v) * (.25 + .75 * ao) * (1 - .35 * groove), s = 150 * Math.min(1, lit(ROOM, clamp(nx, -.7, .7), clamp(ny, -.7, .7)) + .35 * lit(DULL, clamp(nx, -.7, .7), clamp(ny, -.7, .7))) * ao; r = 158 * k + s; g = 47 * k + s * .85; b = 52 * k + s * .85;
    } else { // gusi menggembung di pangkal tiap gigi, lalu gelap ke tenggorokan
        const bulge = Math.sin(u * 47); nx = clamp(nx + .3 * bulge, -.7, .7); ny = clamp(ny + .12 * Math.sin(u * 19), -.7, .7); const dif = Math.max(0, nx * LX + ny * LY + nz * LZ), deep = (1 - smooth(v / .75)) ** 1.4, k = (.3 + .75 * dif) * deep * (.2 + .8 * ao) * (.84 + .16 * bulge), s = 130 * Math.min(1, lit(ROOM, nx, ny) + .3 * lit(DULL, nx, ny)) * deep * ao;
        r = 7 + 138 * k + s; g = 2 + 44 * k + s * .84; b = 3 + 36 * k + s * .82;
    }
    return 0x1000000 | Math.min(255, r) | Math.min(255, g) << 8 | Math.min(255, b) << 16; // alfa 1: warnanya sendiri, tidak ikut diwarnai
}

// Meraster kepalanya ke penyangga sendiri, berpusat di tengahnya.
function render(talk, size, view, cover) {
    const S = size * SS, R = Math.ceil(size * 1.5) * SS; W = H = R * 2;
    if (depth.length < W * H) { depth = new Float32Array(W * H); who = new Int16Array(W * H); across = new Float32Array(W * H); down = new Float32Array(W * H); }
    depth.fill(-1e3, 0, W * H); who.fill(-1, 0, W * H);
    const {jaw, wide: thin, round, squint} = talk, open = .5 * jaw + .02, cr = Math.cos(view.roll), sr = Math.sin(view.roll), cp = Math.cos(view.pitch), sp = Math.sin(view.pitch), cy = Math.cos(view.yaw), sy = Math.sin(view.yaw);
    M = [cr * cy + sr * sp * sy, -sr * cp, cr * sy - sr * sp * cy, sr * cy - cr * sp * sy, cr * cp, sr * sy + cr * sp * cy, -sy * cp, -sp, cy * cp];
    const spin = (x, y, z, X, Y, Z, i) => { const x1 = x * cy + z * sy, z1 = z * cy - x * sy, y2 = y * cp + z1 * sp; Z[i] = z1 * cp - y * sp; X[i] = x1 * cr - y2 * sr; Y[i] = x1 * sr + y2 * cr; };
    for (let i = 0; i < COUNT; i++) {
        let x = F.x[i], y = F.y[i], z = F.z[i], ny = F.ny[i], nz = F.nz[i]; const m = F.lip[i], w = F.jaw[i];
        if (m) { x *= 1 + m * (.07 * thin - .2 * round); z += m * .08 * round; y -= m * (w ? 0 : .025 * jaw + .02 * thin + .035 * (talk.nod ?? 0) * (x * x + .1) * 2); }
        if (w) { const q = open * w, c = Math.cos(q), s = Math.sin(q), a = y - HINGE[0], b = z - HINGE[1]; y = HINGE[0] + a * c + b * s; z = HINGE[1] + b * c - a * s; const o = ny; ny = o * c + nz * s; nz = nz * c - o * s; }
        spin(x, y, z, PX, PY, PZ, i); const k = 1 + .09 * PZ[i]; PX[i] = R + PX[i] * S * k; PY[i] = R + PY[i] * S * k;
        spin(F.nx[i], ny, nz, QX, QY, QZ, i);
    }
    OFF = W * H; NEAR.forEach(([x, y], i) => { REACH[i] = Math.round(x * S) + Math.round(y * S) * W; });
    const hollow = cover < 1, mouth = smooth((cover - .1) / .3); // gigi dan gusinya keluar lebih dulu daripada kulitnya
    for (let t = 0, n = 0; t < TRI.length; t += 3, n++) {
        const a = TRI[t], b = TRI[t + 1], c = TRI[t + 2], mat = KIND[n];
        if (mat !== SKIN && mouth <= 0) continue;
        const ax = PX[a], ay = PY[a], bx = PX[b], by = PY[b], qx = PX[c], qy = PY[c], area = (bx - ax) * (qy - ay) - (by - ay) * (qx - ax);
        if (area < .01 && (area > -.01 || mat === TOOTH || mat === SKIN && cover >= 1)) continue;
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

// Terbukanya satu titik terhadap cahaya, dari kedalaman di sekitarnya: mulut, sela gigi, dan bawah alis jadi gelap. Lebih banyak ke kiri atas, arah lampunya.
const NEAR = [[-.05, -.07], [-.1, -.14], [-.02, -.16], [-.15, -.03], [.07, -.08], [.12, .03], [-.05, .09], [.03, -.045]];
let REACH = new Int32Array(8), OFF = 0;
function open(o) {
    const z = depth[o]; let shut = 0;
    for (let i = 0; i < 8; i++) { const q = o + REACH[i]; if (q < 0 || q >= OFF) continue; const d = depth[q] - z - .025; if (d > 0) shut += d > .55 ? .35 : d > .14 ? 1 : d / .14; }
    return 1 - shut * .118;
}
function pixel(o, squint, ao) {
    const n = who[o]; if (n < 0) return 0;
    const t = n * 3, a = TRI[t], b = TRI[t + 1], c = TRI[t + 2], u = across[o], v = down[o], w = 1 - u - v;
    return shade(KIND[n], QX[a] * u + QX[b] * v + QX[c] * w, QY[a] * u + QY[b] * v + QY[c] * w, QZ[a] * u + QZ[b] * v + QZ[c] * w, FU[a] * u + FU[b] * v + FU[c] * w, FV[a] * u + FV[b] * v + FV[c] * w, squint, ao);
}

// Serat basah: kapsul seperti di mass-draw.js, tetapi memantulkan ruangan yang sama dengan kepalanya dan permukaannya bergelombang, jadi kilapnya pecah menjadi butiran.
const WAVE = Float32Array.from({length: 1024}, (_, i) => { const t = i / 1024 * 2 * PI; return .5 * Math.sin(t * 9 + 2 * Math.sin(t * 4)) + .5 * Math.sin(t * 23 + Math.sin(t * 7) * 3); });
function rope({W: w, H: h, X0, Y0, depth: deep, out, keep}, pts, seed, glow = .5, wet = 1) {
    let far = seed * 97;
    for (let i = 1; i < pts.length; i++) {
        const [ax, ay, az, ra] = pts[i - 1], [bx, by, bz, rb] = pts[i], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy + 1e-6, len = Math.sqrt(l2), ex = dx / len, ey = dy / len, pad = Math.max(ra, rb) + 1, dz = bz - az, dr = rb - ra;
        const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - pad - X0)), x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx) + pad - X0)), y0 = Math.max(0, Math.floor(Math.min(ay, by) - pad - Y0)), y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by) + pad - Y0));
        const steep = Math.abs(dy) > .01, slope = steep ? dx / dy : 0, half = steep ? pad * Math.sqrt(1 + slope * slope) : 1e9, top = Math.max(az + ra, bz + rb);
        for (let j = y0; j <= y1; j++) {
            const py = j + Y0 - ay, mid = ax - X0 + py * slope;
            for (let x = Math.max(x0, Math.ceil(mid - half)), end = Math.min(x1, Math.floor(mid + half)), m = j * w + x; x <= end; x++, m++) {
                if (top <= deep[m]) continue;
                const px = x + X0 - ax, run = (px * dx + py * dy) / l2, t = run < 0 ? 0 : run > 1 ? 1 : run, gx = px - dx * t, gy = py - dy * t, r = ra + dr * t, e2 = gx * gx + gy * gy, lim = r + .5;
                if (e2 >= lim * lim) continue;
                const k = 1 / (r + .3), n2 = 1 - e2 * k * k, nz = n2 > 0 ? Math.sqrt(n2) : 0, z = az + dz * t + r * nz - (t === run ? 0 : 1.5); // ujung bulatnya hanya mengisi celah di tikungan, jadi sambungannya tidak bergelang
                if (z <= deep[m]) continue;
                const side = gx * ey - gy * ex, bump = .3 * WAVE[(far + len * t) * 1.5 + side & 1023]; let nx = gx * k + ex * bump, ny = gy * k + ey * bump; const q = nx * nx + ny * ny; if (q > .86) { const f = Math.sqrt(.86 / q); nx *= f; ny *= f; }
                const dif = nx * LX + ny * LY + nz * LZ, d = (dif > 0 ? dif : 0) * glow * (1 + .35 * PALE) + .03, s = Math.min(1, lit(ROOM, nx, ny) * wet) * (1 - .55 * PALE), d1 = Math.sqrt(e2), cov = lim - d1 < 1 ? lim - d1 : 1, old = 1 - cov, p = m * 4;
                out[p] = (4 + 23 * d + RED * s) * cov + out[p] * old; out[p + 1] = (5 + 35 * d + GREEN * s) * cov + out[p + 1] * old; out[p + 2] = (9 + 72 * d + BLUE * s) * cov + out[p + 2] * old; out[p + 3] = 255 * cov + out[p + 3] * old;
                if (cov > .6) { deep[m] = z; keep[m] = 0; }
            }
        }
        far += len;
    }
}
// Air liur: benang bening tipis yang melar di antara gigi, menebal di tengahnya.
function drool({W: w, H: h, X0, Y0, depth: deep, out, keep}, a, b, sag, thick, alpha) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2) + 2;
    for (let i = 0; i <= n; i++) {
        const t = i / n, x = mix(a[0], b[0], t) + sag * Math.sin(PI * t) - X0, y = mix(a[1], b[1], t) - Y0, z = mix(a[2], b[2], t) + 2, r = thick * (.45 + .55 * Math.abs(2 * t - 1) ** 2 + .5 * hump(t, .55, .09));
        for (let j = Math.floor(y - r - 1); j <= y + r + 1; j++) for (let k = Math.floor(x - r - 1); k <= x + r + 1; k++) { if (j < 0 || k < 0 || j >= h || k >= w) continue; const m = j * w + k; if (deep[m] > z) continue; const c = clamp(r + .5 - Math.hypot(k - x, j - y), 0, 1) * alpha * .5, p = m * 4; if (c <= 0) continue; const g = 205 + 50 * hump(k - x, -.4, .5); out[p] = g * c + out[p] * (1 - c); out[p + 1] = g * c + out[p + 1] * (1 - c); out[p + 2] = g * c + out[p + 2] * (1 - c); out[p + 3] = 255 * c + out[p + 3] * (1 - c); keep[m] = Math.max(keep[m], 255 * c); }
    }
}

const HIGH = 74; // kepala berada di atas semua serat badan
// Letak titik pada kulit kepala di layar; dipakai pangkal serat yang mengalir ke leher.
function onSkin(a, y, k, at, size, v, open = 0) {
    let [x, q, z] = skull(a, y, k); if (open) { const c = Math.cos(open), s = Math.sin(open), b = q - HINGE[0], d = z - HINGE[1]; q = HINGE[0] + b * c + d * s; z = HINGE[1] + d * c - b * s; }
    const cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), cp = Math.cos(v.pitch), sp = Math.sin(v.pitch), cr = Math.cos(v.roll), sr = Math.sin(v.roll);
    const x1 = x * cy + z * sy, z1 = z * cy - x * sy, y2 = q * cp + z1 * sp, z2 = z1 * cp - q * sp, p = 1 + .09 * z2;
    return [at[0] + (x1 * cr - y2 * sr) * size * p, at[1] + (x1 * sr + y2 * cr) * size * p, HIGH + z2 * size];
}

const PALES = new Set(['putih', 'perak']);
// color: nama warna badannya, hanya untuk membedakan yang terang.
export class Head {
    constructor(talk, rand = Math.random) {
        this.talk = talk; this.color = 'biru';
        const list = (n, f) => Array.from({length: n}, (_, i) => f(i));
        this.strands = list(23, i => ({a: 2 * PI * (i + rand()) / 23, r: 1.3 + 2.9 * rand() ** 2, seed: rand() * 9, twist: .5 + 1.5 * rand(), wide: .74 + .5 * rand()}));
        this.loose = list(9, () => ({a: 2 * PI * rand(), r: .9 + .8 * rand(), seed: rand() * 9, from: .1 + .35 * rand(), to: .7 + .28 * rand(), out: 1.5 + .8 * rand()})); // melengkung lepas dari lehernya
        this.cords = list(20, i => ({a: (i % 2 ? 1 : -1) * (.2 + 1.55 * ((i >> 1) + rand()) / 10), end: .6 + .26 * rand(), turn: 2 * PI * rand(), r: 1.1 + 1.5 * rand(), seed: rand() * 9}));
        this.hair = list(46, i => ({a: (i % 2 ? 1 : -1) * (1.2 + 1.6 * rand()), y: -1.02 + 1.3 * rand(), r: 1.1 + 1.7 * rand(), seed: rand() * 9, far: .25 + .65 * rand()}));
        this.spit = list(6, i => ({a: 4 + 2 * i + Math.floor(rand() * 2), b: 3 + 2 * i + Math.floor(rand() * 2), snap: .45 + .5 * rand(), thick: .5 + .45 * rand(), sag: rand() - .5}));
    }
    get on() { return this.talk.on && !!this.talk.at; }
    ready() { bake(); } // sekitar setengah detik, sekali saja; dipanggil sebelum suaranya mulai

    // Garis tengah leher: naik dari badan di sisi belakang kepala, melengkung di atas, lalu turun ke tengkuk. Hasilnya juga batas gambarnya.
    plan() {
        const {talk} = this, {root, at, out} = talk, v = talk.view, cover = clamp((out - .36) / .6, 0, 1), size = v.size * (.5 + .5 * smooth(cover * 1.5)), dir = Math.sign(v.yaw) || 1;
        const nape = onSkin(PI, -.3, .62, at, size, v), far = onSkin(PI, -.55, 1.75, at, size, v), l = Math.hypot(at[0] - root[0], at[1] - root[1]), bow = Math.min(1, l / 150);
        const c1 = [root[0] - dir * 92 * bow, root[1] - 34 * bow], c2 = [far[0] - dir * 34 * bow, far[1] - 26 * bow], line = [];
        for (let i = 0; i <= 22; i++) {
            const u = i / 22, w = 1 - u, f = k => w * w * w * root[k] + 3 * w * w * u * c1[k] + 3 * w * u * u * c2[k] + u * u * u * nape[k];
            line.push([f(0), f(1), mix(20, HIGH - size * .5, smooth(u * 1.1)), (24 * Math.exp(-u * 5) + 17 + (size * .5 - 17) * smooth((u - .55) / .45)) * Math.min(1, out * 3) * (.55 + .45 * cover)]);
        }
        return this.shape = {line, size, cover, v, at};
    }
    bounds(add) { const {line, size, at} = this.plan(); for (const [x, y, , r] of line) add(x, y, r * 2.2 + 8); // serat yang lepas melengkung sampai dua kali jari-jari lehernya
        add(at[0], at[1], size * 1.55 + 6); }

    paint(to) {
        bake(); PALE = PALES.has(this.color) ? 1 : 0;
        const {W: w, H: h, X0, Y0, depth: deep, out, keep} = to, {talk, shape: {line, size, cover, v, at}} = this, t = talk.t, last = line.length - 1, side = [];
        for (let i = 0; i <= last; i++) { const a = line[Math.max(0, i - 1)], b = line[Math.min(last, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; side.push([-(b[1] - a[1]) / d, (b[0] - a[0]) / d]); }
        // Intinya kurus dan gelap, jadi di antara serat luarnya terlihat rongga.
        rope(to, line.map(([x, y, z, r], i) => [x, y, z - r, r * mix(.8, .34, smooth(Math.min(i, last - i) / 5))]), 1, .25, .5);
        const round = (q, a, k = 1) => { const i = Math.min(last - 1, Math.floor(q)), f = q - i, g = n => mix(line[i][n], line[i + 1][n], f), r = g(3), c = Math.cos(a) * r * .95 * k; return [g(0) + mix(side[i][0], side[i + 1][0], f) * c, g(1) + mix(side[i][1], side[i + 1][1], f) * c, g(2) + Math.sin(a) * r * .8 * k - r * .5]; };
        const free = 1 - smooth(cover * 1.2);
        for (const s of this.strands) { // berpilin di sepanjang leher; selagi keluar masih longgar dan menggeliat
            const pts = [];
            for (let i = 0; i <= last; i++) { const u = i / last, a = s.a + u * 2.6 * s.twist + .3 * Math.sin(u * 5 + s.seed + t * .8), q = round(i, a, (s.wide + .24 * Math.sin(u * 9 + s.seed * 3) * Math.sin(PI * u)) * (1 + free * (.5 + .9 * u) * (1 + .4 * Math.sin(t * 9 + s.seed + u * 4)))); pts.push([...q, s.r * (1.3 - .35 * u) * (1 + .22 * Math.sin(u * 17 + s.seed * 5))]); }
            rope(to, pts, s.seed, mix(.75, .45, cover), .95);
        }
        for (const s of this.loose) {
            const pts = []; for (let i = 0; i <= 16; i++) { const u = mix(s.from, s.to, i / 16), j = u * last, k = Math.sin(PI * i / 16); pts.push([...round(j, s.a + u * 2 + .12 * Math.sin(t * 1.3 + s.seed), .8 + (s.out - .8 + .12 * Math.sin(t * 1.9 + s.seed * 2)) * k), s.r * (1.2 - .5 * k)]); }
            rope(to, pts, s.seed, .5, 1);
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
                const ao = open(n === 4 || who[o] >= 0 ? o : who[o1] >= 0 ? o1 : who[o2] >= 0 ? o2 : o3), kind = KIND[who[o]], p = pixel(o, squint, ao), flat = n === 4 && p >>> 24 === 255 && kind === SKIN && KIND[who[o1]] === SKIN && KIND[who[o2]] === SKIN && KIND[who[o3]] === SKIN, e = flat ? p : pixel(o3, squint, ao), all = n < 4 || p >>> 24 !== e >>> 24 || kind !== KIND[who[o3]], f = all ? pixel(o1, squint, ao) : 0, l = all ? pixel(o2, squint, ao) : 0, k = all ? 1 : 2;
                const r = k * ((p & 255) + (e & 255) + (f & 255) + (l & 255)), g = k * ((p >> 8 & 255) + (e >> 8 & 255) + (f >> 8 & 255) + (l >> 8 & 255)), b = k * ((p >> 16 & 255) + (e >> 16 & 255) + (f >> 16 & 255) + (l >> 16 & 255));
                const own = k * ((p >>> 24 === 1) + (e >>> 24 === 1) + (f >>> 24 === 1) + (l >>> 24 === 1)), c = n / 4, old = 1 - c, q = m * 4;
                out[q] = r / 4 + out[q] * old; out[q + 1] = g / 4 + out[q + 1] * old; out[q + 2] = b / 4 + out[q + 2] * old; out[q + 3] = 255 * c + out[q + 3] * old;
                if (c > .5) deep[m] = z;
                keep[m] = own * 64 > 255 ? 255 : own * 64;
            }
        }
        if (cover >= 1) for (const s of this.spit) { // benangnya muncul saat mulut membuka dan putus bila terlalu lebar
            const {jaw} = talk, k = smooth((jaw - .12) / .2) * (1 - smooth((jaw - s.snap) / .22)); if (k <= .02) continue;
            const R = W / SS / 2, spot = i => [Math.round(at[0]) - R + PX[i] / SS, Math.round(at[1]) - R + PY[i] / SS, HIGH + PZ[i] * size], a = spot(FANG.atas[s.a]), b = spot(FANG.bawah[s.b]);
            drool(to, a, b, s.sag * 5, s.thick, .75 * k);
        }
        // Urat dari garis rahang ke leher; ikut tertarik setiap kali mulutnya membuka.
        if (cover > .3) for (const s of this.cords) {
            const open = .5 * talk.jaw + .02, k = smooth((cover - .3) / .5), p = onSkin(s.a, chin(s.a) - .05, .93, at, size, v, open), q = onSkin(s.a * 1.25, chin(s.a) + .06, .5, at, size, v, open * .6), e = round(Math.round(last * s.end), s.turn, .8), pts = [];
            for (let i = 0; i <= 9; i++) { const u = i / 9 * k, w = 1 - u; pts.push([w * w * p[0] + 2 * w * u * q[0] + u * u * e[0], w * w * p[1] + 2 * w * u * q[1] + u * u * e[1], mix(p[2], e[2], u) - 6, s.r * (.55 + .9 * u)]); }
            rope(to, pts, s.seed, .4, 1);
        }
        // Serat dari kulit kepala yang mengalir ke belakang dan masuk ke leher. Selagi kepalanya terbentuk, serat inilah yang membungkusnya.
        const wrap = smooth(cover * 1.4);
        for (const s of this.hair) {
            const pts = [], sign = Math.sign(s.a), a0 = Math.abs(s.a);
            for (let i = 0; i <= 6; i++) { const u = i / 6, a = sign * mix(a0, Math.min(PI * .97, a0 + 1.2), u * s.far * 1.4), y = mix(s.y, -.35, u * .8), q = onSkin(a, y, 1.02 + .7 * (1 - wrap) * (.6 + .4 * Math.sin(t * 8 + s.seed + u * 3)), at, size, v); pts.push([...q, s.r * (.35 + .75 * Math.sin(PI * Math.min(.62, .08 + u * .55)))]); }
            const e = pts.at(-1), b = pts.at(-2), end = round(Math.round(last * (.86 - .3 * s.far)), s.seed), q = [e[0] * 2 - b[0], e[1] * 2 - b[1], e[2]];
            for (let i = 1; i <= 5; i++) { const u = i / 5, k = 1 - u; pts.push([k * k * e[0] + 2 * k * u * q[0] + u * u * end[0], k * k * e[1] + 2 * k * u * q[1] + u * u * end[1], mix(e[2], end[2], u), s.r * (1 - .35 * u)]); }
            rope(to, pts, s.seed, .4, 1);
        }
    }
}
