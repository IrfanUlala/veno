// Saat agent mengerjakan tugas, Veno menonton dan menirukan tahap pekerjaannya: makin lama makin bosan, dan sesekali berkomentar.
// Semuanya kode biasa; tidak ada yang dikirim ke model.
import {lines} from './lines.js';
import {PROPS, along} from './props.js';

// Suasana tiap tahap dan ucapannya. Benda yang diperagakan ada di props.js.
const ACTS = {
    pikir: {mood: 'penasaran'}, jawab: {mood: 'usil', say: 'tulis'}, baca: {mood: 'waspada', say: 'baca'}, cari: {mood: 'penasaran', say: 'baca'},
    tulis: {mood: 'usil', say: 'tulis'}, perintah: {mood: 'garang', say: 'perintah'}, layar: {mood: 'garang'}, ringkas: {mood: 'lapar', say: 'ringkas'}, izin: {mood: 'waspada'},
};
const STAY = 2.4;  // detik paling sebentar sebuah benda diperagakan
const LAST = 3.4;  // detik ceklis atau silang bertahan sesudah tugasnya berakhir
const LIVELY = 9; // detik menirukan sebuah tahap sebelum mulai bosan
const SHOW = 4.5, FREE = 13; // detik memeragakan, lalu detik bermain, bila bergantian
const OWED = 5;   // detik sebuah tahap yang sudah lewat masih patut ditirukan

export class Watcher {
    constructor(rand = Math.random) { Object.assign(this, {rand, lang: 'id', voice: 'kita', on: false, t: 0, next: 0, last: '', _stage: '', since: 0, wait: 0, owed: null, until: 0, clock: 0, prop: null, result: null, left: 0, roams: false, far: false, playing: false, turn: 0}); }
    get stage() { return this._stage; }
    // Alat yang selesai dalam sekejap tetap ditirukan sekali, sesudah tahapnya lewat.
    set stage(name) { if (name === this._stage) return; if (PROPS[name] && name !== 'pikir') { this.owed = name; this.until = this.t + OWED; } this._stage = name; this.since = this.t; }
    _pick(key) { const every = lines(this.lang, key, this.voice), all = every.filter(l => l !== this.last); if (!every.length) return null; return this.last = all[Math.floor(this.rand() * all.length)] ?? this.last; }
    start() { if (this.on) return; this.on = true; this.result = null; this.t = 0; this.next = 2; this._stage = ''; this.since = 0; this.owed = null; this.playing = this.roams; this.turn = 1.5; }
    // Hasil: ucapan penutup; tugas singkat tidak perlu dikomentari.
    stop(ok = true) { const long = this.on && this.t > 6; if (this.on) { this.result = ok ? 'selesai' : 'gagal'; this.left = LAST; } this.on = false; this._stage = ''; this.owed = null; return long ? this._pick(ok ? 'selesai' : 'gagal') : null; }
    ask() { return this._pick('izin'); }
    // Dipanggil tiap langkah waktu. Hasil: ucapan baru atau null.
    step(dt) {
        if (!this.on) return null;
        this.t += dt;
        if (this._stage === 'pikir') { this.next = Math.max(this.next, this.t + 3); return null; } // berpikir tanpa ucapan: balonnya sudah bercerita
        if (this.t < this.next) return null;
        this.next = this.t + 14 + 16 * this.rand();
        const {say} = ACTS[this._stage] ?? {};
        return this._pick(say && this.rand() < .5 ? say : this.t < 10 ? 'tonton1' : this.t < 60 ? 'tonton2' : 'tonton3');
    }
    get mood() {
        const {mood} = ACTS[this._stage] ?? {}, s = this.t - this.since, k = this.t % 13;
        if (mood && (this._stage === 'izin' || this._stage === 'pikir' || s % 26 < LIVELY)) return this._stage === 'ringkas' && s % 3 > 1.8 ? 'malu' : mood; // meringkas: mengunyah, lalu memampat
        return this.t < 6 ? 'penasaran' : k < 9 ? 'bosan' : k < 11 ? 'menguap' : 'gatal';
    }

    // roams: memeragakan dan bermain bergantian, jadi tubuhnya tidak diam sepanjang tugas. far: belum sampai di tempatnya.
    _swap(dt) {
        if (!this.roams || !this.on) { this.playing = false; return; }
        this.turn -= dt;
        if (this.playing && this.far && this.t < 9) return; // mendatangi jendelanya dulu
        const soon = this.playing && this.owed && this.turn < FREE - 6; // tahap baru: diperagakan setelah permainannya cukup
        if (this.turn > 0 && !soon) return;
        this.playing = !this.playing; this.turn = this.playing ? FREE + 5 * this.rand() : SHOW;
    }

