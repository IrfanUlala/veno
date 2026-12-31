// Bermain di jendela Veno selama agent bekerja: masuk ke jendelanya, lalu mengetuk, menelusuri, memeluk, mengintip, atau menunjuk widgetnya.
// Hanya letak widgetnya yang diketahui, bukan isinya. Semuanya gambar: tidak ada tombol yang benar-benar ditekan dan tidak ada token yang dipakai.
import {Visit} from './visit.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const NEAR = 50;   // jarak badan dari widget yang dimainkannya
const AWAY = 66;   // dari kartu izin lebih jauh lagi, supaya tidak tertutup
const JUMP = 260;  // jendelanya meloncat sejauh ini: permainannya bubar
const CLEAR = 46;  // sejauh ini badannya dari tombol, supaya tetap bisa ditekan
// Permainan, dan widget yang cocok untuk masing-masing.
const GAMES = {ketuk: ['status', 'kirim', 'tulis'], telusur: ['tulis', 'pesan'], peluk: ['tulis', 'pesan'], lari: ['tulis', 'pesan'], intip: ['pesan', 'status']};
// Yang paling menggambarkan tahapnya; peluangnya lebih besar.
const LIKES = {pikir: ['lari', 'peluk'], baca: ['intip', 'telusur'], cari: ['intip', 'lari'], tulis: ['telusur', 'ketuk'], jawab: ['ketuk', 'telusur'], perintah: ['ketuk'], ringkas: ['peluk']};

export class Play {
    // host(): {id, rect, places: {nama: kotak}} jendela Veno saat ini, atau null bila tidak terlihat.
    constructor(host, kind, name, stand, rand) {
        const h = host();
        Object.assign(this, {host, kind, name, rand, rect: {...h.rect}, spot: stand, home: true, phase: 'datang', age: 0, left: 5 + 3 * rand(), over: false, beat: .1, taps: 0, dir: rand() < .5 ? -1 : 1, swing: null, wall: null});
    }
    get attached() { return this.phase !== 'datang'; }
    get place() { return this.host()?.places[this.name] ?? null; }

    // Jendelanya digeser: tempat berdirinya ikut.
    follow() {
        const h = this.host();
        if (!h || !h.places[this.name]) return null;
        const dx = h.rect.x - this.rect.x, dy = h.rect.y - this.rect.y;
        this.rect = {...h.rect}; this.spot = [this.spot[0] + dx, this.spot[1] + dy];
        return this.attached && Math.hypot(dx, dy) > JUMP ? null : [dx, dy];
    }

    step(dt, veno) {
        this.age += dt;
        const p = this.place, c = veno.spine[2], head = veno.trail?.[0] ?? veno.spine[0];
        if (!p || veno.quiet || veno.work > veno.t) { this.over = true; return null; } // pengguna mengetik, atau tubuhnya dipakai bekerja
        const d = Math.min(Math.hypot(this.spot[0] - head.x, this.spot[1] - head.y), Math.hypot(this.spot[0] - c.x, this.spot[1] - c.y));
        if (this.phase === 'datang') {
            if (this.age > 14) this.over = true;
            if (d < 26) { this.phase = 'main'; this.age = 0; this._start(veno); }
            return [...this.spot, this.kind === 'tunjuk' ? clamp(d * .9, 120, 260) : clamp(d * .7, 80, 200)];
        }
        if ((this.left -= dt) <= 0) this.over = true;
        if (this.kind === 'ketuk' && this.left > .8 && (this.beat -= dt) <= 0) { // tiga ketukan, jeda, lalu lagi
            const {rand} = this, near = clamp((this.spot[0] - p.x) / p.width, .06, .94), u = clamp(near + (rand() - .5) * Math.min(.5, 150 / p.width), .05, .95);
            veno.cast.push({at: () => this._on(u, .5), hold: .07, fat: .7, splay: 10, bend: this.taps % 2 ? 1 : -1, tag: 'main'});
            this.beat = ++this.taps % 3 ? .5 : 1.3;
        }
        if (this.kind === 'lari') { // bolak-balik di sepanjang tepinya
            const lo = Math.max(p.x + 50, this.rect.x + 40), hi = Math.min(p.x + p.width - 50, this.rect.x + this.rect.width - 40), to = this.dir > 0 ? hi : lo;
            if (hi - lo < 60 || Math.abs(to - head.x) < 22) this.dir *= -1;
            return [clamp(to, Math.min(lo, hi), Math.max(lo, hi)), this.spot[1] + 7 * Math.sin(this.age * 3), 105];
        }
        // Di tempat pun badannya tidak membeku: ia berputar kecil di sekitar tempatnya berdiri.
        const a = this.age * 1.1 * this.dir, wide = this.kind === 'tunjuk' ? 10 : 24; // kartu izinnya harus tetap terbaca
        return [this.spot[0] + wide * Math.cos(a), this.spot[1] + 10 * Math.sin(a), 38];
    }

