// Otak dan fisika tubuh Veno: massa berserat tanpa wajah dan tanpa anggota tubuh (bentuknya di mass.js).
// Tubuh punya massa dan berat; gaya geraknya hanya ada selama akarnya mencengkeram kaca.
import {pointOnRect} from './rect.js';
import {Nest, LAIR, SWALLOW, WEAVE, spot} from './nest.js';
import {Mood} from './mood.js';
import {Visit, focused} from './visit.js';
import {Gait} from './gait.js';
import {Bond} from './bond.js';
import {Touch, gaps} from './touch.js';

const TAU = Math.PI * 2;
const STEP = .02;
const CLEAR = 78;        // sejauh ini badannya menjauh dari tulisan yang sedang diketik, dalam piksel
const ASIDE = 130;       // jarak badannya dari titik yang sedang dikerjakan
const SETTLE = 3;        // detik di satu jendela sebelum Veno menganggap Anda menetap di sana
const GRAVITY = 900;
const STRENGTH = 710;    // percepatan yang sanggup diberikan satu cengkeraman
export const REACH = 92;
const TEAR = REACH * 1.1; // lebih dari ini cengkeraman tercabut
const GAP = 19;          // jarak antar ruas punggung
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const turn = a => Math.atan2(Math.sin(a), Math.cos(a));
// Akar cengkeram: ruas tempat tumbuh, arah istirahat terhadap hadapan, tebal.
const ARMS = [[1, .5, .85], [1, -.75, 1], [2, 1.3, 1.1], [2, -1.6, .85], [3, 2.1, .9], [4, -2.4, 1.1], [5, 3, .85]];

// Tentakel penarik di depan, menurut simpangannya dari arah tujuan. Hanya merekalah yang memajukan badan; akar di samping menahan dan menyeimbangkan.
const TOWS = [-.34, .3, -.04];
// Satu ketukan jalan = satu putaran gelombang badan: memanjang sambil menjulur, lalu mengerut sambil menarik, disusul bagian belakangnya.
const LONGEST = 2.375, LAG = .95; // saat badannya paling panjang dan mulai mengerut; tertinggalnya gelombang di tiap ruas
const STRIDE = 80; // jangkauan penarik

// Celah sempit di antara dua jendela yang bersebelahan: [ujung masuk, ujung keluar], yang paling panjang lebih dulu.
export function slits(rects, b) {
    return gaps(rects).sort((p, q) => q.hi - q.lo - p.hi + p.lo).map(({axis, mid, lo, hi}) => {
        const [y, h] = axis === 'x' ? ['y', 'height'] : ['x', 'width'];
        return [Math.max(b[y] + 24, lo - 70), Math.min(b[y] + b[h] - 24, hi + 70)].map(q => axis === 'x' ? [mid, q] : [q, mid]);
    });
}

export class Symbiote {
    constructor(x, y, rand = Math.random) {
        Object.assign(this, {x, y, rand, t: 0, face: rand() * TAU, sleeping: false, curl: 0, food: null, grab: null,
            rect: null, s: 0, dir: 1, dwell: 0, fear: 0, flinch: 0, rage: 0, pause: 0, walk: 2, pulse: 0, lastPointer: null,
            mode: 'roam', left: 7, nest: null, corner: null, full: 0, ruin: null, ghost: null, news: null, work: 0, mood: new Mood(rand), pace: 0, phase: 0, bend: 0, heading: 0, hold: 1, trail: null, mid: null, quick: false,
            act: null, lastAct: null, next: 1.5, trips: 2, cast: [], carried: [0, 0],
            focus: null, since: -9, seat: null, typing: -9, caret: null, wrote: 0, dodge: null, began: -9, under: 1, curious: false, tugs: [], called: null, weave: 0, waver: 0, world: null, watching: false, plan: null, post: null,
            gait: new Gait(rand), bond: new Bond(rand), touch: new Touch(rand), gaze: [0, 0], tug: 0, lean: 0, tilt: 0, beat: 1, thrown: 0, fight: 0, clings: [], slit: null, afloat: 0, fling: null, impact: null});
        this.spine = Array.from({length: 6}, (_, i) => ({
            x: x - Math.cos(this.face) * GAP * (i - 2), y: y - Math.sin(this.face) * GAP * (i - 2), vx: 0, vy: 0}));
        this.arms = ARMS.map(([node, home, fat], i) => {
            const a = this.face + home, r = this.spine[node];
            return {node, home, fat, side: Math.sign(home), x: r.x + Math.cos(a) * 65, y: r.y + Math.sin(a) * 65,
                grip: true, open: 1, wait: 0, k: 1, time: .2, fx: 0, fy: 0, ox: 0, oy: 0, held: 0, seed: rand() * TAU + i};
        });
    }

    tows = TOWS.map(home => ({home, on: false, grip: false, k: 0, time: .2, held: 0, x: 0, y: 0, ox: 0, oy: 0, fx: 0, fy: 0}));

