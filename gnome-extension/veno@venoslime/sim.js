// Simulasi tubuh Veno. Tidak bergantung pada GNOME Shell sehingga bisa diuji sendiri.
const TAU = Math.PI * 2;
const FEET = 9;
const REACH = 112;
const MAX_ARM = REACH * 1.45; // urat tidak boleh lebih panjang dari kanvas
const LUMPS = 11;
const MAX_LUMP = 92;
const MAX_STEP = .04;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function pointOnRect(r, s) {
    const per = 2 * (r.width + r.height);
    s = ((s % per) + per) % per;
    if (s < r.width) return [r.x + s, r.y];
    s -= r.width;
    if (s < r.height) return [r.x + r.width, r.y + s];
    s -= r.height;
    if (s < r.width) return [r.x + r.width - s, r.y + r.height];
    return [r.x, r.y + r.height - (s - r.width)];
}

function nearestS(r, x, y) {
    const per = 2 * (r.width + r.height);
    let best = 0, bd = Infinity;
    for (let i = 0; i < 64; i++) {
        const [a, b] = pointOnRect(r, per * i / 64);
        const d = Math.hypot(a - x, b - y);
        if (d < bd) { bd = d; best = per * i / 64; }
    }
    return best;
}

// Pose badan: posisi [x, y] dan jari-jari gumpalan ke-i relatif terhadap pusat.
// `a` adalah arah pose, `w` putaran lambat supaya pose pun tidak pernah diam.
const ring = (i, n, w) => TAU * i / n + w;
const POSES = {
    gumpal: (i, a, w) => i ? [Math.cos(ring(i, 10, w)) * 27, Math.sin(ring(i, 10, w)) * 25, 19] : [0, 0, 27],
    genangan: (i, a, w) => {
        const q = i * 2.4 + w * .5, d = 21 * Math.sqrt(i);
        return [Math.cos(q) * d * 1.15, Math.sin(q) * d * .62, 18];
    },
    ulur: (i, a, w) => {
        const u = (i / (LUMPS - 1) - .5) * 2, n = Math.sin(u * 3.4 + w * 3) * 20;
        return [Math.cos(a) * u * 80 - Math.sin(a) * n, Math.sin(a) * u * 80 + Math.cos(a) * n, 20 - 7 * Math.abs(u)];
    },
    belah: (i, a, w) => {
        if (i === 0) return [0, 0, 11]; // leher lengket di antara dua gumpalan
        const side = i % 2 ? 1 : -1, q = i * 1.3 + w;
        return [Math.cos(a) * side * 50 + Math.cos(q) * 15, Math.sin(a) * side * 50 + Math.sin(q) * 15, side > 0 ? 20 : 16];
    },
    cincin: (i, a, w) => [Math.cos(ring(i, LUMPS, w)) * 47, Math.sin(ring(i, LUMPS, w)) * 41, 14 + 5 * Math.sin(i * 2.1 + w * 2)],
    leleh: (i, a, w) => {
        const u = i / (LUMPS - 1);
        return [Math.sin(i * 2.3 + w) * 34 * u, -48 + 98 * u, 13 + 12 * u];
    },
    cabik: (i, a, w) => {
        if (i < 3) return [Math.cos(i * 2.1 + w) * 13, Math.sin(i * 2.1 + w) * 13, 22];
        const q = i * 2.4 + w * .6, d = 38 + 30 * Math.abs(Math.sin(i * 1.7 + w));
        return [Math.cos(q) * d, Math.sin(q) * d, 14];
    },
};
export const POSE_NAMES = Object.keys(POSES);

export class Slime {
    constructor(x, y, rand = Math.random) {
        Object.assign(this, {x, y, vx: 0, vy: 0, t: 0, phase: 0, excite: 0, sleeping: false,
            dragging: false, food: null, rectId: null, s: 0, dir: 1, dwell: 0, fear: 0});
        this.rand = rand;
        this.trail = [];
        this.lastPointer = null;
        this.pose = 'gumpal';
        this.poseAngle = 0;
        this.poseLeft = 2;
        this.lumps = Array.from({length: LUMPS}, (_, i) => {
            const [ox, oy, r] = POSES.gumpal(i, 0, 0);
            return {x: x + ox, y: y + oy, vx: 0, vy: 0, r, seed: rand() * TAU, stiff: 26 + 34 * rand()};
        });
        this.strands = [];
        this.drops = [];
        this.bubbles = [];
        this.feet = Array.from({length: FEET}, () => {
            const f = {};
            this._sprout(f);
            f.grow = rand();
            f.life = 1 + 6 * rand();
            return f;
        });
    }

