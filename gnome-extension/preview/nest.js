// Urat simbiot yang bercabang, dan sarang di pojok layar yang dianyam dari urat yang sama.
// Setiap ruas: {x0,y0,x1,y1,r0,r1,s}; `s` adalah jarak dari pangkal, dipakai untuk pertumbuhan.
export const NEST = 340;     // sisi kanvas sarang
export const LAIR = 82;      // jarak tempat berdiam dari kedua tepi layar
export const WEAVE = 12.5, SWALLOW = 7.5; // detik menganyam dan menelannya
const CORDS = 12;     // urat utama
const THROW = .24, BITE = .3; // bagian awal sebuah urat: tentakel melempar; dan saat ditelan: menggigit dan menarik sebelum tercabut
const REST = 1.3;     // detik sampai urat yang baru menempel atau dipetik tenang lagi
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

export function vein(rand, x, y, a, len, r, out = [], s = 0, depth = 0) {
    const n = Math.max(2, Math.ceil(len / 9));
    for (let i = 0; i < n; i++) {
        a += (rand() - .5) * .55;
        const nx = x + Math.cos(a) * 9, ny = y + Math.sin(a) * 9;
        out.push({x0: x, y0: y, x1: nx, y1: ny, r0: r * (1 - i / n) + .3, r1: r * (1 - (i + 1) / n) + .3, s});
        x = nx; y = ny; s += 9;
        if (depth < 2 && i > 0 && i < n - 1 && rand() < .42)
            vein(rand, x, y, a + (rand() < .5 ? -1 : 1) * (.45 + .6 * rand()), (len - i * 9) * (.45 + .4 * rand()), r * .7 * (1 - i / n) + .3, out, s, depth + 1);
    }
    return out;
}

// Letak pojok: titik sudut, arah ke dalam layar, dan kiri atas kanvas sarangnya.
export function spot(corner, b) {
    const right = corner & 1, low = corner & 2, x = right ? b.x + b.width : b.x, y = low ? b.y + b.height : b.y;
    return {x, y, sx: right ? -1 : 1, sy: low ? -1 : 1, left: right ? x - NEST : x, top: low ? y - NEST : y};
}

export class Nest {
    // corner: 0 kiri atas, 1 kanan atas, 2 kiri bawah, 3 kanan bawah
    constructor(corner, rand = Math.random) {
        this.corner = corner;
        this.grow = 0;
        this.eaten = 0; // 0 utuh .. 1 habis tersedot
        Object.assign(this, {rand, t: 0, live: -9, news: [], mouth: [LAIR, LAIR], seen: 0, itch: 5});
        this.segs = this._weave(rand);
        // gone: tidak lagi tersambung ke tepi layar, cut: putus di ruas ini, age: sejak itu, lag: tundaannya, q: panjang yang tampak saat ditambal
        for (const s of this.segs) Object.assign(s, {gone: false, cut: false, age: 0, lag: 0, q: 1});
        this.torn = 0; this.quiet = 99; this.fall = 0; this.busy = false; this.knots = null; this.film = 1; // knots: simpul-simpulnya, dihitung hanya selama sarangnya robek
    }

    // Ada yang bergerak, jadi gambarnya perlu diperbarui.
    get stirring() { return this.busy || this.t - this.live < REST + .1; }
    get broken() { return this.torn > 0 || this.fall > 0 || this.busy || !!this.knots; }

    place(b) {
        return spot(this.corner, b);
    }

    // Jarak titik layar ke urat terdekat yang masih utuh.
    near(x, y, b) {
        const p = this.place(b), u = (x - p.x) * p.sx, v = (y - p.y) * p.sy;
        let best = Infinity;
        for (const s of this.segs) if (!s.gone && s.at < this.grow) { const [a, b] = this._mid(s); best = Math.min(best, Math.hypot(a - u, b - v) - s.r0); }
        return best;
    }

