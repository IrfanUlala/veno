// Titik pada keliling sebuah kotak, s piksel searah jarum jam dari sudut kiri atas.
export function pointOnRect(r, s) {
    const per = 2 * (r.width + r.height);
    s = ((s % per) + per) % per;
    if (s < r.width) return [r.x + s, r.y];
    s -= r.width;
    if (s < r.height) return [r.x + r.width, r.y + s];
    s -= r.height;
    if (s < r.width) return [r.x + r.width - s, r.y + r.height];
    return [r.x, r.y + r.height - (s - r.width)];
}
