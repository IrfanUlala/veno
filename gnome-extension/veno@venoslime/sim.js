// Simulasi tubuh Veno. Tidak bergantung pada GNOME Shell sehingga bisa diuji sendiri.
const TAU = Math.PI * 2;
const FEET = 11;
const REACH = 112;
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

export class Slime {
    constructor(x, y, rand = Math.random) {
        Object.assign(this, {x, y, vx: 0, vy: 0, t: 0, phase: 0, excite: 0, sleeping: false,
            dragging: false, food: null, rectId: null, s: 0, dir: 1, dwell: 0, fear: 0});
        this.rand = rand;
        this.trail = [];
        this.lastPointer = null;
        this.feet = Array.from({length: FEET}, (_, i) => {
            const a = TAU * i / FEET, l = REACH * (.55 + .4 * rand());
            const fx = x + Math.cos(a) * l, fy = y + Math.sin(a) * l;
            return {a, l, x: fx, y: fy, fx, fy, tx: fx, ty: fy, k: 1, bend: (rand() - .5) * 44,
                twigs: Array.from({length: 5}, (_u, j) => ({a: (j - 2) * .42 + (rand() - .5) * .3, l: 12 + 15 * rand()}))};
        });
    }

    feed(x, y) { this.food = {x, y, ttl: 5}; this.excite = 1; this.sleeping = false; }

    // world: {pointer: [x,y], rects: [{id,x,y,width,height}], bounds: rect}
    step(dt, world) {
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
        this._feet(dt);
        this._trail(dt);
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
        for (const f of this.feet) {
            const rest = [this.x + Math.cos(f.a) * f.l + clamp(lx, -50, 50), this.y + Math.sin(f.a) * f.l + clamp(ly, -50, 50)];
            if (f.k >= 1 && Math.hypot(f.x - rest[0], f.y - rest[1]) > 42) {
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
            if (d > REACH * 1.45) { // urat tidak boleh lebih panjang dari kanvas
                const q = REACH * 1.45 / d;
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
            this.trail.push({x: this.x + (this.rand() - .5) * 26, y: this.y + (this.rand() - .5) * 26, r: 3 + this.rand() * 7, life: 1});
        if (this.trail.length > 60) this.trail.shift();
    }
}
