// Baris yang menampilkan teks apa adanya. Judulnya diisi setelah markup dimatikan; bila bersamaan, GTK mengurai & dan < lebih dulu.
export function textRow(cls, {title = '', subtitle = '', ...rest}) {
    const row = new cls({use_markup: false, ...rest});
    row.title = title; row.subtitle = subtitle;
    return row;
}
