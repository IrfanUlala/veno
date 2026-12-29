// Hubungan Veno dengan orang di depannya. Yang diketahui hanya letak penunjuk dan kapan ia bergerak.
// Dielus ia mendengkur, dikitari penunjuk ia mengejar, sering dikagetkan ia merajuk, dan lama ditinggal ia menyapa.
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const TOUCH = 36;        // penunjuk sedekat ini dari tulang punggungnya berarti menyentuh badannya
const PETTED = 130;      // panjang usapan sebelum dianggap elusan, bukan sekadar lewat
const away = p => p[0] < -900; // penunjuknya tidak ada

export class Bond {
    constructor(rand = Math.random) {
        Object.assign(this, {rand, on: true, look: null, seen: 0, stroke: 0, over: 0, trust: 0, love: 0, wind: 0, angle: null, play: 0, pounce: 0, caught: 0, sulk: 0, sulking: 0,
            still: 0, nudge: 40 + 40 * rand(), stare: 0, tickled: 0, near: 0});
    }

    get petting() { return this.stroke > PETTED && this.over > 0; }
    // Kalau ia sudah percaya atau sedang bermain, gerakan cepat tidak lagi mengagetkannya.
    get limit() { return this.petting || this.play > 0 || Math.abs(this.wind) > TAU * .6 ? Infinity : 650 + 450 * this.trust; }
    get busy() { return this.petting || this.play > 0 || this.sulking > 0 || this.tickled > 0; }

    // Tersinggung sedikit demi sedikit; reda sendiri, dan elusan memaafkan semuanya.
    hurt(n) { if (this.on) { this.sulk = Math.min(1.6, this.sulk + n); this.trust *= .7; } }

    tickle(v) {
        if (!this.on || v.sleeping || v.grab) return;
        if (this.tickled <= 0) v.news = 'geli';
        this.tickled = 1.1; this.sulking = 0;
    }

    // Melambai. what: kabar yang ikut diucapkan.
    greet(v, what, mood = 'gembira') {
        if (!this.on || v.sleeping || v.grab || v.food || v.rage > 0) return;
        const c = v.spine[2], b = v.world?.bounds, side = this.rand() < .5 ? -1 : 1, down = b && c.y - b.y < 130 ? -1 : 1, t0 = v.t;
        v.cast.push({at: () => [v.spine[2].x + side * 46 + 30 * Math.sin((v.t - t0) * 8.5), v.spine[2].y - down * (98 - 9 * Math.abs(Math.sin((v.t - t0) * 8.5)))], hold: 1.9, fat: .75, tag: 'lambai', splay: 27, bend: side, root: 1});
        v.mood.feel(mood, 2.8); v.news = what; v.pause = 2.6; v.walk = 6; // berhenti dulu, baru melambai
    }

    // Dua belalai melengkung bertemu di atas badannya membentuk hati.
    heart(v) {
        const c = v.spine[2], up = v.world && c.y - v.world.bounds.y < 175 ? -1 : 1;
        for (const s of [-1, 1]) v.cast.push({at: () => [v.spine[2].x, v.spine[2].y - up * 92], hold: 1.7, fat: .5, tag: 'hati', bend: s, more: {via: (a, b) => [a[0] + s * 118, a[1] - up * 62, b[0] + s * 58, b[1] - up * 84]}});
        v.news = 'sayang';
    }