    feed(x, y) { this.food = {x, y, ttl: 5}; this.excite = 1; this.sleeping = false; }

    // world: {pointer: [x,y], rects: [{id,x,y,width,height}], bounds: rect}
    step(dt, world) {
        // Saat tidur satu langkah bisa 200 ms; pegas butuh langkah kecil agar stabil.
        const n = Math.max(1, Math.ceil(dt / MAX_STEP - 1e-6));
        for (let i = 0; i < n; i++) this._step(dt / n, world);
    }

    _step(dt, world) {
        this.t += dt;
        this.excite = Math.max(0, this.excite - dt * .35);
        this.phase += dt * TAU * (this.sleeping ? .12 : .38 + this.excite * 1.5);
        const [px, py] = world.pointer;
        const pv = this.lastPointer ? Math.hypot(px - this.lastPointer[0], py - this.lastPointer[1]) / dt : 0;
        this.lastPointer = [px, py];

        let ax = 0, ay = 0, max = 34;
        if (this.dragging) {
            this.vx = this.vy = 0;
        } else if (!this.sleeping) {
            const dx = this.x - px, dy = this.y - py, d = Math.hypot(dx, dy) || 1;
            // Kabur hanya dari kursor yang cepat; didekati pelan berarti boleh dipegang.
            if (d < 150 && pv > 450) { this.fear = .7; this.fdx = dx / d; this.fdy = dy / d; }
            this.fear = Math.max(0, this.fear - dt);
            if (this.fear > 0) {
                ax = this.fdx; ay = this.fdy; max = 230;
            } else {
                const [gx, gy] = this._goal(dt, world);
                const ex = gx - this.x, ey = gy - this.y, e = Math.hypot(ex, ey) || 1;
                const slow = Math.min(1, e / 40);
                ax = ex / e * slow; ay = ey / e * slow;
                if (this.food) max = 420;
            }
        }
        // Gerak tersendat mengikuti denyut, seperti aliran sitoplasma.
        const surge = this.food || this.fear > 0 ? 1 : .55 + .45 * Math.sin(this.phase);
        const k = 1 - Math.exp(-dt * 5);
        this.vx += (ax * max * surge - this.vx) * k;
        this.vy += (ay * max * surge - this.vy) * k;
        const b = world.bounds;
        this.x = clamp(this.x + this.vx * dt, b.x + 30, b.x + b.width - 30);
        this.y = clamp(this.y + this.vy * dt, b.y + 30, b.y + b.height - 30);
        this._morph(dt);
        this._feet(dt);
        this._goo(dt);
        this._trail(dt);
    }

    // Ganti pose terus-menerus; pegas yang kurang teredam membuat badan bergoyang saat berubah.
    _morph(dt) {
        this.poseLeft -= dt * (1 + this.excite * 2);
        if (this.sleeping) {
            this.pose = 'genangan';
        } else if (this.poseLeft <= 0) {
            const next = POSE_NAMES.filter(p => p !== this.pose);
            this.pose = next[Math.floor(this.rand() * next.length)];
            this.poseAngle = Math.hypot(this.vx, this.vy) > 12 ? Math.atan2(this.vy, this.vx) : this.rand() * TAU;
            this.poseLeft = 1.8 + this.rand() * 2.6;
        }
        const calm = this.sleeping ? .25 : 1, w = this.t * .45 * calm;
        this.lumps.forEach((l, i) => {
            const [ox, oy, r] = POSES[this.pose](i, this.poseAngle, w);
            const q = this.t * calm;
            const tx = this.x + ox + calm * 13 * Math.sin(q * 1.3 + l.seed);
            const ty = this.y + oy + calm * 13 * Math.sin(q * 1.7 + l.seed * 2.3);
            l.vx += ((tx - l.x) * l.stiff - l.vx * 5.5) * dt;
            l.vy += ((ty - l.y) * l.stiff - l.vy * 5.5) * dt;
            l.x += l.vx * dt; l.y += l.vy * dt;
            const dx = l.x - this.x, dy = l.y - this.y, d = Math.hypot(dx, dy);
            if (d > MAX_LUMP) { l.x = this.x + dx / d * MAX_LUMP; l.y = this.y + dy / d * MAX_LUMP; }
            const throb = 1 + .13 * Math.sin(this.phase + l.seed) + .07 * Math.sin(q * 2.9 + l.seed * 3);
            l.r += (r * throb - l.r) * Math.min(1, dt * 3.5);
        });
    }

