import Cairo from 'cairo';
const TAU = Math.PI * 2;
export const SIZE = 440;

// Badan Veno adalah satu massa cair (metaball): setiap gumpalan menambah nilai pada
// sebuah kisi, lalu garis konturnya dilacak. Karena itu bagian tubuh menyatu, menipis
// dan putus dengan sendirinya. Kilap dihitung dari kemiringan permukaan yang sama.
const CELL = 4;
const N = SIZE / CELL + 1;
const ISO = .478; // nilai satu bola tepat pada jari-jarinya
const field = new Float32Array(N * N);
const height = new Float32Array(N * N);
const light = new Float32Array(N * N);
const box = {x0: 0, y0: 0, x1: 0, y1: 0}; // bagian kisi yang terisi pada frame ini

function ball(x, y, r) {
    const R = r * 1.8, R2 = R * R;
    const x0 = Math.max(1, Math.ceil((x - R) / CELL)), x1 = Math.min(N - 2, Math.floor((x + R) / CELL));
    const y0 = Math.max(1, Math.ceil((y - R) / CELL)), y1 = Math.min(N - 2, Math.floor((y + R) / CELL));
    if (x0 > x1 || y0 > y1) return;
    box.x0 = Math.min(box.x0, x0 - 1); box.x1 = Math.max(box.x1, x1 + 1);
    box.y0 = Math.min(box.y0, y0 - 1); box.y1 = Math.max(box.y1, y1 + 1);
    for (let j = y0; j <= y1; j++) {
        const dy = j * CELL - y;
        for (let i = x0; i <= x1; i++) {
            const dx = i * CELL - x, q = 1 - (dx * dx + dy * dy) / R2;
            if (q > 0) field[j * N + i] += q * q;
        }
    }
}

// Marching squares: menambahkan kontur tertutup `data > iso` ke path Cairo.
// Tepi mendatar bernomor 2n, tepi tegak 2n+1; `next` menyambung potongan garis searah.
// Semua larik dipakai ulang: fungsi ini berjalan beberapa kali per frame di dalam GNOME Shell.
const next = new Int32Array(2 * N * N).fill(-1);
const starts = new Int32Array(2 * N * N);
const xs = new Float64Array(2 * N * N), ys = new Float64Array(2 * N * N);
let count = 0;
const link = (from, to) => { next[from] = to; starts[count++] = from; };

function contour(cr, data, iso, smooth = false) {
    count = 0;
    for (let j = box.y0; j < box.y1; j++) {
        let n = j * N + box.x0;
        let left = (data[n] > iso ? 1 : 0) | (data[n + N] > iso ? 8 : 0);
        for (let i = box.x0; i < box.x1; i++, n++) {
            const right = (data[n + 1] > iso ? 1 : 0) | (data[n + N + 1] > iso ? 8 : 0);
            const m = left | (right & 1) << 1 | (right & 8) >> 1;
            left = right;
            if (m === 0 || m === 15) continue;
            const T = 2 * n, B = 2 * (n + N), L = 2 * n + 1, R = 2 * (n + 1) + 1;
            switch (m) {
            case 1: link(L, T); break;
            case 2: link(T, R); break;
            case 3: link(L, R); break;
            case 4: link(R, B); break;
            case 5: link(L, T); link(R, B); break;
            case 6: link(T, B); break;
            case 7: link(L, B); break;
            case 8: link(B, L); break;
            case 9: link(B, T); break;
            case 10: link(T, R); link(B, L); break;
            case 11: link(B, R); break;
            case 12: link(R, L); break;
            case 13: link(R, T); break;
            case 14: link(T, L); break;
            }
        }
    }
    for (let c = 0; c < count; c++) {
        let len = 0;
        for (let e = starts[c]; next[e] >= 0;) {
            const n = e >> 1, i = n % N, j = (n - i) / N, a = data[n];
            if (e & 1) {
                xs[len] = i * CELL; ys[len] = (j + (iso - a) / (data[n + N] - a)) * CELL;
            } else {
                xs[len] = (i + (iso - a) / (data[n + 1] - a)) * CELL; ys[len] = j * CELL;
            }
            len++;
            const to = next[e];
            next[e] = -1;
            e = to;
        }
        if (len < 3) continue;
        // Titik tengah antar titik kontur sudah cukup halus; garis tepi memakai kurva.
        let px = xs[len - 1], py = ys[len - 1];
        cr.moveTo((px + xs[0]) / 2, (py + ys[0]) / 2);
        for (let k = 0; k < len; k++) {
            const x = xs[k], y = ys[k], q = k + 1 === len ? 0 : k + 1;
            const ex = (x + xs[q]) / 2, ey = (y + ys[q]) / 2;
            if (smooth)
                cr.curveTo((px + 5 * x) / 6, (py + 5 * y) / 6, (5 * x + xs[q]) / 6, (5 * y + ys[q]) / 6, ex, ey);
            else if (k & 1 || k === len - 1)
                cr.lineTo(ex, ey);
            px = x; py = y;
        }
        cr.closePath();
    }
}

