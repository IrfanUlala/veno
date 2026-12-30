// Saat agent mengerjakan tugas, Veno menonton dan menirukan tahap pekerjaannya: makin lama makin bosan, dan sesekali berkomentar.
// Semuanya kode biasa; tidak ada yang dikirim ke model.
import {lines} from './lines.js';

// Suasana tiap tahap, jeda antar gerakan dalam detik, dan ucapannya. Yang tanpa jeda hanya berganti suasana.
const ACTS = {
    pikir: {mood: 'penasaran', say: 'pikir'}, jawab: {mood: 'usil', every: 2.6, say: 'tulis'}, baca: {mood: 'waspada', every: 4.5, say: 'baca'}, cari: {mood: 'penasaran', every: 3.4, say: 'baca'},
    tulis: {mood: 'usil', every: 2.2, say: 'tulis'}, perintah: {mood: 'garang', every: 4, say: 'perintah'}, layar: {mood: 'garang'}, ringkas: {mood: 'lapar', every: 2.8, say: 'ringkas'}, izin: {mood: 'waspada'},
};
const LIVELY = 9; // detik menirukan sebuah tahap sebelum mulai bosan
const OWED = 5;   // detik sebuah tahap yang sudah lewat masih patut ditirukan

export class Watcher {
    constructor(rand = Math.random) { Object.assign(this, {rand, lang: 'id', voice: 'kita', on: false, t: 0, next: 0, last: '', _stage: '', since: 0, wait: 0, owed: null, until: 0}); }
    get stage() { return this._stage; }
    // Alat yang selesai dalam sekejap tetap ditirukan sekali, sesudah tahapnya lewat.
    set stage(name) { if (name === this._stage) return; if (ACTS[name]?.every) { this.owed = name; this.until = this.t + OWED; } this._stage = name; this.since = this.t; this.wait = .5; }
    _pick(key) { const every = lines(this.lang, key, this.voice), all = every.filter(l => l !== this.last); if (!every.length) return null; return this.last = all[Math.floor(this.rand() * all.length)] ?? this.last; }
    start() { if (this.on) return; this.on = true; this.t = 0; this.next = 2; this._stage = ''; this.since = 0; this.owed = null; }
    // Hasil: ucapan penutup; tugas singkat tidak perlu dikomentari.
    stop(ok = true) { const long = this.on && this.t > 6; this.on = false; this._stage = ''; this.owed = null; return long ? this._pick(ok ? 'selesai' : 'gagal') : null; }
    ask() { return this._pick('izin'); }
    // Dipanggil tiap langkah waktu. Hasil: ucapan baru atau null.
    step(dt) {
        if (!this.on) return null;
        this.t += dt;
        if (this.t < this.next) return null;
        this.next = this.t + 14 + 16 * this.rand();
        const {say} = ACTS[this._stage] ?? {};
        return this._pick(say && this.rand() < .5 ? say : this.t < 10 ? 'tonton1' : this.t < 60 ? 'tonton2' : 'tonton3');
    }
    get mood() {
        const {mood} = ACTS[this._stage] ?? {}, s = this.t - this.since, k = this.t % 13;
        if (mood && (this._stage === 'izin' || s % 26 < LIVELY)) return this._stage === 'ringkas' && s % 3 > 1.8 ? 'malu' : mood; // meringkas: mengunyah, lalu memampat
        return this.t < 6 ? 'penasaran' : k < 9 ? 'bosan' : k < 11 ? 'menguap' : 'gatal';
    }

    // Gerakan tentakel yang menirukan tahapnya. slow: pengali jeda.
    act(v, b, dt, slow = 1) {
        if (this.t > this.until) this.owed = null;
        const stage = this.owed ?? this._stage, a = this.on ? ACTS[stage] : null;
        if (!a?.every || (this.wait -= dt) > 0 || v.sleeping || v.grab || v.food || v.rage > 0 || v.bond.busy || v.work > v.t || v.cast.length) return;
        this.owed = null;
        this.wait = a.every * slow * (.8 + .5 * this.rand());
        const {rand} = this, c = v.spine[2], from = v.t, side = c.x < b.x + b.width / 2 ? 1 : -1; // ke arah yang lapang
        const at = (x, y) => [Math.max(b.x + 8, Math.min(b.x + b.width - 8, c.x + x)), Math.max(b.y + 8, Math.min(b.y + b.height - 8, c.y + y))];
        const arm = (to, o) => v.cast.push({at: to, hold: .1, fat: .6, tag: 'tiru', splay: 9, root: 1, ...o});
        if (stage === 'baca') arm(() => at(side * (45 + 26 * Math.min(3, v.t - from)), 26), {hold: 2.2, splay: 7}); // satu ujung menelusuri baris
        else if (stage === 'cari') for (const i of [0, 1]) { const q = rand() * 2 * Math.PI, to = at(95 * Math.cos(q), 80 * Math.sin(q)); arm(() => to, {hold: .5, delay: i * .5, splay: 13}); } // meraba sekitarnya
        else if (stage === 'perintah') { const to = at(side * 105, 20 - 50 * rand()); arm(() => to, {hold: .9, fat: .95, splay: 18}); } // mencengkeram
        else if (stage === 'ringkas') for (const s of [-1, 1]) arm(() => at(s * Math.max(28, 105 - 50 * Math.max(0, v.t - from - .6)), 14), {hold: 1.3, fat: .8, splay: 15, bend: s}); // meraup dari dua sisi
        else for (const i of [0, 1, 2]) { const to = at(side * (48 + 17 * i), 32); arm(() => to, {delay: i * .22}); } // mengetuk bergantian
    }
}
