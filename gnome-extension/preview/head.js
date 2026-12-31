// Kepala Veno saat berbicara: permukaan 3D yang diraster sendiri, lalu ditimpakan ke gambar badannya menurut kedalamannya.
// Satuan bentuknya kira-kira setengah tinggi kepala: x ke kanan, y ke bawah, z ke arah penonton. Geraknya di talk.js.
const PI = Math.PI, CORNER = 1.24, END = 1.14, SS = 2; // sudut bibir terhadap arah hadap; gambar kepala dua kali lebih rapat, lalu dirapatkan
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t;
const smooth = x => { const v = clamp(x, 0, 1); return v * v * (3 - 2 * v); };
const LX = -.46, LY = -.62, LZ = .635, HX = -.255, HY = -.343, HZ = .904;
const SKIN = 0, GUM = 1, TOOTH = 2, TONGUE = 3, FLESH = 4; // FLESH: daging mentah yang hanya terlihat sebelum kulitnya menutup

// Kurva mulus lewat titik-titik [y, nilai].
const curve = pts => y => {
    let i = 0; while (i < pts.length - 2 && y > pts[i + 1][0]) i++;
    const p = j => pts[clamp(j, 0, pts.length - 1)], a = p(i), b = p(i + 1), u = clamp((y - a[0]) / (b[0] - a[0]), 0, 1), h = b[0] - a[0];
    const m = j => { const l = p(j - 1), r = p(j + 1); return (r[1] - l[1]) / (r[0] - l[0]) * h; }, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * m(i) + (-2 * u3 + 3 * u2) * b[1] + (u3 - u2) * m(i + 1);
};
// Satu massa licin: dahi rendah yang mengalir ke belakang, tulang pipi lebar, dan rahang berat yang tumpul. Bagian belakangnya menyatu dengan lehernya.
const front = curve([[-1.1, -.02], [-1.04, .08], [-.88, .29], [-.68, .53], [-.5, .7], [-.2, .83], [.05, .87], [.25, .91], [.45, .92], [.7, .88], [1, .8], [1.14, .68]]);
const back = curve([[-1.1, .02], [-1.075, .3], [-1, .58], [-.8, .9], [-.5, 1.08], [-.2, 1.06], [.1, .9], [.5, .7], [1, .52], [1.14, .36]]);
const wide = curve([[-1.1, .03], [-1.05, .3], [-.95, .46], [-.68, .62], [-.5, .69], [-.2, .755], [.05, .765], [.25, .745], [.45, .715], [.7, .65], [1, .53], [1.14, .4]]);
// Mata: sayatan sempit yang menukik ke hidung dan menyapu naik ke pelipis, sisi bawahnya bergerigi. Batas bawah dan atasnya menurut sudut.
const LOW = [[.2, .07], [.28, .08], [.36, .045], [.44, .045], [.52, -.02], [.6, -.02], [.68, -.1], [.77, -.1], [.85, -.2], [.94, -.23], [1.02, -.36], [1.1, -.45], [1.22, -.72]];
const TOP = [[.2, .07], [.34, -.07], [.54, -.2], [.74, -.33], [.96, -.49], [1.22, -.72]];
const along = (t, x) => { let i = 0; while (i < t.length - 2 && x > t[i + 1][0]) i++; const [a, b] = [t[i], t[i + 1]]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); };
const EYE0 = .2, EYE1 = 1.22, FINE = 96, lowAt = Float32Array.from({length: FINE + 2}, (_, i) => along(LOW, EYE0 + (EYE1 - EYE0) * i / FINE)), topAt = Float32Array.from({length: FINE + 2}, (_, i) => along(TOP, EYE0 + (EYE1 - EYE0) * i / FINE));
const hump = (x, m, w) => { const d = (x - m) / w; return d * d > 9 ? 0 : Math.exp(-d * d); };
// Lekuk wajah di atas tengkoraknya: alis menaungi mata, moncong menonjol, tulang pipi, pelipis cekung, dan batang hidung.
function relief(a, y) {
    const b = Math.abs(a); if (b > 2) return 1;
    const brow = b < 1.35 ? hump(y, along(TOP, clamp(b, EYE0, EYE1)) - .075, .065) * smooth((b - .08) / .15) * smooth((1.3 - b) / .25) : 0;
    return 1 + .075 * brow + .055 * hump(b, 0, .55) * hump(y, .12, .15) + .06 * hump(b, 0, .13) * hump(y, -.03, .11) + .075 * hump(b, .88, .24) * hump(y, .14, .12) - .055 * hump(b, 1.3, .24) * hump(y, -.3, .24) - .03 * hump(b, .55, .3) * hump(y, -.13, .13);
}
const skull = (a, y, k = 1) => { const c = Math.cos(a); k *= relief(a, y); return [wide(y) * Math.sin(a) * k, y, (c > 0 ? front(y) : back(y)) * c * k]; };
const edgeOf = a => Math.min(1, Math.abs(a) / CORNER);
const upper = a => .27 - .31 * edgeOf(a) ** 1.7; // naik ke pipi seperti seringai
const lower = a => upper(a) + .4 * (1 - edgeOf(a) ** 2.2) + .015;
const JOWL = 1.95, chin = a => .98 - .76 * Math.min(1, Math.abs(a) / JOWL) ** 1.9 + .05 * Math.exp(-((a / .5) ** 2)); // rahangnya miring ke engsel, dagunya lebar dan tumpul
const HINGE = [.04, -.06]; // engsel rahang: y, z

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
const facing = (a, y) => { const p = skull(a + .02, y), q = skull(a - .02, y), u = skull(a, Math.min(END, y + .02)), v = skull(a, Math.max(-1.1, y - .02)), ax = p[0] - q[0], az = p[2] - q[2], bx = u[0] - v[0], by = u[1] - v[1], bz = u[2] - v[2], n = [-az * by, az * bx - ax * bz, ax * by], k = n[0] * p[0] + n[2] * p[2] < 0 ? -1 : 1, l = (Math.hypot(...n) || 1) * k; return y < -1.09 ? [0, -1, 0] : n.map(w => w / l); };
const near = (a, y, edge) => smooth(1 - Math.abs(y - edge) / .34) * smooth((CORNER + .25 - Math.abs(a)) / .5);
// Atas: dari ubun-ubun ke bibir atas. Belakang: pipi, pelipis, dan tengkuk.
grid(26, 34, SKIN, (r, c) => { const a = mix(-CORNER, CORNER, c), y = mix(-1.1, upper(a), r ** 1.25), [x, , z] = skull(a, y), lipped = 1 + .05 * smooth((r - .86) / .1) - .03 * smooth((r - .97) / .03); return [x * lipped, y, z * lipped, a, y]; }, {own: true, lip: (r, c) => { const a = mix(-CORNER, CORNER, c); return near(a, mix(-1.1, upper(a), r ** 1.25), upper(a)); }});
for (const s of [-1, 1]) grid(16, 11, SKIN, (r, c) => { const a = s * mix(CORNER, PI, c), y = mix(-1.1, mix(-.025, .42, smooth(c / .3)), r ** 1.25), [x, , z] = skull(a, y); return [x, y, z, a, y]; }, {own: true});
// Rahang bawah, sampai melipat ke bawah dagu.
const slope = c => JOWL * Math.sign(c * 2 - 1) * Math.abs(c * 2 - 1) ** 1.45; // lebih rapat di dagu
grid(12, 36, SKIN, (r, c) => {
    const a = slope(c), top = Math.min(lower(a), chin(a) - .03), u = Math.min(1, r / .72), y = mix(top, chin(a), u), f = Math.max(0, r - .72) / .28, [x, , z] = skull(a, y, 1 + .045 * smooth(1 - r * 8));
    return [x * (1 - .75 * f), y - .45 * f ** .8, mix(z, z * .25 - .1, f), a, y];
}, {out: q => [q[0], q[1] - .5, q[2]], jaw: () => 1, lip: (r, c) => near(slope(c), r * .6, 0)});
// Gusi dan rongga mulut: dari balik bibir masuk ke tenggorokan yang gelap.
const inside = (edge, dir) => (r, c) => { const a = mix(-CORNER, CORNER, c), k = [.985, .965, .93, .6, .2], q = r * 4, i = Math.min(3, Math.floor(q)), w = mix(k[i], k[i + 1], q - i), e = edge(a), thin = 1 - .75 * edgeOf(a) ** 4, y = mix(e + dir * (dir > 0 ? .11 : .085) * thin * smooth(r / .32), .46, smooth((r - .4) / .6)), [x, , z] = skull(a, e, w); return [x, y, z, a, r]; };
grid(9, 34, GUM, inside(upper, 1), {lip: r => 1 - r}); grid(9, 34, GUM, inside(lower, -1), {jaw: r => 1 - .5 * r, lip: r => 1 - r});
// Daging di bawah kulitnya, terbelah dua oleh mulutnya.
grid(8, 20, FLESH, (r, c) => { const a = mix(-1.5, 1.5, c), y = mix(-.62, upper(a) + .02, r), [x, , z] = skull(a, y, .95 + .02 * Math.sin(a * 13 + y * 9)); return [x, y, z, a, y]; });
grid(5, 20, FLESH, (r, c) => { const a = mix(-1.5, 1.5, c), y = mix(Math.min(lower(a), chin(a) - .1) - .02, chin(a) * .93, r), [x, , z] = skull(a, y, .95 + .02 * Math.sin(a * 11)); return [x, y, z, a, y]; }, {jaw: () => 1});
// Tenggorokan: dinding gelap di belakang rongganya, supaya mulutnya tidak pernah tembus.
grid(3, 4, GUM, (r, c) => [mix(-.4, .4, c), mix(.02, .6, r), .12 - .12 * Math.abs(c * 2 - 1), 0, 1], {jaw: r => r});
// Selaput di sudut mulut, melar saat rahangnya membuka.
for (const s of [-1, 1]) grid(8, 6, GUM, (r, c) => { const a = s * mix(.94, 1.38, c), top = upper(a) - .03, low = Math.max(top + .02, Math.min(lower(a), chin(a) - .03) + .04), [x, , z] = skull(a, mix(top, low, r), .93 - .05 * Math.sin(PI * r)); return [x, mix(top, low, r), z, a * 2.2, .16 + .3 * Math.sin(PI * r) + .2 * (1 - c)]; }, {jaw: r => r, lip: () => .6});
// Lidahnya lebar di pangkal, meruncing, dan melengkung ke atas di ujung.
grid(10, 8, TONGUE, (r, c) => { const w = c * 2 - 1, half = .36 * (1 - .75 * r ** 2.2), x = w * half; return [x, .62 - .16 * r - .07 * Math.sqrt(Math.max(0, 1 - w * w)) + .05 * Math.exp(-((w / .22) ** 2)) * (1 - r), -.1 + .82 * r, w, r]; }, {jaw: () => .92, out: () => [0, -1, .3]});
// Gigi: kerucut runcing yang melengkung ke dalam. Panjang, tebal, dan condongnya tidak ada yang sama. FANG: ujungnya, tempat air liur bergantung.
const FANG = {atas: [], bawah: []};
const odd = (i, k) => { const q = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return q - Math.floor(q); };
function teeth(n, edge, dir, long, jaw, set) {
    for (let i = 0; i < n; i++) {
        const small = odd(i, dir + 4) < .22 ? .66 : 1, a = ((i + .3 * (odd(i, dir) - .5)) / (n - 1) * 2 - 1) * CORNER * .94, e = edgeOf(a), l = long * (1 - .62 * e ** 2.6) * (.78 + .4 * odd(i, dir + 1)) * small, w = .037 * (1 - .25 * e) * (.86 + .28 * odd(i, dir + 2)) * (.7 + .3 * small), at = set + .02 * (odd(i, dir + 5) - .5);
        const [bx, , bz] = skull(a, edge(a), at), y0 = edge(a) + dir * (dir > 0 ? .055 : .03) * (1 - .7 * e ** 4), tx = Math.cos(a), tz = -Math.sin(a) * .8, lean = (odd(i, dir + 3) - .5) * .06, hook = .05 + .06 * odd(i, dir + 6);
        FANG[dir > 0 ? 'atas' : 'bawah'].push(V.x.length + 5 * 8 - 1);
        grid(5, 7, TOOTH, (r, c) => { const q = c * 2 * PI, k = w * (r < .2 ? .92 + .4 * r : 1 - ((r - .2) / .8) ** 1.5 * .96), ox = Math.cos(q) * k, oz = Math.sin(q) * k * 1.2, bend = 1 + .06 * Math.sin(PI * r) - hook * r * r; return [bx * bend + tx * ox + Math.sin(a) * oz + lean * r * tx, y0 + dir * l * r, bz * bend + tz * ox + Math.cos(a) * oz + lean * r * tz, i, r]; }, {out: p => [p[0] - bx, 0, p[2] - bz], jaw: () => jaw, lip: () => 1});
    }
}
teeth(25, upper, 1, .31, 0, .965); teeth(23, lower, -1, .27, 1, .915); // barisan atas menutupi yang bawah

