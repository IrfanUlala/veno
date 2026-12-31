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
const MORPH = .62; // detik sebuah benda meleleh menjadi benda berikutnya
const MELT = .5;   // detik isinya meleleh kembali ke badan
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), soft = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k;
const evenly = (p, n) => { const at = along(p.length > 1 ? p : [p[0], p[0]]); return Array.from({length: n}, (_, i) => at(i / (n - 1))); };

export class Watcher {
    constructor(rand = Math.random) { Object.assign(this, {rand, lang: 'id', voice: 'kita', on: false, t: 0, next: 0, last: '', _stage: '', since: 0, wait: 0, owed: null, until: 0, clock: 0, prop: null, result: null, left: 0, hearing: false, level: 0, card: false, still: false, roams: false, far: false, playing: false, turn: 0}); }
    get stage() { return this._stage; }
    // Alat yang selesai dalam sekejap tetap ditirukan sekali, sesudah tahapnya lewat.
    set stage(name) { if (name === this._stage) return; if (PROPS[name] && name !== 'pikir') { this.owed = name; this.until = this.t + OWED; } this._stage = name; this.since = this.t; }
    _pick(key) { const every = lines(this.lang, key, this.voice), all = every.filter(l => l !== this.last); if (!every.length) return null; return this.last = all[Math.floor(this.rand() * all.length)] ?? this.last; }
    start() { if (this.on) return; this.on = true; this.result = null; this.t = 0; this.next = 2; this._stage = ''; this.since = 0; this.owed = null; this.playing = this.roams; this.turn = 1.5; }
    // Hasil: ucapan penutup; tugas singkat tidak perlu dikomentari.
    stop(ok = true) { const long = this.on && this.t > 6; if (this.on) { this.result = ok === 'sebagian' ? ok : ok ? 'selesai' : 'gagal'; this.left = LAST; } this.on = false; this._stage = ''; this.owed = null; return long && ok !== 'sebagian' ? this._pick(ok ? 'selesai' : 'gagal') : null; }
    // still: tubuhnya sedang dipakai berbicara, jadi tidak ada yang diperagakan.
    // Mendengarkan orangnya: bentuk telinganya bertahan sampai dimatikan. level: kerasnya suara, 0 sampai 1.
    listen(on, level = 0) { this.hearing = on; this.level = clamp(level, 0, 1); }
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
        if (this.card) { this.playing = true; this.turn = Math.max(this.turn, 1.5); return; } // kartu izinnya menunggu: ditunjuk, bukan diperagakan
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
        const p = this.prop, want = this.still ? null : this.hearing ? 'dengar' : this.playing ? null : this.on ? this.owed ?? (PROPS[this._stage] ? this._stage : null) : this.result;
        if (p && p.name !== want && !p.over && (age > STAY || !this.on || this.playing || this.hearing || this.still)) {
            if (want && p.ready && (!p.old || this.clock - p.from > MORPH)) this._turn(p, want, v, b); // langsung meleleh menjadi benda berikutnya
            else if (!want) { p.over = true; p.end = this.clock; }
        }
        if (p) v.load = [clamp(p.heavy, 0, 1), v.t + .2]; // akarnya melebar menahan bebannya
        if (!want) return;
        v.pause = Math.max(v.pause, .3); v.walk = Math.max(v.walk, 1); v.next = Math.max(v.next, .5); if (v.act) v.act.over = true; // berhenti di tempat selama memeragakan
        if (p) { v.nod = [8 * (p.shape?.sweep ?? .6 * Math.sin(this.clock * .9)), p.up * (5 + 3 * p.heavy), v.t + .2, [0, p.up]]; return; } // kepalanya mengikuti bendanya
        if (this.wait > 0 || v.sleeping || v.grab || v.food || v.rage > 0 || v.bond.busy || v.work > v.t || v.cast.length) return;
        this.wait = .5;
        const c = v.spine[2], above = c.y - b.y, up = above > 118 || above > b.y + b.height - c.y ? -1 : 1, q = this.prop = {name: want, from: this.clock, born: this.clock, seen: this.clock, up, over: false, end: 0, at: null, shape: null, big: 1, heavy: 0, old: null, ready: false, sway: [0, 0, 0, 0], last: null};
        this._size(q, v, b).arms.forEach((_a, i) => this._arm(q, v, b, i));
    }
    // Seberapa besar bendanya boleh digambar di ruang yang ada, dan seberat apa rasanya.
    _size(q, v, b) {
        const c = v.spine[2], first = PROPS[q.name](0, -q.up, this), room = q.up < 0 ? c.y - b.y : b.y + b.height - c.y;
        q.big = clamp(Math.min((room - 12) / ((first.gap ?? 54) + 2 * first.h), (b.width - 16) / (2 * first.w)), .45, 1);
        q.heavy = clamp(first.w * first.h / 4200, .2, 1);
        return first;
    }
    _arm(q, v, b, i) {
        const until = () => { q.seen = this.clock; return q.over || i >= q.shape?.arms.length && this.clock - q.from > MORPH || !!v.grab || !!v.food || v.sleeping || v.rage > 0; }, now = () => this._shape(q, v, b).arms[i] ?? this._shape(q, v, b).arms[0];
        v.cast.push({at: () => { q.seen = this.clock; return this._path(q, v, b, i)(1); }, hold: Infinity, fat: .52, splay: 5, root: 2, tag: 'benda', until, on: () => { q.ready = true; },
            more: {fast: 1.05, even: true, tune: a => { const s = now(), k = .12; a.fat += ((s.fat ?? .52) - a.fat) * k; a.even = !s.taper; a.splay += ((s.taper ? 0 : 5) - a.splay) * k; }, path: () => this._path(q, v, b, i), extra: i ? null : () => this._extra(q, v, b)}});
    }
    _turn(q, name, v, b) {
        const {shape} = q, had = shape.arms.length;
        Object.assign(q, {old: {name: q.name, from: q.from, big: q.big}, name, from: this.clock, at: null});
        const need = this._size(q, v, b).arms.length;
        for (let i = had; i < need; i++) this._arm(q, v, b, i);
    }
    // Sebuah benda di layar. Bagian yang jauh dari badan menyusul terlambat, seperti benda yang punya bobot.
    _place(q, {name, from, big: z}, v, b) {
        const c = v.spine[2], s = PROPS[name](this.clock - from, -q.up, this), w = s.w * z, x = clamp(c.x, b.x + w + 6, b.x + b.width - w - 6), y = clamp(c.y + q.up * ((s.gap ?? 54) + s.h) * z + 1.5 * Math.sin(this.clock * 1.6), b.y + s.h * z + 6, b.y + b.height - s.h * z - 6), far = Math.max(60, Math.abs(y - c.y) + s.h * z), sx = clamp(q.sway[0], b.x + w + 4 - x, b.x + b.width - w - 4 - x), sy = q.sway[1]; // ayunannya tidak membawanya keluar layar
        const put = p => { const X = x + p[0] * z, Y = y + p[1] * z, k = clamp((Y - c.y) * q.up / far, 0, 1.2) ** 1.4; return [X + sx * k, Y + sy * k * .6]; };
        return {z, sweep: s.sweep, arms: s.arms.map(a => { const [rx, ry] = a.root ?? [0, 0]; return {...a, p: [[c.x + rx * z, c.y + ry * z], ...a.p.map(put)]}; }), fill: s.fill.map(p => p.map(put)), ink: s.ink.map(l => ({...l, p: l.p.map(put)}))};
    }
    // Dihitung sekali per langkah. Selagi berganti, bentuknya di antara benda lama dan benda baru.
    _shape(q, v, b) {
        if (q.at === v.t && q.shape) return q.shape;
        const c = v.spine[2], dt = q.at === null ? 0 : clamp(v.t - (q.time ?? v.t), 0, .08), g = q.sway;
        q.time = v.t; q.last ??= [c.x, c.y, 0];
        const lean = 26 * (q.shape?.sweep ?? 0), pull = [c.x - q.last[0] - (lean - q.last[2]) * .5, c.y - q.last[1]]; q.last = [c.x, c.y, lean];
        for (const i of [0, 1]) if (dt) { g[i] = clamp(g[i] - pull[i] * .8, -34, 34); g[i + 2] = (g[i + 2] - g[i] * 95 * dt) / (1 + 5.5 * dt); g[i] += g[i + 2] * dt; }
        q.at = v.t; q.paths = [];
        const now = this._place(q, q, v, b), k = q.old ? soft((this.clock - q.from) / MORPH) : 1;
        if (k >= 1) { q.old = null; return q.shape = now; }
        const old = this._place(q, q.old, v, b), sag = (p, i) => { const m = Math.sin(Math.PI * k); return [p[0] + 4 * m * Math.sin(i * .5 + this.clock * 5), p[1] + 8 * m * (.5 + .5 * Math.sin(i * .37 + 1))]; }; // di tengah pergantian semuanya melendut seperti lendir
        const pair = (A, B, n, end = 0) => { const a = evenly(A, n), z = evenly(B, n); return a.map((p, i) => { const m = [mix(p[0], z[i][0], k), mix(p[1], z[i][1], k)]; return i && i < n - end ? sag(m, i) : m; }); };
        const arms = Array.from({length: Math.max(now.arms.length, old.arms.length)}, (_, i) => ({...now.arms[i] ?? now.arms[0], p: pair((old.arms[i] ?? old.arms[0]).p, (now.arms[i] ?? now.arms[0]).p, 40)}));
        const count = Math.max(now.ink.length, old.ink.length), near = (l, s) => { const [x, y] = l.p[l.p.length >> 1]; return evenly(s.arms[0].p, 14).reduce((a, p) => Math.hypot(p[0] - x, p[1] - y) < Math.hypot(a[0] - x, a[1] - y) ? p : a); };
        const ink = Array.from({length: count}, (_, i) => { // serat isinya pindah ke tempat barunya; yang tidak punya pasangan menyatu dengan garis luarnya
            const a = old.ink[i], z = now.ink[i], one = a ?? z, l = {...(z ?? a), r: mix(a?.r ?? .4, z?.r ?? .4, k), r1: mix(a?.r1 ?? a?.r ?? .4, z?.r1 ?? z?.r ?? .4, k), lit: mix(a?.lit ?? 1, z?.lit ?? 1, k)};
            return {...l, p: pair(a?.p ?? [near(one, old)], z?.p ?? [near(one, now)], 9)};
        });
        return q.shape = {...now, arms: arms.slice(0, k < 1 ? undefined : now.arms.length), fill: k < .5 ? old.fill : now.fill, ink, thin: Math.abs(2 * k - 1), z: mix(old.z, now.z, k)};
    }
    _path(q, v, b, i) {
        const s = this._shape(q, v, b), a = s.arms[i] ?? s.arms[0], t = this.clock;
        if (q.paths[i]) return q.paths[i];
        const at = along(a.p), k = (a.taper ? .4 : 1.1) * q.big;
        return q.paths[i] = u => { const [x, y] = at(u), d = u * at.long, m = k * Math.min(1, d / 50); return [x + m * Math.sin(d * .11 - t * 2.1 + i), y + m * Math.sin(d * .09 + t * 1.7 + i * 2)]; }; // menggeliat pelan
    }
    // Isinya mengalir masuk dari garis luarnya satu per satu, dan saat selesai meleleh kembali ke badan.
    _extra(q, v, b) {
        const s = this._shape(q, v, b), age = this.clock - q.born, gone = q.over ? soft((this.clock - q.end) / MELT) : 0, c = v.spine[2], on = soft((age - .35) / .6) * (1 - gone), rim = s.arms.flatMap(a => evenly(a.p, 18));
        const flow = (p, i, k) => { const [x, y] = p; let best = rim[0], least = Infinity; for (const r of rim) { const d = (r[0] - x) ** 2 + (r[1] - y) ** 2; if (d < least) { least = d; best = r; } } const m = Math.sin(Math.PI * k); return [mix(best[0], x, k) + 3 * m * Math.sin(i * 2.1), mix(best[1], y, k) + 5 * m]; };
        const melt = p => { const k = gone ** 1.3; return [mix(p[0], c.x, k * .7), mix(p[1], c.y, k) + 12 * Math.sin(Math.PI * gone) * Math.abs(Math.sin(p[0] * .13))]; };
        const ink = s.ink.map((l, i) => {
            const k = age > 1.5 ? 1 : soft((age - .35 - .3 * (i / Math.max(1, s.ink.length))) / .5), fat = (1 + .9 * Math.sin(Math.PI * k)) * (.25 + .75 * k) * (1 - .8 * gone);
            const p = k < 1 ? l.p.map((o, n) => flow(o, n + i, k)) : l.p;
            return {...l, r: l.r * fat, r1: (l.r1 ?? l.r) * fat, p: gone ? p.map(melt) : p};
        });
        return {on: on > 0 ? Math.max(on, gone ? .4 : 0) : 0, z: s.z, thin: s.thin ?? 1, fill: s.fill.map(p => gone ? p.map(melt) : p), ink};
    }
    // Masih ada yang diperagakan sesudah tugasnya berakhir.
    get showing() { return this.on || this.hearing || !!this.result || !!this.prop; }
}
