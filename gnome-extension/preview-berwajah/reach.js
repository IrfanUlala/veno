// Tentakel panjang yang merambat di permukaan kaca menuju titik mana pun di layar.
// Fisikanya: ujungnya merayap dan meletakkan tubuhnya di belakangnya; gesekan menahan setiap lekukan
// di tempatnya. Lekukan hanya hilang karena tegangan, dan tentakel pulang lewat jalurnya sendiri.
// Hanya memakai posisi baris ketik dan waktu ketukan; isi ketikan tidak pernah diterima di sini.
import {vein} from './nest.js';

const TAU = Math.PI * 2;
const SEG = 11;          // panjang satu ruas
const SLIP = 1.15;       // regangan yang masih ditahan gesekan sebelum ruas ikut terseret
const LIMIT = 170;       // ruas terbanyak
const MAX = 5;
const turn = a => Math.atan2(Math.sin(a), Math.cos(a));

export class Reach {
    constructor(rand = Math.random) {
        Object.assign(this, {rand, t: 0, arms: [], line: null, lastKey: -9, tease: 6 + 4 * rand(), covers: 0});
    }

    get busy() { return this.arms.some(q => q.tag !== 'under' && q.tag !== 'wild'); }

    // at: () => [x, y], dibaca terus supaya ujungnya menempel pada sasaran yang bergerak.
    // on: dipanggil sekali tepat saat ujungnya mengenai sasaran.
    shoot({at, node = 1, hold = .4, r = 3.6, on = null, tag = '', veins = 0, delay = 0, speed = 1150}) {
        if (this.arms.length >= MAX) { // yang tanpa tugas mengalah pada yang bekerja
            const i = this.arms.findIndex(q => q.tag === 'wild');
            if (i >= 0) this.arms.splice(i, 1); else if (tag === 'wild') return;
        }
        const {rand} = this;
        this.arms.push({at, node, hold, r, on, tag, veins, delay, speed, phase: 'go', held: 0, age: 0, gone: 0, dir: null,
            segs: [], front: 0, twigs: [], seed: rand() * TAU, p: null, bias: (rand() < .5 ? -1 : 1) * (.5 + .4 * rand()), freq: 5 + 3 * rand()});
    }

    // Perintah pada satu titik: tentakel merambat ke sana lalu ujungnya menyebar.
    strike(x, y, on = null) {
        this.shoot({at: () => [x, y], node: 0, hold: .35, r: 4, on, tag: 'strike', veins: 20});
    }

    // Mencengkeram tepi sebuah kotak dari dua sisi; `on` dipanggil saat keduanya menempel.
    seize(rect, on, hold = .8) {
        const spots = [[.15, 0], [.85, 0]];
        let left = spots.length;
        spots.forEach(([u, v], i) => this.shoot({
            at: () => [rect.x + rect.width * u, rect.y + rect.height * v], node: i + 1, hold, r: 4, delay: i * .08,
            tag: 'seize', veins: 24, on: () => { if (--left === 0) on?.(); }}));
    }

    // line: {x, y, w, h} kotak tulisan yang sudah diketik; kursor teks ada di ujung kanannya.
    typed(line) {
        const gap = this.t - this.lastKey;
        this.line = line; this.lastKey = this.t;
        if (gap < 2) this.tease -= Math.min(gap, .6);
        for (const q of this.arms) if (q.tag === 'cover' && q.phase === 'hold' && q.held > .35) q.hold = 0; // mundur saat diusir
        if (!this.arms.some(q => q.tag === 'under' && q.phase !== 'back'))
            this.shoot({at: () => [this.line.x + this.line.w + 9, this.line.y + this.line.h + 5], node: 1, hold: Infinity, r: 2.8, tag: 'under', speed: 700});
        if (this.tease <= 0 && line.w > 40) { this.tease = 9 + 7 * this.rand(); this.cover(); }
    }

    cover() {
        if (!this.line) return;
        this.covers++;
        this.shoot({at: () => [this.line.x + this.line.w / 2, this.line.y + this.line.h / 2], node: 0,
            hold: .8 + .6 * this.rand(), r: 4, tag: 'cover', veins: -Math.max(50, this.line.w * .55)});
    }