// Semua segitiga diputar supaya urutan titiknya searah dengan arah hadapnya: yang membelakangi penonton langsung ketahuan dari luasnya.
for (let t = 0; t < T.length; t += 3) {
    const [a, b, c] = [T[t], T[t + 1], T[t + 2]], p = (i, j) => [V.x[j] - V.x[i], V.y[j] - V.y[i], V.z[j] - V.z[i]], [ux, uy, uz] = p(a, b), [vx, vy, vz] = p(a, c), sum = k => V[k][a] + V[k][b] + V[k][c];
    if ((uy * vz - uz * vy) * sum('nx') + (uz * vx - ux * vz) * sum('ny') + (ux * vy - uy * vx) * sum('nz') < 0) { T[t + 1] = c; T[t + 2] = b; }
}
const kindAt = new Uint8Array(V.x.length); for (let t = 0; t < T.length; t++) kindAt[T[t]] = MAT[t / 3 | 0]; const KINDOF = i => kindAt[i];
const COUNT = V.x.length, F = Object.fromEntries(Object.entries(V).map(([k, v]) => [k, Float32Array.from(v)])), TRI = Uint16Array.from(T), KIND = Uint8Array.from(MAT), {u: FU, v: FV} = F;
// Mulut yang menutup: kulit bibir atas mengalir turun dan bibir bawah naik sampai bertemu. SHUT: jauhnya tiap titik mengalir; LATE: tiap jalur mengalir dengan kelambatannya sendiri, seperti lendir.
const SHUT = new Float32Array(COUNT), LATE = new Float32Array(COUNT);
for (let i = 0; i < COUNT; i++) if (F.lip[i] && Math.abs(FU[i]) <= CORNER && KINDOF(i) === SKIN) { const a = FU[i], meet = mix(upper(a), lower(a), .8); SHUT[i] = (F.jaw[i] ? meet - lower(a) - .03 : meet - upper(a) + .03) * F.lip[i]; LATE[i] = .5 + .5 * Math.sin(a * 9 + 1.7 * Math.sin(a * 5 + 1)); }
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
const TU = 1024, TV = 440, V0 = -1.12, KU = (TU - 1) / (2 * PI), KV = (TV - 1) / (END + 1.14), [NX, NY, NZ, PIT, GROW] = Array.from({length: 5}, () => new Float32Array(TU * TV));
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
            u += du * dt; v += (dv + wave * Math.sin(s * dt * 6 * f + phase)) * dt; if (Math.abs(u) > PI - .02 || v < -1.09 || v > END) return;
            const k = Math.sin(PI * Math.min(1, (s + 1) / steps)) ** .5, r = w * (.45 + .55 * k), h = high * k * free(u, v); if (h < .001) continue;
            const ci = (u + PI) * KU, cj = (v - V0) * KV, ri = r * KU / Math.max(.35, wide(v)), rj = r * KV;
            for (let j = Math.max(0, Math.ceil(cj - rj)); j <= Math.min(TV - 1, cj + rj); j++) for (let i = Math.max(0, Math.ceil(ci - ri)); i <= Math.min(TU - 1, ci + ri); i++) { const q = 1 - ((i - ci) / ri) ** 2 - ((j - cj) / rj) ** 2; if (q > 0) { const o = j * TU + i, z = h * Math.sqrt(q); if (z > hgt[o]) hgt[o] = z; } }
        }
    };
    for (const s of [-1, 1]) {
        for (let i = 0; i < 70; i++) stroke(s * (.95 + 1.5 * rand()), mix(-.85, .3, rand()), s * .9, -.12 + .3 * (rand() - .5), .03 + .05 * rand() ** 1.5, .003 + .006 * rand(), 90 + 160 * rand(), .5); // pipi dan pelipis, mengalir ke tengkuk
        for (let i = 0; i < 40; i++) stroke(s * (.12 + 1.1 * rand()), -.62 - .3 * rand(), s * (.45 + .3 * rand()), -.5 * rand(), .03 + .05 * rand(), .008 + .016 * rand(), 80 + 120 * rand(), .5); // ubun-ubun
        for (let i = 0; i < 34; i++) { const a = .1 + 1.2 * rand(); stroke(s * a, mix(lower(a), chin(a), .25 + .7 * rand()), s, -.62 * (.6 + .5 * rand()), .024 + .034 * rand(), .005 + .009 * rand(), 60 + 90 * rand(), .35); } // rahang
        for (let i = 0; i < 9; i++) stroke(s * (.2 + .06 * i), .17 + .012 * i, s * .8, .06 - .05 * i, .014, .014, 70, .15); // kerut di atas bibir
    }
    for (let j = 0, o = 0; j < TV; j++) for (let i = 0; i < TU; i++, o++) {
        const u = i / KU - PI, v = j / KV + V0, a = Math.abs(u), m = free(u, v), wet = noise(u * 6 + 40, v * 9 + 40), fine = noise(u * 22 + 9, v * 26 + 80), drop = Math.max(0, noise(u * 11 + 3, v * 13 + 120) - .62);
        hgt[o] += m * (1 - .6 * smooth((a - .9) / .4)) * (.028 * wet + .001 * fine + .024 * drop) - .05 * hump(a, .085, .035) * hump(v, .045 + .25 * (a - .085), .028); // terakhir: lubang hidung
        GROW[o] = .12 + .5 * smooth(1.1 - a) * smooth((.5 - v) / .5) + .3 * noise(u * 3.2 + 20, v * 7 + 60) + .06 * noise(u * 12, v * 20 + 9); // dari belakang ke wajah, menjulur seperti lidah lendir
    }
    sinew(rand);
    const row = Float32Array.from({length: 6 * TV}); for (let j = 0; j < TV; j++) { const v = Math.min(END, Math.max(-1.09, j / KV + V0)), e = .01, w = f => [f(v), (f(Math.min(END, v + e)) - f(Math.max(-1.1, v - e))) / (2 * e)]; row.set([...w(wide), ...w(front), ...w(back)], j * 6); }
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

