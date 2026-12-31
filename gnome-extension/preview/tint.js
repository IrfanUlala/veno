// Warna kilap. Tiap baris menyebar satu saluran asal (merah, hijau, biru) ke saluran tujuan. Biru adalah warna aslinya.
export const TINT = {
    merah: [[0, 0, 1], [0, 1, 0], [1, 0, 0]],
    hijau: [[1, 0, 0], [0, 0, 1], [0, 1, 0]],
    ungu: [[0, .1, 0], [.15, .9, 0], [.75, 0, 1]],
    emas: [[0, 0, 1], [0, .35, 0], [1, .6, 0]],
    putih: [[0, 0, 0], [0, 0, 0], [2.1, 2.1, 2.15]],
    toska: [[.3, 0, 0], [0, .4, 0], [.15, .75, .95]],
    jingga: [[.1, 0, .4], [0, .2, 0], [1, .5, 0]],
    mawar: [[0, 0, 0], [.2, .15, .1], [1, .42, .75]],
    limau: [[.1, 0, .3], [0, .2, 0], [.75, .93, .05]],
    nila: [[.3, 0, 0], [0, .4, .1], [.3, .1, 1]],
    perak: [[.4, .4, .42], [.4, .4, .42], [.4, .4, .42]],
};
// Terang dasar (0..1) untuk warna yang tubuhnya ikut terang; lipatannya tetap gelap supaya bentuknya terbaca di atas jendela putih.
export const LIFT = {putih: [.33, .335, .36]};

// Mewarnai piksel RGBA premultiplied di tempat. Pengali tiap baris tidak lebih dari satu untuk saluran tujuan, tetapi jumlahnya bisa; jadi dibatasi alfa.
// keep: seberapa tiap piksel mempertahankan warnanya sendiri (0 sampai 255), misalnya gigi.
export function tint(px, name, keep = null) {
    const m = TINT[name];
    if (!m) return px;
    const [[a, b, c], [d, e, f], [g, h, i]] = m, [u, v, w] = LIFT[name] ?? [0, 0, 0];
    for (let n = 0, end = px.length; n < end; n += 4) {
        const al = px[n + 3];
        if (!al) continue;
        const own = keep ? keep[n >> 2] : 0;
        if (own === 255) continue; // gigi dan mata tetap warnanya sendiri
        const r = px[n], s = px[n + 1], t = px[n + 2], k = own / 255, o = 1 - k;
        px[n] = Math.min(al, al * u + r * a + s * d + t * g) * o + r * k; px[n + 1] = Math.min(al, al * v + r * b + s * e + t * h) * o + s * k; px[n + 2] = Math.min(al, al * w + r * c + s * f + t * i) * o + t * k;
    }
    return px;
}
