// Berbicara: serat di badan Veno menyembur menjadi leher dan kepala, kepalanya bergerak mengikuti suaranya, lalu terserap lagi.
// Hanya sikap dan geraknya; gambarnya di head.js. Suaranya dibaca lewat clock(), letak yang sedang terdengar, jadi mulutnya tidak bisa melenceng.
import {read} from './lips.js';
import {LIFT, MID} from './mass.js';

const LEAD = .05;  // mulut membuka sedikit sebelum bunyinya terdengar
export const RISE = 2.5, QUICK = 1.4, SINK = .95, SMILE = .45, STAY = 4, SIZE = 72; // detik keluar pertama kali, keluar berikutnya, terserap, menyeringai, dan tinggal mendengarkan; besar kepala dalam piksel
const AGAIN = 90, LINKS = 13; // selama ini sesudah bicara, kemunculannya yang singkat; ruas rantai lehernya
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = x => { const v = clamp(x, 0, 1); return v * v * (3 - 2 * v); };
// Sejauh mana ujungnya sudah menempuh lengkung lehernya: merayap mendatar, menahan diri, lalu melecut ke atas.
const WAY = [[0, 0], [.27, .2], [.38, .25], [.6, .93], [.72, 1], [1, 1]];
const way = u => { let i = 0; while (i < WAY.length - 2 && u > WAY[i + 1][0]) i++; const [a, b] = [WAY[i], WAY[i + 1]]; return a[1] + (b[1] - a[1]) * smooth((u - a[0]) / (b[0] - a[0])); };
const REST = {yaw: .5, pitch: .1, roll: 0, x: 0, y: 0, near: 0};
// Anggukan: turun cepat menjelang tekanan kata, naik lebih lambat.
const dip = d => d < 0 ? Math.exp(-((d / .1) ** 2)) : Math.exp(-((d / .2) ** 2));

export class Talk {
    constructor(rand = Math.random) {
        Object.assign(this, {rand, on: false, t: 0, out: 0, maw: 0, cover: 0, grin: 0, track: null, clock: null, begin: null, end: null, phase: 'diam', side: 1, jaw: 0, wide: 0, round: 0, squint: .2, idle: 0, away: Infinity, rise: RISE, plan: [], pose: {...REST}, speed: {yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, near: 0}, at: null, root: [0, 0], neck: [], arch: {bow: 1, high: 1}, waves: [], heard: -1});
    }

    // track dari lips.js. begin: dipanggil saat kepalanya siap, untuk mulai membunyikan. clock: detik yang sedang terdengar, null sesudah habis. end: sesudah kepalanya terserap.
    start(track, {begin = null, clock, end = null}) {
        const {rand} = this; let turn = rand() < .5 ? -1 : 1;
        this.plan = track.phrases.map(p => { turn = -turn; return {...p, yaw: .48 + turn * (.14 + .2 * rand()), roll: turn * (.05 + .1 * rand()), near: .3 + .7 * rand(), bow: .55 + .8 * rand(), high: .72 + .5 * rand()}; }); // tiap penggal punya hadapan dan lengkung leher sendiri
        const here = this.on && this.phase !== 'masuk' && this.phase !== 'keluar';
        if (!this.on) { this.rise = this.away < AGAIN ? QUICK : RISE; this.pose = {...REST, yaw: -1.9, pitch: .3}; }
        Object.assign(this, {on: true, track, begin, clock, end, phase: here ? 'bicara' : 'keluar', idle: 0, heard: -1});
        if (here) begin?.(); // kepalanya masih di luar: langsung menyambung
    }
    stop() { if (this.on && this.phase !== 'masuk') { this.phase = 'masuk'; this.track = null; } }
    // Berhenti bersuara, tetapi kepalanya tinggal: ia menyeringai, giginya tetap terlihat, sambil mendengarkan. stay: berapa detik.
    hush(stay = STAY) { if (this.on && (this.phase === 'bicara' || this.phase === 'dengar')) Object.assign(this, {phase: 'dengar', track: null, idle: 0, stay}); }
    // Gumpalan yang merambat dari kepala ke badan di tiap tekanan kata.
    gulp(u) { let s = 0; for (const w of this.waves) s += w.force * Math.exp(-(((u - 1 + w.age * 1.5) / .1) ** 2)); return s; }

