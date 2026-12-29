// Pratinjau: Veno sebagai lendir kental yang menempel di kaca.
// Bentuk tidak pernah ditentukan; ia muncul dari tekanan, ikatan, gravitasi dan cengkeraman.
// Fluida: double density relaxation (Clavet dkk. 2005) dengan ikatan plastis yang bisa putus.
import {pointOnRect} from '../veno@venoslime/sim.js';

const TAU = Math.PI * 2;
export const COUNT = 64;
const H = 24;            // jangkauan antar partikel
const REST = 2.4;        // kepadatan istirahat
const STIFF = 7000, NEAR = 11000;
const STEP = .02;
const GRAVITY = 520;
const YIELD = 500;       // cengkeraman kaca sedikit di bawah gravitasi: melorot pelan
const DRAG = 9;
const BOND_MAX = 62;     // benang putus setelah sepanjang ini
export const LEASH = 135; // bagian terjauh yang masih muat di kanvas
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export class Goo {
    constructor(x, y, rand = Math.random) {
        Object.assign(this, {x, y, t: 0, sleeping: false, food: null, grab: null, rect: null, s: 0, dir: 1,
            cx: x, cy: y, dwell: 0, fear: 0, phase: 'rest', left: .5, split: 0, heading: [1, 0], lastPointer: null});
        this.rand = rand;
        this.lean = rand() * TAU; // sisi yang melorot lebih dulu, berganti tiap langkah
        this.p = Array.from({length: COUNT}, (_, i) => {
            const a = i * 2.39996, d = 5.6 * Math.sqrt(i);
            return {i, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: 0, vy: 0, px: 0, py: 0,
                fx: 0, fy: 0, grip: 1, tip: false, main: true, seed: rand()};
        });
        this.bonds = new Map();
        this.drops = [];
        this.stains = [];
        this.bubbles = Array.from({length: 6}, () => ({p: Math.floor(rand() * COUNT), r: 2 + 3.5 * rand(), k: rand()}));
    }

    feed(x, y) { this.food = {x, y, ttl: 12}; this.sleeping = false; this.left = 0; }
    startSplit() {
        this.split = 1.6;
        const a = this.splitAngle = (this.rand() - .5) * 1.4; // cenderung ke samping
        for (const q of this.p) q.side = (q.x - this.cx) * Math.cos(a) + (q.y - this.cy) * Math.sin(a) > 0 ? 1 : -1;
    }
    grabAt(x, y) {
        const near = this.p.filter(p => Math.hypot(p.x - x, p.y - y) < 20);
        if (!near.length) return false;
        this.grab = {x, y, held: near.map(p => [p, p.x - x, p.y - y])};
        return true;
    }
    release() { this.grab = null; this.phase = 'rest'; this.left = .8; }

    // world: {pointer: [x,y], rects: [{id,x,y,width,height}], bounds: rect}
    step(dt, world) {
        const [mx, my] = world.pointer, l = this.lastPointer;
        const speed = l ? Math.hypot(mx - l[0], my - l[1]) / dt : 0;
        this.lastPointer = [mx, my];
        const dx = this.x - mx, dy = this.y - my, d = Math.hypot(dx, dy) || 1;
        if (!this.grab && !this.sleeping && d < 130 && speed > 450 && this.fear <= 0) {
            this.fear = 2.2; this.away = [dx / d, dy / d];
            this.phase = 'flinch'; this.left = .28;
        }
        const n = Math.max(1, Math.ceil(dt / STEP - 1e-6));
        for (let i = 0; i < n; i++) this._sub(dt / n, world);
    }

    _sub(dt, world) {
        this.t += dt;
        this.fear = Math.max(0, this.fear - dt);
        this.split = Math.max(0, this.split - dt);
        this._pairs();
        this._components();
        this._will(dt, world);
        const {p} = this;
        for (const a of p) {
            a.vx += a.fx * dt; a.vy += (a.fy + GRAVITY) * dt;
        }
        // Kekentalan: tetangga saling menyamakan kecepatan; momentum total tetap.
        for (const [a, b, d] of this.near) {
            const c = .16 * (1 - d / H), ix = (b.vx - a.vx) * c, iy = (b.vy - a.vy) * c;
            a.vx += ix; a.vy += iy; b.vx -= ix; b.vy -= iy;
        }
        for (const a of p) {
            // Gesekan kaca: ambang luluh (Coulomb) ditambah hambatan kental.
            const v = Math.hypot(a.vx, a.vy);
            if (v > 0) {
                const k = Math.max(0, v - a.grip * YIELD * dt) / v * Math.exp(-DRAG * Math.max(.25, a.grip) * dt);
                a.vx *= k; a.vy *= k;
            }
            a.px = a.x; a.py = a.y;
            a.x += a.vx * dt; a.y += a.vy * dt;
        }
        this._bonds(dt);
        this._pressure(dt);
        if (this.grab) for (const [a, ox, oy] of this.grab.held) {
            a.x += (this.grab.x + ox - a.x) * .35; a.y += (this.grab.y + oy - a.y) * .35;
        }
        const b = world.bounds;
        for (const a of p) {
            const dx = a.x - this.x, dy = a.y - this.y, d = Math.hypot(dx, dy);
            if (d > LEASH) { // ditarik lembut; di ujung kanvas batasnya keras
                const back = Math.max((d - LEASH) * .5, d - LEASH - 15);
                a.x -= dx / d * back; a.y -= dy / d * back;
            }
            a.x = clamp(a.x, b.x + 8, b.x + b.width - 8);
            a.y = clamp(a.y, b.y + 8, b.y + b.height - 8);
            a.vx = clamp((a.x - a.px) / dt, -1400, 1400); a.vy = clamp((a.y - a.py) / dt, -1400, 1400);
        }
        this._decor(dt);
    }

    _pairs() {
        const {p} = this, near = [];
        for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
            const dx = p[j].x - p[i].x, dy = p[j].y - p[i].y, q = dx * dx + dy * dy;
            if (q < H * H) near.push([p[i], p[j], Math.sqrt(q)]);
        }
        this.near = near;
    }

    // Potongan terbesar adalah "badan utama"; pusat Veno mengikutinya dengan halus.
    _components() {
        const {p} = this, id = p.map((_, i) => i);
        const find = i => { while (id[i] !== i) i = id[i] = id[id[i]]; return i; };
        for (const [a, b] of this.near) id[find(a.i)] = find(b.i);
        const size = new Map();
        for (const a of p) { const r = find(a.i); size.set(r, (size.get(r) ?? 0) + 1); }
        // Saat diseret, yang diikuti adalah bagian yang dipegang.
        const best = this.grab ? find(this.grab.held[0][0].i) : [...size].reduce((m, e) => e[1] > m[1] ? e : m)[0];
        let x = 0, y = 0, n = 0;
        for (const a of p) if ((a.main = find(a.i) === best)) { x += a.x; y += a.y; n++; }
        this.pieces = [...size.values()].filter(k => k > 3).length;
        if (this.split > 0) { // dua belahan setara: pusatnya di tengah keduanya
            x = p.reduce((s, a) => s + a.x, 0); y = p.reduce((s, a) => s + a.y, 0); n = p.length;
        }
        this.cx = x / n; this.cy = y / n;
        const follow = this.grab ? .5 : .15;
        this.x += (this.cx - this.x) * follow; this.y += (this.cy - this.y) * follow;
    }

    // Kehendak Veno hanya boleh berupa cengkeraman dan gaya dari dalam tubuhnya.
    _will(dt, world) {
        const {p, cx, cy} = this;
        const quick = this.food || this.fear > 0 ? 2 : 1;
        for (const a of p) {
            a.fx = a.fy = 0;
            // Bagian atas menempel lebih kuat daripada bagian bawah yang berat, jadi badan melendut.
            a.grip = 1 - .42 * clamp((a.y - cy) / 45 + .1, -1, 1) - .12 * Math.cos((a.x - cx) / 16 + this.lean) + .05 * Math.sin(this.t * .7 + a.seed * TAU);
        }
        if (this.grab) {
            for (const a of p) a.grip = 1.5;
        } else if (this.sleeping) {
            this.phase = 'rest'; this.left = .5;
            for (const a of p) { // melebar jadi genangan
                a.grip = 1.12;
                a.fx = (a.x - cx) * 14;
            }
        } else if (this.split > 0) {
            const ux = Math.cos(this.splitAngle), uy = Math.sin(this.splitAngle);
            for (const a of p) {
                const side = a.side, out = ((a.x - cx) * ux + (a.y - cy) * uy) * side;
                if (out > 75) { a.grip = 1.1; continue; }
                a.grip = .5; a.fx = ux * side * 1900; a.fy = uy * side * 1900 - GRAVITY * .5;
            }
        } else {
            this.left -= dt * quick;
            if (this.left <= 0) this._nextPhase(world);
            const [hx, hy] = this.heading;
            if (this.phase === 'flinch') {
                for (const a of p) if (a.main) { a.fx = (cx - a.x) * 45; a.fy = (cy - a.y) * 45; }
            } else if (this.phase === 'reach') {
                const tips = p.filter(a => a.tip), n = p.length - tips.length;
                const f = 3000 * quick;
                for (const a of p) {
                    if (a.tip) { a.grip = .15; a.fx = hx * f; a.fy = hy * f - GRAVITY; }
                    // Reaksinya ditahan badan yang mencengkeram kaca.
                    else { a.grip = 2.4; a.fx = -hx * f * tips.length / n; a.fy = -hy * f * tips.length / n; }
                }
            } else if (this.phase === 'pull') {
                const tips = p.filter(a => a.tip);
                const tx = tips.reduce((s, a) => s + a.x, 0) / tips.length, ty = tips.reduce((s, a) => s + a.y, 0) / tips.length;
                for (const a of p) {
                    if (a.tip) { a.grip = 20; continue; }
                    const dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy) || 1;
                    const behind = clamp((d - 45) / 50, 0, 1); // ekor paling akhir lepas
                    a.grip = .3 + .8 * behind;
                    const f = 1250 * quick * Math.min(1, d / 25);
                    a.fx = dx / d * f; a.fy = dy / d * f;
                }
            }
        }
        // Pecahan yang lepas merayap pulang.
        if (this.split <= 0) for (const a of p) if (!a.main) {
            const dx = cx - a.x, dy = cy - a.y, d = Math.hypot(dx, dy) || 1;
            a.grip = .45; a.fx = dx / d * 900; a.fy = dy / d * 900 - GRAVITY * .6;
        }
    }

    _nextPhase(world) {
        const {rand} = this;
        if (this.phase === 'reach') { this.phase = 'pull'; this.left = .95; return; }
        if (this.phase === 'pull' && !this.food && this.fear <= 0) {
            this.phase = 'rest'; this.left = .5 + 1.3 * rand(); this.lean = rand() * TAU;
            for (const a of this.p) a.tip = false;
            if (rand() < .025) this.startSplit();
            return;
        }
        const [gx, gy] = this._goal(world);
        let a = Math.atan2(gy - this.cy, gx - this.cx) + (rand() - .5) * (this.food ? .3 : .9);
        if (this.fear > 0) a = Math.atan2(this.away[1], this.away[0]);
        const h = this.heading = [Math.cos(a), Math.sin(a)];
        const score = q => (q.x - this.cx) * h[0] + (q.y - this.cy) * h[1] - .35 * Math.abs((q.y - this.cy) * h[0] - (q.x - this.cx) * h[1]);
        for (const q of this.p) q.tip = false;
        const n = 8 + Math.floor(rand() * 5);
        for (const q of this.p.filter(b => b.main).sort((b, c) => score(c) - score(b)).slice(0, n)) q.tip = true;
        this.phase = 'reach'; this.left = .55 + .25 * rand();
    }

    _goal(world) {
        if (this.food) {
            if (this.t > (this.food.until ??= this.t + this.food.ttl) || Math.hypot(this.food.x - this.cx, this.food.y - this.cy) < 25)
                this.food = null;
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
                const [x, y] = pointOnRect(r, per * i / 64), d = Math.hypot(x - this.cx, y - this.cy);
                if (d < best) { best = d; this.s = per * i / 64; }
            }
        }
        let g = pointOnRect(r, this.s);
        for (let i = 0; i < 20 && Math.hypot(g[0] - this.cx, g[1] - this.cy) < 70; i++) {
            this.s += this.dir * 12;
            g = pointOnRect(r, this.s);
        }
        return g;
    }

    // Ikatan elastis yang mengalir: menahan bentuk sesaat, molor, lalu putus.
    _bonds(dt) {
        const {bonds, p} = this;
        for (const [a, b, d] of this.near) {
            const key = a.i * COUNT + b.i;
            if (d < H * .8 && !bonds.has(key)) bonds.set(key, d);
        }
        for (const [key, rest] of bonds) {
            const a = p[Math.floor(key / COUNT)], b = p[key % COUNT];
            const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
            if (d > BOND_MAX) { bonds.delete(key); continue; }
            const k = (d > H ? 22 : 110) * dt * dt * (d - rest) / d;
            a.x += dx * k; a.y += dy * k; b.x -= dx * k; b.y -= dy * k;
            const slack = .12 * rest;
            let r = rest;
            if (d > rest + slack) r += 3.5 * dt * (d - rest - slack);
            else if (d < rest - slack) r -= 3 * dt * (rest - slack - d);
            if (r > H * 2.2) bonds.delete(key); else bonds.set(key, r);
        }
    }

    _pressure(dt) {
        const {p} = this, rho = new Float64Array(COUNT), rhoN = new Float64Array(COUNT);
        this._pairs();
        for (const [a, b, d] of this.near) {
            const q = 1 - d / H, q2 = q * q;
            rho[a.i] += q2; rho[b.i] += q2; rhoN[a.i] += q2 * q; rhoN[b.i] += q2 * q;
        }
        for (const [a, b, d] of this.near) {
            const q = 1 - d / H;
            const P = STIFF * (rho[a.i] + rho[b.i] - 2 * REST) * .5, N = NEAR * (rhoN[a.i] + rhoN[b.i]) * .5;
            const D = clamp(dt * dt * (P * q + N * q * q) * .5, -.55, 3);
            // Jarak dihitung ulang: posisi sudah bergeser oleh pasangan sebelumnya, dan membagi
            // dengan jarak lama yang nyaris nol akan melemparkan partikel.
            let ux = b.x - a.x, uy = b.y - a.y;
            const now = Math.hypot(ux, uy);
            if (now > 1e-6) { ux /= now; uy /= now; } else { ux = 1; uy = 0; }
            a.x -= ux * D; a.y -= uy * D; b.x += ux * D; b.y += uy * D;
        }
    }

    _decor(dt) {
        const {rand, p} = this, calm = this.sleeping ? .25 : 1;
        if (this.drops.length < 3 && rand() < dt * .22 * calm) {
            const low = p.reduce((m, a) => a.main && a.y > m.y ? a : m, p.find(a => a.main));
            this.drops.push({x: low.x, y: low.y + 4, y0: low.y, vy: 0, r: 5 + 2.5 * rand()});
        }
        for (const d of this.drops) { // tetes meluncur di kaca dan habis menjadi lapisan tipis
            d.vy += (190 - d.vy * (d.y - d.y0 < 16 ? 14 : 4)) * dt;
            d.y += d.vy * dt; d.r -= d.vy * dt * .035;
            if (d.y - (d.last ?? d.y0) > 6) { d.last = d.y; this._stain(d.x, d.y, d.r * .8); }
        }
        this.drops = this.drops.filter(d => d.r > 1.8 && d.y - this.y < LEASH + 20);
        for (const b of this.bubbles) {
            b.k += dt * .16 * calm;
            if (b.k > 1) Object.assign(b, {p: Math.floor(rand() * COUNT), r: 2 + 3.5 * rand(), k: 0});
        }
        for (const s of this.stains) s.life -= dt / 7;
        this.stains = this.stains.filter(s => s.life > 0);
        const l = this.lastStain;
        if (!l || Math.hypot(l[0] - this.x, l[1] - this.y) > 5) {
            this.lastStain = [this.x, this.y];
            this._stain(this.x + (rand() - .5) * 22, this.y + (rand() - .5) * 22, 9 + 9 * rand());
        }
    }

    _stain(x, y, r) {
        this.stains.push({x, y, r, life: 1});
        if (this.stains.length > 50) this.stains.shift();
    }
}