    // Arah tujuannya terhadap hadapan badan; ke sanalah seratnya meraba.
    get turnTo() { const g = this.gait.look, h = this.trail?.[0] ?? this.spine[0]; return g ? clamp(turn(Math.atan2(g[1] - h.y, g[0] - h.x) - this.heading), -1.3, 1.3) : 0; }
    get grips() { return this.arms.reduce((n, a) => n + (a.grip ? 1 : 0), 0); }
    // Tentakel penariknya sudah menempel, jadi ia tergantung di sana walau akarnya belum mencengkeram.
    get towed() { return this.gait.glide > 0 || this.gait.phase === 'tarik' && !!this.gait.line?.hit; }
    // Benar-benar lepas dari permukaan, bukan sekadar berganti pegangan.
    get adrift() { return !!this.fling || this.afloat > .08; }
    // Perekatnya butuh sesaat untuk mengeras: cengkeraman yang baru menempel belum sanggup menahan beban penuh.
    get stick() { return this.arms.reduce((n, a) => n + (a.grip ? Math.min(1, .3 + a.held / .22) : 0), 0); }
    feed(x, y) { this.food = {x, y, until: this.t + 12}; this.sleeping = false; this.pause = 0; }
    // Hanya letak kursor teksnya; selama mengetik Veno bersikap tenang.
    // Badan yang menutupi barisnya menyingkir. left: awal tulisannya di baris itu.
    type(x, y, left = x) { if (!this.quiet) this.began = this.t; this.typing = this.t; this.caret = [x, y]; this.wrote = left; }
    // Tempat Veno berada selama pengguna mengetik: menyingkir bila badannya menutupi tulisan, dan bila sedang usil (curious) mendekat ke kursornya. Null: tidak perlu ke mana-mana.
    _aside(b) {
        if (!this.quiet || !this.caret || this.act?.swing) return this.dodge = null;
        const c = this.spine[2], [x, y] = this.caret, near = p => p.x > this.wrote - CLEAR && p.x < x + CLEAR && Math.abs(p.y - y) < CLEAR, over = this.spine.some(near);
        const spot = [clamp(this.curious ? (this.wrote + x) / 2 : c.x, b.x + 60, b.x + b.width - 60), 0], low = y + 2.15 * CLEAR, high = y - 2.15 * CLEAR, down = low < b.y + b.height - 30, up = high > b.y + 30;
        if (!this.dodge) {
            if (!over && !(this.curious && this.t - this.began > .5)) return null;
            this.under = down && (c.y > y - 20 || !up) ? 1 : up ? -1 : 0;
        }
        if (!this.dodge || this.curious && (Math.abs(this.dodge[0] - spot[0]) > 8 || Math.abs(this.dodge[2] - y) > 30)) // barisnya memanjang atau berganti: ikut bergeser
            this.dodge = this.under ? [spot[0], this.under > 0 ? low : high, y] : [x + 2 * CLEAR < b.x + b.width - 30 ? x + 2 * CLEAR : this.wrote - 2 * CLEAR, clamp(y, b.y + 40, b.y + b.height - 40), y];
        return this.dodge;
    }
    get quiet() { return this.t - this.typing < 4; }
    get settled() { return this.t - this.since > SETTLE; }
    // Badannya sedang bergerak di tempat, jadi gambarnya tidak boleh dihemat.
    get lively() { const m = this.mood.now; return !this.sleeping && (this.bond.busy || this.adrift || m.sway + m.bounce + m.beat + m.shake > .12 || Math.abs(this.gait.pull) > .25 || Math.hypot(...this.gaze) > 3); }
    lash() { this.rage = 1.3; this.sleeping = false; }
    goHome() { this.mode = 'home'; this.sleeping = false; this.food = null; }
    // Selama agent bekerja ia berada di luar, supaya geraknya terlihat. Sarang yang belum jadi, robek, atau sedang ditelan dibereskan dulu.
    attend() {
        const {nest} = this;
        if (this.mode === 'roam') this.left = Math.max(this.left, 4);
        else if ((this.mode === 'nest' || this.mode === 'home') && !this.quiet && this.ghost === null && nest?.grow >= 1 && !nest.eaten && !nest.torn) { this.mode = 'roam'; this.left = 4; this.next = .4; this.rect = null; }
    }
    // Tempat Veno bekerja di layar. Badannya mendekat ke sana selagi modelnya berpikir, di samping titiknya dan tidak di atasnya, supaya aksi berikutnya tidak menunggu tentakel dari jauh.
    near(x, y, b, secs = 20) {
        const c = this.spine[2], dx = c.x - x, dy = c.y - y, d = Math.hypot(dx, dy) || 1, far = d < ASIDE || d > 2 * ASIDE;
        let at = far ? [x + dx / d * ASIDE, y + dy / d * ASIDE] : [c.x, c.y];
        const fit = ([p, q]) => [clamp(p, b.x + 60, b.x + b.width - 60), clamp(q, b.y + 60, b.y + b.height - 60)];
        at = fit(at);
        if (Math.hypot(at[0] - x, at[1] - y) < ASIDE * .7) at = fit([x + (x > b.x + b.width / 2 ? -ASIDE : ASIDE), at[1]]); // terjepit di tepi layar: pindah ke sisi yang lapang
        this.post = {at, until: this.t + secs}; this.sleeping = false; this.attend();
    }
    // Menelan sarangnya sendiri; massanya dibawa untuk menganyam sarang baru di pojok lain.
    eat() { if (this.nest && this.nest.grow >= 1) { this.mode = 'eat'; this.sleeping = false; } }
    // Sarangnya digesek dari satu titik ke titik lain. Hasil: berapa urat yang putus.
    tear(xa, ya, xb, yb, bounds) {
        const {nest} = this;
        if (!nest) return 0;
        const n = nest.cut(xa, ya, xb, yb, bounds), c = this.spine[2], p = nest.place(bounds);
        if (!n) return 0;
        this.bond.hurt(.02 * n);
        const home = this.mode !== 'roam' && Math.hypot(p.x + p.sx * LAIR - c.x, p.y + p.sy * LAIR - c.y) < 150;
        this.seen = home;
        if (home) { this.sleeping = false; if (this.rage < .4) this.lash(); this.news ??= 'robek'; }
        if (nest.torn > .55) {
            nest.collapse();
            this.ruin = nest; this.nest = this.lair = null; this.full = 0;
            this.corner = (nest.corner + 1 + Math.floor(this.rand() * 3)) % 4;
            if (home) { // kabur dari reruntuhan
                this.mode = 'roam'; this.left = 6 + 4 * this.rand(); this.rect = null; this.rage = 0;
                this.fear = 1.5; this.away = [p.sx * .7, p.sy * .7]; this.news = 'runtuh';
            } else { this.ghost = nest.corner; if (this.mode !== 'roam') this.mode = 'home'; }
        }
        return n;
    }
    grabAt(x, y) {
        const near = this.spine.map((n, i) => [Math.hypot(n.x - x, n.y - y), i]).sort((a, b) => a[0] - b[0])[0];
        if (near[0] > 32) return false;
        this.grab = {x, y, px: x, py: y, vx: 0, vy: 0, node: near[1], t: 0, bout: .2, hard: false, next: .1, lean: [0, 0], most: 48, flee: [this.rand() * TAU, 2.5]};
        return true;
    }
    release() {
        if (!this.grab) return;
        const c = this.spine[2];
        const v = Math.hypot(c.vx, c.vy);
        this.bond.hurt(v > 500 ? .45 : .05); // dilempar, bukan diletakkan
        this.grab = null; if (v > 320) this.fling = {t: 0, lines: null};
        for (const k of this.clings.splice(0)) k.off = true; // pegangannya ikut terlepas
    }

    // world: {pointer: [x,y], rects: [{id,x,y,width,height}], bounds: rect}
    step(dt, world) {
        const [mx, my] = world.pointer, l = this.lastPointer;
        const speed = l && l[0] > -900 && mx > -900 ? Math.hypot(mx - l[0], my - l[1]) / dt : 0;
        this.lastPointer = [mx, my];
        const dx = this.x - mx, dy = this.y - my, d = Math.hypot(dx, dy) || 1;
        this.world = world;
        this.bond.step(dt, this, world, speed);
        if (world.startle !== false && !this.grab && !this.sleeping && d < 140 && speed > this.bond.limit && this.fear <= 0) {
            this.bond.hurt(.3);
            this.flinch = .22; this.fear = 1.6; this.away = [dx / d, dy / d];
            if (this.mode === 'nest' || this.mode === 'weave' || this.mode === 'eat') { this.fear = 0; this.lash(); } // mempertahankan sarang
        }
        this.touch.step(dt, this, world);
        this._notice(world);
        this._carry(dt, world);
        const n = Math.max(1, Math.ceil(dt / STEP - 1e-6));
        for (let i = 0; i < n; i++) this._sub(dt / n, world);
    }

    // Aplikasi yang dipakai berganti. Ia menunggu sampai menetap; bolak-balik sebentar tidak digubris.
    _notice(world) {
        const {rand} = this, r = focused(world);
        if (r.id !== this.focus) { this.since = this.focus === null ? -9 : this.t; this.focus = r.id; }
        if (!this.settled || this.seat === r.id) return;
        const first = this.seat === null;
        this.seat = r.id;
        if (first || r.id === 'screen' || this.sleeping || this.grab || this.food || this.rage > 0) return;
        if (this.mode === 'roam') { if (!this.act) this.next = Math.min(this.next, .3); return; }
        if (this.mode !== 'nest' || this.quiet || this.nest.torn > 0) return;
        const luck = rand(), c = this.spine[2];
        if (luck < .4) { this.mode = 'roam'; this.left = 5 + 5 * rand(); this.next = .2; this.rect = null; } // keluar mendatangi
        else if (luck < .75) { // hanya menjulurkan tentakel ke arahnya
            const dx = clamp(c.x, r.x, r.x + r.width) - c.x, dy = clamp(c.y, r.y, r.y + r.height) - c.y, d = Math.hypot(dx, dy);
            const a = d > 30 ? Math.atan2(dy, dx) : Math.atan2(r.y + r.height / 2 - c.y, r.x + r.width / 2 - c.x), l = clamp(d, 150, 260);
            const x = c.x + Math.cos(a) * l, y = c.y + Math.sin(a) * l;
            this.cast.push({at: () => [x + 7 * Math.sin(this.t * 2.6), y + 7 * Math.cos(this.t * 2)], hold: 1.3, fat: .8, tag: 'intip', splay: 9});
            this.mood.feel('penasaran', 2.5);
        }
    }

    // Menempel sungguhan: jendelanya digeser, tubuhnya ikut terbawa; badan dan ekornya sedikit tertinggal.
    _carry(dt, world) {
        const {act} = this;
        if (!act) return;
        const held = act.attached, by = act.follow(world, this.settled);
        if (!by) { this._leave(1.5); if (held) { this.flinch = .3; this.mood.feel('bingung', 1.8); } return; }
        const [dx, dy] = by, q = act.swing;
        if (q) { // bandulnya terdorong hanya saat laju jendelanya berubah
            const old = q.pull ?? 0;
            q.pull = old + (dx / dt - old) * .35;
            q.w -= clamp((q.pull - old) / (q.rope + 55), -1.5, 1.5) * Math.cos(q.a);
        }
        if (!held || !dx && !dy) return;
        for (const p of [...this.trail ?? [], ...this.last ?? [], ...this.mid ? [this.mid] : []]) { p.x += dx; p.y += dy; }
        for (const m of this.arms) { m.x += dx; m.y += dy; m.ox += dx; m.oy += dy; m.fx += dx; m.fy += dy; }
        for (const m of this.tows) { m.x += dx; m.y += dy; m.ox += dx; m.oy += dy; m.fx += dx; m.fy += dy; }
        const top = act.swing ? 0 : 2;
        this.spine.forEach((p, i) => { const k = 1 - .1 * Math.abs(i - top); p.x += dx * k; p.y += dy * k; });
        this.carried[0] += dx; this.carried[1] += dy;
    }
    _leave(next) { if (this.act) { this.act.over = true; this.lastAct = this.act.kind; this.act = null; this.trail = this.last = null; } this.next = next; }

