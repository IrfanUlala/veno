// Pratinjau: Veno sebagai makhluk simbiot. Massa hitam tanpa anggota tubuh, merayap dengan akar bercabang.
// Tubuh punya massa dan berat; gaya geraknya hanya ada selama akarnya mencengkeram kaca.
import {pointOnRect} from '../veno@venoslime/sim.js';
import {Nest, LAIR, vein} from './nest.js';
import {Mood} from './mood.js';

const TAU = Math.PI * 2;
const STEP = .02;
const GRAVITY = 900;
const STRENGTH = 710;    // percepatan yang sanggup diberikan satu cengkeraman
export const REACH = 92;
const TEAR = REACH * 1.1; // lebih dari ini cengkeraman tercabut
const GAP = 8;           // jarak antar ruas punggung
const LINKS = 9, LINK = 7.5;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const turn = a => Math.atan2(Math.sin(a), Math.cos(a));
// Akar cengkeram: ruas tempat tumbuh, arah istirahat terhadap hadapan, tebal.
const ARMS = [[1, .5, .85], [1, -.75, 1], [2, 1.3, 1.1], [2, -1.6, .85], [3, 2.1, .9], [4, -2.4, 1.1], [5, 3, .85]];

export class Symbiote {
    constructor(x, y, rand = Math.random) {
        Object.assign(this, {x, y, rand, t: 0, face: rand() * TAU, sleeping: false, curl: 0, food: null, grab: null,
            rect: null, s: 0, dir: 1, dwell: 0, fear: 0, flinch: 0, rage: 0, pause: 0, walk: 2, pulse: 0, lastPointer: null,
            mode: 'roam', left: 7, nest: null, gaze: [0, 0], blink: 0, work: 0, mood: new Mood(rand), vines: []});
        this.spine = Array.from({length: 6}, (_, i) => ({
            x: x - Math.cos(this.face) * GAP * (i - 2), y: y - Math.sin(this.face) * GAP * (i - 2), vx: 0, vy: 0}));
        this.arms = ARMS.map(([node, home, fat], i) => {
            const a = this.face + home, r = this.spine[node];
            return {node, home, fat, side: Math.sign(home), x: r.x + Math.cos(a) * 65, y: r.y + Math.sin(a) * 65,
                grip: true, open: 1, wait: 0, k: 1, time: .2, fx: 0, fy: 0, ox: 0, oy: 0, held: 0, seed: rand() * TAU + i};
        });
        this.tendrils = Array.from({length: 0}, (_, i) => {
            const node = 1 + i % 5, r = this.spine[node];
            return {node, a: TAU * i / 6 + rand(), seed: rand() * TAU, len: .7 + .5 * rand(), stuck: null, next: 1 + 4 * rand(),
                p: Array.from({length: LINKS}, () => ({x: r.x, y: r.y, px: r.x, py: r.y}))};
        });
    }

    get grips() { return this.arms.reduce((n, a) => n + (a.grip ? 1 : 0), 0); }
    feed(x, y) { this.food = {x, y, until: this.t + 12}; this.sleeping = false; this.pause = 0; }
    lash() {
        this.rage = 1.3; this.sleeping = false;
        for (let i = 0; i < 4; i++) this._vine(1 + i % 4, TAU * i / 4 + this.rand() * .5, 75 + 30 * this.rand(), 3.4, 520, .5);
    }
    goHome() { this.mode = 'home'; this.sleeping = false; this.food = null; }
    grabAt(x, y) {
        const near = this.spine.map((n, i) => [Math.hypot(n.x - x, n.y - y), i]).sort((a, b) => a[0] - b[0])[0];
        if (near[0] > 32) return false;
        this.grab = {x, y, node: near[1]};
        return true;
    }
    release() { this.grab = null; }

    // world: {pointer: [x,y], rects: [{id,x,y,width,height}], bounds: rect}
    step(dt, world) {
        const [mx, my] = world.pointer, l = this.lastPointer;
        const speed = l ? Math.hypot(mx - l[0], my - l[1]) / dt : 0;
        this.lastPointer = [mx, my];
        const dx = this.x - mx, dy = this.y - my, d = Math.hypot(dx, dy) || 1;
        if (!this.grab && !this.sleeping && d < 140 && speed > 450 && this.fear <= 0) {
            this.flinch = .22; this.fear = 1.6; this.away = [dx / d, dy / d];
            if (this.mode === 'nest' || this.mode === 'weave') { this.fear = 0; this.lash(); } // mempertahankan sarang
        }
        const n = Math.max(1, Math.ceil(dt / STEP - 1e-6));
        for (let i = 0; i < n; i++) this._sub(dt / n, world);
    }