// Otot leher: serat panjang yang saling melilit di bawah kulitnya. Baris searah lehernya, kolom mengelilinginya; keduanya menyambung di ujungnya.
const NU = 256, NS = 512, GRAIN = 1.4, [HA, HS, HP] = Array.from({length: 3}, () => new Float32Array(NU * NS)); // GRAIN: piksel tiap baris; HA, HS: lereng mengelilingi dan memanjang; HP: gelapnya sela
function sinew(rand) {
    const h = new Float32Array(NU * NS);
    for (let i = 0; i < 64; i++) {
        const big = i < 22, long = big ? 180 + 220 * rand() : 90 + 200 * rand(), w = big ? 13 + 13 * rand() : 4 + 6 * rand(), high = big ? 6 + 4 * rand() : 1.8 + 1.8 * rand(), a0 = big ? i / 22 * NU * 3 : NU * rand(), s0 = NS * rand(), lean = (rand() - .35) * .34, f = 2 + 2 * rand(), p = rand() * 9;
        for (let j = 0; j < long; j++) { const u = j / long, k = Math.sin(PI * u) ** .55, a = a0 + lean * j + 7 * Math.sin(u * f * PI + p), row = (Math.floor(s0 + j) % NS) * NU, r = w * (.35 + .65 * k); for (let q = Math.ceil(a - r); q <= a + r; q++) { const o = row + (q % NU + NU) % NU, z = high * k * Math.sqrt(1 - ((q - a) / r) ** 2); if (z > h[o]) h[o] = z; } }
    }
    const at = (a, b) => h[(b + NS) % NS * NU + (a + NU) % NU], g = new Float32Array(NU * NS);
    for (let b = 0, o = 0; b < NS; b++) for (let a = 0; a < NU; a++, o++) { let v = 0; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) v += at(a + i, b + j); g[o] = v / 25; }
    h.set(g);
    for (let b = 0, o = 0; b < NS; b++) for (let a = 0; a < NU; a++, o++) { let v = 0; for (const i of [-14, -9, -5, 5, 9, 14]) v += at(a + i, b); HA[o] = (at(a + 1, b) - at(a - 1, b)) * NU / (4 * PI); HS[o] = (at(a, b + 1) - at(a, b - 1)) / (2 * GRAIN); HP[o] = clamp(1 + (h[o] - v / 6) * .3, .3, 1.12); }
}

