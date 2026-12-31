// Sentuhan Veno pada benda yang dilewatinya: tepi jendela yang dipanjat, dan batas layar tempat badannya bersandar.
// Hanya letak kotaknya yang dipakai; jendelanya sendiri tidak pernah digeser.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const NEAR = 95;   // tepi sejauh ini dari badannya mulai diperhatikan
const LEAN = 62;   // sedekat ini dengan batas layar berarti bersandar
const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // arah keluar sisi atas, kanan, bawah, kiri
const inside = (r, x, y) => x > r.x && y > r.y && x < r.x + r.width && y < r.y + r.height;

// Celah sempit di antara dua kotak yang bersebelahan. axis: arah melintangnya; mid dan half: tengah dan setengah lebarnya; lo dan hi: ujung-ujungnya.
export function gaps(rects) {
    const all = [];
    for (const a of rects) for (const c of rects) for (const [x, y, w, h] of [['x', 'y', 'width', 'height'], ['y', 'x', 'height', 'width']]) {
        const from = a[x] + a[w], gap = c[x] - from, lo = Math.max(a[y], c[y]), hi = Math.min(a[y] + a[h], c[y] + c[h]), mid = from + gap / 2, at = (lo + hi) / 2;
        if (a === c || gap < 14 || gap > 90 || hi - lo < 110) continue;
        if (rects.some(r => r !== a && r !== c && r[x] < mid && r[x] + r[w] > mid && r[y] < at && r[y] + r[h] > at)) continue; // ada jendela lain di celahnya
        all.push({key: `${a.id}|${c.id}|${x}`, axis: x, mid, half: gap / 2, lo, hi});
    }
    return all;
}

export class Touch {
    constructor(rand = Math.random) { Object.assign(this, {rand, slot: null, lips: new Map(), wall: null, climb: 0, wait: 0, pat: 0, crossed: 0, leaned: 0}); }

    // Tepi jendela menahan sebentar saat kepalanya memanjat.
    get drag() { return 1 - .45 * this.climb; }

    // Lebar badan di titik ini: terjepit tepat di atas tepinya, menggembung di kedua sisinya.
    pinch(x, y) {
        let w = 1;
        for (const l of this.lips.values()) {
            const d = (x - l.x) * l.nx + (y - l.y) * l.ny, a = d / 13, b = (Math.abs(d) - 29) / 13;
            w *= 1 + l.k * (.13 * Math.exp(-b * b) - .27 * Math.exp(-a * a));
        }
        return Math.max(.42, w);
    }

    // Celah yang sedang dilaluinya. Hanya bila ia menyusurinya, bukan sekadar menyeberang dari satu jendela ke jendela lain.
    _slot(dt, v, rects, busy) {
        const across = p => p[this.near.axis], along = p => p[this.near.axis === 'x' ? 'y' : 'x'], c = v.spine[2], path = v.slit?.path[0]; let now = null;
        if (!busy && !v.adrift) for (const g of gaps(rects)) {
            this.near = g; const held = this.slot?.key === g.key, mine = path && Math.abs(path[g.axis === 'x' ? 0 : 1] - g.mid) < 3, off = Math.abs(across(c) - g.mid), way = Math.abs(g.axis === 'x' ? Math.sin(v.heading) : Math.cos(v.heading));
            const at = v.spine.some(p => along(p) > g.lo - 34 && along(p) < g.hi + 34); if (at && (held ? off < g.half + 50 : mine ? off < g.half + 40 : off < g.half + 6 && way > .85 && v.pace > 16)) { now = g; break; }
        }
        const old = this.slot; if (now) this.slot = {...now, k: old?.key === now.key ? old.k : 0}; if (!this.slot) return;
        this.slot.k += ((now ? 1 : 0) - this.slot.k) * (1 - Math.exp(-dt * (now ? 5 : 3.5))); if (!now && this.slot.k < .02) this.slot = null;
    }
    // Titik badan di dalam celah: makin dekat ke dindingnya makin rapat, tidak pernah melewatinya. Di mulut celahnya melebar seperti corong. hard: ujung serat, yang menempel tepat di dindingnya.
    fit(x, y, hard = false) {
        const {axis, mid, half, lo, hi, k} = this.slot, flip = axis === 'y', d = (flip ? y : x) - mid, a = flip ? x : y, out = Math.max(lo - a, a - hi, 0), room = half - 1 + 1.15 * out, e = Math.abs(d), free = room * .5;
        if (out > 90 || e <= (hard ? room : free)) return [x, y];
        const to = mid + Math.sign(d) * (hard ? room : room - (room - free) * Math.exp((free - e) / (room - free))), was = mid + d, at = was + (to - was) * k;
        return flip ? [x, at] : [at, y];
    }

