// Benda yang dibentuk tubuh Veno untuk tiap tahap pekerjaan: balon pikir, buku, kaca pembesar, pensil, cambuk, tombol enter, palu, gembok, ceklis, dan silang.
// Satuannya setempat: pusat benda di (0, 0), y ke bawah, dan dn (1 atau -1) menunjuk ke arah badan. Diam dan geraknya hanya bergantung pada t.
//   w, h   separuh ukuran, supaya bendanya tetap di dalam layar
//   arms   jalan tiap tentakel; root: pangkalnya di badan
//   fill   bidang gelap di belakang tulisan
//   ink    serat pengisi: {p: titik-titik, r: tebal, r1: tebal di ujung, lit, z}
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const soft = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const arc = (x, y, rx, ry, a, b, n = 12) => Array.from({length: n + 1}, (_, i) => { const q = a + (b - a) * i / n; return [x + rx * Math.cos(q), y + ry * Math.sin(q)]; });
const box = (x0, y0, x1, y1, r = 6) => [...arc(x1 - r, y0 + r, r, r, -TAU / 4, 0, 3), ...arc(x1 - r, y1 - r, r, r, 0, TAU / 4, 3), ...arc(x0 + r, y1 - r, r, r, TAU / 4, TAU / 2, 3), ...arc(x0 + r, y0 + r, r, r, TAU / 2, TAU * .75, 3)];
const shift = (pts, x, y) => pts.map(p => [p[0] + x, p[1] + y]);

