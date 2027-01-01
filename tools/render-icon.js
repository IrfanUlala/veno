// Menggambar ikon Veno, huruf V dari serat hitam basah yang terpilin, lalu menulis semua ukurannya: gjs -m tools/render-icon.js [folder percobaan]
// Cahaya dan warnanya sama dengan tubuhnya di gnome-extension/preview/mass-draw.js. Dengan folder percobaan, hanya gambar besarnya yang ditulis ke sana.
import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const SIZE = 1024, SS = 2, N = SIZE * SS, PI = Math.PI;
const LX = -.46, LY = -.62, LZ = .635, HX = -.255, HY = -.343, HZ = .904;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t;
const smooth = x => { const v = clamp(x, 0, 1); return v * v * (3 - 2 * v); };
let seed = 11;
const rand = () => (seed = seed * 48271 % 2147483647) / 2147483647;

// Ubin emas dengan sudut membulat.
const px = new Float32Array(N * N * 4), depth = new Float32Array(N * N).fill(-1e3);
const EDGE = 64, ROUND = 212;
const tile = (x, y) => { const h = SIZE / 2 - EDGE - ROUND, a = Math.max(0, Math.abs(x - SIZE / 2) - h), b = Math.max(0, Math.abs(y - SIZE / 2) - h); return Math.hypot(a, b) - ROUND; }; // jarak ke tepinya, negatif di dalam
for (let j = 0, o = 0; j < N; j++) for (let i = 0; i < N; i++, o += 4) {
    const x = (i + .5) / SS, y = (j + .5) / SS, d = tile(x, y), a = clamp(.5 - d * SS, 0, 1);
    if (!a) continue;
    const t = smooth(Math.hypot(x - 420, y - 300) / 800), rim = smooth(1 + d / 9) * mix(28, -30, smooth((y - 200) / 620));
    px[o] = (mix(255, 226, t) + rim) * a; px[o + 1] = (mix(206, 138, t) + rim) * a; px[o + 2] = (mix(70, 14, t) + rim * .6) * a; px[o + 3] = 255 * a;
}

// Satu serat: tabung bulat sepanjang titik [x, y, z, jari-jari], dengan kilap yang terputus-putus supaya tampak basah.
const strands = [];
function tube(a, b, wet0, wet1) {
    const [ax, ay, az, ra] = a.map(v => v * SS), [bx, by, bz, rb] = b.map(v => v * SS), pad = Math.max(ra, rb) + 1, dx = bx - ax, dy = by - ay, inv = 1 / (dx * dx + dy * dy + 1e-6), len = Math.hypot(dx, dy), drop = 1.4 * len + Math.abs(bz - az);
    for (let j = Math.max(0, Math.floor(Math.min(ay, by) - pad)); j <= Math.min(N - 1, Math.max(ay, by) + pad); j++) for (let i = Math.max(0, Math.floor(Math.min(ax, bx) - pad)); i <= Math.min(N - 1, Math.max(ax, bx) + pad); i++) {
        const run = ((i - ax) * dx + (j - ay) * dy) * inv, t = clamp(run, 0, 1), r = mix(ra, rb, t), ex = i - ax - dx * t, ey = j - ay - dy * t, e = Math.hypot(ex, ey);
        if (e >= r + .5) continue;
        const nx = ex / (r + .3), ny = ey / (r + .3), nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)), z = mix(az, bz, t) + r * nz - Math.abs(run - t) * drop, n = j * N + i;
        if (z <= depth[n]) continue;
        const l = Math.max(0, nx * LX + ny * LY + nz * LZ) * .8 + .05, s = Math.max(0, nx * HX + ny * HY + nz * HZ), spec = Math.min(.8, s ** 18 * mix(wet0, wet1, t)), c = clamp(r + .5 - e, 0, 1), o = n * 4;
        for (const [k, v] of [4.5 + 23 * l + 176 * spec, 5.5 + 35 * l + 202 * spec, 10.5 + 72 * l + 232 * spec, 255].entries()) px[o + k] = v * c + px[o + k] * (1 - c);
        if (c > .6) depth[n] = z;
    }
}
function rope(points, phase) {
    // Dihaluskan dengan lengkung Catmull-Rom supaya ruasnya tidak terbaca.
    const fine = [], p = i => points[clamp(i, 0, points.length - 1)];
    for (let i = 0; i < points.length - 1; i++) for (let q = 0; q < 1; q += .25) fine.push([0, 1, 2, 3].map(k => { const a = p(i - 1)[k], b = p(i)[k], c = p(i + 1)[k], d = p(i + 2)[k]; return .5 * (2 * b + (c - a) * q + (2 * a - 5 * b + 4 * c - d) * q * q + (3 * b - a - 3 * c + d) * q * q * q); }));
    fine.push(points.at(-1));
    let far = 0, old = .12;
    for (let i = 1; i < fine.length; i++) {
        const a = fine[i - 1], b = fine[i]; far += Math.hypot(b[0] - a[0], b[1] - a[1]);
        const wet = .1 + 1.25 * smooth((Math.sin(far * .021 + phase) * Math.sin(far * .009 + phase * 2.3) + .1) / .7); strands.push([a, b, old, wet]); old = wet;
    }
}