let PALE = 0; // 1 untuk warna badan yang terang: kulitnya lebih cerah, dan mata serta mulutnya dibingkai hitam supaya tidak tenggelam
let M = new Float32Array(9); // putaran kepala saat ini
const RED = 176, GREEN = 202, BLUE = 232;
// Kulit basah, dipakai kepala dan lehernya supaya keduanya satu bahan. Hasil: 0xBBGGRR. mask: bingkai hitam di sekitar mata dan bibir warna terang.
function hide(nx, ny, nz, pit, ao, mask) {
    const dif = nx * LX + ny * LY + nz * LZ, sky = .5 - .5 * ny, d = PALE ? ((dif > 0 ? dif * dif * .62 : 0) + .1 * sky) * pit * ao : ((dif > 0 ? dif * .52 : 0) + .1 * sky) * pit * ao + .015, s = Math.min(1, lit(ROOM, nx, ny) * (.35 + .65 * pit) * (.25 + .75 * ao));
    if (mask) return Math.min(255, 12 + 28 * d + 230 * s) << 16 | Math.min(255, 9 + 23 * d + 220 * s) << 8 | Math.min(255, 9 + 22 * d + 215 * s);
    return Math.min(255, 7 + 72 * d + BLUE * s) << 16 | Math.min(255, 4 + 36 * d + GREEN * s) << 8 | Math.min(255, 3.5 + 25 * d + RED * s);
}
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
        const c = hide(nx, ny, nz, PIT[o] * rim, ao, mask);
        return (mask ? 0x1000000 : rim < 1 ? 0xfe000000 : 0xff000000) | c;
    }
    if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    let r, g, b;
    if (mat === TOOTH) { // akarnya cokelat, badannya gading beralur, ujungnya agak bening
        const dif = Math.max(0, nx * LX + ny * LY + nz * LZ), root = smooth(v / .36), k = (.3 + .78 * dif + .1 * (1 - nz)) * (.45 + .55 * root) * (.2 + .8 * ao) * (.95 + .05 * Math.sin(nx * 14 + u)), s = 90 * Math.min(1, lit(ROOM, nx, ny) + .5 * lit(DULL, nx, ny)) * (.3 + .7 * ao), tip = smooth((v - .7) / .3), hue = .5 + .5 * Math.sin(u * 5.1);
        r = (226 - 8 * hue) * k + s; g = (150 + 58 * root - 10 * hue + 8 * tip) * k + s; b = (112 + 66 * root - 16 * hue + 18 * tip) * k + s * .97;
    } else if (mat === TONGUE) {
        const groove = Math.exp(-((u / .1) ** 2)), bud = Math.sin(u * 34 + 2 * Math.sin(v * 27)) * Math.sin(v * 41); nx += .13 * bud; ny += .1 * bud; const dif = Math.max(0, nx * LX + ny * LY + nz * LZ), k = (.22 + .8 * dif) * (.25 + .75 * v) * (.25 + .75 * ao) * (1 - .35 * groove), s = 150 * Math.min(1, lit(ROOM, clamp(nx, -.7, .7), clamp(ny, -.7, .7)) + .35 * lit(DULL, clamp(nx, -.7, .7), clamp(ny, -.7, .7))) * ao; r = 158 * k + s; g = 47 * k + s * .85; b = 52 * k + s * .85;
    } else { // gusi menggembung di pangkal tiap gigi, lalu gelap ke tenggorokan
        const bulge = Math.sin(u * 47); nx = clamp(nx + .3 * bulge, -.7, .7); ny = clamp(ny + .12 * Math.sin(u * 19), -.7, .7); const dif = Math.max(0, nx * LX + ny * LY + nz * LZ), deep = mat === FLESH ? .8 + .35 * Math.sin(u * 23 + 5 * Math.sin(v * 9)) * Math.sin(v * 17) : (1 - smooth((v - .2) / .55)) ** 1.4, k = (.24 + .7 * dif) * deep * (.2 + .8 * ao) * (.74 + .26 * bulge), s = 130 * Math.min(1, lit(ROOM, nx, ny) + .3 * lit(DULL, nx, ny)) * deep * ao;
        const raw = mat === FLESH ? 1 : .72; r = 8 + (mat === FLESH ? 138 : 126) * k + s; g = 3 + (mat === FLESH ? 52 : 70) * k * raw + s * .84; b = 4 + (mat === FLESH ? 46 : 62) * k * raw + s * .82;
    }
    return 0x1000000 | Math.min(255, r) | Math.min(255, g) << 8 | Math.min(255, b) << 16; // alfa 1: warnanya sendiri, tidak ikut diwarnai
}