    _mid(s) { const {a, b} = s; return this.knots ? [(a.x + b.x) / 2, (a.y + b.y) / 2] : [(s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2]; }

    // Gesekan dari satu titik layar ke titik lain memutus urat yang dilewatinya. Hasil: banyaknya yang putus.
    cut(xa, ya, xb, yb, b) {
        const p = this.place(b), ua = (xa - p.x) * p.sx, va = (ya - p.y) * p.sy, ub = (xb - p.x) * p.sx, vb = (yb - p.y) * p.sy;
        const dx = ub - ua, dy = vb - va, inv = 1 / (dx * dx + dy * dy + 1e-6), hits = [];
        const from = (u, v) => { const t = Math.max(0, Math.min(1, ((u - ua) * dx + (v - va) * dy) * inv)); return Math.hypot(u - ua - dx * t, v - va - dy * t); };
        this._tie();
        for (const s of this.segs) {
            if (s.gone || s.at > this.grow) continue;
            const [u, v] = this._mid(s);
            if (from(u, v) < 6 + Math.max(s.r0, s.r1) * .4) { s.gone = s.cut = true; s.age = 0; hits.push([u, v]); for (const [p, q] of [[s.a, s.b], [s.b, s.a]]) { if (p.pin) continue; const x = p.x - q.x, y = p.y - q.y, d = Math.hypot(x, y) || 1; p.ox -= x / d * 7; p.oy -= y / d * 7; } } // kedua ujungnya melecut menjauh seperti karet putus
        }
        if (!hits.length) return 0;
        for (const k of this.knots) if (!k.pin) for (const [hu, hv] of hits) { const x = k.x - hu, y = k.y - hv, d = Math.hypot(x, y) || 1; if (d < 60) { const f = 1.6 * (1 - d / 60) ** 2 / d; k.ox -= x * f; k.oy -= y * f; } } // urat di sekitarnya ikut bergetar
        this._loosen();
        this.quiet = 0; this.busy = true;
        return hits.length;
    }

    // Simpul yang dipakai bersama oleh urat, sambungan, dan akarnya: satu jaring yang saling menarik.
    _tie() {
        if (this.knots) return;
        const at = new Map(), knot = (x, y) => { const key = `${Math.round(x * 4)},${Math.round(y * 4)}`; if (!at.has(key)) at.set(key, {hx: x, hy: y, x, y, ox: x, oy: y, pin: Math.min(x, y) < 7, all: 0, live: 0, free: false, lag: 0}); return at.get(key); };
        for (const s of this.segs) { s.a = knot(s.x0, s.y0); s.b = knot(s.x1, s.y1); s.long = Math.hypot(s.x1 - s.x0, s.y1 - s.y0); s.a.all++; s.b.all++; }
        this.knots = [...at.values()];
    }
    // Yang tidak lagi terbentang di antara dua tumpuan akan terkulai: ditelusuri dari tiap ujung yang putus.
    _slack() {
        const near = new Map(); for (const k of this.knots) { k.live = 0; k.free = false; near.set(k, []); }
        for (const s of this.segs) if (!s.cut) { s.a.live++; s.b.live++; near.get(s.a).push(s); near.get(s.b).push(s); }
        const queue = this.knots.filter(k => !k.pin && k.live < k.all && k.live < 2);
        while (queue.length) { const k = queue.pop(); if (k.free) continue; k.free = true; for (const s of near.get(k)) { const o = s.a === k ? s.b : s.a; if (!o.free && !o.pin && --o.live < 2) queue.push(o); } }
    }

    // Urat yang tidak lagi tersambung ke tepi layar ikut jatuh.
    _loosen() {
        const at = new Map(), queue = [];
        for (const s of this.segs) {
            s.held = false;
            if (s.gone) continue;
            for (const k of [s.a, s.b]) { if (!at.has(k)) at.set(k, []); at.get(k).push(s); }
            if (s.a.pin || s.b.pin) { s.held = true; queue.push(s); }
        }
        while (queue.length) { const s = queue.pop(); for (const k of [s.a, s.b]) for (const o of at.get(k)) if (!o.held) { o.held = true; queue.push(o); } }
        let gone = 0, all = 0;
        for (const s of this.segs) {
            if (!s.gone && !s.held) { s.gone = true; s.age = 0; }
            if (s.at <= this.grow) { all++; if (s.gone) gone++; }
        }
        const mates = new Map(), seen = new Set(); for (const s of this.segs) if (s.gone && !s.cut) for (const k of [s.a, s.b]) { if (!mates.has(k)) mates.set(k, []); mates.get(k).push(s); }
        for (const s of this.segs) if (s.gone && !s.cut && !seen.has(s)) { const part = [s]; seen.add(s); for (const q of part) for (const k of [q.a, q.b]) for (const o of mates.get(k)) if (!seen.has(o)) { seen.add(o); part.push(o); } if (part.length < 4) for (const q of part) q.lag = -.55; } // serpihan kecil segera mencair
        this.torn = all ? gone / all : 0; this._slack();
    }

    // Satu langkah jaringnya: yang masih terbentang bergetar di tempatnya, yang putus menjuntai dan berayun, yang lepas jatuh lambat karena kental.
    _swing(h) {
        const down = this.corner & 2 ? -1 : 1, {knots, segs} = this; let most = 0;
        for (const k of knots) {
            if (this.fall > k.lag && !k.crust) { k.pin = false; k.free = true; }
            if (k.pin) continue;
            const loose = k.free, drag = loose ? .955 : .86, x = k.x, y = k.y;
            k.x += (k.x - k.ox) * drag; k.y += (k.y - k.oy) * drag + (loose ? down * 620 * h * h : 0); k.ox = x; k.oy = y;
            if (!loose) { k.x += (k.hx - k.x) * .1; k.y += (k.hy - k.y) * .1; }
            if (k.x < 1) k.x = 1; if (k.y < 1) k.y = 1;
        }
        for (let r = 0; r < 7; r++) for (const s of segs) {
            if (s.cut) continue;
            const {a, b} = s, x = b.x - a.x, y = b.y - a.y, d = Math.hypot(x, y) || 1, want = s.long * s.q * (a.free || b.free ? .86 : 1), wa = a.pin ? 0 : 1, wb = b.pin ? 0 : 1; if (!(wa + wb)) continue;
            const e = (d - want) / d / (wa + wb) * (d > want ? 1 : .3) * (.12 + .88 * s.q * s.q); a.x += x * e * wa; a.y += y * e * wa; b.x -= x * e * wb; b.y -= y * e * wb; // tali: menahan tarikan, mudah terlipat
        }
        for (const k of knots) if (!k.free && !k.pin) { const x = k.x - k.ox, y = k.y - k.oy, d = Math.hypot(x, y); if (d > 10) { k.x = k.ox + x * 10 / d; k.y = k.oy + y * 10 / d; } } // liat: pulangnya mengalir, tidak menyentak
        for (const k of knots) most = Math.max(most, Math.abs(k.x - k.ox) + Math.abs(k.y - k.oy));
        return most;
    }

    // Hasil: true selama masih ada yang tersisa. Yang runtuh jatuh dan mencair.
    step(dt) {
        this.quiet += dt; this.t += dt;
        if (this.seen !== this.grow + this.eaten) { this.seen = this.grow + this.eaten; this.live = this.t; for (const c of this.cords) if (c.landed < 0 && this.grow >= c.at + c.span) { // mendarat: urat di sebelahnya ikut bergetar
            c.landed = this.t; if (c.kind === 'main' && this.grow < 1) { this.news.push(c); for (const o of this.cords) if (o.kind === 'main' && o.i === c.i - 1 && this.t - o.landed > .6) this.twang(o); }
        } }
        for (const c of this.cords) if (c.pull > 0 && !c.held) { c.pull = c.pull < .02 ? 0 : c.pull * Math.exp(-dt * 16); this.live = this.t; }
        if (!this.busy) return true;
        if (this.fall > 0) this.fall += dt;
        this.busy = this.fall > 0; const whole = !(this.torn > 0) && !this.fall;
        for (const s of this.segs) {
            if (s.gone) { if (s.age < 3) { s.age += dt; this.busy = true; } }
            else if (s.q < 1) { s.q = Math.min(1, s.q + dt / .4); this.busy = true; }
        }
        if (this.knots) { const n = Math.max(1, Math.round(dt / .02)); for (let i = 0; i < n; i++) if (this._swing(dt / n) > .04) this.busy = true; }
        this.film = whole ? Math.min(1, this.film + dt / .8) : Math.max(0, this.film - dt / .3); if (this.film > 0 && this.film < 1) this.busy = true; // selaputnya menyusut begitu robek, dan merembes lagi sesudah utuh
        if (whole && !this.busy) this.knots = null;
        return this.fall < 2.6;
    }

    collapse() { // tumpuannya lepas satu per satu, mulai dari yang jauh dari pojok: jaringnya merosot sebagai satu tirai, lalu mencair
        this._tie(); const late = (u, v) => .06 + .8 * Math.max(0, 1 - Math.hypot(u, v) / 260) + .06 * Math.sin(u * .045 + v * .06);
        for (const c of this.cords) if (c.kind === 'crust') for (const s of c.segs) s.a.crust = s.b.crust = true; // keraknya meleleh di tempat
        for (const k of this.knots) k.lag = late(k.hx, k.hy);
        for (const s of this.segs) if (!s.cut) { s.gone = true; s.age = 0; s.lag = (s.a.lag + s.b.lag) / 2 + .1; }
        this.fall = .001; this.busy = true;
    }

    // Menambal: urat yang putus tumbuh lagi dari yang masih tersambung, mulai dari pojok, dan menarik jaringnya kembali ke tempatnya.
    mend(dt) {
        if (this.torn <= 0) return false;
        this._tie(); this.fix = (this.fix ?? 0) + dt * 130;
        const lost = this.segs.filter(s => s.gone && s.age > .7).sort((a, b) => a.at - b.at), old = new Set(this.segs.filter(s => !s.gone).flatMap(s => [s.a, s.b]));
        for (const s of lost.slice(0, Math.floor(this.fix))) {
            for (const [k, o] of [[s.a, s.b], [s.b, s.a]]) if (!old.has(k)) { const at = k.pin ? null : old.has(o) || o.pin ? o : null; k.x = k.ox = at ? at.x : k.hx; k.y = k.oy = at ? at.y : k.hy; old.add(k); }
            s.gone = s.cut = false; s.q = .02; s.age = s.lag = 0;
        }
        this.fix %= 1; this.busy = true; this._slack();
        this.torn = this.segs.filter(s => s.gone).length / this.segs.length;
        return true;
    }

    // Koordinat (u, v) dihitung dari pojok ke arah dalam layar. Urutan uratnya sama dengan urutan menganyam; menelannya dari yang terakhir.
    // Tiap urat: pts titik-titiknya saat tenang, at dan span: kapan dan berapa lama ia dibuat (menurut grow), eat dan chew: ditelan (menurut eaten).
    _weave(rand) {
        const cords = [], add = (kind, pts, r, at, span, eat, chew, more = {}) => { const c = {kind, pts, r, at, span, eat, chew, seed: rand() * 9, front: false, landed: -9, pluck: -9, pull: 0, held: false, ...more}; cords.push(c); return c; };
        for (const flip of [0, 1]) { // kerak: daging tebal yang merembes di kedua tepi layar
            const pts = [], r = []; for (let d = 0; d <= 238; d += 14) { const w = 1 + 3 * rand(); pts.push(flip ? [w, d] : [d, w]); r.push((24 * (1 - d / 262) ** 1.3 + 2) * (.8 + .4 * rand())); }
            add('crust', pts, r, 0, .3, .64, .36);
        }
        // Urat utama membentang dari satu tepi ke tepi lain, melendut ke arah pojok. Dilempar bergantian dari kiri dan kanan.
        const mains = [];
        for (let i = 0; i < CORDS; i++) {
            const a = 46 + i * 14.5 + 11 * rand(), b = 46 + i * 14.5 + 11 * rand(), sag = .5 + .5 * rand(), cx = a * .5 * sag, cy = b * .5 * sag, w = .9 + 1.7 * rand(), pts = [], r = [];
            for (let k = 0; k <= 14; k++) { const t = k / 14, u = 1 - t, j = k % 14 ? 2 : 0; pts.push([u * u * a + 2 * u * t * cx + (rand() - .5) * j, t * t * b + 2 * u * t * cy + (rand() - .5) * j]); r.push(w + 5.5 * Math.abs(2 * t - 1) ** 4); }
            if (i % 2) { pts.reverse(); r.reverse(); }
            const at = .14 + .6 * i / (CORDS - 1), eat = .02 + .52 * (CORDS - 1 - i) / (CORDS - 1), c = add('main', pts, r, at, .13, eat, .2, {i, front: i === 7 || i === 10}), old = mains.at(-1);
            mains.push(c);
            if (!old) continue;
            const side = (c, k) => c.i % 2 ? c.pts[14 - k] : c.pts[k]; // k dihitung dari tepi yang sama untuk keduanya
            for (const end of [0, 1]) { // selaput di antara dua urat, dekat tempat menempelnya
                const web = [], r = []; for (let k = 0; k < 3; k++) { const p = side(old, end ? 14 - k : k), q = side(c, end ? 14 - k : k), d = Math.hypot(p[0] - q[0], p[1] - q[1]); for (const t of [.12, .5, .88]) { web.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); r.push(d * (.36 - .06 * k) * (t === .5 ? .85 : 1)); } }
                add('web', web, r, at + .15, .08, eat, .07);
            }
            for (let j = 0; j < 2; j++) { // sambungan silang
                const k = 2 + Math.floor(rand() * 10), m = Math.max(1, Math.min(13, k + Math.floor(rand() * 5) - 2)), p = side(old, k), q = side(c, m), bend = 5 * (rand() - .5);
                add('link', [p, [(p[0] + q[0]) / 2 + bend, (p[1] + q[1]) / 2 - bend], q], [2.5, .9, 2.5], at + .15 + .02 * j, .06, eat, .035);
            }
        }
        for (let i = 0; i < 10; i++) { // akar bercabang menjalar keluar dari kerak
            const d = 80 + 140 * rand(), edge = i % 2, a = edge ? .15 + .9 * rand() : Math.PI / 2 - .15 - .9 * rand();
            const twig = vein(rand, edge ? 0 : d, edge ? d : 0, a, 32 + 40 * rand(), 2.8), runs = [];
            for (const q of twig) { const last = runs.at(-1); if (last && last.pts.at(-1)[0] === q.x0 && last.pts.at(-1)[1] === q.y0) { last.pts.push([q.x1, q.y1]); last.r.push(q.r1); } else runs.push({pts: [[q.x0, q.y0], [q.x1, q.y1]], r: [q.r0, q.r1], s: q.s}); }
            const total = Math.max(...twig.map(q => q.s)) + 9; for (const q of runs) add('root', q.pts, q.r, .8, .19, 0, .12, {from: q.s, total}); // satu akar tumbuh dan menyusut menurut jarak dari pangkalnya, jadi cabangnya tidak pernah lepas
        }
        cords.sort((a, b) => a.at - b.at || b.eat - a.eat);
        this.cords = cords;
        const segs = [];
        for (const c of cords) if (c.kind !== 'web') c.segs = c.pts.slice(1).map((p, k) => { const o = c.pts[k], g = {x0: o[0], y0: o[1], x1: p[0], y1: p[1], r0: c.r[k], r1: c.r[k + 1], at: c.at + c.span}; segs.push(g); return g; });
        return segs;
    }

