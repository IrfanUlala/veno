// Tentakel: bagian tubuh Veno yang memanjang, bukan benda yang ditempelkan.
// Serat tubuh mengumpul jadi satu belalai yang mengalir keluar lewat satu lengkung mulus. Saat ujungnya
// menempel ia menegang dan melurus; sesudahnya massanya mengalir pulang lewat jalur yang sama.
// Hanya memakai posisi baris ketik dan waktu ketukan; isi ketikan tidak pernah diterima di sini.
export const NODES = 26;
const TAU = Math.PI * 2;
const MAX = 4;
const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (x * 6 - 15) + 10);

export class Reach {
    constructor(rand = Math.random) {
        Object.assign(this, {rand, t: 0, arms: [], line: null, lastKey: -9, tease: 6 + 4 * rand(), covers: 0});
    }

    get busy() { return this.arms.some(q => q.tag !== 'under' && q.tag !== 'wild'); }
    // Bagian massa yang sedang berada di luar tubuh.
    get drawn() { return Math.min(1, this.arms.reduce((s, q) => s + (q.long ?? 0) * q.fat, 0) / 620); }

    // at: () => [x, y], dibaca terus supaya ujungnya menempel pada sasaran yang bergerak.
    // on: dipanggil sekali tepat saat ujungnya mengenai sasaran.
    shoot({at, hold = .4, fat = 1, on = null, tag = '', splay = 0, delay = 0, bend = 0, until = null}) {
        if (this.arms.length >= MAX) { // yang tanpa tugas mengalah pada yang bekerja
            const i = this.arms.findIndex(q => q.tag === 'wild');
            if (i >= 0) this.arms.splice(i, 1); else if (tag === 'wild') return;
        }
        const {rand} = this;
        this.arms.push({at, hold, fat, on, until, tag, splay, delay, phase: 'go', k: 0, f: 0, held: 0, p: null, aim: null, open: 0,
            bend: (bend || (rand() < .5 ? -1 : 1)) * (.55 + .35 * rand()), tense: 0, seed: rand() * TAU,
            strands: Array.from({length: 17}, (_, i) => ({a: TAU * i / 17 + .3 * rand(), r: 1.5 + 1.5 * rand(), end: .82 + .18 * rand(),
                back: 10 + 26 * rand(), wide: (rand() - .5) * 2, fan: TAU * i / 17 + .5 * rand(), far: .45 + .55 * rand(), seed: rand() * TAU}))});
    }

    strike(x, y, on = null) { this.shoot({at: () => [x, y], hold: .3, on, tag: 'strike', splay: 17}); }

    // Memegang kursor dan membawanya. at adalah letak kursor; genggaman yang masih menempel dipakai lagi.
    get carrying() { return this.arms.some(q => q.tag === 'carry' && !q.rest && q.phase !== 'back'); }
    carry(at, on = null) {
        const q = this.arms.find(a => a.tag === 'carry' && a.phase !== 'back');
        if (!q) { this.shoot({at, hold: Infinity, fat: .8, on, tag: 'carry', splay: 11}); return; }
        Object.assign(q, {at, hold: Infinity, rest: null});
        if (q.phase === 'hold') on?.(); else q.on = on;
    }
    // Belum langsung dilepas: klik berikutnya sering segera menyusul. Begitu pengguna menggerakkan tetikusnya, tentakelnya pergi.
    drop(after = 4) { for (const q of this.arms) if (q.tag === 'carry') { q.rest = [...q.at()]; q.hold = after; } }

    // Mencengkeram tepi sebuah kotak dari dua sisi; `on` dipanggil saat keduanya menempel.
    seize(rect, on, hold = .8) {
        let left = 2;
        [.18, .82].forEach((u, i) => this.shoot({at: () => [rect.x + rect.width * u, rect.y + 4], hold, fat: .85, delay: i * .09, bend: i ? 1 : -1,
            tag: 'seize', splay: 22, on: () => { if (--left === 0) on?.(); }}));
    }

    // line: {x, y, w, h} kotak tulisan yang sudah diketik; kursor teks ada di ujung kanannya.
    typed(line) {
        const gap = this.t - this.lastKey;
        this.line = line; this.lastKey = this.t;
        if (gap < 2) this.tease -= Math.min(gap, .6);
        for (const q of this.arms) if (q.tag === 'cover' && q.phase === 'hold' && q.held > .35) q.hold = 0; // mundur saat diusir
        if (!this.arms.some(q => q.tag === 'under' && q.phase !== 'back'))
            this.shoot({at: () => [this.line.x + this.line.w + 12, this.line.y + this.line.h + 7], hold: Infinity, fat: .6, tag: 'under', splay: 7});
        if (this.tease <= 0 && line.w > 40) { this.tease = 9 + 7 * this.rand(); this.cover(); }
    }