    _sub(dt, world) {
        this.t += dt;
        for (const k of ['flinch', 'fear', 'rage', 'pulse']) this[k] = Math.max(0, this[k] - dt * (k === 'pulse' ? 3.5 : 1));
        const tight = this.sleeping ? 1 : this.flinch > 0 ? .8 : this.mode === 'nest' && !this.food && this.rage <= 0 ? .3 : 0;
        this.curl += (tight - this.curl) * (1 - Math.exp(-dt * (this.flinch > 0 ? 22 : 4)));
        this._struggle(dt, world.bounds); this._fly(dt, world.bounds);
        this._mind(dt, world);
        this._body(dt, world);
        this._arms(dt, world.bounds);
        const c = this.spine[2], f = 1 - Math.exp(-dt * 30);
        this.x += (c.x - this.x) * f; this.y += (c.y - this.y) * f;
    }

    // Dipegang: ia meronta dalam sentakan-sentakan dan makin lama makin lelah. Tentakelnya menancap ke arah ia ingin lari, atau ke belakang bila tetikusnya menyeret,
    // lalu ototnya memendek dan menarik badannya menjauhi tangan. g.lean: sejauh apa badannya berhasil ditahan dari tetikus. Yang ditarik melebihi kekuatannya tercabut, dan badannya tersentak ikut.
    _struggle(dt, b) {
        const {grab: g, rand} = this, c = this.spine[2];
        if (!g) { this.fight *= Math.exp(-dt * 6); return; }
        const soft = 1 - Math.exp(-dt * 14); g.t += dt;
        g.vx += ((g.x - g.px) / dt - g.vx) * soft; g.vy += ((g.y - g.py) / dt - g.vy) * soft; g.px = g.x; g.py = g.y;
        const drag = Math.hypot(g.vx, g.vy), speed = Math.max(drag, Math.hypot(c.vx, c.vy)), worn = 1 - .45 * Math.min(1, g.t / 14);
        if ((g.bout -= dt) <= 0) { g.hard = !g.hard; g.bout = g.hard ? .8 + 1.1 * rand() : .2 + .6 * rand() * (2 - worn); }
        this.fight += (Math.max(g.hard ? worn : .12, clamp((speed - 160) / 500, 0, 1)) - this.fight) * (1 - Math.exp(-dt * 10));
        const {clings} = this, heave = worn * (.5 + .5 * this.fight) * (1 + .3 * this.fight * Math.sin(g.t * 11)); let sx = 0, sy = 0, sum = 0;
        for (const k of [...clings]) {
            const p = this.spine[k.node], dx = k.x - p.x, dy = k.y - p.y, d = Math.hypot(dx, dy) || 1;
            k.left -= dt;
            if (!k.hit) { k.x = clamp(k.x + c.vx * dt * .85, b.x + 10, b.x + b.width - 10); k.y = clamp(k.y + c.vy * dt * .85, b.y + 10, b.y + b.height - 10); } // dilempar dari badan yang bergerak, jadi terbawa lajunya sampai menancap
            else {
                k.rest = Math.max(44, (k.rest ?? d * .85) - 90 * this.fight * dt); k.held = (k.held ?? 0) + dt;
                const hx = k.x - g.x, hy = k.y - g.y, h = Math.hypot(hx, hy) || 1, more = Math.max(0, h - k.rest), w = 1.25 * heave * Math.min(1, k.held / .08);
                sx += hx / h * more * w; sy += hy / h * more * w; sum += w; k.strain = (k.strain ?? 0) + dt * (more / (230 * worn)) ** 2;
                if (d > k.rest) { const f = Math.min(5200, (d - k.rest) * 40) * dt / d; p.vx += dx * f; p.vy += dy * f; } // badannya ikut terulur ke tumpuannya
            }
            const spent = k.left <= 0 && (k.left < -1 || clings.some(o => o !== k && o.hit)); // lelah: dilepas sesudah ada pegangan lain
            if (k.off || spent || k.strain > k.grit || d > 520 || k.hit && d < 24) { k.off = true; clings.splice(clings.indexOf(k), 1); }
        }
        g.most = Math.max(48, Math.min(180, 48 + .2 * drag), 48 + (g.most - 48) * Math.exp(-dt * 1.1)); // sesudah dihentak ia masih bertahan jauh dari tetikus, lalu kalah pelan-pelan
        const lx = sx / (1 + sum), ly = sy / (1 + sum), l = Math.hypot(lx, ly) || 1, most = Math.min(1, g.most / l), quick = 1 - Math.exp(-dt * (sum ? 16 : 11));
        g.lean[0] += (lx * most - g.lean[0]) * quick; g.lean[1] += (ly * most - g.lean[1]) * quick;
        if ((g.flee[1] -= dt) <= 0) g.flee = [g.flee[0] + (1.4 + 2 * rand()) * (rand() < .5 ? -1 : 1), 2 + 1.8 * rand()]; // mencoba lari ke arah lain
        const fast = drag > 140;
        if ((g.next -= dt) > 0 || clings.length > 2 || this.fight < .45 && clings.length) return;
        g.next = fast ? .07 + .1 * rand() : .16 + .3 * rand();
        const a = fast ? Math.atan2(-g.vy, -g.vx) + (rand() - .5) * 1.1 : g.flee[0] + (rand() - .5) * 1.2, far = (fast ? 110 : 95) + 60 * rand(), ux = Math.cos(a), uy = Math.sin(a);
        let node = 0, best = -Infinity; this.spine.forEach((q, i) => { const s = (q.x - c.x) * ux + (q.y - c.y) * uy; if (i !== g.node && s > best) { best = s; node = i; } }); // ruas yang paling dekat ke tumpuannya
        const p = this.spine[node], k = {x: clamp(p.x + ux * far, b.x + 10, b.x + b.width - 10), y: clamp(p.y + uy * far, b.y + 10, b.y + b.height - 10), node, left: 1.3 + 1.3 * rand(), grit: .4 + .5 * rand(), hit: false, off: false};
        clings.push(k);
        this.cast.push({at: () => [k.x, k.y], hold: 9, fat: .7, tag: 'ronta', splay: 15, root: node, on: () => { k.hit = true; }, until: () => k.off, more: {fast: fast ? 3.4 : 2.6, lost: () => { k.off = true; }}});
    }

    // Dilempar: ia melayang dulu mengikuti lajunya, lalu melontarkan dua tentakel ke depan, mengerem di sana seperti pada karet, dan mendarat tergencet.
    _fly(dt, b) {
        this.afloat = this.grips < 2 && !this.towed && !this.act?.swing ? this.afloat + dt : 0;
        const {fling: f, spine} = this, c = spine[2]; if (!f) return;
        const v = Math.hypot(c.vx, c.vy), done = () => { for (const k of f.lines ?? []) k.off = true; this.fling = null; };
        if (this.grab || this.sleeping) { done(); return; }
        f.t += dt; const held = f.lines?.filter(k => k.hit && !k.off) ?? [];
        if (f.t < (f.lines ? .9 : .5) && v > 190) for (const m of this.arms) { m.grip = false; m.held = 0; m.k = 0; m.wait = Math.max(m.wait, .05); }
        if (!f.lines && f.t > .1) f.lines = [-1, 1].map((side, i) => {
            const s = .5 + .14 * i, w = side * (40 + 26 * this.rand()), k = {hit: false, off: false, rest: 0, x: clamp(c.x + c.vx * s - c.vy / (v || 1) * w, b.x + 10, b.x + b.width - 10), y: clamp(c.y + c.vy * s + 450 * s * s + c.vx / (v || 1) * w, b.y + 10, b.y + b.height - 10)};
            this.cast.push({at: () => [k.x, k.y], hold: 3, fat: .8, tag: 'tangkap', splay: 17, delay: i * .07, root: i * 2, on: () => { k.hit = true; k.rest = Math.hypot(k.x - this.spine[2].x, k.y - this.spine[2].y) * .8; this.tugs.push([k.x - this.spine[2].x, k.y - this.spine[2].y, 1]); }, until: () => k.off, more: {fast: 2.8}});
            return k;
        });
        for (const k of held) {
            const x = k.x - c.x, y = k.y - c.y, d = Math.hypot(x, y) || 1, ahead = x * c.vx + y * c.vy > 0, pull = Math.min(2400, Math.max(0, d - k.rest) * (15 + 45 * Math.max(0, f.t - .4))) * dt / d, slow = 1 - Math.exp(-dt * (1.7 + 2.2 * Math.max(0, f.t - .45))); k.rest = Math.max(34, k.rest - 90 * dt); if (!ahead && d > 60 && f.t > .55 && held.filter(q => !q.off).length > 1) { k.off = true; continue; } // sudah terlewati: dilepas, bukan diseret di belakang badannya
           
            for (const p of spine) { p.vx += x * pull - p.vx * slow; p.vy += y * pull - p.vy * slow; }
        }
        if (f.t > 2 || f.t > .35 && v < 90 || !held.length && f.t > .9) { this.impact ??= [0, 1, clamp(f.top / 1100, .25, .8)]; done(); }
        else f.top = Math.max(f.top ?? 0, v);
    }