    // Tentakelnya membentuk benda yang menggambarkan tahapnya, dan menahannya selama tahap itu berjalan. Dipanggil terus sampai `showing` habis.
    act(v, b, dt) {
        this.clock += dt; this.wait -= dt; this._swap(dt);
        if (this.t > this.until && this.prop?.name !== this.owed) this.owed = null;
        if (!this.on && this.result && (this.left -= dt) <= 0) this.result = null;
        if (this.prop && this.prop.seen < this.clock - .3) this.prop = null; // tentakelnya sudah masuk lagi
        const age = this.prop ? this.clock - this.prop.from : 0;
        if (this.owed && this.prop?.name === this.owed && age > STAY) this.owed = null;
        const want = this.playing ? null : this.on ? this.owed ?? (PROPS[this._stage] ? this._stage : null) : this.result;
        if (this.prop && this.prop.name !== want && (age > STAY || !this.on || this.playing)) this.prop.over = true;
        if (!want) return;
        v.pause = Math.max(v.pause, .3); v.walk = Math.max(v.walk, 1); v.next = Math.max(v.next, .5); if (v.act) v.act.over = true; // berhenti di tempat selama memeragakan
        const p = this.prop;
        if (p) { v.nod = [8 * (p.shape?.sweep ?? .6 * Math.sin(this.clock * .9)), p.up * 5, v.t + .2, [0, p.up]]; return; } // kepalanya mengikuti bendanya
        if (this.wait > 0 || v.sleeping || v.grab || v.food || v.rage > 0 || v.bond.busy || v.work > v.t || v.cast.length) return;
        this.wait = .5;
        const c = v.spine[2], above = c.y - b.y, up = above > 118 || above > b.y + b.height - c.y ? -1 : 1, q = this.prop = {name: want, from: this.clock, seen: this.clock, up, over: false, at: null, shape: null, big: 1};
        const first = PROPS[want](0, -up, this), room = up < 0 ? above : b.y + b.height - c.y;
        q.big = Math.max(.45, Math.min(1, (room - 12) / ((first.gap ?? 54) + 2 * first.h), (b.width - 16) / (2 * first.w)));
        const until = () => { q.seen = this.clock; return q.over || !!v.grab || !!v.food || v.sleeping || v.rage > 0; };
        first.arms.forEach((a, i) => v.cast.push({at: () => { q.seen = this.clock; return this._path(q, v, b, i)(1); }, hold: Infinity, fat: a.fat ?? .52, splay: a.taper ? 0 : 5, root: 2, tag: 'benda', until,
            more: {fast: 1.05, even: !a.taper, path: () => this._path(q, v, b, i), extra: i ? null : () => this._extra(q, v, b)}}));
    }
    // Bentuk benda saat ini dalam koordinat layar; dihitung sekali per langkah.
    _shape(q, v, b) {
        if (q.at === v.t && q.shape) return q.shape;
        const c = v.spine[2], z = q.big, s = PROPS[q.name](this.clock - q.from, -q.up, this), w = s.w * z, x = Math.max(b.x + w + 6, Math.min(b.x + b.width - w - 6, c.x)), y = c.y + q.up * ((s.gap ?? 54) + s.h) * z + 1.5 * Math.sin(this.clock * 1.6);
        q.at = v.t; q.paths = []; s.put = p => [x + p[0] * z, y + p[1] * z];
        return q.shape = s;
    }
    _path(q, v, b, i) {
        const s = this._shape(q, v, b), a = s.arms[i], c = v.spine[2], t = this.clock;
        if (q.paths[i]) return q.paths[i];
        const [rx, ry] = a.root ?? [0, 0], from = [c.x + rx * q.big, c.y + ry * q.big], at = along([from, ...a.p.map(s.put)]), k = (a.taper ? .4 : 1.1) * q.big;
        return q.paths[i] = u => { const [x, y] = at(u), d = u * at.long, m = k * Math.min(1, d / 50); return [x + m * Math.sin(d * .11 - t * 2.1 + i), y + m * Math.sin(d * .09 + t * 1.7 + i * 2)]; }; // menggeliat pelan
    }
    _extra(q, v, b) { const s = this._shape(q, v, b), z = q.big, on = Math.max(0, Math.min(1, (this.clock - q.from - .45) / .35)); return {on, z, fill: s.fill.map(p => p.map(s.put)), ink: s.ink.map(l => ({...l, p: l.p.map(s.put)}))}; }
    // Masih ada yang diperagakan sesudah tugasnya berakhir.
    get showing() { return this.on || !!this.result || !!this.prop; }
}