// Kedua lengan V. u: 0 di pangkal bawah, 1 di ujung atas. side: -1 kiri, 1 kanan.
const FOOT = 752, HEAD = 330;
const middle = (side, u) => [512 + side * (20 + 200 * u ** 1.1), mix(FOOT, HEAD, u)], thick = u => mix(30, 67, smooth(u * 1.5 + .12)) * (1 - .22 * smooth((u - .6) / .4));
for (const side of [-1, 1]) {
    rope(Array.from({length: 40}, (_, i) => { const u = i / 39, [x, y] = middle(side, u); return [x, y, -30, thick(u) * .9 * (1 - .5 * smooth((u - .8) / .2))]; }), 0); // isinya
    for (let k = 0; k < 30; k++) {
        const a0 = 2 * PI * (k + rand() * .7) / 30, twist = side * (2.1 + .8 * rand()), r = 10 + 11 * rand(), phase = rand() * 9, long = 80 + 115 * rand(), pts = [];
        const at = u => { const [x, y] = middle(side, u), a = a0 + twist * u, w = thick(u); return [x + Math.cos(a) * w * .93, y + Math.cos(a) * w * .36 * side, Math.sin(a) * w * .8]; };
        // Pangkalnya: semua serat menyempit, menyatu, lalu menetes menjadi akar; yang di tengah paling panjang.
        const foot = at(0), off = (foot[0] - 512) / 70, drip = mix(170, 74, Math.min(1, Math.abs(off)) ** .7) * (.7 + .45 * rand());
        for (let i = 16; i > 0; i--) { const q = i / 16; pts.push([foot[0] - off * 50 * Math.sin(q * 1.5) + off * 26 * q ** 3, foot[1] + drip * q, foot[2] * (1 - .5 * q), Math.max(1.5, r * (.75 + .25 * Math.sin(phase)) * .72 * (1 - q) ** .6)]); }
        for (let i = 0; i <= 44; i++) { const u = i / 44; pts.push([...at(u), r * (.75 + .25 * Math.sin(u * 9 + phase)) * (.72 + .28 * smooth(u * 3))]); }
        // Ujungnya terurai menjadi tentakel yang mengipas lalu melengkung.
        const e = pts.at(-1), spread = (Math.cos(a0 + twist) * .62 + side * .24) + (rand() - .5) * .25, curl = spread * (.8 + 1.7 * rand());
        let x = e[0], y = e[1], dir = -PI / 2 + side * .42;
        for (let i = 1; i <= 26; i++) { const q = i / 26; dir += (spread + curl * q * 1.6) / 26; x += Math.cos(dir) * long / 26; y += Math.sin(dir) * long / 26; pts.push([x, y, e[2] * (1 - q * .4), Math.max(1.6, e[3] * (1 - q) ** .75)]); }
        rope(pts, phase);
    }
}
// Bayangan lembut di ubinnya, lalu seratnya.
const LOW = 256, K = N / LOW; let shade = new Float32Array(LOW * LOW);
for (const [a] of strands) { const R = a[3] * SS / K, x = (a[0] + 8) * SS / K, y = (a[1] + 20) * SS / K; for (let j = Math.max(0, Math.floor(y - R)); j <= Math.min(LOW - 1, y + R); j++) for (let i = Math.max(0, Math.floor(x - R)); i <= Math.min(LOW - 1, x + R); i++) if (Math.hypot(i - x, j - y) <= R) shade[j * LOW + i] = 1; }
for (let n = 0; n < 3; n++) for (const step of [1, LOW]) { const s = new Float32Array(LOW * LOW); for (let o = 4 * LOW; o < s.length - 4 * LOW; o++) { let v = 0; for (let k = -3; k <= 3; k++) v += shade[o + k * step]; s[o] = v / 7; } shade = s; }
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = clamp((i + .5) / K - .5, 0, LOW - 1.001), y = clamp((j + .5) / K - .5, 0, LOW - 1.001), a = Math.floor(x), b = Math.floor(y), o = b * LOW + a, v = 1 - .42 * mix(mix(shade[o], shade[o + 1], x - a), mix(shade[o + LOW], shade[o + LOW + 1], x - a), y - b), m = (j * N + i) * 4;
    px[m] *= v; px[m + 1] *= v; px[m + 2] *= v;
}
for (const s of strands) tube(...s);

