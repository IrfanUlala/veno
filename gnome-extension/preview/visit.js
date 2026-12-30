// Kunjungan Veno ke jendela yang sedang dipakai: menempel di dindingnya, mengetuk, mencengkeram tepinya,
// bergelantungan, atau mengitarinya. Ia hanya menyentuh tepinya; jendelanya sendiri tidak pernah digeser.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const OUT = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // arah keluar sisi atas, kanan, bawah, kiri
const OFF = 21;          // jarak tulang punggung dari dinding; tubuhnya lebih lebar, jadi tergencet rata
const THROW = 260;       // jendela meloncat sejauh ini sekaligus: pegangannya lepas
const KINDS = ['tempel', 'ketuk', 'gantung', 'cengkeram', 'panjat'];

// Cara mendatangi yang diizinkan pengguna; tidak mengulang yang terakhir selama ada pilihan lain.
const pickable = (kinds, last) => { const all = KINDS.filter(k => !kinds || kinds.includes(k)), rest = all.filter(k => k !== last); return rest.length ? rest : all.length ? all : KINDS; };

export const edge = (r, side, u) => side % 2 ? [side === 1 ? r.x + r.width : r.x, r.y + r.height * u] : [r.x + r.width * u, side === 2 ? r.y + r.height : r.y];
// Jendela yang terakhir dipakai ada di urutan pertama; tanpa jendela, dinding layarnya sendiri.
export const focused = w => w.rects.find(r => r.width >= 160 && r.height >= 120) ?? {id: 'screen', x: w.bounds.x, y: w.bounds.y, width: w.bounds.width, height: w.bounds.height};
const lookup = (w, id) => id === 'screen' ? {id, x: w.bounds.x, y: w.bounds.y, width: w.bounds.width, height: w.bounds.height} : w.rects.find(r => r.id === id && r.width > 0 && r.height > 0);

export class Visit {
    // caret: letak ketikan; selama mengetik ia hanya menempel diam. wall: mendatangi batas layar, bukan jendelanya.
    constructor(world, core, last, rand, caret = null, wall = false) {
        const r = wall ? lookup(world, 'screen') : focused(world), kinds = caret ? ['tempel'] : pickable(world.kinds, last);
        Object.assign(this, {rand, wander: wall, id: r.id, rect: {...r}, kind: kinds[Math.floor(rand() * kinds.length)], phase: 'datang', age: 0, left: 6 + 5 * rand(), beat: .6, dir: rand() < .5 ? -1 : 1, over: false});
        this._place(world, core, caret);
    }

    // Pilih bagian dinding yang dekat, jauh dari penunjuk, dan tidak menutupi tombol jendela di kanan atas.
    _place({bounds: b, pointer}, core, caret) {
        const {rect: r, rand} = this, room = [r.y - b.y, b.x + b.width - r.x - r.width, b.y + b.height - r.y - r.height, r.x - b.x];
        let best = Infinity;
        for (let i = 0; i < 40; i++) {
            const side = this.kind === 'gantung' ? (room[2] > 190 ? 2 : 0) : i % 4, len = side % 2 ? r.height : r.width;
            const pad = Math.min(.5, 110 / len), u = clamp(pad + (1 - 2 * pad) * rand(), pad, side === 0 ? Math.max(pad, .68) : 1 - pad);
            const [x, y] = edge(r, side, u);
            // Tempatnya dan ancang-ancangnya harus di dalam layar; kalau perlu datang dari arah sebaliknya.
            const inside = l => { const px = side % 2 ? x : x + l, py = side % 2 ? y + l : y; return px >= b.x - 1 && py >= b.y - 1 && px <= b.x + b.width + 1 && py <= b.y + b.height + 1; };
            const dir = [this.dir, -this.dir].find(d => inside(-85 * d - 18 * d) && inside(75 * d));
            if (!dir) continue;
            const cost = Math.hypot(x - core.x, y - core.y) * .5 + 260 * rand() + (Math.hypot(x - pointer[0], y - pointer[1]) < 190 ? 2000 : 0) + (caret && Math.hypot(x - caret[0], y - caret[1]) < 190 ? 2000 : 0);
            if (cost < best) { best = cost; Object.assign(this, {side, u, len, way: dir, face: room[side] >= 60 ? 1 : -1}); }
        }
        if (best === Infinity) { this.over = true; this.side = 0; this.u = .5; this.face = 1; } else this.dir = this.way;
    }

    get out() { const [x, y] = OUT[this.side]; return [x * this.face, y * this.face]; }
    get attached() { return this.phase !== 'datang'; }
    // Titik di dinding, `along` piksel searah gerak dari tempat tujuannya, `off` piksel dari permukaannya.
    point(along = 0, off = OFF) {
        const [x, y] = edge(this.rect, this.side, this.u), [ox, oy] = this.out, s = this.dir * along;
        return this.side % 2 ? [x + ox * off, y + s] : [x + s, y + oy * off];
    }
    // Dinding tempat tubuhnya tergencet: titik dan arah menjauhinya.
    get wall() { if (this.phase === 'datang' || this.kind === 'gantung' || this.kind === 'panjat') return null; const [x, y] = this.point(0, 0), [nx, ny] = this.out; return {x, y, nx, ny}; }