// Meraster kepalanya ke penyangga sendiri, berpusat di tengahnya.
function render(talk, size, view, cover, maw) {
    const S = size * SS, R = Math.ceil(size * 1.62) * SS; W = H = R * 2;
    if (depth.length < W * H) { depth = new Float32Array(W * H); who = new Int16Array(W * H); across = new Float32Array(W * H); down = new Float32Array(W * H); }
    depth.fill(-1e3, 0, W * H); who.fill(-1, 0, W * H);
    const {jaw, wide: thin, round, seal = 0} = talk, open = .5 * jaw * (1 - seal) + .015, flow = seal * 1.7, cr = Math.cos(view.roll), sr = Math.sin(view.roll), cp = Math.cos(view.pitch), sp = Math.sin(view.pitch), cy = Math.cos(view.yaw), sy = Math.sin(view.yaw);
    M = [cr * cy + sr * sp * sy, -sr * cp, cr * sy - sr * sp * cy, sr * cy - cr * sp * sy, cr * cp, sr * sy + cr * sp * cy, -sy * cp, -sp, cy * cp];
    const spin = (x, y, z, X, Y, Z, i) => { const x1 = x * cy + z * sy, z1 = z * cy - x * sy, y2 = y * cp + z1 * sp; Z[i] = z1 * cp - y * sp; X[i] = x1 * cr - y2 * sr; Y[i] = x1 * sr + y2 * cr; };
    for (let i = 0; i < COUNT; i++) {
        let x = F.x[i], y = F.y[i], z = F.z[i], ny = F.ny[i], nz = F.nz[i]; const m = F.lip[i], w = F.jaw[i];
        if (m) { x *= 1 + m * (.07 * thin - .2 * round); z += m * .08 * round; y -= m * (w ? 0 : .025 * jaw + .02 * thin + .035 * (talk.nod ?? 0) * (x * x + .1) * 2); }
        if (seal > 0 && kindAt[i] !== SKIN) { const k = 1 - .2 * seal; x *= k; z *= k; } // gigi dan gusinya mundur ke balik kulit
        if (flow && SHUT[i]) { const k = smooth(clamp(flow - .7 * LATE[i], 0, 1)); y += SHUT[i] * k; const b = 1 + .05 * Math.sin(PI * k) + .02 * k; x *= b; z *= b; } // menggembung di tengah alirannya
        if (w) { y += .05 * jaw * w; const q = open * w, c = Math.cos(q), s = Math.sin(q), a = y - HINGE[0], b = z - HINGE[1]; y = HINGE[0] + a * c + b * s; z = HINGE[1] + b * c - a * s; const o = ny; ny = o * c + nz * s; nz = nz * c - o * s; }
        spin(x, y, z, PX, PY, PZ, i); const k = 1 + .09 * PZ[i]; PX[i] = R + PX[i] * S * k; PY[i] = R + PY[i] * S * k;
        spin(F.nx[i], ny, nz, QX, QY, QZ, i);
    }
    OFF = W * H; NEAR.forEach(([x, y], i) => { REACH[i] = Math.round(x * S) + Math.round(y * S) * W; });
    const hollow = cover < 1, mouth = smooth(maw / .3); // gigi dan gusinya keluar lebih dulu daripada kulitnya
    for (let t = 0, n = 0; t < TRI.length; t += 3, n++) {
        const a = TRI[t], b = TRI[t + 1], c = TRI[t + 2], mat = KIND[n];
        if (mat !== SKIN ? mouth <= 0 || mat === FLESH && !hollow : cover <= 0) continue;
        const ax = PX[a], ay = PY[a], bx = PX[b], by = PY[b], qx = PX[c], qy = PY[c], area = (bx - ax) * (qy - ay) - (by - ay) * (qx - ax);
        if (area < .01 && (area > -.01 || mat === TOOTH || mat === SKIN && cover >= 1)) continue;
        const inv = 1 / area, x0 = Math.max(0, Math.ceil(Math.min(ax, bx, qx))), x1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, qx))), y0 = Math.max(0, Math.ceil(Math.min(ay, by, qy))), y1 = Math.min(H - 1, Math.floor(Math.max(ay, by, qy)));
        const du = (by - qy) * inv, dv = (qy - ay) * inv, za = PZ[a], zb = PZ[b], zc = PZ[c], dz = (za - zc) * du + (zb - zc) * dv, torn = mat === FLESH, veil = torn || mat === SKIN && hollow, pass = hollow ? cover : 1;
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
                if (torn) { const w = 1 - u - v, a0 = (FU[a] * u + FU[b] * v + FU[c] * w) / 1.4, b0 = FV[a] * u + FV[b] * v + FV[c] * w, i = spotOn(a0 * 1.4, b0), y0 = b0 < 0 ? b0 / .58 : b0 / 1.5; if (a0 * a0 + y0 * y0 + .28 * (PIT[i] - 1) + .1 * Math.sin(a0 * 23 + b0 * 7) > .55 + .5 * mouth) continue; } else if (veil) { const w = 1 - u - v; if (GROW[spotOn(FU[a] * u + FU[b] * v + FU[c] * w, FV[a] * u + FV[b] * v + FV[c] * w)] > pass) continue; }
                depth[o] = z; who[o] = n; across[o] = u; down[o] = v;
            }
        }
    }
    return R / SS;
}