const bytes = new Uint8Array(SIZE * SIZE * 4);
for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const sum = [0, 0, 0, 0]; for (let q = 0; q < SS; q++) for (let p = 0; p < SS; p++) for (let k = 0; k < 4; k++) sum[k] += px[((j * SS + q) * N + i * SS + p) * 4 + k];
    const o = (j * SIZE + i) * 4; if (!sum[3]) continue;
    for (let k = 0; k < 3; k++) bytes[o + k] = clamp(Math.round(sum[k] / sum[3] * 255), 0, 255); bytes[o + 3] = Math.round(sum[3] / SS / SS);
}
const full = GdkPixbuf.Pixbuf.new_from_bytes(new GLib.Bytes(bytes), GdkPixbuf.Colorspace.RGB, true, 8, SIZE, SIZE, SIZE * 4);
// Diperkecil setengah demi setengah supaya serat yang halus tidak berkerikil.
const scaled = n => { let p = full; while (p.width / 2 >= n) p = p.scale_simple(p.width / 2, p.width / 2, GdkPixbuf.InterpType.BILINEAR); return p.width === n ? p : p.scale_simple(n, n, GdkPixbuf.InterpType.BILINEAR); };
const png = n => scaled(n).save_to_bufferv('png', [], [])[1];
const put = (path, data) => Gio.File.new_for_path(path).replace_contents(data, null, false, Gio.FileCreateFlags.NONE, null);
const join = list => { const all = new Uint8Array(list.reduce((s, a) => s + a.length, 0)); let at = 0; for (const a of list) { all.set(a, at); at += a.length; } return all; };

if (ARGV[0]) put(`${ARGV[0]}/ikon.png`, png(SIZE));
else {
    const root = GLib.path_get_dirname(GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0])), icons = `${root}/apps/desktop/src-tauri/icons`;
    for (const path of [`${root}/assets/veno.png`, `${root}/apps/desktop/ui/veno.png`]) put(path, png(SIZE));
    for (const [name, n] of [['32x32', 32], ['64x64', 64], ['128x128', 128], ['128x128@2x', 256], ['icon', 512], ['StoreLogo', 50], ...[30, 44, 71, 89, 107, 142, 150, 284, 310].map(n => [`Square${n}x${n}Logo`, n])]) put(`${icons}/${name}.png`, png(n));
    // .ico dan .icns hanyalah wadah berisi beberapa PNG.
    const ico = [32, 16, 24, 48, 64, 256].map(n => [n, png(n)]), head = new DataView(new ArrayBuffer(6 + 16 * ico.length)); let at = head.byteLength;
    head.setUint16(2, 1, true); head.setUint16(4, ico.length, true);
    for (const [i, [n, data]] of ico.entries()) { const o = 6 + 16 * i; head.setUint8(o, n & 255); head.setUint8(o + 1, n & 255); head.setUint16(o + 4, 1, true); head.setUint16(o + 6, 32, true); head.setUint32(o + 8, data.length, true); head.setUint32(o + 12, at, true); at += data.length; }
    put(`${icons}/icon.ico`, join([new Uint8Array(head.buffer), ...ico.map(i => i[1])]));
    const part = (name, data) => { const h = new DataView(new ArrayBuffer(8)); for (let i = 0; i < 4; i++) h.setUint8(i, name.charCodeAt(i)); h.setUint32(4, data.length + 8); return join([new Uint8Array(h.buffer), data]); };
    put(`${icons}/icon.icns`, part('icns', join([['ic11', 32], ['ic12', 64], ['ic07', 128], ['ic13', 256], ['ic08', 256], ['ic14', 512], ['ic09', 512], ['ic10', 1024]].map(([name, n]) => part(name, png(n))))));
}
