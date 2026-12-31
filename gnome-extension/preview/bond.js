// Hubungan Veno dengan orang di depannya. Yang diketahui hanya letak penunjuk dan kapan ia bergerak.
// Dikitari penunjuk ia mengejar, digulir ia kegelian, sering dikagetkan ia merajuk, dan lama ditinggal ia menyapa.
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const TOUCH = 36;        // penunjuk sedekat ini dari tulang punggungnya berarti menyentuh badannya
const away = p => p[0] < -900; // penunjuknya tidak ada

export class Bond {
    constructor(rand = Math.random) {
        Object.assign(this, {rand, on: true, look: null, seen: 0, wind: 0, angle: null, play: 0, pounce: 0, caught: 0, sulk: 0, sulking: 0,
            still: 0, nudge: 40 + 40 * rand(), stare: 0, tickled: 0, near: 0});
    }

    // Selama bermain, gerakan cepat tidak mengagetkannya.
    get limit() { return this.play > 0 || Math.abs(this.wind) > TAU * .6 ? Infinity : 650; }
    get busy() { return this.play > 0 || this.sulking > 0 || this.tickled > 0; }

    // Tersinggung sedikit demi sedikit; reda sendiri.
    hurt(n) { if (this.on) this.sulk = Math.min(1.6, this.sulk + n); }

    tickle(v) {
        if (!this.on || v.sleeping || v.grab) return;
        if (this.tickled <= 0) v.news = 'geli';
        this.tickled = 1.1; this.sulking = 0;
    }

    // Menyapa dengan ucapan dan suasana hati saja, tanpa menghentikan jalannya. what: kabar yang diucapkan.
    greet(v, what, mood = 'gembira') {
        if (!this.on || v.sleeping || v.grab || v.food || v.rage > 0) return;
        if (what === 'kembali' || what === 'pagi') v.mood.chain('meregang', 2.2, mood, 2.8); else v.mood.feel(mood, 2.8); // meregang dulu, seperti baru bangun
        v.news = what;
    }

    step(dt, v, world, speed) {
        const p = world.pointer, last = this.last, c = v.spine[2];
        this.last = [...p];
        for (const k of ['play', 'pounce', 'sulking', 'tickled', 'seen']) this[k] = Math.max(0, this[k] - dt);
        this.nudge -= dt;
        this.sulk = Math.max(0, this.sulk - dt * .02);
        this.on = world.social !== false;
        if (this.on && this.tickled > 0 && !v.sleeping && !v.grab) { v.mood.feel('geli', .4); return; }
        if (!this.on || away(p) || !last || away(last) || v.grab) { this.look = null; this.wind = this.play = this.stare = 0; this.angle = null; return; }
        const moved = Math.hypot(p[0] - last[0], p[1] - last[1]) > .5;
        const touch = Math.min(...v.spine.map(q => Math.hypot(q.x - p[0], q.y - p[1]))), d = Math.hypot(p[0] - c.x, p[1] - c.y);
        this.near = d;
        this.still = moved ? 0 : this.still + dt;

        if (v.sleeping) { this.look = null; return; } // tidurnya tidak terganggu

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
        if (this.play > 0 && p) { const h = v.trail?.[0] ?? v.spine[0], d = Math.hypot(p[0] - h.x, p[1] - h.y); return this.pounce > .9 || d < 58 ? null : [...p, clamp(d * 1.3, 90, 235)]; }
        if (this.sulking > 0 && p && this.near < 250) return [c.x + (c.x - p[0]) / (this.near || 1) * 150, c.y + (c.y - p[1]) / (this.near || 1) * 150, 62];
        return null;
    }
    get steering() { return this.play > 0 || this.sulking > 0 && this.near < 250; }
}