    cover() {
        if (!this.line) return;
        this.covers++;
        this.shoot({at: () => [this.line.x + this.line.w / 2, this.line.y + this.line.h / 2],
            hold: .8 + .6 * this.rand(), tag: 'cover', splay: -Math.max(45, this.line.w * .54)});
    }

    thrash(veno, n = 1, reach = 170) {
        const a0 = TAU * this.rand(), c = veno.spine[2];
        for (let i = 0; i < n; i++) {
            const a = a0 + TAU * i / n + this.rand() * .7, l = reach * (.7 + .5 * this.rand()), x = c.x + Math.cos(a) * l, y = c.y + Math.sin(a) * l;
            this.shoot({at: () => [x, y], tag: 'wild', hold: .2 + .3 * this.rand(), splay: 14});
        }
    }

    step(dt, veno) {
        this.t += dt;
        for (const o of veno.cast.splice(0)) this.shoot(o); // yang diminta tubuhnya sendiri
        for (const q of [...this.arms]) this._arm(q, dt, veno);
        this.arms = this.arms.filter(q => q.phase !== 'gone');
    }

    _arm(q, dt, veno) {
        if ((q.delay -= dt) > 0) return;
        const c = veno.spine[2], to = q.at();
        q.aim ??= [...to];
        const f = q.tag === 'under' ? 1 - Math.exp(-dt * 9) : 1; // ujungnya merayap mengejar kursor teks
        q.aim[0] += (to[0] - q.aim[0]) * f; q.aim[1] += (to[1] - q.aim[1]) * f;
        const dx = q.aim[0] - c.x, dy = q.aim[1] - c.y, d = Math.hypot(dx, dy) || 1;
        const ease = r => 1 - Math.exp(-dt * r);
        if (q.phase === 'go') { // mengumpul pelan, melesat, lalu mengerem sebelum menyentuh
            q.k = Math.min(1, q.k + dt / (.36 + d / 1150)); q.f = smooth(q.k);
            if (q.k >= 1) { q.phase = 'hold'; q.on?.(); q.on = null; }
        } else if (q.phase === 'hold') {
            q.held += dt; q.hold -= dt;
            q.open += (1 - q.open) * ease(10); q.tense += (1 - q.tense) * ease(q.tag === 'seize' ? 5 : 2.5);
            if (q.tag === 'under' && this.t - this.lastKey > 1.6) q.hold = 0;
            if (q.until?.() || q.rest && Math.hypot(to[0] - q.rest[0], to[1] - q.rest[1]) > 14) q.hold = 0;
            if (q.hold <= 0) { q.phase = 'back'; q.k = 1; }
        } else {
            q.open *= 1 - ease(14); q.tense *= 1 - ease(3);
            q.k = Math.max(0, q.k - dt / (.3 + d / 1500)); q.f = smooth(q.k);
            if (q.k <= 0) { q.phase = 'gone'; q.long = 0; return; }
        }
        // Lengkung kubik: keluar menyamping dari massa, lalu melengkung masuk ke sasaran.
        const bow = q.bend * (1 - .8 * q.tense) * Math.min(1, d / 130), ca = Math.cos(bow), sa = Math.sin(bow);
        const h1 = d * .42, h2 = d * .3, ux = dx / d, uy = dy / d;
        const x1 = c.x + (ux * ca - uy * sa) * h1, y1 = c.y + (uy * ca + ux * sa) * h1;
        const cb = Math.cos(bow * .8), sb = Math.sin(bow * .8), x2 = q.aim[0] - (ux * cb + uy * sb) * h2, y2 = q.aim[1] - (uy * cb - ux * sb) * h2;
        const p = q.p ??= Array.from({length: NODES}, () => ({x: c.x, y: c.y}));
        let long = 0;
        for (let i = 0; i < NODES; i++) {
            const t = i / (NODES - 1) * q.f, s = 1 - t, a = s * s * s, b = 3 * s * s * t, e = 3 * s * t * t, g = t * t * t;
            p[i].x = a * c.x + b * x1 + e * x2 + g * q.aim[0]; p[i].y = a * c.y + b * y1 + e * y2 + g * q.aim[1];
            if (i) long += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
        }
        q.long = long;
    }
}
