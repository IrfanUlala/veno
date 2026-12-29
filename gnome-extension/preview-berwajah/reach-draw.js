// Menggambar tentakel yang merambat dengan Cairo, dalam koordinat layar.
import Cairo from 'cairo';
const RIM = [.20, .28, .46], INK = [.03, .035, .055];

const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const bend = (cr, a, c, b) => cr.curveTo((a[0] + 2 * c[0]) / 3, (a[1] + 2 * c[1]) / 3, (b[0] + 2 * c[0]) / 3, (b[1] + 2 * c[1]) / 3, b[0], b[1]);
function along(cr, pts) { // kurva halus lewat titik tengah antar titik
    let a = pts[0];
    for (let i = 1; i < pts.length - 1; i++) { const b = mid(pts[i], pts[i + 1]); bend(cr, a, pts[i], b); a = b; }
    cr.lineTo(...pts.at(-1));
}

function veins(cr, segs, front, x, y, grow) {
    for (const s of segs) {
        const k = Math.min(1, (front - s.s) / 9);
        if (k <= 0) continue;
        cr.setLineWidth(s.r0 * 2 + grow);
        cr.moveTo(x + s.x0, y + s.y0);
        cr.lineTo(x + s.x0 + (s.x1 - s.x0) * k, y + s.y0 + (s.y1 - s.y0) * k);
        cr.stroke();
    }
}

export function drawReach(cr, reach) {
    cr.setLineCap(Cairo.LineCap.ROUND);
    cr.setLineJoin(Cairo.LineJoin.ROUND);
    cr.setAntialias(Cairo.Antialias.FAST);
    for (const q of reach.arms) {
        if (!q.p) continue; // baru dibuat, belum sempat bergerak
        const pts = q.p.map(p => [p.x, p.y]);
        if (pts.length < 3) continue;
        const n = pts.length, normal = pts.map((_, i) => {
            const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
            return [-dy / d, dx / d];
        });
        const thin = Math.min(1, 45 / n) ** .3; // makin panjang makin tipis: volumenya tetap
        const width = i => q.r * thin * (1.6 - .95 * i / (n - 1)) * Math.min(1, .3 + (n - 1 - i) * .25) * (1 + .1 * Math.sin(i * .8 - reach.t * 8 + q.seed)); // gumpalan mengalir ke ujung
        const shift = (i, w) => [pts[i][0] + normal[i][0] * w, pts[i][1] + normal[i][1] * w];
        // Untaian tipis yang melilit untaian utama.
        const strands = [0].map(k => pts.map((_, i) => shift(i, width(i) * 1.75 * Math.sin(i * (.5 + .13 * k) + q.seed + k * 2.1) * Math.min(1, i / 3) * Math.min(1, (n - 1 - i) / 3))));
        const L = pts.map((_, i) => shift(i, width(i))), R = pts.map((_, i) => shift(i, -width(i))).reverse();
        const tip = pts.at(-1);
        for (const [grow, ink] of [[1.8, RIM], [0, INK]]) {
            cr.setSourceRGB(...ink);
            for (const b of q.twigs) if (b.front > 0) veins(cr, b.segs, b.front, b.at.x, b.at.y, grow);
            veins(cr, q.segs, q.front, tip[0], tip[1], grow);
            strands.forEach((s, k) => { cr.setLineWidth(q.r * (.62 - .12 * k) + grow); cr.moveTo(...s[0]); along(cr, s); cr.stroke(); });
            cr.moveTo(...L[0]); along(cr, L); cr.lineTo(...R[0]); along(cr, R); cr.closePath();
            if (grow) { cr.setLineWidth(grow); cr.stroke(); } else cr.fill();
        }
        // Kilap basah yang terputus-putus di sisi atas.
        const shine = pts.map((_, i) => shift(i, width(i) * .45 * (normal[i][0] * -.5 + normal[i][1] * -.8 > 0 ? 1 : -1)));
        cr.setSourceRGBA(.93, .95, 1, .85); cr.setLineWidth(Math.max(.8, q.r * .24));
        for (let i = 1; i < n - 1; i++) if ((i + Math.floor(q.seed * 5)) % 5 < 3) { const a = mid(shine[i - 1], shine[i]); cr.moveTo(...a); bend(cr, a, shine[i], mid(shine[i], shine[i + 1])); }
        cr.stroke();
    }
}
