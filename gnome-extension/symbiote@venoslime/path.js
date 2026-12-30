// Jalur kursor seperti tangan manusia: melengkung, berangkat cepat lalu mengerem, sedikit bergetar, kadang kelewatan lalu dikoreksi.
// Lamanya mengikuti hukum Fitts: sasaran jauh dan kecil butuh waktu lebih lama.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = x => x * x * x * (x * (x * 6 - 15) + 10);

// Hasil: {ms, at(ms) → [x, y]}. Di akhir jalur letaknya selalu tepat di sasaran.
export function route(from, to, {size = 30, rand = Math.random} = {}) {
    const dx = to[0] - from[0], dy = to[1] - from[1], d = Math.hypot(dx, dy);
    if (d < 3) return {ms: 0, at: () => [...to]};
    const ux = dx / d, uy = dy / d, wide = clamp(size, 8, 200);
    const main = clamp((150 + 135 * Math.log2(d / wide + 1)) * (.9 + .25 * rand()), 180, 1100);
    // Ayunan jauh sering kelewatan beberapa piksel; mata melihatnya, lalu tangan membetulkan.
    const over = d > 240 && rand() < .65 ? clamp(d * (.012 + .02 * rand()), 4, 16) : 0, slip = over * (rand() - .5);
    const mid = [to[0] + ux * over - uy * slip, to[1] + uy * over + ux * slip], fix = over ? 110 + 80 * rand() : 0;
    const bow = (rand() < .5 ? -1 : 1) * Math.min(d * (.05 + .11 * rand()), 90), lean = .25 + .2 * rand();
    const c1 = [from[0] + dx * lean - uy * bow, from[1] + dy * lean + ux * bow], c2 = [from[0] + dx * .72 - uy * bow * .6, from[1] + dy * .72 + ux * bow * .6];
    const shake = Math.min(1.1, d / 160), w1 = 6 + 3 * rand(), w2 = 9 + 4 * rand(), ms = main + fix;
    const spot = t => {
        if (t >= ms) return [...to];
        if (t >= main) { const k = smooth((t - main) / fix); return [0, 1].map(i => mid[i] + (to[i] - mid[i]) * k); }
        const u = Math.max(0, t) / main, k = smooth(u ** .82), s = 1 - k, near = Math.sin(Math.PI * u) * shake;
        const p = [0, 1].map(i => s * s * s * from[i] + 3 * s * s * k * c1[i] + 3 * s * k * k * c2[i] + k * k * k * mid[i]);
        return [p[0] + Math.sin(u * w1 * 3) * near, p[1] + Math.cos(u * w2 * 3) * near];
    };
    return {ms, at: t => spot(t).map((v, i) => Math.max(Math.min(from[i], to[i], 2), v))}; // tidak menyentuh pojok panas di tepi layar
}

// Letak gelembung ucapan. prop: sisi benda yang sedang diperagakan tubuhnya (-1 di atas, 1 di bawah, 0 tidak ada); gelembungnya selalu di sisi lain.
export function signAt([x, y], w, h, b, prop = 0) {
    const fit = (v, from, size, own) => Math.max(from + 6, Math.min(from + size - own - 6, v)), up = y - 62 - h, down = y + 75;
    const above = up >= b.y + 6, below = down + h + 10 <= b.y + b.height, spot = v => [Math.round(fit(x - w / 2, b.x, b.width, w)), Math.round(v)];
    if (prop <= 0 && below) return spot(down);
    if (prop >= 0 && above) return spot(up);
    if (!prop) return spot(fit(down, b.y, b.height, h));
    return [Math.round(x + 75 + w <= b.x + b.width - 6 ? x + 75 : Math.max(b.x + 6, x - 75 - w)), Math.round(fit(y - h / 2, b.y, b.height, h))]; // tidak muat di sisi lain: di samping badannya
}