    step(dt, v, world) {
        const {bounds: b, rects} = world, c = v.spine[2], h = v.trail?.[0] ?? v.spine[0], hx = Math.cos(v.heading), hy = Math.sin(v.heading);
        const busy = v.sleeping || !!v.grab || v.fear > 0 || !!v.act?.attached || v.bond.busy || v.gait.slinging || v.mode === 'nest' || v.mode === 'weave' || v.mode === 'eat', walking = !busy && v.pace > 16;
        this.climb *= Math.exp(-dt * 2.6); this.wait -= dt; this.pat -= dt;
        const seen = new Set();
        if (!busy) rects.forEach((r, i) => {
            if (r.width < 60 || r.height < 60) return;
            SIDES.forEach(([nx, ny], side) => {
                const x = nx ? r.x + (nx > 0 ? r.width : 0) : clamp(c.x, r.x, r.x + r.width), y = ny ? r.y + (ny > 0 ? r.height : 0) : clamp(c.y, r.y, r.y + r.height);
                if (Math.hypot(x - c.x, y - c.y) > NEAR) return;
                if (nx ? x < b.x + 14 || x > b.x + b.width - 14 : y < b.y + 14 || y > b.y + b.height - 14) return; // menyatu dengan batas layar
                if (rects.slice(0, i).some(q => inside(q, x, y))) return; // tertutup jendela di atasnya
                const key = `${r.id}/${side}`, l = this.lips.get(key) ?? {k: 0, side: null};
                seen.add(key); this.lips.set(key, l);
                Object.assign(l, {x, y, nx, ny, want: Math.abs(hx * nx + hy * ny) > .45 ? 1 : .25});
                const now = Math.sign((h.x - x) * nx + (h.y - y) * ny), was = l.side;
                l.side = now;
                if (walking && was && now && was !== now && this.wait <= 0 && l.want === 1) this._over(v, l, r);
            });
        });
        this._slot(dt, v, rects.filter(r => r.width >= 60 && r.height >= 60), v.sleeping || !!v.grab || !!v.act?.attached || v.mode === 'nest');
        for (const [key, l] of this.lips) { const to = seen.has(key) ? l.want : 0; l.k += (to - l.k) * (1 - Math.exp(-dt * 5)); if (!to && l.k < .02) this.lips.delete(key); }
        this._wall(v, b, c, hx, hy, busy, walking);
    }

    // Kepalanya baru melewati sebuah tepi: dua tentakel berpegangan di kiri dan kanannya sampai badannya lewat.
    _over(v, l, r) {
        this.climb = 1; this.wait = 1.5; this.crossed++;
        const c = v.trail?.[0] ?? v.spine[0], {nx, ny} = l, from = v.t, until = () => v.t - from > 2.4 || Math.hypot((v.spine[4].x - l.x) * nx, (v.spine[4].y - l.y) * ny) < 12 && v.t - from > .5;
        for (const s of [-1, 1]) {
            const o = s * (44 + 22 * this.rand()), x = nx ? r.x + (nx > 0 ? r.width : 0) : clamp(c.x + o, r.x + 4, r.x + r.width - 4), y = ny ? r.y + (ny > 0 ? r.height : 0) : clamp(c.y + o, r.y + 4, r.y + r.height - 4);
            v.cast.push({at: () => [x, y], hold: 2.4, until, fat: .5, splay: 13, bend: s * .6, tag: 'tepi', root: 1, delay: s > 0 ? .1 : 0, more: {fast: 1.7}});
        }
    }

    // Batas layar: begitu dekat ia menyentuhnya, lalu menepuk-nepuk sepanjang jalan.
    _wall(v, b, c, hx, hy, busy, walking) {
        const gap = [c.y - b.y, b.x + b.width - c.x, b.y + b.height - c.y, c.x - b.x], i = gap.indexOf(Math.min(...gap)), near = gap[i] < LEAN;
        if (busy || !near) { if (gap[i] > LEAN + 25 || busy) this.wall = null; return; }
        const fresh = this.wall !== i, [nx, ny] = SIDES[i];
        if (fresh) { this.wall = i; this.leaned++; }
        if (!walking || !fresh && this.pat > 0) return;
        this.pat = 1.3 + .9 * this.rand();
        const at = o => [clamp(nx ? (nx > 0 ? b.x + b.width - 3 : b.x + 3) : c.x + o, b.x + 3, b.x + b.width - 3), clamp(ny ? (ny > 0 ? b.y + b.height - 3 : b.y + 3) : c.y + o, b.y + 3, b.y + b.height - 3)];
        const go = nx ? hy : hx, ahead = Math.sign(go) || 1;
        for (const o of fresh ? [-62, 62] : [ahead * (78 + 26 * this.rand())]) { const p = at(o); v.cast.push({at: () => p, hold: fresh ? .9 : .6, fat: .5, splay: 15, bend: Math.sign(o) * .5, tag: 'tepi', root: fresh ? 2 : 1, more: {fast: 1.5}}); }
    }
}