const bez = (a, b, c, t) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c;

function buildField(s, ox, oy) {
    field.fill(0);
    box.x0 = box.y0 = N; box.x1 = box.y1 = 0;
    for (const l of s.lumps) ball(l.x + ox, l.y + oy, l.r);
    for (const f of s.feet) {
        if (f.grow < .04) continue;
        const g = f.grow * f.grow * (3 - 2 * f.grow), root = s.lumps[f.root];
        const x0 = root.x + ox, y0 = root.y + oy;
        const x2 = x0 + (f.x + ox - x0) * g, y2 = y0 + (f.y + oy - y0) * g;
        const dx = x2 - x0, dy = y2 - y0, d = Math.hypot(dx, dy) || 1;
        const bend = (f.bend + 16 * Math.sin(s.t * 1.1 + f.seed)) * g;
        const mx = x0 + dx * .55 - dy / d * bend, my = y0 + dy * .55 + dx / d * bend;
        // Makin teregang makin tipis di tengah; ujungnya bantalan lengket.
        const thin = f.fat * Math.min(1.25, 95 / (d + 20));
        const steps = Math.max(4, Math.ceil(d / 6));
        for (let k = 1; k <= steps; k++) {
            const t = k / steps;
            const flow = 1 + .28 * Math.sin(t * 9 - s.phase * 1.5 + f.seed); // benjolan mengalir di dalam lengan
            const r = (11 * (1 - t) ** 2 + 4.6) * thin * flow + (t > .85 ? 4.5 * (t - .85) / .15 : 0);
            ball(bez(x0, mx, x2, t), bez(y0, my, y2, t), Math.max(3.6, r));
        }
        for (const w of f.twigs) {
            const bx = bez(x0, mx, x2, w.at), by = bez(y0, my, y2, w.at);
            const a = Math.atan2(dy, dx) + w.a + .35 * Math.sin(s.t * 1.4 + w.seed);
            const l = w.l * g * (1 + .3 * Math.sin(s.t * .9 + w.seed * 2));
            for (let k = 1; k <= 6; k++) {
                const t = k / 6, c = a + t * .7 * Math.sign(w.a);
                ball(bx + Math.cos(c) * l * t, by + Math.sin(c) * l * t, k === 6 ? 4.8 : 3.7);
            }
        }
    }
    for (const p of s.drops) {
        ball(p.x + ox, p.y + oy, p.r);
        const hang = p.y - p.y0;
        if (hang < 26) for (let k = 1; k < 5; k++) ball(p.x + ox, p.y + oy - hang * k / 4, Math.max(3, p.r * .6 - hang * .08));
    }
    for (let j = box.y0; j <= box.y1; j++)
        for (let n = j * N + box.x0; n <= j * N + box.x1; n++) height[n] = field[n] && 1 - Math.exp(-.95 * field[n]);
    light.fill(0);
    for (let j = box.y0 + 1; j < box.y1; j++) {
        for (let i = box.x0 + 1; i < box.x1; i++) {
            const n = j * N + i;
            if (field[n] < .12) continue; // jauh di luar kulit, tidak akan terlihat
            const gx = (height[n + 1] - height[n - 1]) * 5.5, gy = (height[n + N] - height[n - N]) * 5.5;
            light[n] = (gx * .52 + gy * .62 + .59) / Math.sqrt(gx * gx + gy * gy + 1);
        }
    }
}