    _sub(dt, world) {
        this.t += dt;
        for (const k of ['flinch', 'fear', 'rage', 'pulse']) this[k] = Math.max(0, this[k] - dt * (k === 'pulse' ? 3.5 : 1));
        const tight = this.sleeping ? 1 : this.flinch > 0 ? .8 : this.mode === 'nest' && !this.food && this.rage <= 0 ? .3 : 0;
        this.curl += (tight - this.curl) * (1 - Math.exp(-dt * (this.flinch > 0 ? 22 : 4)));
        this._mind(dt, world);
        this._body(dt, world);
        this._arms(dt, world.bounds);
        this._tendrils(dt);
        this._vines(dt);
        const c = this.spine[2], f = 1 - Math.exp(-dt * 30);
        this.x += (c.x - this.x) * f; this.y += (c.y - this.y) * f;
    }

    // Mengembara sebentar, pulang ke pojok, menganyam sarang, lalu lama mendekam di dalamnya.
    _mind(dt, world) {
        const {rand} = this, core = this.spine[2], b = world.bounds;
        if (!this.nest) {
            const right = core.x > b.x + b.width / 2 ? 1 : 0, low = core.y > b.y + b.height / 2 ? 2 : 0;
            if (this.mode !== 'roam') this.nest = new Nest(right | low, rand);
        }
        this.lair = null;
        if (this.nest) {
            const q = this.nest.place(b), wob = this.mode === 'weave' ? 34 : 0;
            this.lair = [q.x + q.sx * (LAIR + wob * Math.sin(this.t * 1.7)), q.y + q.sy * (LAIR + wob * Math.cos(this.t * 1.1))];
            this.outward = Math.atan2(q.sy, q.sx);
        }
        const idle = !this.food && !this.grab && this.fear <= 0;
        if (idle && !this.sleeping) this.left -= dt;
        const away = this.lair ? Math.hypot(this.lair[0] - core.x, this.lair[1] - core.y) : 0;
        if (this.mode === 'roam') { if (this.left <= 0 && idle) this.mode = 'home'; }
        else if (this.mode === 'home') { if (this.lair && away < 45) this.mode = this.nest.grow < 1 ? 'weave' : 'nest', this.left = 45 + 50 * rand(); }
        else if (away > 130) this.mode = 'home'; // terseret atau tergoda makanan: pulang lagi
        else if (this.mode === 'weave') {
            this.nest.grow = Math.min(1, this.nest.grow + dt / 7);
            if (this.nest.grow >= 1) this.mode = 'nest';
        } else if (this.left <= 0 && idle) { this.mode = 'roam'; this.left = 14 + 14 * rand(); this.rect = null; }

        // Wajah selalu menghadap Anda; pandangannya bergeser ke kursor, makanan, atau berkeliaran.
        const [mx, my] = this.lastPointer, h = this.spine[0], moved = mx !== this.seenX || my !== this.seenY;
        this.seenX = mx; this.seenY = my;
        this.mood.step(dt, this, moved);
        const aim = this.food ? [this.food.x, this.food.y] : this.focus && this.work > this.t ? this.focus : Math.hypot(mx - h.x, my - h.y) < 520 ? [mx, my] : null;
        let gx = Math.sin(this.t * .6) * .6, gy = Math.sin(this.t * .43) * .4;
        if (aim) { const dx = aim[0] - h.x, dy = aim[1] - h.y, d = Math.hypot(dx, dy) + 60; gx = dx / d; gy = dy / d; }
        this.gaze[0] += (gx - this.gaze[0]) * Math.min(1, dt * 7); this.gaze[1] += (gy - this.gaze[1]) * Math.min(1, dt * 7);
        this.nextBlink = (this.nextBlink ?? 2) - dt;
        if (this.nextBlink < 0) this.nextBlink = 2 + 4 * rand();
        const shut = this.sleeping ? 1 : this.nextBlink < .12 ? 1 : 0;
        this.blink += (shut - this.blink) * Math.min(1, dt * (this.sleeping ? 4 : 30));
    }