    // Amukan: beberapa tentakel merambat ke sembarang arah, lalu tergulung pulang.
    thrash(veno, n = 1, reach = 170) {
        const a0 = TAU * this.rand(), c = veno.spine[2];
        for (let i = 0; i < n; i++) {
            const a = a0 + TAU * i / n + this.rand() * .7, l = reach * (.7 + .5 * this.rand()), x = c.x + Math.cos(a) * l, y = c.y + Math.sin(a) * l;
            this.shoot({at: () => [x, y], node: 1 + i % 4, r: 3, tag: 'wild', hold: .25 + .4 * this.rand(), speed: 1500});
        }
    }

    step(dt, veno) {
        this.t += dt;
        const n = Math.max(1, Math.ceil(dt / .02 - 1e-6));
        for (let i = 0; i < n; i++) for (const q of [...this.arms]) this._sub(q, dt / n, veno);
        this.arms = this.arms.filter(q => q.phase !== 'gone');
    }

    _sub(q, dt, veno) {
        if (q.phase === 'gone' || (q.delay -= dt) > 0) return;
        const root = veno.spine[q.node], [ax, ay] = q.at();
        q.p ??= [{x: root.x, y: root.y}, {x: root.x, y: root.y}];
        const p = q.p;
        q.age += dt;
        if (q.phase === 'go') {
            if (this._crawl(q, ax, ay, q.speed * dt * (.5 + Math.max(0, Math.sin(q.age * 22 + q.seed))), true)) {
                q.phase = 'hold';
                this._spread(q);
                q.on?.(); q.on = null;
            }
        } else if (q.phase === 'hold') {
            q.held += dt; q.hold -= dt; q.front += dt * 420;
            if (q.tag === 'under') { // terus merayap di bawah tulisan mengikuti kursor teks
                this._crawl(q, ax, ay, 420 * dt, false);
                if (this.t - this.lastKey > 1.6) q.hold = 0;
            } else { p.at(-1).x = ax; p.at(-1).y = ay; }
            if (q.hold <= 0) { q.phase = 'back'; q.front = Math.min(q.front, 45); }
        } else {
            // Tergulung pulang: ujungnya ditarik mundur menyusuri tubuhnya sendiri.
            q.front -= dt * 700; q.gone += dt;
            this._reel(p, (900 + 1500 * Math.min(1, q.gone * 3)) * dt);
            if (p.length <= 2 && Math.hypot(p.at(-1).x - root.x, p.at(-1).y - root.y) < 14) { q.phase = 'gone'; return; }
        }
        this._tension(q, root, dt);
        q.twigs = q.twigs.filter(b => p.includes(b.at));
        for (const b of q.twigs) b.front = Math.min(b.max, b.front + dt * 160);
    }

    // Ujung melangkah menuju sasaran sambil berbelok; setiap langkah meninggalkan ruas di belakangnya.
    _crawl(q, ax, ay, move, wander) {
        const p = q.p, tip = p.at(-1);
        const d = Math.hypot(ax - tip.x, ay - tip.y);
        if (d <= move + 1) { tip.x = ax; tip.y = ay; return true; }
        const straight = Math.atan2(ay - tip.y, ax - tip.x);
        const sway = wander && q.age < 1.3 ? q.bias * 1.25 * Math.cos(q.age * q.freq * q.speed / 700) * Math.min(1, Math.max(0, d - 35) / 90) : 0;
        q.dir ??= straight + q.bias;
        q.dir += turn(straight + sway - q.dir) * Math.min(1, move * (d < 60 || q.age > 1.5 ? .12 : .045)); // tidak bisa menikung patah
        tip.x += Math.cos(q.dir) * move; tip.y += Math.sin(q.dir) * move;
        const b = p.at(-2);
        if (Math.hypot(tip.x - b.x, tip.y - b.y) > SEG && p.length < LIMIT) {
            const n = {x: tip.x, y: tip.y};
            p.splice(p.length - 1, 0, n);
            if (wander && q.tag !== 'wild' && p.length > 8 && this.rand() < .07 && q.twigs.length < 2) {
                const segs = vein(this.rand, 0, 0, q.dir + (this.rand() < .5 ? -1 : 1) * (.6 + .4 * this.rand()), 18 + 18 * this.rand(), q.r * .45, [], 0, 2);
                q.twigs.push({at: n, segs, front: 0, max: Math.max(...segs.map(s => s.s)) + 9});
            }
        }
        return false;
    }