// Terbukanya satu titik terhadap cahaya, dari kedalaman di sekitarnya: mulut, sela gigi, dan bawah alis jadi gelap. Lebih banyak ke kiri atas, arah lampunya.
const NEAR = [[-.05, -.07], [-.1, -.14], [-.02, -.16], [-.15, -.03], [.07, -.08], [.12, .03], [-.05, .09], [.03, -.045]];
let REACH = new Int32Array(8), OFF = 0;
function open(o, step = 1) {
    const z = depth[o]; let shut = 0;
    for (let i = 0; i < 8; i += step) { const q = o + REACH[i]; if (q < 0 || q >= OFF) continue; const d = depth[q] - z - .025; if (d > 0) shut += d > .55 ? .35 : d > .14 ? 1 : d / .14; }
    return 1 - shut * .118 * step;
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
        const [ax, ay, az, ra] = pts[i - 1], [bx, by, bz, rb] = pts[i], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy + 1e-6, len = Math.sqrt(l2), ex = dx / len, ey = dy / len, pad = Math.max(ra, rb) + 1, dz = bz - az, dr = rb - ra, rimmed = pad < 4.5 ? .6 : .86; // serat tipis: kilap di pinggirnya hanya menjadi bintik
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
                const side = gx * ey - gy * ex, bump = .3 * WAVE[(far + len * t) * .7 + side & 1023]; let nx = gx * k + ex * bump, ny = gy * k + ey * bump; const q = nx * nx + ny * ny; if (q > rimmed) { const f = Math.sqrt(rimmed / q); nx *= f; ny *= f; }
                const dif = nx * LX + ny * LY + nz * LZ, d = (dif > 0 ? dif : 0) * glow * (1 + .35 * PALE) + .03, s = Math.min(1, lit(ROOM, nx, ny) * wet) * (1 - .55 * PALE), d1 = Math.sqrt(e2), cov = lim - d1 < 1 ? lim - d1 : 1, old = 1 - cov, p = m * 4;
                out[p] = (4 + 23 * d + RED * s) * cov + out[p] * old; out[p + 1] = (5 + 35 * d + GREEN * s) * cov + out[p + 1] * old; out[p + 2] = (9 + 72 * d + BLUE * s) * cov + out[p + 2] * old; out[p + 3] = 255 * cov + out[p + 3] * old;
                if (cov > .6) { deep[m] = z; keep[m] = 0; }
            }
        }
        far += len;
    }
}
// Lehernya: satu selubung padat. Tiap baris lingkarannya dijalin ke baris berikutnya; di luar tepinya ada satu cincin tipis yang memudar, jadi pinggirnya halus.
const RING = 20, COLS = RING + 3, VTX = new Float32Array(COLS * 80 * 9);
function sleeve({W: w, H: h, X0, Y0, depth: deep, out, keep}, line, side, t) {
    let s = 0; const rows = line.length;
    for (let i = 0; i < rows; i++) {
        const [x, y, z, r] = line[i], [sx, sy] = side[i], u = i / (rows - 1); if (i) s += Math.hypot(x - line[i - 1][0], y - line[i - 1][1]);
        for (let c = 0; c < COLS; c++) {
            const edge = c === 0 || c === COLS - 1, a = clamp((c - 1) / RING, 0, 1) * PI - PI / 2, twist = .9 * Math.sin(u * 3.2 + .6) + t * .02, big = r * (1 + .06 * Math.sin(2 * (a + twist) + u * 9) + .045 * Math.sin(3 * (a + twist) - u * 15 + 1)) + (edge ? 1 : 0), o = (i * COLS + c) * 9, cs = Math.sin(a);
            VTX[o] = x + sx * cs * big - X0; VTX[o + 1] = y + sy * cs * big - Y0; VTX[o + 2] = z + Math.cos(a) * big * .86; VTX[o + 3] = a; VTX[o + 4] = a + twist; VTX[o + 5] = s; VTX[o + 6] = edge ? 0 : 1; VTX[o + 7] = i; VTX[o + 8] = big;
        }
    }
    const tri = (a, b, c) => {
        a *= 9; b *= 9; c *= 9; const ax = VTX[a], ay = VTX[a + 1], bx = VTX[b], by = VTX[b + 1], cx = VTX[c], cy = VTX[c + 1], area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(area) < 1e-3) return;
        const inv = 1 / area, x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx))), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))), y1 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy)));
        for (let j = y0; j <= y1; j++) for (let i = x0, m = j * w + x0; i <= x1; i++, m++) {
            const p = ((bx - i) * (cy - j) - (by - j) * (cx - i)) * inv, q = ((cx - i) * (ay - j) - (cy - j) * (ax - i)) * inv, k = 1 - p - q; if (p < -1e-4 || q < -1e-4 || k < -1e-4) continue;
            const z = VTX[a + 2] * p + VTX[b + 2] * q + VTX[c + 2] * k; if (z <= deep[m]) continue;
            const th = VTX[a + 3] * p + VTX[b + 3] * q + VTX[c + 3] * k, turn = VTX[a + 4] * p + VTX[b + 4] * q + VTX[c + 4] * k, run = VTX[a + 5] * p + VTX[b + 5] * q + VTX[c + 5] * k, full = VTX[a + 6] * p + VTX[b + 6] * q + VTX[c + 6] * k, row = VTX[a + 7] * p + VTX[b + 7] * q + VTX[c + 7] * k, wideR = VTX[a + 8] * p + VTX[b + 8] * q + VTX[c + 8] * k, r0 = Math.max(0, Math.min(rows - 2, Math.floor(row))), g = row - r0, A = side[r0], B = side[r0 + 1]; let sx = A[0] + (B[0] - A[0]) * g, sy = A[1] + (B[1] - A[1]) * g; const l0 = 1 / Math.sqrt(sx * sx + sy * sy); sx *= l0; sy *= l0;
            const o = (Math.floor(run / GRAIN) % NS) * NU + (Math.floor(turn * NU / (2 * PI)) + 2 * NU) % NU, sn = Math.sin(th), cn = Math.cos(th), da = HA[o] / wideR, ds = HS[o], ta = sn - cn * da;
            let nx = sx * ta - sy * ds, ny = sy * ta + sx * ds, nz = cn + sn * da; if (nz < .02) nz = .02; const l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
            const c0 = hide(nx * l, ny * l, nz * l, HP[o], 1, false), cov = Math.min(1, full), old = 1 - cov, n = m * 4;
            out[n] = (c0 & 255) * cov + out[n] * old; out[n + 1] = (c0 >> 8 & 255) * cov + out[n + 1] * old; out[n + 2] = (c0 >> 16 & 255) * cov + out[n + 2] * old; out[n + 3] = 255 * cov + out[n + 3] * old;
            if (cov > .6) { deep[m] = z; keep[m] = 0; }
        }
    };
    for (let i = rows - 2; i >= 0; i--) for (let c = 0; c < COLS - 1; c++) { const a = i * COLS + c, b = a + COLS; tri(a, a + 1, b); tri(a + 1, b + 1, b); }
}
// Air liur: benang bening tipis yang melar di antara gigi, menebal di tengahnya.
function drool({W: w, H: h, X0, Y0, depth: deep, out, keep}, a, b, sag, thick, alpha) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2) + 2;
    for (let i = 0; i <= n; i++) {
        const t = i / n, x = mix(a[0], b[0], t) + sag * Math.sin(PI * t) - X0, y = mix(a[1], b[1], t) - Y0, z = mix(a[2], b[2], t) + 2, r = thick * (.45 + .55 * Math.abs(2 * t - 1) ** 2 + .5 * hump(t, .55, .09));
        for (let j = Math.floor(y - r - 1); j <= y + r + 1; j++) for (let k = Math.floor(x - r - 1); k <= x + r + 1; k++) { if (j < 0 || k < 0 || j >= h || k >= w) continue; const m = j * w + k; if (deep[m] > z) continue; const c = clamp(r + .5 - Math.hypot(k - x, j - y), 0, 1) * alpha * .5, p = m * 4; if (c <= 0) continue; const g = 205 + 50 * hump(k - x, -.4, .5); out[p] = g * c + out[p] * (1 - c); out[p + 1] = g * c + out[p + 1] * (1 - c); out[p + 2] = g * c + out[p + 2] * (1 - c); out[p + 3] = 255 * c + out[p + 3] * (1 - c); keep[m] = Math.max(keep[m], 255 * c); }
    }
}

const HIGH = 88; // kepala berada di atas semua serat badan
// Letak titik pada kulit kepala di layar; dipakai pangkal serat yang mengalir ke leher.
function onSkin(a, y, k, at, size, v, open = 0) {
    let [x, q, z] = skull(a, y, k); if (open) { const c = Math.cos(open), s = Math.sin(open), b = q - HINGE[0], d = z - HINGE[1]; q = HINGE[0] + b * c + d * s; z = HINGE[1] + d * c - b * s; }
    const cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), cp = Math.cos(v.pitch), sp = Math.sin(v.pitch), cr = Math.cos(v.roll), sr = Math.sin(v.roll);
    const x1 = x * cy + z * sy, z1 = z * cy - x * sy, y2 = q * cp + z1 * sp, z2 = z1 * cp - q * sp, p = 1 + .09 * z2;
    return [at[0] + (x1 * cr - y2 * sr) * size * p, at[1] + (x1 * sr + y2 * cr) * size * p, HIGH + z2 * size];
}