// Satu helai lendir: melebar di kedua pangkal, tipis di tengah, melendut oleh beratnya.
function strand(cr, s, p, ox, oy) {
    const l = s.lumps[p.lump], x0 = l.x + ox, y0 = l.y + oy, x2 = p.x + ox, y2 = p.y + oy;
    const d = Math.hypot(x2 - x0, y2 - y0);
    const sway = 9 * Math.sin(s.t * 1.8 + p.w * 7);
    const mx = (x0 + x2) / 2 + sway, my = (y0 + y2) / 2 + Math.max(14, 74 - d * .3);
    const thin = p.w * Math.min(1, 70 / (d + 10)) * (.5 + .5 * Math.max(0, p.life));
    // Setelah putus, kedua ujung mengerut ke pangkalnya masing-masing.
    const keep = .5 * (1 - p.snap), parts = p.snap > 0 ? [[0, keep], [1, 1 - keep]] : [[0, 1]];
    const sag = .5 + .12 * Math.sin(s.t * 1.1 + p.w * 5);
    for (const [grow, r, g, b, a] of [[1.3, .26, .22, .01, .7], [0, .80, .71, .12, .95]]) {
        cr.setSourceRGBA(r, g, b, a);
        for (const [a0, a1] of parts) {
            const L = [], R = [];
            for (let k = 0; k <= 12; k++) {
                const t = a0 + (a1 - a0) * k / 12, u = 1 - t;
                const dx = 2 * u * (mx - x0) + 2 * t * (x2 - mx), dy = 2 * u * (my - y0) + 2 * t * (y2 - my), m = Math.hypot(dx, dy) || 1;
                const w = .55 * thin + 6.5 * Math.abs(2 * t - 1) ** 5 + grow;
                const x = bez(x0, mx, x2, t), y = bez(y0, my, y2, t);
                L.push([x - dy / m * w, y + dx / m * w]); R.push([x + dy / m * w, y - dx / m * w]);
            }
            for (const q of L) cr.lineTo(...q);
            for (const q of R.reverse()) cr.lineTo(...q);
            cr.closePath(); cr.fill();
            const t = p.snap > 0 ? a1 : sag; // tetes menggantung di titik terendah atau di ujung putus
            cr.arc(bez(x0, mx, x2, t), bez(y0, my, y2, t) + 1, 1.6 + thin * .75 + grow, 0, TAU); cr.fill();
        }
        // noda gepeng tempat lendir menempel
        cr.save(); cr.translate(x2, y2); cr.scale(1.35, .8); cr.arc(0, 0, 4.6 + p.w + grow, 0, TAU); cr.restore(); cr.fill();
    }
    cr.setSourceRGBA(1, 1, .85, .7); cr.arc(x2 - 2.5, y2 - 1.8, 1.3, 0, TAU); cr.fill();
}