    // Lengan baru selalu berbeda arah, panjang, lengkung dan ranting.
    _sprout(f) {
        const {rand} = this;
        let a = 0, best = -1;
        for (let i = 0; i < 4; i++) { // pilih arah yang paling lowong
            const c = rand() * TAU;
            const gap = Math.min(4, ...this.feet?.filter(o => o !== f).map(o => Math.abs(Math.atan2(Math.sin(o.a - c), Math.cos(o.a - c)))) ?? []);
            if (gap > best) { best = gap; a = c; }
        }
        const l = REACH * (.55 + .5 * rand());
        const x = this.x + Math.cos(a) * l, y = this.y + Math.sin(a) * l;
        Object.assign(f, {a, l, x, y, fx: x, fy: y, tx: x, ty: y, k: 1, grow: 0, dying: false,
            life: 3 + 7 * rand(), fat: .75 + .6 * rand(), root: Math.floor(rand() * LUMPS),
            bend: (rand() - .5) * 70, seed: rand() * TAU,
            twigs: Array.from({length: 1 + Math.floor(rand() * 3)}, () => ({
                at: .45 + .5 * rand(), a: (rand() < .5 ? -1 : 1) * (.5 + .7 * rand()), l: 14 + 20 * rand(), seed: rand() * TAU}))});
    }

    // Benang lendir tertinggal di titik lama, meregang, lalu putus.
    _string(x, y) {
        if (this.strands.length > 9) this.strands.shift();
        this.strands.push({x, y, lump: Math.floor(this.rand() * LUMPS), life: 1, ttl: 1.8 + 2.4 * this.rand(), w: 2 + 2.2 * this.rand(), snap: 0});
    }

    _goo(dt) {
        const {rand} = this;
        for (const s of this.strands) {
            const l = this.lumps[s.lump];
            s.life -= dt / s.ttl;
            if (s.life <= 0 || Math.hypot(l.x - s.x, l.y - s.y) > 175) s.snap += dt * 3.2;
        }
        this.strands = this.strands.filter(s => s.snap < 1 && Math.hypot(s.x - this.x, s.y - this.y) < 205);

        const calm = this.sleeping ? .2 : 1;
        if (this.drops.length < 4 && rand() < dt * .7 * calm) {
            const low = this.lumps.reduce((p, l) => l.y + l.r * rand() > p.y + p.r * rand() ? l : p);
            this.drops.push({x: low.x + (rand() - .5) * low.r, y: low.y + low.r * .7, y0: low.y + low.r, vy: 5, r: 5 + 5 * rand(), end: 45 + 55 * rand()});
        }
        for (const p of this.drops) {
            p.vy += (p.y - p.y0 < 20 ? 16 : 190) * dt; // menggantung dulu, lalu jatuh
            p.y += p.vy * dt;
            if (p.y - p.y0 > p.end) { p.gone = true; this._stain(p.x, p.y, p.r * 1.5); }
        }
        this.drops = this.drops.filter(p => !p.gone && Math.hypot(p.x - this.x, p.y - this.y) < 195);

        if (this.bubbles.length < 7 && rand() < dt * 2.2 * calm)
            this.bubbles.push({lump: Math.floor(rand() * LUMPS), a: rand() * TAU, d: rand() * .6, r: 3 + 6 * rand(), k: 0, speed: .35 + .6 * rand()});
        for (const b of this.bubbles) b.k += dt * b.speed * calm;
        this.bubbles = this.bubbles.filter(b => b.k < 1);
    }