const PALES = new Set(['putih', 'perak']);
const SUNK = 46; // sepanjang ini pangkal lehernya masih tenggelam di badan, dalam piksel
const POINTS = 56, FUSE = .34; // FUSE: selebar ini kepala dan lehernya melebur
// color: nama warna badannya, hanya untuk membedakan yang terang.
export class Head {
    constructor(talk, rand = Math.random) {
        this.talk = talk; this.color = 'biru';
        const list = (n, f) => Array.from({length: n}, (_, i) => f(i));
        this.roots = list(18, i => ({a: -1.45 + 2.9 * (i + rand() * .8) / 18, r: 2.2 + 2.4 * rand(), seed: rand() * 9, back: 14 + 26 * rand(), wide: 1.05 + .6 * rand(), end: .2 + .34 * rand() ** 1.5, twist: (rand() - .5) * 1.4})); // serat badan yang memanjat pangkal lehernya lalu tenggelam ke dalamnya
        this.fingers = list(12, i => ({fan: 2 * PI * i / 12, far: .5 + .5 * rand(), r: 2 + 1.6 * rand(), seed: rand() * 9}));
        this.loose = list(4, i => ({r: 1.1 + .9 * rand(), seed: rand() * 9, from: .3 + .4 * rand(), to: .8 + .12 * rand(), span: 4 + 3 * rand(), at: rand(), side: rand() - .5})); // lendir di bawah lehernya: melar, putus, lalu tumbuh lagi
        this.cords = list(4, i => ({a: (i % 2 ? 1 : -1) * (.7 + .7 * ((i >> 1) + rand()) / 2), end: .1 + .1 * rand(), r: 2 + 1.4 * rand(), seed: rand() * 9, side: rand() - .5}));
        this.spit = list(6, i => ({a: 4 + 3 * i + Math.floor(rand() * 2), b: 3 + 3 * i + Math.floor(rand() * 2), snap: .45 + .5 * rand(), thick: .5 + .45 * rand(), sag: rand() - .5}));
    }
    get on() { return this.talk.on && !!this.talk.at; }
    ready() { bake(); } // sekitar setengah detik, sekali saja; dipanggil sebelum suaranya mulai