    step(dt, v, world, speed) {
        const p = world.pointer, last = this.last, c = v.spine[2];
        this.last = [...p];
        for (const k of ['play', 'pounce', 'sulking', 'tickled', 'love', 'seen']) this[k] = Math.max(0, this[k] - dt);
        this.nudge -= dt;
        this.sulk = Math.max(0, this.sulk - dt * .02); this.trust = Math.max(0, this.trust - dt * .002);
        this.on = world.social !== false;
        if (!this.on || away(p) || !last || away(last) || v.grab) { this.look = null; this.stroke = this.over = this.wind = this.play = this.stare = 0; this.angle = null; return; }
        const step = Math.hypot(p[0] - last[0], p[1] - last[1]), moved = step > .5;
        const touch = Math.min(...v.spine.map(q => Math.hypot(q.x - p[0], q.y - p[1]))), d = Math.hypot(p[0] - c.x, p[1] - c.y);
        this.near = d;
        this.still = moved ? 0 : this.still + dt;

        // Elusan: penunjuk bergerak pelan bolak-balik di atas badannya.
        if (touch < TOUCH && moved && speed < 1500) { this.stroke = Math.min(900, this.stroke + step); this.over = .5; } else { this.over = Math.max(0, this.over - dt); this.stroke = Math.max(0, this.stroke - dt * (this.over > 0 ? 40 : 260)); }
        if (v.sleeping) { this.look = null; if (this.petting) v.mood.purr = .4; return; } // tidurnya tidak terganggu, hanya mendengkur
        if (this.petting) {
            this.trust = Math.min(1, this.trust + dt * .12); this.stare = 0; this.look = [...p]; this.seen = 1.2;
            if (speed > 900) this.tickle(v);
            if (this.sulk > 0 || this.sulking > 0) { if (this.sulking > 0) v.news = 'maaf'; this.sulk = this.sulking = 0; }
            v.mood.feel(this.tickled > 0 ? 'geli' : 'manja', .7);
            v.pause = Math.max(v.pause, .8); v.fear = v.flinch = 0;
            if (this.stroke > 620 && this.love <= 0) { this.love = 30; this.stroke = PETTED + 1; this.heart(v); }
            return;
        }
        if (this.tickled > 0) { v.mood.feel('geli', .4); return; }

        // Merajuk: membelakangi penunjuk dan menjauh pelan-pelan.
        if (this.sulk >= 1 && this.sulking <= 0 && !v.food && v.rage <= 0 && v.fear <= 0) { this.sulking = 9; this.sulk = .4; v.news = 'merajuk'; }
        if (this.sulking > 0) { this.look = [2 * c.x - p[0], 2 * c.y - p[1]]; this.play = this.wind = 0; v.mood.feel('merajuk', .4); return; }

        // Dikitari: ia mengikuti dengan pandangan, lalu mengejar.
        const a = Math.atan2(p[1] - c.y, p[0] - c.x);
        if (d > 45 && d < 320 && moved && this.angle !== null) this.wind += Math.atan2(Math.sin(a - this.angle), Math.cos(a - this.angle));
        this.angle = a; this.wind -= Math.sign(this.wind) * Math.min(Math.abs(this.wind), dt * 1.3);
        const free = !v.food && v.rage <= 0 && !v.quiet && !(v.work > v.t) && !v.watching;
        if (this.play <= 0 && Math.abs(this.wind) > TAU * 1.7 && free) {
            this.play = 8; this.caught = 0; this.pounce = 0; this.wind = 0; v.news = 'main';
            if (v.mode !== 'roam') { v.mode = 'roam'; v.rect = null; } v.left = Math.max(v.left, 10);
        }
        if (this.play > 0) {
            this.look = [...p]; this.wind = 0;
            if (!free) this.play = 0; else v.mood.feel('gembira', .5);
            if (this.pounce <= 0 && touch < 105) { // tepukan ringan; penunjuknya sendiri tidak pernah digeser
                this.pounce = 1.5; this.caught++;
                v.cast.push({at: () => this.last ?? p, hold: .16, fat: .8, tag: 'tepuk', splay: 15, root: 1});
                if (this.caught === 1) v.news = 'kena';
                if (this.caught >= 4) this.play = Math.min(this.play, .6);
            }
            if (this.play <= dt * 1.5) { this.play = 0; v.mood.feel('bangga', 2.6); }
            return;
        }

        // Melirik penunjuk yang bergerak di dekatnya; ditatap terlalu lama ia malu.
        if (d < 280 && moved && speed < this.limit) this.seen = 1.6;
        this.look = this.seen > 0 ? [...p] : null;
        if (d > 140 && d < 330 && speed > 1300 && v.fear <= 0 && v.mood.left <= 0) { v.mood.feel('waspada', 1.1); this.seen = 1.6; }
        this.stare = touch < TOUCH && !moved ? this.stare + dt : 0;
        if (this.stare > 2.2 && this.stare < 6 && !v.act?.swing) v.mood.feel('malu', .5);
        // Sesekali mencolek penunjuk yang lama diam di dekatnya.
        if (this.nudge <= 0 && free && this.still > 5 && this.still < 60 && d > 75 && d < 230) {
            this.nudge = 80 + 80 * this.rand(); this.seen = 2.5;
            const at = [p[0] + (c.x - p[0]) / d * 15, p[1] + (c.y - p[1]) / d * 15];
            for (const i of [0, 1]) v.cast.push({at: () => at, hold: .08, fat: .6, delay: i * .5, tag: 'colek', splay: 8, root: 1});
            v.mood.feel('usil', 2); v.news = 'colek';
        }
    }

    // Tujuan yang lahir dari hubungan ini, atau null. Hasil: [x, y, laju].
    goal(v) {
        const c = v.spine[2], p = this.last;
        if (this.petting) return null;
        if (this.play > 0 && p) { const h = v.trail?.[0] ?? v.spine[0], d = Math.hypot(p[0] - h.x, p[1] - h.y); return this.pounce > .9 || d < 58 ? null : [...p, clamp(d * 1.3, 90, 235)]; }
        if (this.sulking > 0 && p && this.near < 250) return [c.x + (c.x - p[0]) / (this.near || 1) * 150, c.y + (c.y - p[1]) / (this.near || 1) * 150, 62];
        return null;
    }
    get steering() { return this.petting || this.play > 0 || this.sulking > 0 && this.near < 250; }
}