    // Jarak satu ketukan. Makin cepat, makin panjang langkahnya.
    get wave() { return (48 + this.pace * .32) * this.beat; }

    // Tentakel depan bergantian menjulur ke arah tujuan, menempel, lalu badannya ditarik mendekat. Begitu kepalanya sampai, ia dilepas dan menjulur lagi;
    // tidak pernah tertinggal menyapu ke samping seperti dayung. aim: arah tujuan, atau null. tug: kuatnya tarikan saat ini, 0 sampai 1.
    _haul(dt, aim, far, b) {
        const {tows, heading, quick} = this, h = this.spine[0], c = Math.cos(heading), s = Math.sin(heading), along = m => (m.x - h.x) * c + (m.y - h.y) * s;
        const long = Math.min(quick ? STRIDE * 1.45 : STRIDE, Math.max(38, far + 24));
        this.tug = 0;
        for (const m of tows) if (m.grip) {
            const ahead = along(m);
            m.held += dt;
            if (ahead < 15 || Math.hypot(m.x - h.x, m.y - h.y) > long * 1.6 || aim === null && m.held > .7) { m.grip = false; m.on = false; } else if (aim !== null) this.tug = Math.max(this.tug, Math.min(1, m.held / .1) * clamp((ahead - 8) / 30, 0, 1));
        } else if (m.on) {
            m.k = Math.min(1, m.k + dt / m.time);
            const u = m.k * m.k * (3 - 2 * m.k), near = Math.sin(Math.PI * m.k) * .25; // ditarik mendekat ke kepala di tengah ayunannya
            m.x = m.ox + (m.fx - m.ox) * u; m.y = m.oy + (m.fy - m.oy) * u;
            m.x += (h.x - m.x) * near; m.y += (h.y - m.y) * near;
            const feel = quick ? 0 : Math.sin(Math.PI * m.k) * (9 * m.sway + 5 * Math.sin(m.k * 9 + m.sway * 3)); // jalannya melengkung, ujungnya meraba sebelum menempel
            m.x -= s * feel; m.y += c * feel;
            if (m.k >= 1) { m.grip = true; m.held = 0; }
        }
        this.thrown += dt;
        if (aim === null || tows.some(m => m.on && !m.grip)) return;
        const go = quick ? .13 : .34, spin = this.pace * TAU / this.wave, due = LONGEST - .2 - spin * go; // berangkat lebih awal, supaya menempel tepat saat badannya paling panjang
        const start = !tows.some(m => m.on) && (this.pace < 14 || this.thrown > .9), pivot = Math.abs(turn(aim - heading)) > .9; // baru berangkat, atau berputar di tempat: tidak menunggu ketukan
        if (start || pivot) { if (tows.some(m => m.grip && along(m) > long * .6)) return; if (start) this.phase += turn(due - this.phase); }
        else { const late = turn(this.phase - due); if (late < 0 || late > 1.4 || this.thrown < .5 * TAU / Math.max(1, spin)) return; }
        this.thrown = 0; this.beat = .87 + .26 * this.rand(); // tidak ada dua ketukan yang persis sama
        const m = tows.reduce((a, q) => q.on ? a : !a || q.idle > a.idle ? q : a, null);
        for (const q of tows) q.idle = q.on ? 0 : (q.idle ?? 0) + 1;
        if (!m) return;
        const a = heading + clamp(turn(aim - heading), -.95, .95) + m.home, lead = Math.min(this.pace * go, Math.max(0, 150 - long)); // sisa laju sesudah melesat tidak memperpanjang jangkauannya
        Object.assign(m, {on: true, grip: false, sway: (this.rand() < .5 ? -1 : 1) * (.6 + .6 * this.rand()), k: 0, time: go, held: 0, idle: 0, fx: clamp(h.x + Math.cos(a) * long + c * lead, b.x + 6, b.x + b.width - 6), fy: clamp(h.y + Math.sin(a) * long + s * lead, b.y + 6, b.y + b.height - 6)});
        if (Math.hypot(m.x - h.x, m.y - h.y) > 40) { m.x = h.x; m.y = h.y; } // sudah lama terserap: keluar dari kepala
        m.ox = m.x; m.oy = m.y;
    }