    // Garis tengah lehernya diambil dari rantai di talk.js, dihaluskan. Hasilnya juga batas gambarnya.
    plan() {
        const {talk} = this, {at, out, cover, neck} = talk, v = talk.view, size = v.size * (.62 + .38 * smooth(talk.maw * .5 + cover * .6)), line = [], n = neck.length - 1, end = onSkin(PI, -.28, .3, at, size, v), join = smooth(talk.maw);
        for (let i = 0; i <= POINTS; i++) {
            const u = i / POINTS, q = Math.min(n - 1e-6, u * n), k = Math.floor(q), t = q - k, p = j => neck[clamp(j, 0, n)], f = c => { const a = p(k - 1)[c], b = p(k)[c], d = p(k + 1)[c], e = p(k + 2)[c]; return .5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t); }, w = smooth((u - .7) / .3) * join;
            const thick = mix(9 + 8 * (1 - u), mix(25, size * .78, smooth((u - .3) / .62) ** 1.25), smooth(out * 1.15 + cover * .5 - .25)), gulp = 1 + .1 * talk.gulp(u);
            line.push([f(0) + (end[0] - at[0]) * w, f(1) + (end[1] - at[1]) * w, mix(-4, HIGH - size * .74, smooth(u * 1.15)), thick * (1 + .55 * Math.exp(-u / .05)) * gulp * Math.min(1, out * 6) * mix(Math.sqrt(Math.max(.02, 1 - Math.max(0, (u - .8) / .2) ** 2)), 1, join)]);
        }
        for (let n = 0; n < 14; n++) { let a = line[0]; for (let i = 1; i < POINTS; i++) { const b = line[i], d = line[i + 1]; line[i] = [(a[0] + 2 * b[0] + d[0]) / 4, (a[1] + 2 * b[1] + d[1]) / 4, b[2], b[3]]; a = b; } } // ruas rantainya tidak boleh terbaca sebagai sudut
        // Pangkalnya berada di bawah serat badan dan baru muncul berangsur di tepinya, jadi tidak ada ujung tabung yang terlihat.
        for (let i = 0, far = 0; i <= POINTS; i++) { if (i) far += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]); if (far > SUNK) break; const up = smooth((far - 6) / (SUNK - 6)); line[i][3] *= .45 + .55 * smooth(far / 22); line[i][2] -= (1 - up) * (line[i][3] * .86 + 10); }
        return this.shape = {line, size, cover, v, at};
    }
    bounds(add) { const {line, size, at} = this.plan(); for (const [x, y, , r] of line) add(x, y, r * 1.5 + 16);
        add(at[0], at[1], size * 1.66 + 14); }

    paint(to) {
        bake(); PALE = PALES.has(this.color) ? 1 : 0;
        const {W: w, H: h, X0, Y0, depth: deep, out, keep} = to, {talk, shape: {line, size, cover, v, at}} = this, t = talk.t, last = line.length - 1, side = [], {maw} = talk;
        for (let i = 0; i <= last; i++) { const a = line[Math.max(0, i - 1)], b = line[Math.min(last, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; side.push([-(b[1] - a[1]) / d, (b[0] - a[0]) / d]); }
        sleeve(to, line, side, t);
        const round = (q, a, k = 1) => { const i = clamp(Math.floor(q), 0, last - 1), f = q - i, g = n => mix(line[i][n], line[i + 1][n], f), r = g(3), c = Math.cos(a) * r * k; return [g(0) + mix(side[i][0], side[i + 1][0], f) * c, g(1) + mix(side[i][1], side[i + 1][1], f) * c, g(2) + Math.sin(a) * r * .86 * k]; };
        const under = i => side[i][1] > 0 ? 0 : PI; // sisi bawah lehernya, tempat serat menggantung
        for (const s of this.roots) { // dari permukaan badan, memanjat, lalu tenggelam
            const [x, y] = line[0], dx = -side[0][1], dy = side[0][0], w = Math.sin(s.a) * line[0][3] * s.wide, from = [x + dx * s.back + side[0][0] * w, y + dy * s.back + side[0][1] * w, 12], pts = [[...from, .6]];
            for (let i = 1; i <= 12; i++) { const u = i / 12, q = u * s.end * last, k = smooth(u * 3), p = round(q, PI / 2 - s.a * (1 - .25 * u) - s.twist * u * u, 1.01 - .05 * u * u); pts.push([mix(from[0], p[0], k), mix(from[1], p[1], k), mix(12, p[2], k) - s.r * .5 * u, s.r * (.35 + .65 * Math.sin(PI * Math.min(1, u * .8 + .2))) * (1 - .55 * u) * Math.min(1, talk.out * 8)]); }
            rope(to, pts, s.seed, .5, .9);
        }
        const claw = smooth((talk.out - .22) / .14) * (1 - smooth(maw * 1.5));
        if (claw > .02) { const tip = line[last - 3], dir = [side[last][1], -side[last][0]]; for (const s of this.fingers) { // ujungnya merekah seperti jari sebelum mulutnya keluar
            const c = Math.cos(s.fan), long = 44 * s.far * claw, pts = []; for (let m = 0; m <= 8; m++) { const q = m / 8, bend = c * (.25 + 1.1 * Math.sin(q * 2.4 + .3 * Math.sin(t * 6 + s.seed))); pts.push([tip[0] + (dir[0] * q + side[last][0] * bend * .7) * long, tip[1] + (dir[1] * q + side[last][1] * bend * .7) * long, tip[2] + tip[3] * .5 + 12 * Math.sin(s.fan) * q, s.r * (1.5 - 1.3 * q)]); } rope(to, pts, s.seed, .5, 1); } }
        if (talk.out > .5) for (const s of this.loose) {
            const age = (t / s.span + s.at) % 1, sag = smooth(age / .55), cut = smooth((age - .62) / .2), grow = smooth(age / .12) * (1 - smooth((age - .9) / .1)), base = under(Math.round((s.from + s.to) / 2 * last)) + s.side;
            const at = q => { const k = Math.sin(PI * q), p = round(mix(s.from, s.to, q) * last, base, .92 + .12 * k); return [p[0], p[1] + 20 * k * sag, p[2]]; };
            for (const [a, b] of cut > 0 ? [[0, .5 * (1 - cut)], [1, 1 - .5 * (1 - cut)]] : [[0, 1]]) { if (Math.abs(b - a) < .04) continue; const pts = []; for (let i = 0; i <= 12; i++) { const q = i / 12, p = at(mix(a, b, q)); if (cut > 0) p[1] += 15 * cut * q * q; pts.push([...p, s.r * grow * (cut > 0 ? 1.5 - 1.1 * q + .6 * hump(q, .97, .07) : 1.5 - .95 * Math.sin(PI * q))]); } rope(to, pts, s.seed, .5, 1); }
        }
        // Wajahnya.
        if (maw > 0) {
            const {squint} = talk, R = render(talk, size, v, cover, maw), ox = Math.round(at[0]) - R - X0, oy = Math.round(at[1]) - R - Y0;
            for (let j = Math.max(0, -oy); j < 2 * R && j + oy < h; j++) for (let i = Math.max(0, -ox), o = (j * W + i) * SS; i < 2 * R && i + ox < w; i++, o += SS) {
                const o1 = o + 1, o2 = o + W, o3 = o2 + 1, n = (who[o] >= 0) + (who[o1] >= 0) + (who[o2] >= 0) + (who[o3] >= 0);
                if (!n) continue;
                const m = (j + oy) * w + i + ox, z = HIGH + Math.max(depth[o], depth[o1], depth[o2], depth[o3]) * size, near = who[o] >= 0 ? KIND[who[o]] : SKIN, over = near === SKIN ? smooth(.5 + (z - deep[m]) / (2 * FUSE * size)) : 1; // kulitnya melebur dengan lehernya; mulutnya selalu di depan
                if (over <= 0) continue;
                // Kulit yang rata cukup satu contoh, bagian lain dua yang bersilang; tepi gigi dan mata memakai keempatnya.
                const kind = KIND[who[o]], ao = open(n === 4 || who[o] >= 0 ? o : who[o1] >= 0 ? o1 : who[o2] >= 0 ? o2 : o3, kind === SKIN ? 2 : 1), p = pixel(o, squint, ao), flat = n === 4 && p >>> 24 === 255 && kind === SKIN && KIND[who[o1]] === SKIN && KIND[who[o2]] === SKIN && KIND[who[o3]] === SKIN, e = flat ? p : pixel(o3, squint, ao), all = n < 4 || p >>> 24 !== e >>> 24 || kind !== KIND[who[o3]], f = all ? pixel(o1, squint, ao) : 0, l = all ? pixel(o2, squint, ao) : 0, k = all ? 1 : 2;
                const r = k * ((p & 255) + (e & 255) + (f & 255) + (l & 255)), g = k * ((p >> 8 & 255) + (e >> 8 & 255) + (f >> 8 & 255) + (l >> 8 & 255)), b = k * ((p >> 16 & 255) + (e >> 16 & 255) + (f >> 16 & 255) + (l >> 16 & 255));
                const own = k * ((p >>> 24 === 1) + (e >>> 24 === 1) + (f >>> 24 === 1) + (l >>> 24 === 1)), c = n / 4 * over, old = 1 - c, q = m * 4;
                out[q] = r / 4 + out[q] * old; out[q + 1] = g / 4 + out[q + 1] * old; out[q + 2] = b / 4 + out[q + 2] * old; out[q + 3] = 255 * c + out[q + 3] * old;
                if (c > .5) deep[m] = Math.max(z, deep[m]);
                keep[m] = own * 64 > 255 ? 255 : own * 64;
            }
        }
        const {jaw, seal} = talk, open0 = .5 * jaw * (1 - seal) + .015;
        if (cover >= 1 && seal < .2) for (const s of this.spit) { // benangnya muncul saat mulut membuka dan putus bila terlalu lebar
            const k = smooth((jaw - .12) / .2) * (1 - smooth((jaw - s.snap) / .22)); if (k <= .02) continue;
            const R = W / SS / 2, spot = i => [Math.round(at[0]) - R + PX[i] / SS, Math.round(at[1]) - R + PY[i] / SS, HIGH + PZ[i] * size], a = spot(FANG.atas[s.a]), b = spot(FANG.bawah[s.b]);
            drool(to, a, b, s.sag * 5, s.thick, .75 * k);
        }
        if (cover <= .3) return;
        const grip = smooth((cover - .3) / .5);
        // Urat dari rahang ke sisi bawah leher: kendur dan menggantung saat mulutnya menutup, tegang saat membuka.
        for (const s of this.cords) {
            const j = Math.round(last * (1 - s.end)), p = onSkin(s.a, chin(s.a) - .06, .95, at, size, v, open0), e = round(j, under(j) + s.side * 1.3, .96), slack = (1 - .85 * Math.min(1, jaw * 1.4)) * (4 + 14 * Math.abs(s.side)) + 3 * Math.sin(t * 1.4 + s.seed), pts = [];
            const q = [mix(p[0], e[0], .45), Math.max(p[1], mix(p[1], e[1], .45)) + slack - 6];
            for (let i = 0; i <= 10; i++) { const u = i / 10 * grip, k = 1 - u; pts.push([k * k * p[0] + 2 * k * u * q[0] + u * u * e[0], k * k * p[1] + 2 * k * u * q[1] + u * u * e[1], mix(p[2] - 3, e[2], u), s.r * (.55 + .9 * u)]); }
            rope(to, pts, s.seed, .4, 1);
        }
        // Lendir di ujung dagu: memanjang, menetes, lalu berkumpul lagi.
        if (cover >= 1) { const age = t / 4.2 % 1, p = onSkin(0, 1.04, 1, at, size, v, open0), l = 15 * smooth(age / .7) * (1 - smooth((age - .72) / .08)), fall = age > .74 ? 520 * ((age - .74) * 4.2) ** 2 : -1; if (l > 2) rope(to, [[p[0], p[1] - 3, p[2], 1.7], [p[0], p[1] + l * .6, p[2], .7], [p[0], p[1] + l, p[2], 1.7]], 3, .5, 1); if (fall >= 0 && fall < 34) rope(to, [[p[0], p[1] + 13 + fall, p[2], 1.1], [p[0], p[1] + 16 + fall, p[2], 1.8]], 3, .5, 1); }
    }
}