    // Titik di widgetnya, u dan w dari 0 sampai 1. Selalu menurut letaknya sekarang.
    _on(u, w) { const p = this.place ?? this.last; this.last = p; return [p.x + p.width * u, p.y + p.height * w]; }
    _start(veno) {
        const {kind, rand, last} = this, until = () => this.over, p = this.place, near = clamp((this.spot[0] - p.x) / p.width, .06, .94), low = this.spot[1] > p.y + p.height / 2 ? .96 : .04;
        const put = o => veno.cast.push({hold: Infinity, until, fat: .7, splay: 10, tag: 'main', ...o});
        this.last = last ?? p;
        veno.mood.feel({ketuk: 'usil', telusur: 'penasaran', peluk: 'senang', lari: 'gembira', intip: 'penasaran', tunjuk: 'waspada'}[kind], 4);
        if (kind === 'telusur') { const wide = Math.min(.42, 130 / p.width); put({at: () => this._on(clamp(near + wide * Math.sin(this.age * 1.5), .03, .97), low), splay: 13}); }
        else if (kind === 'peluk') { const wide = Math.min(.45, 120 / p.width); for (const s of [-1, 1]) put({at: () => this._on(clamp(near + s * wide, .02, .98), low + (low < .5 ? .1 : -.1) * (1 + Math.sin(this.age * 2.4 + s))), bend: s, fat: .8, splay: 17}); }
        else if (kind === 'intip') { const t = () => (this.age * .28) % 1; put({at: () => this._on(clamp(near + (t() - .5) * Math.min(.8, 220 / p.width), .03, .97), .5 + .2 * Math.sin(this.age)), fat: .55, splay: 7}); }
        else if (kind === 'tunjuk') { this.left = 9; put({at: () => this._on(.5 + .06 * Math.sin(this.age * 5), low), fat: .8, splay: 6}); }
    }
}

// flat: hanya di atas atau di bawahnya.
// Tempat berdiri di sisi widgetnya: di dalam jendela, jauh dari penunjuk, dan tidak menutupi tombol. null bila tidak ada.
export function stand(host, p, {bounds: b, pointer}, core, rand, flat = false) {
    const r = host.rect, OFF = p === host.places.kartu ? AWAY : NEAR, x0 = Math.max(r.x, b.x) + 34, x1 = Math.min(r.x + r.width, b.x + b.width) - 34, y0 = Math.max(r.y, b.y) + 34, y1 = Math.min(r.y + r.height, b.y + b.height) - 34;
    let best = null, least = 1500;
    for (let i = 0; i < 32; i++) {
        const side = flat ? i % 2 * 2 : i % 4, u = .08 + .84 * rand(), x = side === 1 ? p.x + p.width + OFF : side === 3 ? p.x - OFF : p.x + p.width * u, y = side === 0 ? p.y - OFF : side === 2 ? p.y + p.height + OFF : p.y + p.height * u;
        if (x < x0 || x > x1 || y < y0 || y > y1) continue;
        const hides = ['kirim', 'kartu'].some(k => { const q = host.places[k]; return q && x > q.x - CLEAR && x < q.x + q.width + CLEAR && y > q.y - CLEAR && y < q.y + q.height + CLEAR; });
        const cost = Math.hypot(x - core.x, y - core.y) * .5 + 220 * rand() + (hides ? 2000 : 0) + (Math.hypot(x - pointer[0], y - pointer[1]) < 170 ? 2000 : 0);
        if (cost < least) { least = cost; best = [x, y]; }
    }
    return best;
}

// Ada kartu yang menunggu jawaban: yang lain ditinggalkan, ia segera ke sana dan menunjuknya. host: jendela Veno saat ini. Hasil: ada kartunya atau tidak.
export function urge(host, veno) {
    if (!host?.places.kartu || veno.quiet || veno.work > veno.t) return false;
    if (veno.act && veno.act.kind !== 'tunjuk') veno.act.over = true;
    if (!veno.act) { veno.next = Math.min(veno.next, .1); veno.pause = Math.min(veno.pause, .1); }
    return true;
}
// Kegiatan berikutnya di jendela Veno: bermain dengan widgetnya, atau menempel dan memanjat di tepinya.
export function next(host, stage, veno, world, rand) {
    const h = host();
    if (!h || veno.work > veno.t) return null;
    const core = veno.spine[2], play = (kind, name) => { const at = h.places[name] && stand(h, h.places[name], world, core, rand, kind === 'lari'); return at ? new Play(host, kind, name, at, rand) : null; };
    if (!veno.quiet) {
        if (h.places.kartu) { const p = play('tunjuk', 'kartu'); if (p) return p; }
        if (rand() < .72) {
            const all = Object.keys(GAMES).filter(k => k !== veno.lastAct).flatMap(k => LIKES[stage]?.includes(k) ? [k, k, k] : [k]);
            for (let i = 0; i < 5; i++) { const kind = all[Math.floor(rand() * all.length)], names = GAMES[kind], p = play(kind, names[Math.floor(rand() * names.length)]); if (p) return p; }
        }
    }
    const v = new Visit({...world, rects: [{id: h.id, ...h.rect}]}, core, veno.lastAct, rand, veno.quiet ? veno.caret : null);
    v.wander = v.home = true; // tetap di jendela Veno walau yang fokus berganti
    return v;
}