    // Mengembara sebentar, menganyam sarang di pojok, mendekam, menelan sarangnya, lalu pindah ke pojok lain.
    _mind(dt, world) {
        const {rand} = this, core = this.spine[2], b = world.bounds;
        if (this.ruin && !this.ruin.step(dt)) this.ruin = null;
        if (!this.nest && this.ghost === null) {
            const right = core.x > b.x + b.width / 2 ? 1 : 0, low = core.y > b.y + b.height / 2 ? 2 : 0;
            if (this.mode !== 'roam') this.nest = new Nest(this.corner ?? (right | low), rand);
        }
        this.lair = null;
        if (this.nest || this.ghost !== null && this.mode !== 'roam') { // ghost: pojok yang ia kira masih ada sarangnya
            this.nest?.step(dt);
            const q = spot(this.nest?.corner ?? this.ghost, b), [u, v] = this._work(dt, q);
            this.lair = [q.x + q.sx * (LAIR + u), q.y + q.sy * (LAIR + v)];
            this.outward = Math.atan2(q.sy, q.sx);
        }
        const idle = !this.food && !this.grab && this.fear <= 0 && !this.bond.steering;
        // Selama di luar ia sesekali mendatangi jendela yang sedang dipakai; waktu pulangnya menunggu ia selesai.
        const able = this.mode === 'roam' && !this.dodge && idle && !this.sleeping && this.flinch <= 0 && this.rage <= 0;
        if (this.act && (!able || this.act.over)) this._leave(!able ? 4 : this.plan ? .2 + .5 * rand() : 1.5 + 2.5 * rand());
        else if (able && !this.act && !this.post && (this.next -= dt) <= 0 && (this.settled || this.plan)) {
            const own = this.plan?.(world); // kegiatan yang ditentukan dari luar, misalnya bermain di jendela Veno
            if (own) { this.act = own; return this._feel(dt); }
            const {id} = focused(world), wall = !this.quiet && id !== 'screen' && this.called === id && rand() < .28; // batas layar baru dituju setelah jendela yang dipakai didatangi
            this.act = new Visit(world, core, this.lastAct, rand, this.quiet ? this.caret : null, wall);
            this.called = id;
        }
        if (idle && !this.sleeping && !this.act && !(this.curious && this.quiet)) this.left -= dt;
        const away = this.lair ? Math.hypot(this.lair[0] - core.x, this.lair[1] - core.y) : 0;
        if (this.mode === 'roam') { if (this.left <= 0 && idle) this.mode = 'home'; }
        else if (this.ghost !== null) {
            if (away < 45) { this.ghost = null; this.mode = 'roam'; this.left = 4; this.pause = 2.4; this.rect = null; this.news = 'hilang'; this.mood.feel('bingung', 2.6); }
        } else if (this.mode === 'home') { if (this.lair && away < 45) this.mode = this.nest.eaten > 0 ? 'eat' : this.nest.grow < 1 ? 'weave' : 'nest', this.left = 13 + 10 * rand(); }
        else if (away > 130) this.mode = 'home'; // terseret atau tergoda makanan: pulang lagi
        else if (this.mode === 'weave') {
            this.nest.grow = Math.min(1, this.nest.grow + dt / WEAVE); this.full = Math.max(0, this.full - dt / WEAVE);
            if (this.nest.grow >= 1) { this.nest.proof = 0; this.mood.feel('bangga', 2.6); this.mode = 'nest'; this.left = 10 + 8 * rand(); this.trips = 2 + Math.floor(rand() * 2); }
        } else if (this.mode === 'eat') {
            if (idle && !this.nest.cords.some(c => c.pull > 0)) { this.nest.eaten = Math.min(1, this.nest.eaten + dt / SWALLOW); this.full = Math.max(this.full, this.nest.eaten); }
            if (this.nest.eaten >= 1) {
                this.corner = (this.nest.corner + 1 + Math.floor(rand() * 3)) % 4; // selalu pojok yang berbeda
                this.nest = this.lair = null; this.mode = 'roam'; this.left = 8 + 8 * rand(); this.rect = null;
                this.mood.feel('senang', 2.4);
            }
        } else if (this.nest.torn > 0 && this.nest.quiet > 2.2 && idle && !this.sleeping) { // menambal yang robek
            if (!this.seen) { this.news = 'rusak'; this.seen = true; }
            if (!this.nest.mend(dt) || this.nest.torn <= 0) this.news = 'tambal';
            this.left = Math.max(this.left, 12);
        } else if (this.left <= 0 && idle && !this.sleeping && !this.quiet) { // bosan: keluar dulu beberapa kali, baru pindah rumah
            if (this.trips-- > 0) { this.mode = 'roam'; this.left = 5 + 5 * rand(); this.next = .4; this.rect = null; }
            else this.mode = 'eat';
        }

        this._feel(dt);
    }
    // Mengerjakan sarangnya: melempar tiap urat dengan tentakelnya, dan menggigitnya saat menelan. Hasil: ke mana badannya condong selagi bekerja.
    _work(dt, q) {
        const {nest, spine: [h, n]} = this, sway = this.busyAt ??= [0, 0]; let to = [0, 0];
        if (nest) {
            const m = [(h.x + n.x) / 2, (h.y + n.y) / 2], k = 1 - Math.exp(-dt * 7); nest.mouth[0] += ((m[0] - q.x) * q.sx - nest.mouth[0]) * k; nest.mouth[1] += ((m[1] - q.y) * q.sy - nest.mouth[1]) * k;
            const weave = this.mode === 'weave', eat = this.mode === 'eat', now = weave ? nest.grow : nest.eaten, out = weave ? 26 + 26 * Math.min(1, now / .25) : eat ? 34 : 0; // bekerja agak ke luar, supaya uratnya terlihat ditarik dan tidak tertutup badannya
            to = [out, out];
            const place = f => () => { const s = nest.place(this.world.bounds), [u, v] = f(); return [s.x + s.sx * u, s.y + s.sy * v]; };
            if (weave) {
                for (const c of nest.news.splice(0)) { const e = c.pts.at(-1); this.tugs.push([(e[0] - LAIR) * q.sx, (e[1] - LAIR) * q.sy, .8]); } // uratnya mendarat: badannya tersentak ke sana
                if (now < .15 && !nest.smeared) { // mengoleskan kerak sepanjang kedua tepi layar dengan dua tentakel
                    nest.smeared = true;
                    for (const flip of [0, 1]) this.cast.push({at: place(() => nest.smear(flip)), hold: 9, fat: .75, tag: 'anyam', splay: 13, root: flip, until: () => { const stop = this.nest !== nest || this.mode !== 'weave' || nest.grow > .17; if (stop && nest.grow < .1) nest.smeared = false; return stop; }, more: {fast: 1.5}});
                }
            }
            let led = -1;
            if (weave || eat) for (const c of nest.cords) {
                const from = weave ? c.at : c.eat, end = from + (weave ? c.span : c.chew); if (c.kind !== 'main' || now < from || now >= end) continue;
                const p = weave ? nest.tip(c) : nest.grip(c), d = Math.hypot(p[0] - LAIR, p[1] - LAIR) || 1, far = weave ? 64 : 40, done = (now - from) / (end - from);
                if (eat || done > led && done < .9) { led = done; to = [out + clamp((p[0] - LAIR) / d * far, -12, far), out + clamp((p[1] - LAIR) / d * far, -12, far)]; } // menganyam: badannya terayun mengantar urat yang paling dekat ke dindingnya
                if (c.thrown === this.mode) continue;
                c.thrown = this.mode;
                this.cast.push({at: () => { const s = nest.place(this.world.bounds), [u, v] = weave ? nest.tip(c) : nest.grip(c); return [s.x + s.sx * u, s.y + s.sy * v]; }, hold: 9, fat: .62, tag: 'anyam', splay: 9, root: c.i % 2,
                    until: () => this.nest !== nest || (weave ? this.mode !== 'weave' && (c.thrown = null, true) || nest.grow >= c.at + c.span : this.mode !== 'eat' || nest.eaten >= c.eat + c.chew * .34), more: {fast: 1.9}});
            }
            // Sarangnya baru jadi: ia menarik dua urat terluar untuk menguji kekuatannya, lalu melepasnya sampai bergetar.
            if (this.mode === 'nest' && nest.proof < 2 && !nest.torn && !this.cast.length && !nest.testing) {
                const c = nest.cords.filter(o => o.kind === 'main').at(-1 - nest.proof++); nest.testing = true;
                this.cast.push({at: place(() => nest.middle(c)), hold: .95, fat: .7, tag: 'anyam', splay: 10, root: nest.proof % 2, until: () => { const stop = this.nest !== nest || this.mode !== 'nest' || nest.torn > 0; if (stop) c.held = nest.testing = false; return stop; },
                    more: {fast: 1.6, tune: a => { if (a.phase === 'hold' && a.hold > .06) { c.held = true; c.pull = Math.min(1, a.held / .5) ** 1.5; nest.live = nest.t; } else if (c.held) { c.held = nest.testing = false; nest.twang(c); } }}});
            }
            // Sesekali satu urat bergetar selagi ia mendekam.
            if (this.mode === 'nest' && !this.sleeping && !nest.torn && (nest.itch -= dt) <= 0) { nest.itch = 5 + 6 * this.rand(); const list = nest.cords.filter(c => c.kind === 'main').slice(-4); nest.twang(list[Math.floor(this.rand() * list.length)]); }
        }
        const f = 1 - Math.exp(-dt * 2.2); sway[0] += (to[0] - sway[0]) * f; sway[1] += (to[1] - sway[1]) * f;
        return sway;
    }
    _feel(dt) {
        const [mx, my] = this.lastPointer, moved = mx !== this.seenX || my !== this.seenY;
        this.seenX = mx; this.seenY = my;
        this.mood.step(dt, this, moved);
    }