    _stain(x, y, r) {
        this.trail.push({x, y, r, life: 1});
        if (this.trail.length > 60) this.trail.shift();
    }

    _goal(dt, world) {
        if (this.food) {
            this.food.ttl -= dt;
            if (this.food.ttl > 0 && Math.hypot(this.food.x - this.x, this.food.y - this.y) > 12)
                return [this.food.x, this.food.y];
            this.food = null; this.rectId = null;
        }
        // Jendela yang baru dibuat sesaat berukuran 0x0; kelilingnya nol dan menghasilkan NaN.
        const usable = world.rects.filter(q => q.width > 0 && q.height > 0);
        const list = usable.length ? usable : [{
            // Mtk.Rectangle memakai getter, jadi tidak bisa di-spread.
            id: 'screen', x: world.bounds.x, y: world.bounds.y,
            width: world.bounds.width, height: world.bounds.height,
        }];
        this.dwell -= dt;
        let r = list.find(q => q.id === this.rectId);
        if (!r || this.dwell <= 0) {
            r = list[Math.floor(this.rand() * list.length)];
            this.rectId = r.id;
            this.dwell = 25 + this.rand() * 30;
            this.dir = this.rand() < .5 ? -1 : 1;
            this.s = nearestS(r, this.x, this.y);
        }
        const g = pointOnRect(r, this.s);
        if (Math.hypot(g[0] - this.x, g[1] - this.y) < 60)
            this.s += this.dir * 30 * dt;
        return g;
    }

    _feet(dt) {
        const lx = this.vx * .5, ly = this.vy * .5;
        const calm = this.sleeping ? .15 : 1;
        for (const f of this.feet) {
            f.life -= dt * calm * (1 + this.excite);
            if (f.life <= 0 && !f.dying) { f.dying = true; this._string(f.x, f.y); }
            f.grow = clamp(f.grow + dt * (f.dying ? -2.4 : 1.1 * calm), 0, 1);
            if (f.dying && f.grow === 0) this._sprout(f);
            f.a += dt * calm * .22 * Math.sin(this.t * .6 + f.seed);
            const rest = [this.x + Math.cos(f.a) * f.l + clamp(lx, -50, 50), this.y + Math.sin(f.a) * f.l + clamp(ly, -50, 50)];
            if (f.k >= 1 && Math.hypot(f.x - rest[0], f.y - rest[1]) > 42) {
                if (this.rand() < .45) this._string(f.x, f.y);
                f.fx = f.x; f.fy = f.y; f.k = 0;
                f.tx = rest[0] + (this.rand() - .5) * 24;
                f.ty = rest[1] + (this.rand() - .5) * 24;
            }
            if (f.k < 1) {
                f.k = Math.min(1, f.k + dt * (Math.hypot(this.vx, this.vy) > 90 ? 7 : 1.6));
                const u = f.k * f.k * (3 - 2 * f.k);
                f.x = f.fx + (f.tx - f.fx) * u; f.y = f.fy + (f.ty - f.fy) * u;
            }
            const dx = f.x - this.x, dy = f.y - this.y, d = Math.hypot(dx, dy);
            if (d > MAX_ARM) {
                const q = MAX_ARM / d;
                f.x = this.x + dx * q; f.y = this.y + dy * q;
                f.fx = f.x; f.fy = f.y; f.k = Math.min(f.k, .3);
                f.tx = rest[0]; f.ty = rest[1];
            }
        }
    }

    _trail(dt) {
        for (const p of this.trail) p.life -= dt / 9;
        this.trail = this.trail.filter(p => p.life > 0);
        const l = this.trail.at(-1);
        if (!l || Math.hypot(l.x - this.x, l.y - this.y) > 14)
            this._stain(this.x + (this.rand() - .5) * 46, this.y + (this.rand() - .5) * 46, 4 + this.rand() * 9);
    }
}
