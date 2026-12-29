// Saat agent mengerjakan tugas, Veno hanya menonton: makin lama makin bosan, dan sesekali berkomentar.
import {lines} from './lines.js';

export class Watcher {
    constructor(rand = Math.random) { Object.assign(this, {rand, lang: 'id', voice: 'kita', on: false, t: 0, next: 0, last: ''}); }
    _pick(key) { const every = lines(this.lang, key, this.voice), all = every.filter(l => l !== this.last); if (!every.length) return null; return this.last = all[Math.floor(this.rand() * all.length)] ?? this.last; }
    start() { if (this.on) return; this.on = true; this.t = 0; this.next = 2; }
    // Hasil: ucapan penutup; tugas singkat tidak perlu dikomentari.
    stop(ok = true) { const long = this.on && this.t > 6; this.on = false; return long ? this._pick(ok ? 'selesai' : 'gagal') : null; }
    ask() { return this._pick('izin'); }
    // Dipanggil tiap langkah waktu. Hasil: ucapan baru atau null.
    step(dt) {
        if (!this.on) return null;
        this.t += dt;
        if (this.t < this.next) return null;
        this.next = this.t + 14 + 16 * this.rand();
        return this._pick(this.t < 10 ? 'tonton1' : this.t < 60 ? 'tonton2' : 'tonton3');
    }
    get mood() { const k = this.t % 13; return this.t < 6 ? 'penasaran' : k < 9 ? 'bosan' : k < 11 ? 'menguap' : 'gatal'; }
}
