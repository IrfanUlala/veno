// Membaca suara menjadi gerak mulut. Masukannya PCM 16 bit satu saluran; hasilnya jejak 50 titik per detik yang seluruhnya 0 sampai 1.
// Tidak bergantung pada GTK, Shell, maupun mesin suaranya, jadi suara apa pun bisa dipakai.
export const RATE = 50;
const N = 512;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const cos = Float64Array.from({length: N / 2}, (_, i) => Math.cos(2 * Math.PI * i / N)), sin = Float64Array.from({length: N / 2}, (_, i) => Math.sin(2 * Math.PI * i / N));
const hann = Float64Array.from({length: N}, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / (N - 1)));

function fft(re, im) {
    for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; } }
    for (let l = 2; l <= N; l <<= 1) for (let i = 0, h = l >> 1, s = N / l; i < N; i += l) for (let k = 0; k < h; k++) {
        const c = cos[k * s], d = -sin[k * s], a = i + k, b = a + h, x = re[b] * c - im[b] * d, y = re[b] * d + im[b] * c;
        re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
    }
}
// Nilai di urutan ke-q dari titik-titik yang bersuara; dipakai menyesuaikan diri dengan tiap suara.
const rank = (list, q) => list.length ? list.sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(q * list.length))] : 0;
// Dihaluskan ke dua arah, jadi tidak terlambat.
const soft = (v, k) => { const o = Float32Array.from(v); for (let i = 1; i < o.length; i++) o[i] = o[i - 1] + (o[i] - o[i - 1]) * k; for (let i = o.length - 2; i >= 0; i--) o[i] = o[i + 1] + (o[i] - o[i + 1]) * k; return o; };

// open: rahang membuka, wide: bibir tertarik (i, e), round: bibir mengerucut (u, o), loud: kerasnya. beats: tekanan kata, phrases: penggal kalimat.
export function listen(pcm, rate) {
    const step = Math.max(1, Math.round(rate / 22050)), hz = rate / step, n = Math.ceil(pcm.length / rate * RATE), bin = f => Math.round(f * N / hz);
    const bands = [[180, 480], [560, 1150], [1600, 2900], [3800, 8000]].map(([a, b]) => [bin(a), Math.min(N / 2 - 1, bin(b))]);
    const db = new Float32Array(n), F = bands.map(() => new Float32Array(n)), re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < n; i++) {
        const mid = Math.round(i / RATE * rate), from = mid - N / 2 * step; let sum = 0;
        for (let k = 0; k < N; k++) { let s = 0; for (let q = 0; q < step; q++) s += pcm[from + k * step + q] ?? 0; s /= step * 32768; sum += s * s; re[k] = s * hann[k]; im[k] = 0; }
        db[i] = 10 * Math.log10(sum / N + 1e-9);
        fft(re, im);
        bands.forEach(([a, b], j) => { let e = 0; for (let k = a; k <= b; k++) e += re[k] * re[k] + im[k] * im[k]; F[j][i] = Math.sqrt(e); });
    }
    const top = rank([...db], .95), floor = Math.max(top - 32, -58), loud = db.map(v => clamp((v - floor) / Math.max(6, top - floor)));
    const voiced = [...loud.keys()].filter(i => loud[i] > .45), fit = (v, lo, hi) => { const a = rank(voiced.map(i => v[i]), lo), b = rank(voiced.map(i => v[i]), hi); return v.map(x => b - a < .02 ? .6 : clamp((x - a) / (b - a))); };
    const [low, mid, high, hiss] = F, part = f => Float32Array.from({length: n}, (_, i) => f(i));
    const s = part(i => clamp((hiss[i] / (low[i] + mid[i] + high[i] + hiss[i] + 1e-6) - .3) / .3)); // desis: s, c, sy. Giginya merapat
    const jaw = fit(part(i => mid[i] / (low[i] + mid[i] + 1e-6)), .08, .9), thin = fit(part(i => high[i] / (mid[i] + high[i] + 1e-6)), .1, .92);
    let open = part(i => loud[i] ** 1.7 * (.42 + .58 * jaw[i]) * (1 - .8 * s[i]));
    const near = soft(open, .16); // sekitarnya: membuat konsonan di antara dua vokal benar-benar menutup
    open = soft(part(i => Math.max(0, open[i] * 1.5 - near[i] * .5)), .62);
    const most = Math.max(.05, rank([...open].filter(v => v > .1), .93)); open = open.map(v => clamp(v / most));
    const wide = soft(part(i => loud[i] * Math.max(s[i] * .8, thin[i])), .4), round = soft(part(i => loud[i] * clamp(1 - thin[i] * 1.6) * (1 - .55 * jaw[i]) * (1 - s[i])), .4);
    return {seconds: pcm.length / rate, open, wide, round, loud, ...stress(loud, open)};
}

// Penggal kalimat dipisah oleh jeda; di dalamnya, suku kata yang paling menonjol mendapat tekanan.
function stress(loud, open) {
    const n = loud.length, phrases = [], beats = [], power = soft(loud.map((v, i) => v * (.5 + .5 * open[i])), .3);
    for (let i = 0, from = -1, quiet = 0; i <= n; i++) {
        if (i < n && loud[i] > .3) { if (from < 0) from = i; quiet = 0; continue; }
        if (from >= 0 && (++quiet > .2 * RATE || i === n)) { if (i - quiet - from > .1 * RATE) phrases.push({from: from / RATE, to: (i - quiet) / RATE}); from = -1; quiet = 0; }
    }
    const peaks = []; for (let i = 1; i < n - 1; i++) if (power[i] > .25 && power[i] >= power[i - 1] && power[i] > power[i + 1]) peaks.push(i);
    for (const i of peaks.sort((a, b) => power[b] - power[a])) if (beats.every(b => Math.abs(b.at - i / RATE) > .42)) beats.push({at: i / RATE, force: clamp((power[i] - .2) / .6, .25, 1)});
    return {phrases, beats: beats.sort((a, b) => a.at - b.at)};
}

// Nilai sebuah jejak pada detik t.
export function read(v, t) { const q = t * RATE, i = Math.floor(q); return q < 0 || i >= v.length - 1 ? 0 : v[i] + (v[i + 1] - v[i]) * (q - i); }

// Untuk dikirim ke tubuhnya: bilangan bulat 0 sampai 99. fine memeriksa kiriman dari luar.
const PARTS = ['open', 'wide', 'round'], LONGEST = 120 * RATE;
export const pack = t => ({seconds: t.seconds, beats: t.beats, phrases: t.phrases, ...Object.fromEntries(PARTS.map(k => [k, Array.from(t[k], v => Math.round(v * 99))]))});
export const unpack = t => ({...t, ...Object.fromEntries(PARTS.map(k => [k, Float32Array.from(t[k], v => v / 99)]))});
export const fine = t => {
    const num = v => Number.isFinite(v) && v >= 0 && v <= LONGEST / RATE, list = (a, keys) => Array.isArray(a) && a.length < 1000 && a.every(o => keys.every(k => num(o?.[k])));
    return !!t && num(t.seconds) && list(t.beats, ['at', 'force']) && list(t.phrases, ['from', 'to']) && PARTS.every(k => Array.isArray(t[k]) && t[k].length <= LONGEST && t[k].every(v => Number.isInteger(v) && v >= 0 && v <= 99));
};