export function drawSlime(cr, s) {
    const dim = s.sleeping ? .68 : 1, ox = SIZE / 2 - s.x, oy = SIZE / 2 - s.y;
    cr.setLineCap(Cairo.LineCap.ROUND);
    cr.setLineJoin(Cairo.LineJoin.ROUND);
    cr.setFillRule(Cairo.FillRule.EVEN_ODD);
    for (const p of s.trail) {
        const x = p.x + ox, y = p.y + oy;
        cr.setSourceRGBA(.62, .60, .10, .30 * p.life); cr.arc(x, y, p.r, 0, TAU); cr.fill();
        cr.setSourceRGBA(1, 1, .80, .38 * p.life); cr.arc(x - p.r * .3, y - p.r * .35, p.r * .2, 0, TAU); cr.fill();
    }
    for (const p of s.strands) strand(cr, s, p, ox, oy);

    buildField(s, ox, oy);
    contour(cr, field, ISO, true);
    cr.setSourceRGBA(.22, .19, .01, .85); cr.setLineWidth(3.4); cr.strokePreserve();
    // Isi badan digambar di grup lalu dipotong sekali dengan DEST_IN di akhir;
    // jauh lebih murah daripada clip() dengan kontur serumit ini.
    const path = cr.copyPath();
    cr.newPath();
    cr.pushGroup();
    cr.setSourceRGB(.56 * dim, .47 * dim, .03); cr.paint();
    cr.setAntialias(Cairo.Antialias.FAST);
    // Bidang cahaya bertumpuk: dari sisi gelap kehijauan ke kuning, lalu kilap basah.
    for (const [iso, r, g, b] of [
        [.20, .65, .55, .04], [.36, .76, .65, .06], [.50, .86, .74, .08],
        [.64, .93, .82, .13], [.77, .96, .88, .24], [.88, .99, .93, .42],
    ]) { contour(cr, light, iso); cr.setSourceRGB(r * dim, g * dim, b * dim); cr.fill(); }

    // Isi perut yang samar: inti gelap di tiap gumpalan dan urat di antaranya.
    cr.setLineWidth(2.2);
    s.lumps.forEach((l, i) => {
        const x = l.x + ox, y = l.y + oy, o = s.lumps[(i + 3) % s.lumps.length];
        cr.setSourceRGBA(.45, .16, .03, .20 + .10 * Math.sin(s.phase + l.seed));
        cr.moveTo(x, y);
        cr.curveTo(x + 14 * Math.sin(s.t + l.seed), y + 12, o.x + ox - 10, o.y + oy + 14 * Math.cos(s.t + l.seed), o.x + ox, o.y + oy);
        cr.stroke();
        cr.setSourceRGBA(.36, .20, .02, .30);
        cr.arc(x + 3 * Math.sin(s.t + l.seed), y + 3 * Math.cos(s.t * 1.3 + l.seed), l.r * .24, 0, TAU); cr.fill();
    });
    for (const p of s.bubbles) {
        const l = s.lumps[p.lump], x = l.x + ox + Math.cos(p.a) * l.r * p.d, y = l.y + oy + Math.sin(p.a) * l.r * p.d;
        const pop = p.k > .9 ? (p.k - .9) * 10 : 0, r = p.r * (Math.min(1, p.k * 1.6) + pop * .5), a = 1 - pop;
        cr.setSourceRGBA(1, .97, .55, .32 * a); cr.arc(x, y, r, 0, TAU); cr.fill();
        cr.setSourceRGBA(.33, .27, .02, .65 * a); cr.setLineWidth(1.1); cr.arc(x, y, r, 0, TAU); cr.stroke();
        cr.setSourceRGBA(1, 1, .95, .9 * a); cr.arc(x - r * .35, y - r * .4, r * .24, 0, TAU); cr.fill();
    }
    cr.setSourceRGBA(1, 1, .93, .5 * dim); contour(cr, light, .955); cr.fill();
    cr.setSourceRGBA(1, 1, 1, .9 * dim); contour(cr, light, .985); cr.fill();
    cr.setAntialias(Cairo.Antialias.DEFAULT);
    cr.setOperator(Cairo.Operator.DEST_IN);
    cr.appendPath(path);
    cr.setSourceRGBA(0, 0, 0, .97); cr.fill();
    cr.popGroupToSource();
    cr.paint();
}