// Titik di sepanjang garis patah, u 0 sampai 1 menurut panjangnya.
export function along(pts) {
    const far = [0];
    for (let i = 1; i < pts.length; i++) far.push(far[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const at = u => { const d = clamp(u, 0, 1) * far.at(-1); let i = 1; while (i < pts.length - 1 && far[i] < d) i++; const k = (d - far[i - 1]) / (far[i] - far[i - 1] || 1), a = pts[i - 1], b = pts[i]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
    at.long = far.at(-1);
    return at;
}

// Garis tertutup dibagi dua tentakel: keduanya mulai dari titik terdekat ke badan dan bertemu di seberangnya.
function halves(loop, dn) {
    let k = 0, best = Infinity;
    loop.forEach(([x, y], i) => { const d = Math.hypot(x, y - dn * 300) - x * .05; /* condong ke satu sisi, supaya pangkalnya tidak berpindah-pindah saat bendanya digoyang */ if (d < best) { best = d; k = i; } });
    const ring = [...loop.slice(k), ...loop.slice(0, k), loop[k]], at = along(ring), n = 24, over = Math.min(.04, 5 / at.long);
    const go = s => Array.from({length: n + 1}, (_, i) => { const u = (.5 + over) * i / n; return at(s > 0 ? u : 1 - u); });
    return [{p: go(1)}, {p: go(-1)}];
}

// Huruf dari serat. Tinggi badan hurufnya 6, garis bawahnya di y = 0.
const BOWL = [[0, -4.4], [1.6, -5.9], [3.6, -5.8], [4.9, -4.2], [4.9, -1.9], [3.6, -.2], [1.6, -.1], [0, -1.6]], ARCH = [[0, -3.8], [1.6, -5.7], [3.4, -5.7], [4.5, -4], [4.5, 0]];
const LETTERS = {
    b: [7.6, [[0, -10], [0, 0]], BOWL], e: [7.4, [[.2, -3.1], [4.8, -3.1], [4.4, -4.8], [2.6, -6], [.8, -5], [.1, -3], [.8, -1], [2.6, 0], [4.6, -.9]]], r: [5.8, [[0, -6], [0, 0]], [[0, -3.6], [1.4, -5.5], [3.8, -5.9]]],
    f: [5.9, [[4.4, -9.4], [3, -10], [1.8, -8.6], [1.8, 0]], [[0, -6], [3.9, -6]]], i: [3.7, [[.4, -6], [.4, 0]], [[.4, -9.2], [.4, -8.9]]], k: [6.9, [[0, -10], [0, 0]], [[4.3, -6], [.2, -2.6], [4.6, 0]]],
    t: [5.9, [[1.8, -9], [1.8, -1.2], [2.8, 0], [4.2, -.4]], [[0, -6], [3.9, -6]]], h: [7.2, [[0, -10], [0, 0]], ARCH], n: [7.2, [[0, -6], [0, 0]], ARCH], g: [7.6, BOWL.map(([x, y]) => [4.9 - x, y]), [[4.9, -6], [4.9, 1.6], [3.6, 3.4], [1, 3.2]]],
    m: [10, [[0, -6], [0, 0]], [[0, -3.8], [1.4, -5.7], [3, -5.5], [3.9, -3.9], [3.9, 0]], [[3.9, -3.8], [5.3, -5.7], [6.9, -5.5], [7.8, -3.9], [7.8, 0]]],
};
// Tulisan berpusat di (x, y). show: berapa huruf yang sudah tumbuh; tiap huruf bergoyang sendiri.
function text(word, x, y, size, t, show = 99, r = 1.5) {
    const wide = [...word].reduce((s, c) => s + LETTERS[c][0], 0) - 2, ink = []; let at = x - wide * size / 2;
    [...word].forEach((c, i) => {
        const [step, ...lines] = LETTERS[c], grow = clamp(show - i, 0, 1), up = y + 1.6 * Math.sin(t * 2.6 - i * .7) + 5 * (1 - grow);
        if (grow > 0) for (const l of lines) ink.push({p: l.map(([a, b]) => [at + a * size, up + (b + 3) * size]), r: r * grow, lit: 2.5, z: 15});
        at += step * size;
    });
    return ink;
}
const THINK = {id: 'berfikir', en: 'thinking', jv: 'mikir', su: 'mikir'};
// Percikan saat sesuatu terbentur, k 0 sampai 1.
const spark = (x, y, k, n = 7, far = 17) => k <= 0 || k >= 1 ? [] : Array.from({length: n}, (_, i) => { const a = i * TAU / n + .4, c = Math.cos(a), s = Math.sin(a), l = far * (.35 + .65 * k); return {p: [[x + c * l * .55, y + s * l * .55], [x + c * l, y + s * l]], r: 1.9 * (1 - k) + .3, lit: 2.5, z: 18}; });

export const PROPS = {
    pikir: (t, dn, {lang}) => { // 💭
        const puff = 1 + .025 * Math.sin(t * 1.9), cloud = Array.from({length: 84}, (_, i) => { const a = TAU * i / 84, k = (.8 + .26 * Math.abs(Math.sin(a * 4)) ** .7) * puff; return [66 * k * Math.cos(a), 34 * k * Math.sin(a)]; });
        const word = THINK[lang] ?? THINK.id, k = Math.max(0, t - 1) % 7, y = dn * 33, bead = (d, r) => { const c = [2.5 * Math.sin(d * .2 + t), y + dn * d]; return {p: [c, c], r, lit: 1.25, z: 24}; }; // dua gelembung kecil menuju badannya
        return {w: 68, h: 34, gap: 66, arms: halves(cloud, dn), fill: [cloud], ink: [...text(word, 0, 1, word.length > 5 ? 1.95 : 2.4, t, k * 5, 1.75), bead(13, 9.5), bead(30, 6.5)]};
    },
    baca: (t, dn) => { // 📖
        const page = s => [[0, -15], [s * 14, -23], [s * 34, -25], [s * 58, -20], [s * 60, 17], [s * 36, 13], [s * 15, 15], [0, 23]], loop = [...page(1), ...page(-1).reverse().slice(1, -1)], ink = [{p: [[0, -15], [1, 4], [0, 23]], r: 2, z: 11}];
        const k = t % 3.4, line = Math.floor(k / 3.4 * 8); // baris yang sedang dibaca lebih terang
        for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const n = (s < 0 ? 0 : 4) + i, y = -13 + i * 8.5, end = i === 3 ? 36 : 50; ink.push({p: [[s < 0 ? -50 : 9, y - (s < 0 ? 2 : 0)], [s * 29, y - 4], [s < 0 ? -9 - (50 - end) : end, y - (s < 0 ? 0 : 2)]], r: n === line ? 2.1 : 1.3, lit: n === line ? 2.6 : 1.5, z: 12}); }
        const fill = [loop], a = soft((k - 2.7) / .7) * Math.PI; // halamannya dibalik dari kanan ke kiri
        if (a > 0 && a < Math.PI) { const x = 58 * Math.cos(a), up = 24 * Math.sin(a), leaf = [[0, -15], [x * .5, -22 - up * .8], [x, -20 - up], [x, 17 - up], [x * .5, 14 - up * .8], [0, 23]]; fill.push(leaf); ink.push({p: leaf, r: 1.9, lit: 1.6, z: 16}); }
        return {w: 62, h: 25, arms: halves(loop, dn), fill, ink};
    },
    cari: (t, dn) => { // 🔍 mondar-mandir
        const x = 58 * Math.sin(t * 1.35), y = -dn * 12 + 7 * Math.sin(t * 2.7), side = x > 0 ? 1 : -1, lean = .55 * Math.cos(t * 1.35), a = dn * (TAU / 4) - dn * lean, c = Math.cos(a), s = Math.sin(a), r = 23;
        const neck = [x + c * r, y + s * r], grip = [x + c * (r + 30), y + s * (r + 30)];
        return {w: 84, h: 38, sweep: x / 58, arms: [{p: [grip, neck, ...arc(x, y, r, r, a, a + side * TAU * 1.06, 20)]}], fill: [],
            ink: [{p: [neck, grip], r: 5.2, r1: 6.4, lit: .9, z: 12}, {p: arc(x, y, r * .62, r * .62, Math.PI * 1.08, Math.PI * 1.42, 5), r: 2, r1: .8, lit: 2.6, z: 9}, {p: arc(x, y, r * .62, r * .62, Math.PI * 1.52, Math.PI * 1.58, 2), r: 1.5, lit: 2.6, z: 9}]};
    },
    tulis: (t, dn) => { // ✏️
        const rows = 3, long = 1.9, k = (t % (rows * long + .8)) / long, row = Math.min(rows - 1, Math.floor(k)), u = clamp((k - row) / .86, 0, 1), y0 = i => -13 + i * 15, sheet = box(-56, -27, 40, 29, 5);
        const wave = (i, to) => { const p = []; for (let x = 0; x <= to + .001; x += 3) p.push([-46 + x, y0(i) + 3.4 * Math.sin(x * .62 + i * 2) * (Math.sin(x * .17 + i) > -.55 ? 1 : .1)]); return p; };
        const lift = k >= rows ? soft((k - rows) * 3) : k - row > .86 ? soft((k - row - .86) / .07) : 0, now = wave(row, 76 * u), tip = now.at(-1) ?? [-46, y0(row)], X = tip[0] + 4 * lift, Y = tip[1] - 9 * lift;
        const c = .56 + .05 * Math.sin(t * 13) * (1 - lift), s = -.83, at = d => [X + c * d, Y + s * d], mid = at(31), turn = [];
        for (let i = 0; i <= 10; i++) { const d = 24 + i * 1.5, w = 8.5 * Math.cos(i * 1.25); turn.push([X + c * d - s * w, Y + s * d + c * w]); } // tentakelnya melilit pensilnya
        const ink = []; for (let i = 0; i <= row; i++) ink.push({p: i < row ? wave(i, 76) : now, r: 1.5, lit: 2.5, z: 10});
        ink.push({p: [at(1), at(11)], r: .7, r1: 5.4, lit: 2, z: 20}, {p: [at(11), at(52)], r: 5.6, lit: 1.1, z: 20}, {p: [at(53), at(56)], r: 6.4, lit: 2.2, z: 20}, {p: [at(58), at(63)], r: 5.6, r1: 5, lit: .7, z: 20});
        return {w: 72, h: 46, arms: [{p: halves(sheet, dn).flatMap((a, i) => i ? a.p.toReversed() : a.p)}, {root: [30, 0], p: [[62, dn * 26], [mid[0] + 22, mid[1] + 8], ...turn], fat: .42}], fill: [sheet], ink};
    },
    perintah: (t, dn) => { // cambuk: gagangnya mengayun, talinya menyusul, ujungnya melecut
        const T = 1.7, k = (t % T) / T, swing = k => { k = ((k % 1) + 1) % 1; return k < .5 ? -.35 - 2.2 * soft(k / .5) : k < .68 ? -2.55 + 2.75 * soft((k - .5) / .18) : .2 - .55 * soft((k - .68) / .32); };
        const base = [-10, 50], a0 = swing(k) * .45 - .75, hold = [base[0] + 30 * Math.cos(a0), base[1] + 30 * Math.sin(a0)], p = [base, hold]; let [x, y] = hold;
        for (let i = 1; i <= 20; i++) { const u = i / 20, a = swing(k - .16 * u) * (1 - .1 * u) + .5 * Math.sin(u * 6 - t * 5) * u * (k > .46 && k < .8 ? .3 : 1); x += 5.4 * Math.cos(a); y += 5.4 * Math.sin(a) * .85; p.push([x, y]); }
        const hit = (k - .68) / .2, flip = p => p.map(([x, y]) => [x, y * dn]); // badan di atas: cambuknya melecut ke bawah
        const whip = {w: 118, h: 64, gap: 38, arms: [{p, taper: true, fat: .62}], fill: [], ink: [{p: [base, hold], r: 6, r1: 5, lit: .8, z: 14}, ...[.15, .5, .85].map(u => { const c = [base[0] + (hold[0] - base[0]) * u, base[1] + (hold[1] - base[1]) * u], n = [-Math.sin(a0) * 5.6, Math.cos(a0) * 5.6]; return {p: [[c[0] - n[0], c[1] - n[1]], [c[0] + n[0], c[1] + n[1]]], r: 1.6, lit: 2.2, z: 21}; }), ...spark(x, y, hit, 8, 20)]};
        whip.arms[0].p = flip(p); for (const l of whip.ink) l.p = flip(l.p);
        return whip;
    },
    jawab: (t, dn) => { // tombol enter yang ditekan beberapa kali
        const T = 2.6, k = t % T, n = Math.floor(k / .5), u = (k - n * .5) / .5, down = n < 4 ? soft(u / .22) * (1 - soft((u - .4) / .35)) : 0, y = 9 * down, base = box(-50, -20, 50, 30, 8), top = shift(box(-43, -27, 43, 15, 7), 0, y);
        const ink = [{p: [...top, top[0]], r: 2.2, lit: 1.6, z: 13}, ...[[-43, 15, -49, 25], [43, 15, 49, 25]].map(([a, b, c, d]) => ({p: [[a, b + y], [c, d]], r: 1.8, z: 11})), ...text('enter', -14, -5 + y, 1.55, 0, 99, 1.5)];
        ink.push({p: [[34, -16 + y], [34, -3 + y], [19, -3 + y]], r: 1.9, lit: 2.6, z: 15}, {p: [[24, -9 + y], [18, -3 + y], [24, 3 + y]], r: 1.9, lit: 2.6, z: 15});
        const tip = [4, -29 + y - 17 * (1 - down)];
        return {w: 76, h: 58, gap: 42, arms: [{p: halves(base, dn).flatMap((a, i) => i ? a.p.toReversed() : a.p)}, {root: [32, 0], p: [[66, dn * 24], [70, -20], [50, -52], [20, -56], [6, -46], tip], fat: .55, taper: true}], fill: [base, top], ink: [...ink, ...spark(4, -26 + y, n < 4 ? (u - .2) / .4 : 0, 6, 26)]};
    },
    ringkas: (t, dn) => { // palu mengetuk komputer
        const T = .95, k = (t % T) / T, up = k < .55 ? soft(k / .55) : 1 - soft((k - .55) / .14), hit = (k - .69) / .28, jolt = hit > 0 && hit < 1 ? 1 - hit : 0, n = Math.floor(t / T) % 6;
        const sh = 1.8 * jolt * Math.sin(t * 60), sy = 1 - .1 * jolt, Y = y => 30 - (30 - y) * sy, screen = box(-56 + sh, Y(-14), 16 + sh, Y(22), 4), pivot = [52, 4], a = -2.62 + 1.45 * up, c = Math.cos(a), s = Math.sin(a), end = [pivot[0] + 42 * c, pivot[1] + 42 * s], nx = -s * 11, ny = c * 11;
        const ink = [{p: [[-20, 22], [-20, 30]], r: 4, z: 9}, {p: [[-38, 31], [-2, 31]], r: 3, z: 10}];
        for (let i = 0; i < 3; i++) ink.push({p: [[-48 + sh, Y(-6 + i * 8)], [-48 + [44, 32, 38][i] * (1 - .13 * n) + sh, Y(-6 + i * 8)]], r: 1.5, lit: 2.2, z: 12}); // tiap ketukan, isinya makin ringkas
        ink.push({p: [[pivot[0] - 8 * c, pivot[1] - 8 * s], end], r: 2.8, lit: .9, z: 18}, {p: [[end[0] - nx, end[1] - ny], [end[0] + nx, end[1] + ny]], r: 7, lit: 1.2, z: 22});
        const turn = []; for (let i = 0; i <= 8; i++) { const d = -4 + i * 1.6, w = 5.5 * Math.cos(i * 1.3); turn.push([pivot[0] + c * d - s * w, pivot[1] + s * d + c * w]); }
        return {w: 72, h: 42, arms: [{p: halves(screen, dn).flatMap((q, i) => i ? q.p.toReversed() : q.p)}, {root: [32, 0], p: [[62, dn * 28], [64, 12], ...turn], fat: .5}], fill: [screen], ink: [...ink, ...spark(12, -16, hit, 7, 20)]};
    },
    izin: (t, dn) => { // 🔒 terkunci: sesekali digoyang, menunggu dibukakan
        const k = t % 2.4, sh = k < .5 ? 3.2 * Math.sin(k * 38) * (1 - k / .5) : 0, body = box(-29 + sh, -6, 29 + sh, 36, 7), bow = [[-29 + sh, 14], [-26 + sh, -4], [-19, -7], ...arc(0, -18, 19, 19, Math.PI, TAU, 10), [19, -7], [19, 2]];
        return {w: 32, h: 38, arms: [{p: halves(body, dn).flatMap((a, i) => i ? a.p.toReversed() : a.p)}, {p: bow, fat: .62}], fill: [body], ink: [{p: arc(sh, 10, 3.4, 3.4, 0, TAU, 7), r: 3, lit: 2.5, z: 14}, {p: [[sh, 13], [sh, 25]], r: 2.4, r1: 3.6, lit: 2.5, z: 14}]};
    },
    dengar: (t, dn, {level = 0}) => { // telinga: seratnya bergetar mengikuti suara yang datang
        const buzz = (i, k = 1) => (.6 + 5 * level) * k * Math.sin(t * 27 - i * 1.1), shape = [[2, 38], [-9, 31], [-13, 19], [-17, 6], [-24, -8], [-24, -24], [-14, -37], [3, -41], [19, -36], [28, -22], [27, -5], [19, 9], [14, 22], [11, 33]], loop = shape.map(([x, y], i) => [x + buzz(i) * .35, y]);
        const wave = [0, 1, 2].map(i => { const k = (t * .9 + i / 3) % 1, r = 50 - 34 * k; return {p: arc(-26, -4, r, r * 1.05, Math.PI * .8, Math.PI * 1.2, 7).map(([x, y], j) => [x + buzz(j + i, .5), y]), r: 1.2 + (1.4 + 2.2 * level) * Math.sin(Math.PI * k), lit: 2.4, z: 14}; });
        return {w: 78, h: 42, gap: 50, sweep: -.25, arms: halves(loop, dn), fill: [loop], ink: [{p: [[-14, -8], [-14, -22], [-5, -31], [8, -30], [17, -20], [16, -7], [8, 3], [5, 14]].map(([x, y], i) => [x + buzz(i, .8), y]), r: 3, r1: 1.6, lit: 1.7, z: 14},
            {p: [[-9, 12], [-2, 6], [2, -4], [0, -14], [-6, -17]].map(([x, y], i) => [x + buzz(i + 3), y]), r: 2.4, r1: 1.2, lit: 2, z: 15}, ...wave]};
    },
    layar: (t, dn) => { // layar dengan kursor yang bergerak ke sebuah tombol lalu mengekliknya
        const T = 2.8, k = t % T, spots = [[-30, -14], [26, 6], [-12, 16], [30, -16]], n = Math.floor(t / T), a = spots[n % 4], b = spots[(n + 1) % 4], go = soft(k / 1.3), hit = clamp((k - 1.6) / .5, 0, 1), press = k > 1.45 && k < 1.75 ? 3 : 0;
        const x = a[0] + (b[0] - a[0]) * go + 9 * Math.sin(Math.PI * go) * (n % 2 ? 1 : -1), y = a[1] + (b[1] - a[1]) * go - 7 * Math.sin(Math.PI * go) + press, screen = box(-56, -32, 56, 28, 6), cursor = [[0, 0], [0, 17], [4.5, 13], [8, 20], [11, 18.5], [7.6, 11.8], [13, 11.6], [0, 0]].map(([p, q]) => [x + p, y + q]);
        const ink = [{p: [[-49, -23], [49, -23]], r: 1.2, lit: 1.6, z: 10}, ...[0, 1, 2].map(i => ({p: [[-48 + i * 7, -28], [-47.6 + i * 7, -28]], r: 1.7, lit: 2.4, z: 11})), {p: [[0, 29], [0, 38]], r: 4, z: 9}, {p: [[-18, 39], [18, 39]], r: 3, z: 10}, {p: box(b[0] - 13, b[1] - 5, b[0] + 13, b[1] + 6, 3), r: 1.1 + (hit > 0 && hit < 1 ? 1.2 : 0), lit: 1.8, z: 10}];
        return {w: 62, h: 42, gap: 44, sweep: x / 60, arms: halves(screen, dn), fill: [screen], ink: [...ink, {p: cursor, r: 2, lit: 2.7, z: 20}, ...spark(x, y, hit, 8, 15)]};
    },
    sebagian: t => { // ceklis yang belum utuh: goresan panjangnya berusaha sampai, lalu turun lagi
        const k = .6 + .05 * Math.sin(t * 2.2) + .1 * Math.max(0, Math.sin(t * 2.2 - .6)) ** 6, at = u => [-12 + 54 * u, 28 - 64 * u];
        return {w: 46, h: 36, arms: [{p: [[-12, 28], [-24, 14], [-40, -2]], fat: 1}, {p: [[-12, 28], at(k * .5), at(k)], fat: 1}], fill: [], ink: [.8, .92, 1.04].map((u, i) => { const c = at(u); return {p: [c, [c[0] + .4, c[1] - .4]], r: 2.4 - .4 * i + .5 * Math.sin(t * 3 - i), lit: 1.8, z: 12}; })};
    },
    selesai: t => { // ✓
        const k = 1 + .16 * Math.exp(-Math.max(0, t - .7) * 5) * Math.sin(Math.max(0, t - .7) * 16);
        return {w: 46, h: 36, arms: [[[-12, 28], [-24, 14], [-40, -2]], [[-12, 28], [10, 0], [42, -36]]].map(p => ({p: p.map(([x, y]) => [x * k, y * k]), fat: 1})), fill: [], ink: spark(42, -36, (t - .8) / .6, 8, 22)};
    },
    gagal: (t, dn) => { // ✗ kedua tentakelnya bersilangan, langsung dari badan
        const sh = 3 * Math.exp(-Math.max(0, t - .7) * 2.5) * Math.sin(t * 34);
        return {w: 46, h: 42, gap: 38, arms: [-1, 1].map(s => ({root: [s * 46, 6], p: [[sh, 0], [-s * 24 + sh, -42 * dn]], fat: 1})), fill: [], ink: []};
    },
};