    // Rambatan: urat bercabang melesat di permukaan, mencengkeram, lalu tertarik kembali.
    _vine(node, a, len, r, speed, hold, at = null) {
        if (this.vines.length >= 4) return;
        const o = at ?? this.spine[node];
        const segs = vein(this.rand, o.x, o.y, a, len, r);
        this.vines.push({node, hand: at, x: o.x, y: o.y, r, segs, max: Math.max(...segs.map(s => s.s)) + 9, front: 0, speed, hold, back: false});
    }

    _vines(dt) {
        const {spine} = this, v = Math.hypot(spine[2].vx, spine[2].vy);
        for (const q of this.vines) {
            const o = q.hand ?? spine[q.node];
            if (q.front >= q.max) q.hold -= dt;
            if (q.hand && !this.arms.some(m => m.grip && m.root === q.hand)) q.back = true;
            if (q.hold <= 0 || Math.hypot(o.x - q.x, o.y - q.y) > (q.hand ? 6 : 62)) q.back = true;
            q.front = q.back ? q.front - dt * (q.hand ? 1600 : Math.max(330, v * 1.6)) : Math.min(q.max, q.front + dt * q.speed);
        }
        this.vines = this.vines.filter(q => q.front > 0);
    }

    _body(dt, world) {
        const {spine, arms} = this, core = spine[2];
        const quick = this.food || this.fear > 0;
        let wx = 0, wy = 0; // kecepatan yang diinginkan
        if (!this.grab && !this.sleeping && this.flinch <= 0 && this.rage <= 0) {
            const settled = this.lair && this.mode !== 'roam' && !this.food;
            if (this.fear > 0) { wx = this.away[0] * 330; wy = this.away[1] * 330; }
            else if (settled) {
                const dx = this.lair[0] - core.x, dy = this.lair[1] - core.y, d = Math.hypot(dx, dy) || 1;
                const v = d > 9 ? (this.mode === 'home' ? 120 : 60) * (.5 + 1.1 * this.pulse) * Math.min(1, d / 30) : 0;
                wx = dx / d * v; wy = dy / d * v;
            } else {
                this.walk -= dt;
                if (this.walk <= 0) { // merayap, lalu diam mengintai
                    this.pause = this.food ? 0 : .5 + 2 * this.rand();
                    this.walk = this.pause + 1.5 + 3 * this.rand();
                }
                this.pause = Math.max(0, this.pause - dt);
                if (this.food || this.pause <= 0) {
                    const [gx, gy] = this._goal(world), dx = gx - core.x, dy = gy - core.y, d = Math.hypot(dx, dy) || 1;
                    // Tiap cengkeraman baru memberi satu hentakan tarikan.
                    const v = (quick ? 270 : 62) * (.45 + 1.1 * this.pulse) * Math.min(1, d / 30);
                    wx = dx / d * v; wy = dy / d * v;
                }
            }
        }
        const want = Math.hypot(wx, wy);
        if (this.mode === 'nest' || this.mode === 'weave') this.face += clamp(turn(this.outward - this.face), -1, 1) * Math.min(1, dt * 3);
        else        if (want > 8) this.face += clamp(turn(Math.atan2(wy, wx) - this.face), -1, 1) * Math.min(1, dt * (quick ? 9 : 3.5));
        const n = this.grips;
        const vx = spine.reduce((s, p) => s + p.vx, 0) / 6, vy = spine.reduce((s, p) => s + p.vy, 0) / 6;
        let ax = (wx - vx) * 11, ay = (wy - vy) * 11 - GRAVITY;
        const a = Math.hypot(ax, ay), cap = STRENGTH * n * (this.grab ? .35 : 1);
        if (a > cap) { ax *= cap / (a || 1); ay *= cap / (a || 1); }
        spine.forEach((p, i) => {
            p.vx += ax * dt; p.vy += (ay + GRAVITY) * dt;
            // Otot punggung menjaga postur; saat meringkuk ruasnya melingkar rapat.
            const w = this.t * (quick ? 9 : 2.6) - i * .9, itch = this.mood.name === 'gatal' ? 4 * Math.sin(this.t * 34 + i * 2) : 0;
            const bend = (Math.sin(w) * (quick ? 5 : 3.5) + itch) * (1 - this.curl);
            const off = (2 - i) * GAP + (i ? 0 : 12), // kepala sedikit menjulur dari bahu
                 q = this.face + i * 1.15;
            const tx = core.x + (Math.cos(this.face) * off - Math.sin(this.face) * bend) * (1 - this.curl) + Math.cos(q) * 11 * this.curl;
            const ty = core.y + (Math.sin(this.face) * off + Math.cos(this.face) * bend) * (1 - this.curl) + Math.sin(q) * 11 * this.curl;
            if (i !== 2) {
                const k = i > 3 ? 90 : 190, fx = (tx - p.x) * k - (p.vx - core.vx) * 13, fy = (ty - p.y) * k - (p.vy - core.vy) * 13;
                p.vx += fx * dt; p.vy += fy * dt;
                core.vx -= fx * dt * .12; core.vy -= fy * dt * .12;
            }
        });
        for (const m of arms) if (m.grip) { // lengan yang teregang menahan tubuh
            const r = spine[m.node], dx = m.x - r.x, dy = m.y - r.y, d = Math.hypot(dx, dy);
            if (d > REACH) { const f = 45 * (d - REACH) / d * dt; r.vx += dx * f; r.vy += dy * f; }
        }
        if (this.grab) {
            const p = spine[this.grab.node];
            p.vx += ((this.grab.x - p.x) * 16 - p.vx) * .5; p.vy += ((this.grab.y - p.y) * 16 - p.vy) * .5;
        }
        const b = world.bounds;
        spine.forEach((p, i) => {
            const v = Math.hypot(p.vx, p.vy), lim = v > 2400 ? 2400 / v : 1;
            p.vx *= lim; p.vy *= lim;
            p.x += p.vx * dt; p.y += p.vy * dt;
            for (const [k, vk, lo, hi] of [['x', 'vx', b.x + 16, b.x + b.width - 16], ['y', 'vy', b.y + 16, b.y + b.height - 16]]) {
                if (p[k] < lo) { p[k] = lo; p[vk] = Math.abs(p[vk]) * .2; }
                if (p[k] > hi) { p[k] = hi; p[vk] = -Math.abs(p[vk]) * .2; }
            }
            if (i) { // ruas tidak bisa terlepas
                const o = spine[i - 1], dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy) || 1, max = GAP * (i === 1 ? 2.9 : 1.35);
                if (d > max) {
                    const q = (d - max) / d * .5;
                    p.x -= dx * q; p.y -= dy * q; o.x += dx * q; o.y += dy * q;
                }
            }
        });
    }

    _arms(dt, b) {
        const {spine, arms, rand} = this, core = spine[2];
        const v = Math.hypot(core.vx, core.vy), quick = v > 130;
        let busy = arms.filter(m => !m.grip).length;
        for (const m of arms) {
            const r = spine[m.node], a = this.face + m.home;
            const len = (58 + 20 * Math.sin(m.seed * 5)) * (1 - .45 * this.curl), lead = quick ? .16 : .3;
            const aim = () => {
                const j = a + (rand() - .5) * .5, l = len * (.85 + .3 * rand());
                let x = r.x + Math.cos(j) * l + clamp(core.vx * lead, -45, 45), y = r.y + Math.sin(j) * l + clamp(core.vy * lead, -45, 45);
                const d = Math.hypot(x - r.x, y - r.y), q = Math.min(1, REACH * .97 / d);
                x = r.x + (x - r.x) * q; y = r.y + (y - r.y) * q;
                m.fx = clamp(x, b.x + 6, b.x + b.width - 6); m.fy = clamp(y, b.y + 6, b.y + b.height - 6);
            };
            const d = Math.hypot(m.x - r.x, m.y - r.y);
            if (m.grip) {
                m.held += dt;
                m.open += (1 - m.open) * Math.min(1, dt * 16);
                const hx = r.x + Math.cos(a) * len, hy = r.y + Math.sin(a) * len, off = Math.hypot(m.x - hx, m.y - hy);
                const torn = d > TEAR;
                if (torn || busy < (quick ? 4 : 2) && (off > 44 - 26 * this.curl || m.held > 5 + m.seed && off > 14 && !this.sleeping)) {
                    m.grip = false; busy++;
                    m.k = 0; m.held = 0; m.ox = m.x; m.oy = m.y;
                    m.wait = torn ? .12 + .2 * rand() : 0;
                    m.time = quick ? .13 : .2 + .12 * rand();
                    aim();
                }
            } else {
                m.open += ((m.k > .75 ? 1 : .15) - m.open) * Math.min(1, dt * 18);
                if (m.wait > 0) { // tercabut: lengan terlempar ikut tubuh sebelum menyambar lagi
                    m.wait -= dt;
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

    // Sulur liar: tali Verlet yang menggeliat, kadang menempel lalu tersentak lepas.
    _tendrils(dt) {
        const {spine, rand} = this, calm = this.sleeping ? .3 : 1, rage = this.rage > 0 ? 1 : 0;
        this.tendrils.forEach(q => {
            const r = spine[q.node], p = q.p, base = this.face + q.a, link = LINK * q.len * (1 - .5 * this.curl) * (1 + .75 * rage);
            q.next -= dt * calm;
            if (q.next <= 0) {
                q.stuck = q.stuck || rand() < .4 ? null : {x: p.at(-1).x, y: p.at(-1).y};
                q.next = .6 + 2.5 * rand();
            }
            for (let i = 1; i < LINKS; i++) {
                const n = p[i], u = i / LINKS;
                const a = base + Math.sin(this.t * (1.7 + rage * 9) * calm + q.seed - i * .55) * (1.5 - .9 * rage) * (.4 + u);
                const f = (520 + 2600 * rage) * (1 - .4 * u);
                const vx = (n.x - n.px) * .9, vy = (n.y - n.py) * .9;
                n.px = n.x; n.py = n.y;
                n.x += vx + Math.cos(a) * f * dt * dt; n.y += vy + (Math.sin(a) * f + 130) * dt * dt;
            }
            p[0].x = r.x; p[0].y = r.y;
            const tip = p.at(-1);
            if (q.stuck && (rage || Math.hypot(q.stuck.x - r.x, q.stuck.y - r.y) > LINK * LINKS * 1.05)) q.stuck = null;
            for (let k = 0; k < 4; k++) {
                if (q.stuck) { tip.x = q.stuck.x; tip.y = q.stuck.y; }
                for (let i = 1; i < LINKS; i++) {
                    const o = p[i - 1], n = p[i], dx = n.x - o.x, dy = n.y - o.y, d = Math.hypot(dx, dy) || 1, e = (d - link) / d;
                    const w = i === 1 ? 0 : .5;
                    o.x += dx * e * w; o.y += dy * e * w; n.x -= dx * e * (1 - w); n.y -= dy * e * (1 - w);
                }
            }
            for (let i = 1; i < LINKS; i++) { // tidak pernah lebih jauh dari panjang talinya
                const n = p[i], dx = n.x - r.x, dy = n.y - r.y, d = Math.hypot(dx, dy), max = link * i * 1.15 + 4;
                if (d > max && !q.stuck) { n.x = r.x + dx / d * max; n.y = r.y + dy / d * max; }
            }
        });
    }

    _goal(world) {
        const c = this.spine[2];
        if (this.food) {
            if (this.t > this.food.until || Math.hypot(this.food.x - c.x, this.food.y - c.y) < 14) { this.food = null; this.rect = null; }
            else return [this.food.x, this.food.y];
        }
        const {bounds} = world;
        const list = world.rects.filter(r => r.width > 0 && r.height > 0);
        if (!list.length) list.push({id: 'screen', x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height});
        let r = list.find(q => q.id === this.rect);
        if (!r || this.t > this.dwell) {
            r = list[Math.floor(this.rand() * list.length)];
            this.rect = r.id; this.dwell = this.t + 25 + 30 * this.rand();
            this.dir = this.rand() < .5 ? -1 : 1;
            const per = 2 * (r.width + r.height);
            let best = Infinity;
            for (let i = 0; i < 64; i++) {
                const [x, y] = pointOnRect(r, per * i / 64), d = Math.hypot(x - c.x, y - c.y);
                if (d < best) { best = d; this.s = per * i / 64; }
            }
        }
        let g = pointOnRect(r, this.s);
        for (let i = 0; i < 20 && Math.hypot(g[0] - c.x, g[1] - c.y) < 60; i++) {
            this.s += this.dir * 10;
            g = pointOnRect(r, this.s);
        }
        return g;
    }
}