    // Ujung urat yang sedang ditarik tentakelnya: dari titik tempel pertama, melewati badannya, ke tepi seberang.
    tip(c) {
        const [a, b] = [c.pts[0], c.pts.at(-1)], u = clamp((this.grow - c.at) / c.span, 0, 1), t = smooth((u - THROW) / (1 - THROW)), o = 1 - t, m = this.mouth, x = 1.5 * m[0] - .25 * (a[0] + b[0]), y = 1.5 * m[1] - .25 * (a[1] + b[1]);
        return [o * o * a[0] + 2 * o * t * Math.max(8, x) + t * t * b[0], o * o * a[1] + 2 * o * t * Math.max(8, y) + t * t * b[1]];
    }
    // Ujung kerak yang sedang dioleskan sepanjang salah satu tepi layar.
    smear(flip) { const c = this.cords.filter(q => q.kind === 'crust')[flip], n = c.pts.length - 1, far = (1 - (1 - clamp((this.grow - c.at) / c.span, 0, 1)) ** 1.6) * n, [u, v] = c.pts[Math.min(n, Math.round(far))]; return flip ? [u + 9, far * 14 + 8] : [far * 14 + 8, v + 9]; }
    // Tengah urat yang sedang diuji kekuatannya.
    middle(c) { const p = c.pts[7]; return [p[0] + 17 * c.pull, p[1] + 17 * c.pull]; } // selalu menjauhi pojok
    // Tengah urat yang sedang ditarik ke mulut.
    grip(c) { const p = c.pts[7], t = smooth((this.eaten - c.eat) / c.chew / BITE), m = this.mouth; return [p[0] + (m[0] - p[0]) * t, p[1] + (m[1] - p[1]) * t]; }