    // Merayap seperti siput: kepala memilih arah dan berbelok perlahan, badan menyusuri jalurnya persis.
    // Gelombang otot merambat dari depan ke ekor: tiap ruas bergantian menjulur dan mencengkeram diam.
    _crawl(dt, world) {
        const {spine} = this, core = spine[2], head = spine[0];
        if (this.act?.swing) return this._hang(dt);
        const free = !this.grab && !this.sleeping && this.flinch <= 0 && this.rage <= 0;
        const settled = this.lair && this.mode !== 'roam' && !this.food && this.fear <= 0;
        let goal = null, top = 0, drift = settled ? this.lair : null;
        this.quick = !!this.food || this.fear > 0;
        if (free) {
            if (this.fear > 0) { goal = [core.x + this.away[0] * 150, core.y + this.away[1] * 150]; top = 330; }
            else if (settled) { if (Math.hypot(this.lair[0] - core.x, this.lair[1] - core.y) > 40) { goal = this.lair; top = this.mode === 'home' ? 130 : 60; } }
            else if (this.bond.steering) { const q = this.bond.goal(this); if (q) { goal = q; top = q[2]; this.quick = this.bond.play > 0; } }
            else if (!this.food && this._aside(world.bounds)) { // tulisan pengguna didahulukan: menyingkir, lalu menunggu di sana
                if (this.act) this._leave(2);
                const [x, y, line] = this.dodge, tight = this.under ? Math.max(0, 1.7 * CLEAR - (core.y - line) * this.under) : 0; // terlalu dekat ke barisnya: menjauh dulu, baru menyamping
                if (!tight && Math.hypot(x - core.x, y - core.y) < 150) drift = this.dodge; // sudah dekat: bergeser halus bersama tulisannya, tidak berputar-putar
                else { goal = [x, clamp(y + tight * this.under, world.bounds.y + 24, world.bounds.y + world.bounds.height - 24)]; top = 190; }
            }
            else if (this.post && !this.food) { // bekerja di layar: makin jauh makin laju
                if (this.act) this._leave(2);
                const {at} = this.post, d = Math.hypot(at[0] - core.x, at[1] - core.y);
                this.pause = 0;
                if (d > 45) { goal = at; top = clamp(d * 1.6, 130, 560); this.quick = d > 160; }
            }
            else if (this.act) { const q = this.act.step(dt, this); this.pause = 0; if (this.act.swing) return this._hang(dt); if (q) { goal = q; top = q[2]; } }
            else {
                this.walk -= dt;
                if (this.walk <= 0) { this.pause = this.food ? 0 : .8 + 2 * this.rand(); this.walk = this.pause + 3 + 5 * this.rand(); } // merayap, lalu diam mengintai
                this.pause = Math.max(0, this.pause - dt);
                if (this.food || this.pause <= 0) { goal = this._goal(world); top = this.food ? 270 : this.slit ? 92 : 58; }
            }
        }
        const {gait} = this;
        if (!free) { gait.drop(); gait.idle(dt, this); }
        else if (goal && (!settled || this.mode === 'home')) { const q = gait.step(dt, this, goal, top); goal = q; top = q[2]; this.quick ||= gait.phase === 'tarik'; }
        else gait.idle(dt, this);
        // Terseret atau lepas dari permukaan: badannya lemas, jalurnya dimulai lagi dari letaknya sekarang.
        const slip = this.trail ? Math.hypot((this.mid?.x ?? core.x) - core.x, (this.mid?.y ?? core.y) - core.y) : 99;
        if (this.grab || this.adrift || this.flinch > 0 || slip > 55) { this.trail = null; this.last = null; }
        const swell = Math.min(1, this.pace / 45), amp = (this.quick ? 2.6 : 1.7) * swell; // badannya mengalir: yang bergantian seratnya, bukan panjang badannya
        if (!this.trail) {
            const n = Math.hypot(head.x - spine[1].x, head.y - spine[1].y) || 1, e = spine[5], w = Math.hypot(spine[4].x - e.x, spine[4].y - e.y) || 1;
            this.heading = Math.atan2(head.y - spine[1].y, head.x - spine[1].x);
            this.trail = [{x: head.x + (head.x - spine[1].x) / n * 12, y: head.y + (head.y - spine[1].y) / n * 12}, ...spine.map(p => ({x: p.x, y: p.y})),
                {x: e.x + (e.x - spine[4].x) / w * 90, y: e.y + (e.y - spine[4].y) / w * 90}];
        }
        const {trail} = this, lead = trail[0];
        let want = 0;
        const slung = gait.phase === 'tarik', loose = this.grab || this.adrift || this.flinch > 0;
        if (loose || slung || gait.phase === 'lontar') { for (const m of this.tows) m.on = m.grip = false; this.tug = slung ? 1 : 0; } // yang menarik adalah belalainya
        else this._haul(dt, goal ? Math.atan2(goal[1] - lead.y, goal[0] - lead.x) : null, goal ? Math.hypot(goal[0] - lead.x, goal[1] - lead.y) : 0, world.bounds);
        if (goal) {
            const dx = goal[0] - lead.x, dy = goal[1] - lead.y, d = Math.hypot(dx, dy);
            const roam = this.touch.slot ? .04 : this.quick ? .1 : .3, aim = Math.atan2(dy, dx) + roam * Math.sin(this.t * .8) * Math.min(1, d / 120); // mengendus kiri kanan
            let off = turn(aim - this.heading); if (this.dodge && this.under && Math.abs(off) > .9 && dy * this.under > -50) off = Math.abs(off) * (Math.cos(this.heading) * this.under >= 0 ? 1 : -1); // berbalik selalu lewat sisi yang menjauhi tulisan pengguna
            const tight = Math.max(16, Math.min(this.quick ? 32 : 58, d * .45));
            const climb = 1 + .28 * Math.sin(this.heading); // memanjat lebih berat daripada turun
            want = top * climb * Math.min(1, (d + 12) / 50) * (.55 + .45 * Math.max(0, Math.cos(off))) * Math.max(.2, 1 - slip / 60) * (1 - (this.quick ? .15 : .3) * Math.abs(this.bend)); // mengerem di tikungan
            want *= .88 + .2 * this.tug; // sedikit lebih laju selama ada tentakel depan yang menarik
            want *= this.touch.drag; // tertahan sebentar di tepi jendela
            this.bend += (clamp(off * 2.2, -1, 1) - this.bend) * Math.min(1, dt * 7); // berbelok pun ada awalannya
            this.heading += this.bend * (this.pace + (Math.abs(off) > 1.2 ? 34 : 10)) / tight * dt; // berbalik arah: kepalanya memutar di tempat
        }
        // Condong ke dalam tikungan, makin cepat makin dalam (-1..1, positif ke arah belok yang positif). Berupa pegas: bobotnya terayun balik sebentar saat jalannya lurus lagi.
        const into = goal && !loose ? this.bend * Math.min(1, this.pace / 25) * Math.min(1, .2 + this.pace / 190) : 0;
        this.tilt += ((into - this.lean) * 70 - this.tilt * 10) * dt; this.lean = clamp(this.lean + this.tilt * dt, -1.15, 1.15);
        this.pace += (want - this.pace) * (1 - Math.exp(-dt * (this.quick ? 7 : free ? 2.2 : 9)));
        const b = world.bounds, go = this.pace * dt * (1 + .05 * swell * Math.cos(this.phase - LONGEST - 1.3)); // badannya terbawa maju saat mengerut
        const nx = clamp(lead.x + Math.cos(this.heading) * go, b.x + 18, b.x + b.width - 18), ny = clamp(lead.y + Math.sin(this.heading) * go, b.y + 18, b.y + b.height - 18);
        const moved = Math.hypot(nx - lead.x, ny - lead.y);
        lead.x = nx; lead.y = ny;
        const {slot} = this.touch; if (slot) { const a = slot.axis, at = a === 'x' ? lead.y : lead.x; if (at > slot.lo - 30 && at < slot.hi + 30) lead[a] += (slot.mid - lead[a]) * (1 - Math.exp(-dt * 6)) * slot.k; } // celahnya menuntun kepalanya ke tengah
        if (Math.hypot(nx - trail[1].x, ny - trail[1].y) > 5) trail.unshift({x: nx, y: ny});
        if (trail.length > 70) trail.length = 70;
        this.phase += moved * TAU / this.wave;
        if (drift && !goal) { // bergeser halus ke tengah sarang, atau ke tengah tulisan yang sedang diketik
            const dx = drift[0] - core.x, dy = drift[1] - core.y, d = Math.hypot(dx, dy) || 1, k = Math.min((this.mode === 'weave' || !settled ? 75 : 40) * dt, d * dt * (this.mode === 'weave' ? 3 : 2)) / d;
            for (const p of trail) { p.x += dx * k; p.y += dy * k; }
        }
        // Letak keenam ruas di sepanjang jalur.
        const rest = []; let j = 0, run = 0;
        for (let i = 0; i < 6; i++) {
            const s = Math.max(0, 12 + (2 + (i - 2) * gait.long) * GAP - amp * Math.sin(this.phase - i * LAG)); // memendek dan memanjang di sekitar pusat massanya
            for (;;) {
                const p = trail[j], q = trail[j + 1];
                if (!q) { rest.push({x: p.x, y: p.y}); break; }
                const l = Math.hypot(q.x - p.x, q.y - p.y);
                if (run + l >= s || j === trail.length - 2) { const u = l ? (s - run) / l : 0; rest.push({x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u}); break; }
                run += l; j++;
            }
        }
        if (this.pause > 0 && !this.quick && free) { // diam: hanya ujung depannya yang meraba-raba
            const sway = Math.sin(this.t * 1.9) * (gait.look ?? this.bond.look ? 3 : 9) * (1 - swell), c = Math.cos(this.heading), s = Math.sin(this.heading);
            rest[0].x -= s * sway; rest[0].y += c * sway; rest[1].x -= s * sway * .35; rest[1].y += c * sway * .35;
        }
        // Ujung depannya condong ke arah yang sedang diperhatikannya.
        const eye = free && (!settled || this.mode === 'nest' || this.mode === 'home') ? gait.look ?? this.bond.look ?? (this.curious && this.quiet ? this.caret : null) : null;
        const ex = eye ? eye[0] - core.x : 0, ey = eye ? eye[1] - core.y : 0, el = Math.hypot(ex, ey) || 1, lean = eye ? 17 * Math.min(1, el / 70) * (1 - .6 * swell) : 0, soft = 1 - Math.exp(-dt * 6);
        this.gaze[0] += (ex / el * lean - this.gaze[0]) * soft; this.gaze[1] += (ey / el * lean - this.gaze[1]) * soft;
        for (const [i, k] of [[0, 1], [1, .55], [2, .15]]) { rest[i].x += this.gaze[0] * k; rest[i].y += this.gaze[1] * k; }
        // Bobotnya berpindah ke sisi tentakel yang sedang menarik; dadanya duluan, pinggulnya membalas, jadi badannya melenggok bergantian kiri dan kanan.
        let to = 0; for (const m of this.tows) if (m.grip && !loose) to += Math.sign(m.home) * Math.min(1, m.held / .12);
        this.waver += ((clamp(to, -1, 1) * swell - this.weave) * 34 - this.waver * 8) * dt; this.weave += this.waver * dt;
        [.35, .9, .7, .05, -.6, -1].forEach((k, i) => { const a = rest[Math.max(0, i - 1)], b = rest[Math.min(5, i + 1)], d = Math.hypot(a.x - b.x, a.y - b.y) || 1, m = 6.5 * k * this.weave; rest[i].x += -(a.y - b.y) / d * m; rest[i].y += (a.x - b.x) / d * m; });
        const old = this.last;
        rest.forEach((p, i) => { // kecepatan tiap ruas di jalurnya, supaya ekor tidak tertinggal dan memotong tikungan
            p.vx = old && !this.grab ? clamp((p.x - old[i].x) / dt, -450, 450) : core.vx; p.vy = old && !this.grab ? clamp((p.y - old[i].y) / dt, -450, 450) : core.vy;
        });
        this.last = rest;
        rest.vx = this.mid ? clamp((rest[2].x - this.mid.x) / dt, -420, 420) : 0; rest.vy = this.mid ? clamp((rest[2].y - this.mid.y) / dt, -420, 420) : 0;
        if (slip > 55 || this.grab) rest.vx = rest.vy = 0;
        this.hold = this.grab || this.flinch > 0 ? 0 : 1;
        this.mid = {x: rest[2].x, y: rest[2].y};
        return rest;
    }

