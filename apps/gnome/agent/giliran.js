// Giliran memakai layar. Penunjuk, papan ketik, dan jendela di depan hanya satu, jadi percakapan yang membutuhkannya bergantian, urut menurut kedatangannya.
// Giliran baru berpindah bila ada yang menunggu. Selama tidak ada, pemakai terakhir bisa meneruskannya tanpa melihat ulang jendelanya.
export const AWAY = 2;          // langkah lain berturut-turut: bagian layarnya dianggap selesai
export const LONG = 10000;      // satu langkah lain yang berjalan selama ini (ms), misalnya tes yang lama
export const KEEP = 1800000;    // paling lama layar ditahan selama satu unggahan (ms)
export const PATIENCE = 60000;  // pertanyaan izin yang belum dijawab selama ini (ms)

export class Line {
    constructor(nap, now = Date.now) { Object.assign(this, {nap, now, holder: null, waiting: [], turn: 0, kept: new Map()}); }

    // Boleh berpindah. Model yang sedang berpikir di antara dua langkah layar tetap memegangnya, selambat apa pun modelnya.
    get free() {
        const h = this.holder, past = (from, ms) => from > 0 && this.now() - from > ms;
        if (!h) return true;
        return h.using ? past(h.asked, PATIENCE) : this.kept.has(h.id) && !past(this.kept.get(h.id), KEEP) ? false : h.off >= AWAY || past(h.since, LONG);
    }
    // Percakapan yang benar-benar sedang memakai layar, atau null.
    get user() { return this.free ? null : this.holder.id; }

    _give(id, name, more) {
        if (this.holder?.id !== id) this.turn++;
        this.holder = {id, name, using: 0, off: 0, since: 0, asked: 0, ...more};
    }
    // Menunggu giliran, lalu memegangnya. tell(nama pemakainya, banyaknya yang lebih dulu mengantre): setiap kali keadaannya berubah. check: melempar bila dibatalkan.
    async take(id, name, {tell = () => {}, check = () => {}} = {}) {
        const me = {id};
        this.waiting.push(me);
        try {
            for (let told = ''; ; await this.nap(400)) {
                check();
                const ahead = this.waiting.indexOf(me);
                if (this.holder?.id === id) { Object.assign(this.holder, {name, off: 0, since: 0, using: this.holder.using + 1}); return; }
                if (!ahead && this.free) { this._give(id, name, {using: 1}); return; }
                const now = JSON.stringify([this.holder?.name, ahead]);
                if (now !== told) tell(this.holder?.name ?? '', ahead);
                told = now;
            }
        } finally { this.waiting.splice(this.waiting.indexOf(me), 1); }
    }
    // Langkah layarnya selesai; gilirannya masih dipegang.
    rest(id) { if (this.holder?.id === id && this.holder.using) this.holder.using--; }
    // Mengerjakan langkah lain. Hasilnya dipanggil setelah langkah itu selesai.
    aside(id) {
        const h = this.holder;
        if (h?.id !== id) return () => {};
        h.off++; h.since = this.now();
        return () => { h.since = 0; };
    }
    // Selama menunggu jawaban pengguna. Hasil: [jawabannya, gilirannya masih dipegang].
    async asking(id, ask) {
        const h = this.holder?.id === id ? this.holder : null;
        if (h) h.asked = this.now();
        try { return [await ask(), !!h && this.holder === h]; } finally { if (h) h.asked = 0; }
    }
    // Sekali pakai tanpa mengantre, misalnya memunculkan satu tab. Hasil: boleh atau tidak.
    once(id) {
        if (this.user === id) return true;
        if (!this.free || this.waiting.length) return false;
        this._give(id, '', {off: AWAY});
        return true;
    }
    // Selama satu unggahan berjalan layarnya tidak berpindah di sela langkah, supaya percakapan lain tidak mengganti kanal di tengahnya. Pertanyaan izin yang lama dibiarkan tetap melepasnya.
    keep(id, on = true) { if (on) this.kept.set(id, this.now()); else this.kept.delete(id); }
    leave(id) { this.kept.delete(id); if (this.holder?.id === id) this.holder = null; }
}