    // Jendelanya bergerak: hasilnya geseran dinding, null bila tidak ada lagi atau meloncat.
    follow(world, settled) {
        const now = lookup(world, this.id);
        if (!now) return null;
        const [ax, ay] = edge(this.rect, this.side, this.u), [bx, by] = edge(now, this.side, this.u);
        this.rect = {...now};
        if (settled && !this.wander && focused(world).id !== this.id) { // yang fokus sudah berganti dan menetap
            if (this.attached) this.left = Math.min(this.left, 1.2); else this.over = true;
        }
        return this.attached && Math.hypot(bx - ax, by - ay) > THROW ? null : [bx - ax, by - ay];
    }

    // Hasil: sasaran kepala [x, y, laju] atau null bila sedang diam menempel.
    step(dt, veno) {
        this.age += dt;
        const head = veno.trail?.[0] ?? veno.spine[0], far = p => Math.hypot(p[0] - head.x, p[1] - head.y);
        if (this.phase === 'datang') {
            const p = this.point(-85), d = far(p);
            if (this.age > 24) this.over = true;
            if (d < 32) { this.phase = 'rapat'; this.age = 0; if (this.kind === 'panjat') { this.phase = 'keliling'; veno.onto(this.rect, this.dir); } }
            return [...p, clamp(d * .6, 75, 190)];
        }
        if (this.phase === 'rapat') { // menyusuri dindingnya sebentar supaya seluruh badannya menempel
            const [ex, ey] = this.point(50), [px, py] = this.point(0), t = this.side % 2 ? [0, this.dir] : [this.dir, 0];
            const s = (head.x - px) * t[0] + (head.y - py) * t[1];
            if (s > 38 || this.age > 6) { this.phase = 'diam'; this.age = 0; this._arrive(veno); }
            return s > 0 ? [ex + t[0] * 30, ey + t[1] * 30, 60] : [...this.point(s + 55), 75];
        }
        this.left -= dt;
        if (veno.quiet) this.left = this.kind === 'tempel' && focused(veno.world).id === this.id ? Math.max(this.left, 1.5) : this.swing || this.phase === 'keliling' ? Math.min(this.left, .8) : this.left;
        if (this.left <= 0) this.over = true;
        if (this.phase === 'keliling') return [...veno.along(this.rect), 105];
        if (this.kind === 'ketuk' && !veno.quiet && (this.beat -= dt) <= 0 && this.left > 1.2) { // tiga ketukan, jeda, lalu lagi
            const at = 75 + 45 * this.rand();
            for (let i = 0; i < 3; i++) veno.cast.push({at: () => this.point(at, 0), hold: .06, fat: .7, delay: i * .3, bend: -this.dir, tag: 'ketuk', splay: 9});
            this.beat = 2.8 + 1.5 * this.rand();
        }
        return null;
    }

    _arrive(veno) {
        const until = () => this.over;
        veno.mood.feel({tempel: 'penasaran', ketuk: 'usil', gantung: 'senang', cengkeram: 'garang'}[this.kind], 3.2);
        if (this.kind === 'cengkeram') for (const s of [-1, 1]) { // dua belalai merentang di sepanjang dinding
            const max = this.dir * s > 0 ? this.len * (1 - this.u) : this.len * this.u, l = s * clamp(max - 8, 40, 210);
            veno.cast.push({at: () => this.point(l, 0), hold: Infinity, until, fat: .8, bend: s, tag: 'tahan', splay: 20});
        }
        if (this.kind !== 'gantung') return;
        // Bandul: kepalanya di atas, badannya jatuh dan berayun di bawah pegangannya.
        const h = veno.spine[0], e = veno.spine[5], [ax, ay] = this.point(0, 0);
        this.grip = this.side % 2 ? h.y - ay : (h.x - ax) * this.dir;
        const [x, y] = this.point(this.grip, 0);
        const a = Math.atan2(e.x - h.x, Math.max(6, e.y - h.y)), w = clamp(((e.vx - h.vx) * Math.cos(a) - (e.vy - h.vy) * Math.sin(a)) / 69, -3, 3); // laju badannya terbawa ke ayunan
        this.swing = {a, w, rope: 14, t: 0, from: veno.spine.map(p => [p.x - x, p.y - y])};
        for (const s of [-1, 1]) veno.cast.push({at: () => this.point(this.grip + s * 24, 0), hold: Infinity, until, fat: .75, bend: s, tag: 'tahan', splay: 15});
    }

    // Letak keenam ruas saat bergelantungan. shift: geseran jendela sejak langkah terakhir.
    hang(dt) {
        const q = this.swing, [x, y] = this.point(this.grip, 0), l = q.rope + 55;
        const long = (52 - q.rope) * (1 - Math.exp(-dt * 1.8));
        q.t += dt; q.rope += long; q.w *= (l / (l + long)) ** 2; // tali memanjang: ayunannya melambat, momentum sudutnya tetap
        q.w += (-900 / (l + long) * Math.sin(q.a) - .3 * q.w) * dt; q.w = clamp(q.w, -7, 7);
        q.a = clamp(q.a + q.w * dt, -1.6, 1.6);
        const k = Math.min(1, q.t / .5), u = k * k * (3 - 2 * k);
        return q.from.map(([fx, fy], i) => {
            const a = q.a - q.w * .035 * i, d = q.rope + i * 17; // ekornya tertinggal
            return {x: x + fx + (Math.sin(a) * d - fx) * u, y: y + fy + (Math.cos(a) * d - fy) * u};
        });
    }
}
