import Cairo from 'cairo';
const TAU = Math.PI * 2;
export const SIZE = 440;

function vein(cr, x0, y0, x1, y1, x2, y2, w0, w1) {
    // Kurva kuadratik yang menipis, sebagai satu poligon.
    const L = [], R = [], N = 14;
    for (let i = 0; i <= N; i++) {
        const t = i / N, u = 1 - t;
        const x = u * u * x0 + 2 * u * t * x1 + t * t * x2, y = u * u * y0 + 2 * u * t * y1 + t * t * y2;
        const dx = 2 * u * (x1 - x0) + 2 * t * (x2 - x1), dy = 2 * u * (y1 - y0) + 2 * t * (y2 - y1);
        const m = Math.hypot(dx, dy) || 1, w = w1 + (w0 - w1) * u * u;
        L.push([x - dy / m * w, y + dx / m * w]); R.push([x + dy / m * w, y - dx / m * w]);
    }
    cr.moveTo(...L[0]);
    for (const p of [...L.slice(1), ...R.reverse()]) cr.lineTo(...p);
    cr.closePath();
}

export function drawSlime(cr, s) {
    const dim = s.sleeping ? .62 : 1, ox = SIZE / 2 - s.x, oy = SIZE / 2 - s.y;
    const pulse = Math.sin(s.phase);
    cr.setLineCap(Cairo.LineCap.ROUND);
    for (const p of s.trail) {
        cr.setSourceRGBA(.93, .78, .25, .20 * p.life);
        cr.arc(p.x + ox, p.y + oy, p.r, 0, TAU); cr.fill();
    }
    const c = SIZE / 2;
    // Dua lapis: tepi gelap kekuningan lalu isi terang.
    for (const [grow, r, g, b, a] of [[1.6, .50, .30, .02, .75], [0, .97 * dim, .77 * dim, .12, 1]]) {
        cr.setSourceRGBA(r, g, b, a);
        s.feet.forEach((f, i) => {
            const x = f.x + ox, y = f.y + oy, dx = x - c, dy = y - c, d = Math.hypot(dx, dy) || 1;
            const mx = c + dx * .55 - dy / d * f.bend, my = c + dy * .55 + dx / d * f.bend;
            const p = 1 + .22 * Math.sin(s.phase - i * .8);
            vein(cr, c, c, mx, my, x, y, 15 * p + grow, 2.6 * p + grow); cr.fill();
            const base = Math.atan2(y - my, x - mx);
            cr.setLineWidth(2.6 + grow * 2);
            for (const w of f.twigs) {
                const l = w.l * (1 + .15 * pulse), e = base + w.a * 1.5;
                const qx = x + Math.cos(base + w.a) * l * .6, qy = y + Math.sin(base + w.a) * l * .6;
                cr.moveTo(x, y); cr.curveTo(x, y, qx, qy, x + Math.cos(e) * l, y + Math.sin(e) * l); cr.stroke();
                cr.arc(x + Math.cos(e) * l, y + Math.sin(e) * l, 2.3 + grow, 0, TAU); cr.fill();
            }
            // anak urat di tengah
            const side = i % 2 ? 1 : -1, bx = (c + 2 * mx + x) / 4, by = (c + 2 * my + y) / 4;
            const ba = Math.atan2(dy, dx) + side * .85;
            vein(cr, bx, by, bx + Math.cos(ba) * 16, by + Math.sin(ba) * 16,
                bx + Math.cos(ba - side * .5) * 34, by + Math.sin(ba - side * .5) * 34, 4 + grow, 1.3 + grow); cr.fill();
        });
        const R = 35 * (1 + .05 * pulse) + grow;
        for (let i = 0; i <= 60; i++) {
            const q = TAU * i / 60;
            const rr = R * (1 + .09 * Math.sin(3 * q + s.t * .5) + .07 * Math.sin(5 * q - s.t * .7) + .04 * Math.sin(8 * q + s.phase));
            if (i) cr.lineTo(c + Math.cos(q) * rr, c + Math.sin(q) * rr); else cr.moveTo(c + Math.cos(q) * rr, c + Math.sin(q) * rr);
        }
        cr.closePath(); cr.fill();
    }
    // Volume dan kilap basah
    const g = new Cairo.RadialGradient(c - 10, c - 13, 2, c, c, 38);
    g.addColorStopRGBA(0, 1, .95, .55, .85 * dim); g.addColorStopRGBA(.55, 1, .80, .16, .25); g.addColorStopRGBA(1, .72, .42, .02, .5);
    cr.setSource(g); cr.arc(c, c, 34, 0, TAU); cr.fill();
    cr.setLineWidth(1.8);
    s.feet.forEach((f, i) => {
        const a = Math.atan2(f.y - s.y, f.x - s.x);
        cr.setSourceRGBA(.62, .36, .02, .38 + .2 * Math.sin(s.phase - i));
        cr.moveTo(c + Math.cos(a + 1) * 7, c + Math.sin(a + 1) * 7);
        cr.curveTo(c + Math.cos(a + .5) * 16, c + Math.sin(a + .5) * 16, c + Math.cos(a) * 24, c + Math.sin(a) * 24, c + Math.cos(a) * 42, c + Math.sin(a) * 42);
        cr.stroke();
    });
    cr.setSourceRGBA(1, 1, .92, .75 * dim);
    cr.save(); cr.translate(c - 13, c - 17); cr.rotate(-.6); cr.scale(1, .45); cr.arc(0, 0, 8, 0, TAU); cr.restore(); cr.fill();
    cr.arc(c + 1, c - 23, 2, 0, TAU); cr.fill();
}