    _reel(p, move) {
        while (move > 0 && p.length > 1) {
            const tip = p.at(-1), b = p.at(-2), d = Math.hypot(tip.x - b.x, tip.y - b.y);
            if (d > move || p.length === 2) { const k = d ? Math.min(1, move / d) : 1; tip.x += (b.x - tip.x) * k; tip.y += (b.y - tip.y) * k; return; }
            move -= d; p.splice(p.length - 1, 1);
        }
    }

    _tension(q, root, dt) {
        const p = q.p;
        p[0].x = root.x; p[0].y = root.y;
        // Otot memendek saat menarik: lekukan memotong jalan, jadi tentakel menegang tanpa pernah berayun.
        const pull = q.phase !== 'hold' ? 0 : q.tag === 'under' ? .12 : .5;
        if (pull) for (let k = 0; k < 4; k++) for (let i = 1; i < p.length - 1; i++) {
            p[i].x += ((p[i - 1].x + p[i + 1].x) / 2 - p[i].x) * pull; p[i].y += ((p[i - 1].y + p[i + 1].y) / 2 - p[i].y) * pull;
        }
        if (q.phase === 'hold' && q.tag === 'seize') { // beban jendela menariknya sampai lurus
            const f = 1 - Math.exp(-dt * 5), n = p.length - 1, e = p[n];
            for (let i = 1; i < n; i++) { p[i].x += (root.x + (e.x - root.x) * i / n - p[i].x) * f; p[i].y += (root.y + (e.y - root.y) * i / n - p[i].y) * f; }
        }
        // Dari pangkal: ruas terseret hanya bila tarikan mengalahkan gesekan.
        for (let i = 1; i < p.length - 1; i++) {
            const a = p[i - 1], b = p[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
            if (d <= SEG * SLIP) break;
            const k = (d - SEG * SLIP) / d * .35;
            b.x -= dx * k; b.y -= dy * k;
        }
        for (let i = 1; i < p.length; i++) { // tubuh memberi atau mengambil panjang di tempat yang butuh
            const a = p[i - 1], b = p[i], d = Math.hypot(b.x - a.x, b.y - a.y);
            if (d > SEG * 1.7 && p.length < LIMIT) p.splice(i, 0, {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2});
            else if (d < SEG * .45 && i < p.length - 1) p.splice(i--, 1);
        }
    }

    _spread(q) {
        if (!q.veins) return;
        const {rand} = this;
        if (q.veins < 0) { // menutup baris: menjalar ke kiri dan kanan sepanjang tulisan
            for (const a of [0, Math.PI]) for (const y of [-4, 0, 4])
                q.segs.push(...vein(() => .5 + (rand() - .5) * .4, 0, y, a, -q.veins, 3.6, [], 0, 2));
        } else for (let i = 0; i < 4; i++) q.segs.push(...vein(rand, 0, 0, TAU * i / 4 + rand() * .7, q.veins * (.7 + .5 * rand()), 2, [], 0, 2));
    }

    // Kotak pembatas semua tentakel, supaya hanya bagian itu yang digambar ulang.
    box(pad = 50) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const q of this.arms) {
            const m = pad + Math.abs(q.veins);
            for (const p of q.p ?? []) { x0 = Math.min(x0, p.x - m); y0 = Math.min(y0, p.y - m); x1 = Math.max(x1, p.x + m); y1 = Math.max(y1, p.y + m); }
        }
        return x1 > x0 ? {x: Math.floor(x0), y: Math.floor(y0), width: Math.ceil(x1 - x0), height: Math.ceil(y1 - y0)} : null;
    }
}