    // Bergelantungan: letaknya ditentukan bandul, bukan jalur kepala.
    _hang(dt) {
        this.lean *= Math.exp(-dt * 6); this.tilt = 0;
        const {act} = this, old = this.last;
        act.step(dt, this);
        const rest = act.hang(dt), v = (i, k) => old ? clamp((rest[i][k] - old[i][k]) / dt, -600, 600) : 0;
        rest.forEach((p, i) => { p.vx = v(i, 'x'); p.vy = v(i, 'y'); });
        rest.vx = rest[2].vx; rest.vy = rest[2].vy;
        this.last = rest; this.trail = null; this.pace = 0; this.hold = 1; this.quick = false;
        this.mid = {x: rest[2].x, y: rest[2].y};
        return rest;
    }

    _body(dt, world) {
        const {spine, arms} = this, core = spine[2];
        const rest = this._crawl(dt, world), quick = this.quick;
        // Otot punya kelembaman: laju yang dituju tidak pernah melompat, walau jalurnya baru dimulai lagi.
        const soft = 1 - Math.exp(-dt * (quick ? 26 : 16)), flow = this.flow ??= rest.map(p => ({vx: p.vx, vy: p.vy})), was = this.drive ??= {vx: rest.vx, vy: rest.vy};
        rest.forEach((p, i) => { const q = flow[i]; p.vx = q.vx += (p.vx - q.vx) * soft; p.vy = q.vy += (p.vy - q.vy) * soft; });
        rest.vx = was.vx += (rest.vx - was.vx) * soft; rest.vy = was.vy += (rest.vy - was.vy) * soft;
        if (this.grab || this.stick < 1 && !this.act?.swing) for (const q of [was, ...flow]) { q.vx = core.vx; q.vy = core.vy; } // terbawa: mulai lagi dari laju sebenarnya
        // Rangka bergerak bersama jalurnya; selisihnya dikejar pelan supaya tidak menghentak.
        const wx = rest.vx + clamp((rest[2].x - core.x) * 5, -60, 60) * this.hold, wy = rest.vy + clamp((rest[2].y - core.y) * 5, -60, 60) * this.hold;
        this.face += turn(Math.atan2(spine[1].y - spine[4].y, spine[1].x - spine[4].x) - this.face) * Math.min(1, dt * 8) * (1 - this.curl);
        const hung = !!this.act?.swing, n = hung ? 8 : this.towed ? Math.max(3.5, this.stick) : this.stick; // saat bergelantungan atau ditarik yang menahan adalah belalainya
        const vx = spine.reduce((s, p) => s + p.vx, 0) / 6, vy = spine.reduce((s, p) => s + p.vy, 0) / 6;
        let ax = (wx - core.vx * .7 - vx * .3) * 11, ay = (wy - core.vy * .7 - vy * .3) * 11 - GRAVITY;
        const a = Math.hypot(ax, ay), cap = STRENGTH * n * (this.grab ? .35 : 1);
        if (a > cap) { ax *= cap / (a || 1); ay *= cap / (a || 1); }
        let px = 0, py = 0; // jumlah dorongan otot antar ruas
        spine.forEach((p, i) => {
            p.vx += ax * dt; p.vy += (ay + GRAVITY) * dt;
            // Tiap ruas menuju tempatnya di jalur yang sudah dilewati kepala; saat meringkuk ruasnya melingkar rapat.
            const itch = this.mood.name === 'gatal' ? 4 * Math.sin(this.t * 34 + i * 2) : 0, q = this.face + i * 1.15;
            const tx = core.x + (rest[i].x - rest[2].x - Math.sin(this.face) * itch) * (1 - this.curl) + Math.cos(q) * 11 * this.curl;
            const ty = core.y + (rest[i].y - rest[2].y + Math.cos(this.face) * itch) * (1 - this.curl) + Math.sin(q) * 11 * this.curl;
            if (i !== 2) {
                const k = i > 3 ? 130 : 190, fx = (tx - p.x) * k - (p.vx - core.vx - (rest[i].vx - rest[2].vx) * (1 - this.curl)) * 13, fy = (ty - p.y) * k - (p.vy - core.vy - (rest[i].vy - rest[2].vy) * (1 - this.curl)) * 13;
                p.vx += fx * dt; p.vy += fy * dt;
                core.vx -= fx * dt * .12; core.vy -= fy * dt * .12;
                px += fx * dt * .88; py += fy * dt * .88;
            }
        });
        // Otot hanya bisa mendorong tubuh lewat permukaan. Tanpa cengkeraman, titik beratnya mengikuti gravitasi saja.
        const air = clamp(1 - n / 2, 0, 1) / 6;
        for (const p of spine) { p.vx -= px * air; p.vy -= py * air; }
        if (this.fight > .02 && this.grab) { // meronta: otot menyentak badan ke kiri dan kanan. Gaya dalam, jadi jumlahnya nol
            const kick = spine.map((_p, i) => 6200 * this.fight * Math.min(1, .25 + Math.abs(i - this.grab.node) * .45) * (Math.sin(this.t * 16 - i * 1.3) + .5 * Math.sin(this.t * 26.7 + i * 2.1))), mid = kick.reduce((s, q) => s + q, 0) / 6;
            spine.forEach((p, i) => { p.vx -= Math.sin(this.face) * (kick[i] - mid) * dt; p.vy += Math.cos(this.face) * (kick[i] - mid) * dt; });
        }
        for (const m of arms) if (m.grip) { // lengan yang teregang menahan tubuh
            const r = spine[m.node], dx = m.x - r.x, dy = m.y - r.y, d = Math.hypot(dx, dy);
            if (d > REACH) { const f = 45 * (d - REACH) / d * dt; r.vx += dx * f; r.vy += dy * f; }
        }
        if (this.grab) {
            const p = spine[this.grab.node];
            const [lx, ly] = this.grab.lean; p.vx += ((this.grab.x + lx - p.x) * 16 - p.vx) * .5; p.vy += ((this.grab.y + ly - p.y) * 16 - p.vy) * .5;
        }
        const b = world.bounds;
        spine.forEach((p, i) => {
            const v = Math.hypot(p.vx, p.vy), lim = v > 2400 ? 2400 / v : 1;
            p.vx *= lim; p.vy *= lim;
            p.x += p.vx * dt; p.y += p.vy * dt;
            for (const [k, vk, uk, lo, hi] of [['x', 'vx', 'vy', b.x + 16, b.x + b.width - 16], ['y', 'vy', 'vx', b.y + 16, b.y + b.height - 16]]) {
                if (p[k] >= lo && p[k] <= hi) continue;
                if (this.fling && Math.abs(p[vk]) > 260 && !this.impact) this.impact = [k === 'x' ? 1 : 0, k === 'y' ? 1 : 0, clamp(Math.abs(p[vk]) / 900, .3, 1)]; // membentur dinding
                p[vk] = Math.abs(p[vk]) * (p[k] < lo ? .2 : -.2); p[k] = clamp(p[k], lo, hi);
                if (n < 2) p[uk] *= Math.exp(-dt * 9); // lendir yang jatuh bergesekan dengan dinding, bukan meluncur bebas
            }
            if (i) { // ruas tidak bisa terlepas
                const o = spine[i - 1], dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy) || 1, max = GAP * (i === 1 ? 2.2 : 1.6);
                if (d > max) {
                    const q = (d - max) / d * .5;
                    p.x -= dx * q; p.y -= dy * q; o.x += dx * q; o.y += dy * q;
                    const part = ((p.vx - o.vx) * dx + (p.vy - o.vy) * dy) / d / d * .5; // regangannya habis di sini, tidak tersimpan jadi hentakan
                    if (part > 0) { p.vx -= dx * part; p.vy -= dy * part; o.vx += dx * part; o.vy += dy * part; }
                }
            }
        });
    }

    _arms(dt, b) {
        const {spine, arms, rand} = this, core = spine[2];
        const v = Math.hypot(core.vx, core.vy), quick = v > 105;
        let busy = arms.filter(m => !m.grip).length;
        const march = this.pace > 20 && !this.act?.attached && !this.grab && this.gait.phase === 'jalan'; // berjalan: akar melangkah saat gelombangnya lewat di ruas tempatnya tumbuh
        for (const m of arms) {
            const r = spine[m.node], a = this.face + m.home;
            const len = (58 + 20 * Math.sin(m.seed * 5)) * (1 - .45 * this.curl) * (1 - .25 * this.lean * Math.sign(m.home)), lead = quick ? .16 : .3;
            const aim = () => {
                const j = a + (rand() - .5) * .5, l = len * (.85 + .3 * rand());
                let x = r.x + Math.cos(j) * l + clamp(core.vx * lead, -45, 45), y = r.y + Math.sin(j) * l + clamp(core.vy * lead, -45, 45);
                const d = Math.hypot(x - r.x, y - r.y), q = Math.min(1, REACH * .97 / d);
                x = r.x + (x - r.x) * q; y = r.y + (y - r.y) * q;
                m.fx = clamp(x, b.x + 6, b.x + b.width - 6); m.fy = clamp(y, b.y + 6, b.y + b.height - 6);
            };
            const d = Math.hypot(m.x - r.x, m.y - r.y);
            if (this.act?.swing && m.grip) { m.grip = false; m.k = 0; m.held = 0; m.wait = .05; } // tergantung: kakinya lepas dari kaca
            if (m.grip) {
                m.held += dt;
                m.open += (1 - m.open) * Math.min(1, dt * 16);
                const hx = r.x + Math.cos(a) * len, hy = r.y + Math.sin(a) * len, off = Math.hypot(m.x - hx, m.y - hy);
                const torn = d > TEAR;
                if (torn || busy < (quick ? 4 : 2) && ((march ? off > (quick ? 82 : 62) || off > 22 && Math.abs(turn(this.phase - m.node * LAG - .25 * Math.sign(m.home))) < .75 : off > 44 - 26 * this.curl) || m.held > 5 + m.seed && off > 14 && !this.sleeping)) {
                    m.grip = false; busy++;
                    m.k = 0; m.held = 0; m.ox = m.x; m.oy = m.y;
                    m.wait = torn ? .12 + .2 * rand() : 0;
                    m.time = quick ? .13 : .2 + .12 * rand();
                    aim();
                }
            } else {
                m.open += ((m.k > .75 ? 1 : .15) - m.open) * Math.min(1, dt * 18);
                if (m.wait > 0) { // tercabut: lengan terlempar ikut tubuh sebelum menyambar lagi
                    if (!this.act?.swing) m.wait -= dt;
                    m.x += (r.x + Math.cos(a) * 50 - m.x) * .2; m.y += (r.y + Math.sin(a) * 50 - m.y) * .2;
                    m.ox = m.x; m.oy = m.y;
                    if (m.wait <= 0) aim();
                } else {
                    m.k = Math.min(1, m.k + dt / m.time);
                    if (Math.hypot(m.fx - r.x, m.fy - r.y) > REACH) aim();
                    const u = m.k * m.k * (3 - 2 * m.k), arc = Math.sin(Math.PI * m.k) * .22;
                    m.x = m.ox + (m.fx - m.ox) * u + (r.x - m.ox) * arc; // ditarik mendekat di tengah ayunan
                    m.y = m.oy + (m.fy - m.oy) * u + (r.y - m.oy) * arc;
                    if (m.k >= 1) {
                        m.grip = true; m.held = 0; this.pulse = 1;
                    }
                }
            }
            const dx = m.x - r.x, dy = m.y - r.y, e = Math.hypot(dx, dy);
            if (e > TEAR * 1.05) { m.x = r.x + dx / e * TEAR * 1.05; m.y = r.y + dy / e * TEAR * 1.05; }
        }
    }

    _goal(world) {
        if (this.food) {
            if (this.t > this.food.until || Math.min(...this.spine.slice(0, 3).map(p => Math.hypot(this.food.x - p.x, this.food.y - p.y))) < 15) { this.food = null; this.rect = null; }
            else return [this.food.x, this.food.y];
        }
        const {bounds} = world, slit = this.slit;
        if (slit) { // menyelinap lewat celah antarjendela: masuk di satu ujung, keluar di ujung lainnya
            const h = this.trail?.[0] ?? this.spine[0], p = slit.path[0];
            if (this.t > slit.until || Math.hypot(p[0] - h.x, p[1] - h.y) < 34 && (slit.path.shift(), !slit.path.length)) this.slit = null;
            else return slit.path[0];
        }
        const list = world.rects.filter(r => r.width > 0 && r.height > 0);
        if (!list.length) list.push({id: 'screen', x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height});
        let r = list.find(q => q.id === this.rect);
        if (!r || this.t > this.dwell) {
            r = list[this.rand() < .6 ? 0 : Math.floor(this.rand() * list.length)]; // paling sering yang sedang dipakai
            this.rect = r.id; this.dwell = this.t + 25 + 30 * this.rand();
            this.onto(r, this.rand() < .5 ? -1 : 1);
            const gap = this.rand() < .5 ? slits(list, bounds)[0] : null;
            if (gap) { this.slip(gap); return this.slit.path[0]; }
        }
        return this.along(r);
    }

    slip(gap) { const c = this.spine[2], far = p => Math.hypot(p[0] - c.x, p[1] - c.y); this.slit = {path: far(gap[0]) < far(gap[1]) ? [...gap] : [gap[1], gap[0]], until: this.t + 30}; }

    // Mulai menyusuri tepi sebuah kotak dari titik terdekat, lalu titik berikutnya di depan kepala.
    onto(r, dir) {
        const c = this.spine[2], per = 2 * (r.width + r.height);
        this.dir = dir;
        let best = Infinity;
        for (let i = 0; i < 64; i++) {
            const [x, y] = pointOnRect(r, per * i / 64), d = Math.hypot(x - c.x, y - c.y);
            if (d < best) { best = d; this.s = per * i / 64; }
        }
    }

    along(r) {
        const l = this.trail?.[0] ?? this.spine[2]; // sasaran selalu cukup jauh di depan kepala
        let g = pointOnRect(r, this.s);
        for (let i = 0; i < 30 && Math.hypot(g[0] - l.x, g[1] - l.y) < 95; i++) {
            this.s += this.dir * 10;
            g = pointOnRect(r, this.s);
        }
        return g;
    }
}