    step(dt, mass, bounds) {
        if (!this.on) { this.away += dt; mass.veno.brace = 0; mass.rise = null; return; }
        this.t += dt; this.away = 0;
        const {pose, speed, t} = this, root = mass.at(MID, 0), p = mass.veno.spine, mid = bounds.x + bounds.width / 2;
        if (!this.at) { // menghadap ke tengah layar; lehernya tumbuh dari ujung badan yang membelakangi arah itu
            this.side = root[0] > mid ? -1 : 1;
            const fit = (a, b) => (-this.side * (a.x - b.x) - .5 * (a.y - b.y)) / (Math.hypot(a.x - b.x, a.y - b.y) || 1); this.tail = fit(p[5], p[3]) > fit(p[0], p[2]);
        }
        if (this.phase === 'keluar') { this.out = Math.min(1, this.out + dt / this.rise); if (this.out >= 1) { this.phase = 'bicara'; this.begin?.(); } }
        else if (this.phase === 'dengar') { this.idle += dt; if (this.idle > this.stay) this.stop(); }
        else if (this.phase === 'masuk') { this.out -= dt / SINK; if (this.out <= 0) { const {end} = this; Object.assign(this, {on: false, out: 0, maw: 0, cover: 0, grin: 0, at: null, neck: [], waves: [], phase: 'diam', jaw: 0, end: null, clock: null}); mass.veno.brace = 0; mass.rise = null; end?.(); return; } }
        const now = this.phase === 'bicara' ? this.clock?.() ?? null : null;
        if (this.phase === 'bicara') { this.idle = now === null ? this.idle + dt : 0; if (this.idle > .5) this.hush(); }
        // Dagingnya menyembur lebih dulu, lalu kulitnya mengalir dari belakang ke wajah.
        this.maw = clamp((this.out - .5) / .14, 0, 1); this.cover = clamp((this.out - .555) / .36, 0, 1);
        const pleased = this.phase === 'dengar' || this.phase === 'masuk'; // seringainya dibawa sampai kepalanya terserap; mulutnya tidak pernah mengatup
        this.smile = clamp((this.smile ?? 0) + (pleased ? dt / SMILE : -dt / .2), 0, 1); this.grin = smooth(this.smile) * (.93 + .07 * Math.sin(t * 1.9));
        mass.veno.brace = smooth(this.out * 2); // akar di badannya melebar dan mencengkeram selama menopang kepalanya

        // Mulut: langsung dari jejaknya. Saat baru keluar ia menganga, seperti menarik napas pertama.
        const {track} = this, s = (now ?? -9) + LEAD, on = track && now !== null, k = 1 - Math.exp(-dt * 32), yawn = this.phase === 'keluar' ? 1.15 * Math.sin(Math.PI * clamp((this.out - .46) / .54, 0, 1)) ** .7 : 0; // menganga lebar saat menyembur, seperti meraung tanpa suara
        this.jaw += ((on ? read(track.open, s) : yawn + .13 * this.grin) - this.jaw) * k;
        this.wide += ((on ? read(track.wide, s) : 0) - this.wide) * k; this.round += ((on ? read(track.round, s) : 0) - this.round) * k;

        // Kepala: hadapan tiap penggal kalimat, anggukan di tiap tekanan, dan ayunan pelan yang tidak pernah berhenti.
        const go = {...REST}, {arch} = this; let nod = 0, tilt = 0, glare = .16, bow = 1, high = 1;
        if (this.phase === 'keluar' && this.out < .47) { go.yaw = -1.9; go.pitch = .3; } // tumbuh membelakangi, lalu berayun ke depan
        if (this.phase === 'dengar') { go.near = .75; go.roll = .14 * Math.sin(t * .5); go.pitch = .12; bow = .8; high = .92; glare = .42; } // condong mendekat, memperhatikan
        if (on) {
            const i = this.plan.findLastIndex(p => p.from - .28 <= now), p = this.plan[i];
            if (p) {
                bow = p.bow; high = p.high;
                const u = clamp((now - p.from) / Math.max(.4, p.to - p.from), 0, 1), said = now < p.to + .1;
                go.yaw = p.yaw; go.roll = p.roll; go.near = said ? p.near : 0;
                go.pitch = now < p.from ? -.14 : said ? .02 + .24 * u : .02; // mendongak menarik napas, lalu menunduk pelan sampai penggalnya habis
            }
            track.beats.forEach((b, i) => {
                if (i > this.heard && now >= b.at) { this.heard = i; this.waves.push({age: 0, force: Math.min(1, b.force)}); }
                const d = now + LEAD - b.at; if (Math.abs(d) < .7) { const q = dip(d) * b.force; nod += q; tilt += q * (i % 2 ? 1 : -1); } });
            glare = .12 + .4 * Math.min(1, nod);
        }
        go.yaw += .07 * Math.sin(t * .83) + .03 * Math.sin(t * 2.1); go.roll += .035 * Math.sin(t * .67 + 1); go.pitch += .03 * Math.sin(t * 1.07);
        go.x += 10 * Math.sin(t * .71); go.y += 7 * Math.sin(t * 1.21) + 4 * this.jaw;
        for (const q in go) { speed[q] = (speed[q] + (go[q] - pose[q]) * 42 * dt) / (1 + 10.5 * dt); pose[q] += speed[q] * dt; }
        this.squint += (glare - this.squint) * (1 - Math.exp(-dt * 12));
        this.nod = nod; this.tilt = tilt;

        // Tempat kepalanya: di samping atas badan, tidak pernah keluar layar.
        const S = SIZE, side = this.side, k1 = 1 - Math.exp(-dt * 1.6); // lengkungnya berganti pelan, dari landai ke tinggi
        arch.bow += (bow + .16 * Math.sin(t * .43) - arch.bow) * k1; arch.high += (high + .1 * Math.sin(t * .57 + 2) - arch.high) * k1;
        const want = [root[0] + side * (88 + 22 * (1 - arch.high)) + pose.x + side * (17 * nod + 20 * pose.near), root[1] - 172 * (.6 + .4 * arch.high) + pose.y + 14 * nod + 10 * pose.near];
        want[0] = clamp(want[0], bounds.x + S * 1.4, bounds.x + bounds.width - S * 1.4); want[1] = clamp(want[1], bounds.y + S * 1.75, bounds.y + bounds.height - S * 1.3);
        // Lengkung lehernya: mendatar dari badan, naik di sisi belakang, melewati puncak, lalu turun ke tengkuk. Selagi merayap bagian awalnya rebah dan melendut.
        const low = this.phase === 'keluar' ? 1 - smooth((this.out - .36) / .22) : 0, [rx, ry] = root, top = Math.max(bounds.y + 58, Math.min(want[1] - 34 * arch.high, ry - 90)), back = arch.bow;
        // Bagian pertamanya masih badannya sendiri: searah ujung badan yang terangkat.
        const [e0, e1] = this.tail ? [p[5], p[3]] : [p[0], p[2]], el = Math.hypot(e0.x - e1.x, e0.y - e1.y) || 1, ox = (e0.x - e1.x) / el - side * .7, oy = (e0.y - e1.y) / el - .35, ol = Math.hypot(ox, oy) || 1;
        const P = [[rx, ry], [rx + ox / ol * (50 * back + 30 * low), ry + oy / ol * (50 * back + 30 * low) + 10 * low], [rx - side * (74 * back + 78 * low), ry + (want[1] - ry) * .55 + 34 * low], [rx - side * 44 * back, top + 26], [(rx + want[0]) / 2 - side * 14, top], want];
        const curve = w => { const q = clamp(w, 0, 1) * 5, i = Math.min(4, Math.floor(q)), f = q - i, g = j => P[clamp(j, 0, 5)], c = n => { const a = g(i - 1)[n], b = g(i)[n], d = g(i + 1)[n], e = g(i + 2)[n]; return .5 * (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - e) * f * f + (3 * b - a - 3 * d + e) * f * f * f); }; return [c(0), c(1)]; };
        const far = this.phase === 'keluar' ? way(this.out) : this.phase === 'masuk' ? smooth(this.out * 1.25) : 1, tip = curve(far), old = this.at ??= [...root], f = 1 - Math.exp(-dt * (this.phase === 'keluar' ? 20 : 13)), was = [...old];
        this.at = old.map((x, i) => x + (tip[i] - x) * f);
        // Rantainya: kepala bergerak dulu, tiap ruas menyusul dengan bobotnya sendiri, lalu lewat sedikit dan reda.
        if (!this.neck.length) this.neck = Array.from({length: LINKS}, () => [...root, 0, 0]);
        const n = LINKS - 1, {neck} = this;
        for (let h = 0; h < 2; h++) for (let i = 1; i < n; i++) {
            const u = i / n, g = curve(u * far), p = neck[i], a = neck[i - 1], b = neck[i + 1], stiff = 120 - 78 * Math.sin(Math.PI * u) ** .7, d = dt / 2;
            for (const c of [0, 1]) p[c + 2] = (p[c + 2] + ((g[c] - p[c]) * stiff + ((a[c] + b[c]) / 2 - p[c]) * 90) * d) / (1 + 8.5 * d);
            p[0] += p[2] * d; p[1] += p[3] * d;
        }
        neck[0] = [...root, 0, 0]; neck[n] = [...this.at, 0, 0];
        this.mass = mass; mass.rise = this._stem();
        for (const w of this.waves) w.age += dt;
        this.waves = this.waves.filter(w => w.age < .9);
        for (const [i, v] of ['vx', 'vy'].entries()) mass.off[v] += clamp((this.at[i] - was[i]) / dt, -260, 260) * dt * 7; // badannya ikut terseret
        this.root = root;
    }

    // Garis tengah pangkal lehernya, dengan jarak titik yang tetap, untuk mengangkat ujung badannya (mass.js).
    _stem() {
        const {neck} = this, n = neck.length - 1, pts = Array.from({length: 4 * n + 1}, (_, i) => { const k = Math.min(n - 1, i >> 2), f = i / 4 - k; return [neck[k][0] + (neck[k + 1][0] - neck[k][0]) * f, neck[k][1] + (neck[k + 1][1] - neck[k][1]) * f]; });
        for (let r = 0; r < 10; r++) { let a = pts[0]; for (let i = 1; i < pts.length - 1; i++) { const b = pts[i], d = pts[i + 1]; pts[i] = [(a[0] + 2 * b[0] + d[0]) / 4, (a[1] + 2 * b[1] + d[1]) / 4]; a = b; } }
        const path = [pts[0]]; let far = 0;
        for (let i = 1, left = LIFT; i < pts.length && path.length < 40; i++) { let [x, y] = pts[i - 1]; const ex = pts[i][0] - x, ey = pts[i][1] - y, l = Math.hypot(ex, ey); far += l; let at = left; for (; at <= l; at += LIFT) path.push([x + ex / l * at, y + ey / l * at]); left = at - l; }
        while (path.length < 2) path.push([path[0][0], path[0][1] - LIFT]);
        return {path, tail: this.tail, k: smooth((far - 40) / 110) * (this.phase === 'masuk' ? smooth(this.out / .6) : 1)};
    }

    // Sikap akhirnya, sudah termasuk anggukan.
    get view() {
        const {pose: p, nod = 0, tilt = 0, side} = this;
        return {yaw: side * p.yaw, pitch: p.pitch + .27 * nod - .05 * this.jaw, roll: side * (p.roll + .07 * tilt), size: SIZE * (1 + .07 * p.near + .05 * nod)};
    }
}