    // Tidak berubah lagi sampai ada yang mengganggunya, jadi gambarnya boleh disimpan.
    settled(c) { return !c.pull && c.landed >= 0 && this.grow >= c.at + c.span && this.t - c.landed > REST && this.t - c.pluck > REST && !(this.eaten > c.eat); }
    // Dipetik: bergetar sebentar.
    twang(c) { c.pluck = this.t; this.live = this.t; }

    // Bentuk urat saat ini: daftar potongan [[u, v, jari-jari], …], atau null bila belum ada atau sudah tertelan.
    shape(c) {
        const g = (this.grow - c.at) / c.span, e = this.eaten > c.eat ? (this.eaten - c.eat) / c.chew : 0;
        if (g <= 0 || e >= 1) return null;
        const n = c.pts.length - 1, t = this.t;
        if (c.kind === 'web') { const k = smooth(g) * (1 - smooth(e)) * smooth(this.film); return k < .02 ? null : [c.pts.map((p, i) => [p[0], p[1], c.r[i] * k]).filter((p, i) => p[2] > .7 * c.r[i])]; } // butir yang mengecil dibuang, supaya tidak tertinggal sebagai bercak
        if (this.knots) return this._pieces(c, 1 - smooth(e));
        if (c.kind === 'main') {
            const at = u => { const q = clamp(u, 0, 1) * n, k = Math.min(n - 1, Math.floor(q)), f = q - k, [a, b] = [c.pts[k], c.pts[k + 1]]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, c.r[k] + (c.r[k + 1] - c.r[k]) * f]; };
            const [A, B] = [c.pts[0], c.pts[n]], len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
            if (g < 1) { // ditarik: tegang dari titik tempelnya ke ujung tentakel, makin panjang makin tipis
                if (g <= THROW) return null;
                const E = this.tip(c), dx = E[0] - A[0], dy = E[1] - A[1], d = Math.hypot(dx, dy) || 1, thin = clamp(Math.sqrt(70 / (d + 20)), .55, 1.2);
                return [c.pts.map((_, i) => { const u = i / n, w = Math.sin(Math.PI * u) * (4 * Math.sin(t * 17 + u * 5) * (1 - g) + 5); return [A[0] + dx * u - dy / d * w * (c.i % 2 ? 1 : -1), A[1] + dy * u + dx / d * w * (c.i % 2 ? 1 : -1), (2.3 + (5 + 4 * Math.exp(-9 * Math.max(0, g - THROW))) * (1 - u) ** 5 + 1.6 * u ** 4) * thin * (1 + .55 * Math.exp(-(((u - (t * 1.5 + c.seed) % 1.3 + .15) / .1) ** 2)))]; })]; // gumpalan bahannya mengalir dari badan ke ujung urat
            }
            if (!e) { // baru menempel: melecut, lalu mengendur ke bentuk tenangnya
                const a = c.landed < 0 ? 0 : t - c.landed, b = t - c.pluck, slack = a > REST ? 1 : 1 - Math.exp(-4.6 * a) * Math.cos(13 * a), hum = b > REST ? 0 : 6 * Math.exp(-3.6 * b) * Math.sin(21 * b);
                return [c.pts.map((p, i) => { const u = i / n, m = Math.sin(Math.PI * u) * hum, splash = 1 + (a > REST ? 0 : 1.3 * Math.exp(-5 * a) * u ** 6), give = Math.sin(Math.PI * u) ** 1.5 * 17 * c.pull, x = A[0] + (B[0] - A[0]) * u, y = A[1] + (B[1] - A[1]) * u; return [x + (p[0] - x) * slack - (B[1] - A[1]) / len * m + give, y + (p[1] - y) * slack + (B[0] - A[0]) / len * m + give, c.r[i] * splash]; })];
            }
            // Ditelan: tengahnya digigit dan ditarik ke mulut, ujungnya tercabut satu per satu, lalu kedua kakinya terseruput sambil melecut.
            const M = this.grip(c), mid = c.pts[7], out = [];
            for (const [side, rip] of [[-1, BITE], [1, BITE + .14]]) {
                const k = clamp((e - rip) / (1 - rip), 0, 1) ** 1.35, left = 1 - k, leg = [], stretch = 1 - .3 * smooth(e / BITE) * (1 - k);
                if (left < .04) continue;
                for (let i = 0; i <= 9; i++) {
                    const u = i / 9 * left, p = at(.5 + side * .5 * u), w = (1 - u) ** 1.4, whip = 15 * Math.sin(Math.PI * Math.min(1, k * 1.15)) * (i / 9) ** 1.5 * Math.sin(i * .75 - e * 24), lump = 1 + .75 * Math.exp(-(((i / 9 - ((1 - e * 2.6 % 1))) / .13) ** 2)); // lump: gumpalan yang mengalir ke mulutnya
                    const x = p[0] + (M[0] - mid[0]) * w, y = p[1] + (M[1] - mid[1]) * w;
                    leg.push([x + whip * (B[1] - A[1]) / len * side, y - whip * (B[0] - A[0]) / len * side, (k > 0 ? Math.min(p[2], 2.7) * (1 - .8 * (i / 9) ** 3) : p[2]) * stretch * lump]);
                }
                out.push(leg);
            }
            return out;
        }
        // Kerak merembes keluar dari pojok dan ditelan dari ujungnya; akar dan sambungan memanjang lalu menyusut di jalurnya sendiri.
        const crust = c.kind === 'crust', far = c.kind === 'root' ? Math.min(n, (smooth(g) * (1 - smooth(e)) * c.total - c.from) / 9) : (g < 1 ? crust ? 1 - (1 - g) ** 1.6 : smooth(g) : 1) * (1 - (crust ? smooth(e / .8) : smooth(e))) * n, pts = [];
        for (let i = 0; far > 0 && i <= n && i - far < 1; i++) { const f = Math.min(1, far - i + 1), o = c.pts[Math.max(0, i - 1)], p = c.pts[i], k = i ? f : 1, end = crust ? smooth((far - i + 1.2) / 3) : 1; pts.push([o[0] + (p[0] - o[0]) * k, o[1] + (p[1] - o[1]) * k, c.r[i] * end * (crust && g < 1 ? 1 + .14 * Math.sin(i * 1.3 - t * 6) : 1) * (crust ? 1 - smooth((e - .55) / .45) : 1)]); }
        const runs = pts.length > 1 ? [pts] : [];
        if (crust && e > .04) { // isinya mengalir ke mulut lewat satu untaian tebal
            const k = smooth(e / .22), m = this.mouth, o = pts[Math.min(pts.length - 1, Math.round(2 + far * .35))] ?? c.pts[0], w = 7.5 * k * (1 - smooth((e - .72) / .28)), h = c.pts[n][0] > c.pts[n][1] ? 1 : -1;
            if (w > .4) runs.push(Array.from({length: 10}, (_, i) => { const u = i / 9 * k, b = 12 * Math.sin(Math.PI * u) * h; return [o[0] + (m[0] - o[0]) * u + b, o[1] + (m[1] - o[1]) * u - b, w * (1 + .4 * Math.sin(u * 9 - t * 15)) * (1 - .25 * Math.sin(Math.PI * u)) + .4]; }));
        }
        return runs;
    }
    // Sarang yang robek. Ujung yang putus menggumpal, dan sesaat masih tersambung oleh benang lendir yang melar lalu putus; yang lepas menipis dan mencair sambil jatuh.
    _pieces(c, left) {
        const runs = [], down = this.corner & 2; let run = null;
        for (const s of c.segs) {
            const {a, b} = s, age = Math.max(0, s.age - s.lag), melt = left * (s.gone ? 1 - smooth((age - .45) / (c.kind === 'crust' ? 1.3 : 1.05)) : 1), end = down ? 1 : clamp((NEST - 6 - Math.max(a.y, b.y)) / 50, 0, 1);
            if (s.at > this.grow || melt * end < .04) { run = null; continue; }
            if (s.cut) {
                run = null; const d = Math.hypot(b.x - a.x, b.y - a.y), k = 1 - Math.max(s.age / .55, (d - 16) / 62);
                if (k > .05 && c.kind !== 'crust') runs.push(Array.from({length: 7}, (_, i) => { const u = i / 6; return [a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u + (down ? -1 : 1) * 10 * Math.sin(Math.PI * u) * Math.min(1, s.age * 5), (.5 + 1.8 * Math.abs(2 * u - 1) ** 2) * k * left]; }));
                continue;
            }
            const bead = k => k.free && k.live < 2 && k.all > 1 ? 1.5 : 1, thick = (r, k) => (r * bead(k) + .3 * (bead(k) - 1)) * melt * end;
            if (!run) { runs.push(run = [[a.x, a.y, thick(s.r0, a)]]); run.fall = s.gone && c.kind !== 'crust'; }
            run.push([b.x, b.y, thick(s.r1, b)]);
        }
        for (const p of runs) if (p.fall) { // yang lepas adalah lendir, bukan batang: lekuknya melunak, kedua ujungnya meruncing, dan gumpalannya turun ke bawah
            const n = p.length - 1, soft = p.map((q, i) => i && i < n ? [0, 1].map(k => (p[i - 1][k] + 2 * q[k] + p[i + 1][k]) / 4) : q), low = (p[n][1] - p[0][1]) * (down ? -1 : 1) > 0;
            if (n === 1) { const [a, b] = p, r = Math.max(a[2], b[2]), at = u => a[0] + (b[0] - a[0]) * u, to = u => a[1] + (b[1] - a[1]) * u; p.splice(0, 2, ...[0, .35, .7, 1].map((u, i) => [at(u), to(u), r * (low ? [.15, .5, .95, .5] : [.5, .95, .5, .15])[i]])); continue; }
            p.forEach((q, i) => { const u = i / n, k = low ? u : 1 - u; q[0] = soft[i][0]; q[1] = soft[i][1]; q[2] *= Math.min(1, .2 + 2.4 * k) * (k > .8 ? 1.2 : 1) * (1 - .45 * Math.max(0, k * n - n + 1)); });
        }
        return runs;
    }
}
