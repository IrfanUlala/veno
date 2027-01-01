// Massa serat: seluruh tubuh Veno adalah tali-tali basah, tanpa wajah dan tanpa anggota tubuh.
// Tubuhnya berguling: punggungnya bergerak ke depan, menukik di ujung, lalu masuk ke bawah. Rumpun serat tidak
// punya pangkal tetap: menyembur dari depan, menempel, digilas tubuh, muncul di belakang, lalu terserap habis. Tidak bergantung pada GTK maupun Shell.
const TAU = Math.PI * 2;
export const CLUMPS = 34, PER = 5, MATS = 150, TRAIL = 100; // TRAIL: sejauh ini serat dan lendirnya biasa melar, dalam piksel
const HIP = 3.7, WIDE = 30, LINE = .3, THREADS = 11, LOBES = 5, FINGERS = 4; // sejauh ini pangkal serat bergeser ke belakang (di pinggul, bukan di ujung ekor, supaya yang tertinggal tetap pendek); selebar ini serat samping boleh menempel saat berjalan; simpangan yang masih disebut sejajar (sekitar 17 derajat); benang lendir terbanyak; lidah yang bergantian menjulur, dan rumpun di tiap lidah
const HALF = [17, 28, 34, 34, 28, 17];  // setengah lebar tubuh di tiap ruas punggung
const FLOW = [-.02, .08, .07, -.02, -.18, -.36];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

export const LIFT = 4, MID = 2.5; // jarak titik garis tengah leher, dan ruas badan tempat lehernya berakar
const THROAT = 25; // setengah lebar badan di tempat ia menjadi leher
const FLAT = 22; // mulai memipih sedekat ini dari batas layar
const flat = d => d > FLAT ? d : FLAT * Math.exp((d - FLAT) / FLAT);

const loose0 = v => !!v.grab || v.adrift || v.curl > .5;
const most = v => TRAIL * (1.25 - .8 * clamp((v - 240) / 130, 0, 1)); // serat terpanjang pada laju ini
const FROM = -1.5, FINE = 8, ROWS = 77; // garis tengah badannya: mulai di depan kepala sampai ujung ekor (ruas 8), delapan titik tiap ruas

export class Mass {
    constructor(veno, rand = Math.random) {
        Object.assign(this, {veno, rand, travel: 0, tide: 0, air: rand(), deep: 1, size: 1, dx: Math.cos(veno.face), dy: Math.sin(veno.face), cx: veno.x, cy: veno.y, spread: 1, high: 1, fat: [1, 1, 1, 1, 1, 1], norm: [], ball: 0, fold: 0, vol: [1, 1, 1, 1, 1, 1], flux: [0, 0, 0, 0, 0], off: {x: 0, y: 0, vx: 0, vy: 0}, seen: null, rise: null, puddle: 0, wall: null, press: 0, nose: [0, 0], push: [0, 0], calm: 0, flow: 0, turn: 1, swing: 0, hop: 0, slime: [], count: 0, bulge: [new Float64Array(21).fill(1), new Float64Array(21).fill(1)], ooze: () => (this.dice = Math.imul(this.dice, 48271) >>> 0) / 4294967296, dice: 0x5eed1, width: new Float64Array(61), line: new Float64Array(ROWS * 6), tail: null, wag: TAU * rand(), hook: rand() * TAU, sq: {q: 0, v: 0, x: 1, y: 0}});
        this._tail(.04, false); this._frame(1); this._line();
        this.mats = Array.from({length: MATS}, (_, i) => ({
            phase: (i * .618034 + .12 * rand()) % 1, turn: TAU * (i + rand()) / MATS, /* tersebar rata, supaya tidak ada lubang di kulitnya */ len: 2 + 2.4 * rand(), r: 1.7 + 2.7 * rand() ** 2,
            seed: rand() * TAU, drift: .05 + .17 * rand()}));
        this.clumps = Array.from({length: CLUMPS}, (_, i) => {
            const c = {s: 0, w: 0, a: 0, bend: 1, len: 40, seed: rand() * TAU, x: 0, y: 0, ox: 0, oy: 0, tx: 0, ty: 0, state: 'tunggu', wait: 0, u: 0, grow: 0, time: .3, live: 0, lift: 0, k: 0};
            c.fibres = Array.from({length: PER}, () => ({ds: (rand() - .5) * 1.1, dw: (rand() - .5) * .5, ex: (rand() - .5) * 19, ey: (rand() - .5) * 19,
                cut: .62 + .5 * rand(), r: 1.5 + 2.1 * rand() ** 1.6, side: .5 + .9 * rand(), wave: 1.5 + 3 * rand(), seed: rand() * TAU, mx: 0, my: 0, set: false}));
            return c;
        });
        const first = veno.tows.length; for (let i = 0; i < LOBES * FINGERS; i++) { const l = i % LOBES, n = Math.floor(i / LOBES), c = this.clumps[first + i]; Object.assign(c, {lead: this.clumps[first + l], ds: n * .3 * (n % 2 ? 1 : -1), dw: .2 * (n - 1.5), short: [0, .35, .6, .85][n], across: [0, 5, -6, 8][n]}); }
        for (const c of this.clumps) { this._burst(c, 0); c.u = 1; c.state = 'tempel'; c.x = c.tx; c.y = c.ty; c.live = 1 + 4 * rand(); }
    }

    // Arah melintang tiap ruas, dan volume yang tetap: bagian yang memendek menggembung, yang memanjang menipis. Hanya sedikit dan pelan, supaya langkahnya tidak tampak berdenyut.
    _frame(k) {
        this.body = HALF.map((h, i) => h * this.fat[i] * this.vol[i] ** (.24 - .04 * this.ball) * (1 + FLOW[i] * this.flow)); // berjalan: dadanya berisi, ekornya merampingkan diri
        for (let i = 0; i <= 60; i++) this.width[i] = this._half(i / 12);
        const {spine: p} = this.veno, curl = this.ball;
        for (let i = 0; i < 6; i++) {
            const a = p[Math.max(0, i - 1)], b = p[Math.min(5, i + 1)], x = a.x - b.x, y = a.y - b.y, d = Math.hypot(x, y) || 1, n = i % 5 ? 2 : 1;
            const m = Math.min(1, curl * 1.6), tx = x / d * (1 - m) + this.dx * m, ty = y / d * (1 - m) + this.dy * m, l = Math.hypot(tx, ty) || 1;
            this.norm[i] = [-ty / l, tx / l];
            this.fat[i] += ((1 + (clamp(Math.sqrt(19 / Math.max(6, d / n)), .8, 1.24) - 1) * (1 - m) * .75) - this.fat[i]) * k * .5;
        }
    }

    // Ekor: tiga ruas lentur di belakang badan. Di permukaan ia terseret mengikuti jalan yang dilalui badan dan menggulung pelan saat diam; di udara ia berayun oleh kelembaman dan beratnya.
    _tail(dt, lax) {
        const {spine: p, pace} = this.veno, L = clamp((Math.hypot(p[4].x - p[5].x, p[4].y - p[5].y) + Math.hypot(p[3].x - p[4].x, p[3].y - p[4].y)) / 2, 9, 21), fresh = !this.tail, ease = 1 - Math.exp(-dt * (1.1 + 1.6 * this.flow));
        this.tail ??= Array.from({length: 3}, () => ({x: 0, y: 0, vx: 0, vy: 0}));
        this.hook += dt * .55; this.wag += dt * (1.5 + Math.min(4.5, pace * .05));
        this.tail.forEach((q, i) => {
            const a = i ? this.tail[i - 1] : p[5], b = i > 1 ? this.tail[i - 2] : i ? p[5] : p[4], e = Math.hypot(a.x - b.x, a.y - b.y) || 1, ux = (a.x - b.x) / e, uy = (a.y - b.y) / e, ox = q.x, oy = q.y;
            if (fresh) { q.x = a.x + ux * L; q.y = a.y + uy * L; return; }
            if (lax) { const f = Math.exp(-dt * 2.4); q.vx *= f; q.vy = q.vy * f + 700 * dt; q.x += q.vx * dt; q.y += q.vy * dt; }
            else { const w = (.42 - .2 * this.flow) * Math.sin(this.hook + i * .5), c = Math.cos(w), s = Math.sin(w); q.x += (a.x + (ux * c - uy * s) * L - q.x) * ease; q.y += (a.y + (uy * c + ux * s) * L - q.y) * ease; }
            const x = q.x - a.x, y = q.y - a.y, turn = clamp(Math.atan2(ux * y - uy * x, ux * x + uy * y), -.8, .8), c = Math.cos(turn), s = Math.sin(turn); // lentur, tetapi tidak pernah terlipat
            q.x = a.x + (ux * c - uy * s) * L; q.y = a.y + (uy * c + ux * s) * L; q.vx = clamp((q.x - ox) / dt, -1200, 1200); q.vy = clamp((q.y - oy) / dt, -1200, 1200);
        });
    }

    // Garis tengah badan sampai ujung ekor: satu lengkung mulus, bukan garis patah lewat enam titik. Tiap baris: letak, arah melintang, lengkungnya, dan jarak antarbarisnya.
    _line() {
        let all = [...this.veno.spine, ...this.tail];
        for (let r = 0; r < 3; r++) all = all.map((q, i) => { // berbalik arah: lipatan yang tajam di satu ruas dibagi ke ruas-ruas di sebelahnya
            const a = all[i - 1], b = all[i + 1]; if (!a || !b) return q;
            const x = q.x - a.x, y = q.y - a.y, z = b.x - q.x, w = b.y - q.y, k = .5 * smooth((Math.abs(Math.atan2(x * w - y * z, x * z + y * w)) - .9) / .8); return k ? {x: q.x + ((a.x + b.x) / 2 - q.x) * k, y: q.y + ((a.y + b.y) / 2 - q.y) * k} : q;
        });
        const n = all.length - 1, {line, ball: curl} = this, m = Math.min(1, curl * 1.6), ghost = (a, b) => ({x: 2 * a.x - b.x, y: 2 * a.y - b.y}), pts = [ghost(all[0], all[1]), ...all, ghost(all[n], all[n - 1])];
        const sway = (4 + 9 * this.flow) * (1 - curl) * (1 - this.calm);
        for (let j = 0; j < ROWS; j++) {
            const s = FROM + j / FINE, q = clamp(s, 0, n), k = Math.min(n - 1, Math.floor(q)), f = q - k, g = 1 - f, A = pts[k], B = pts[k + 1], C = pts[k + 2], D = pts[k + 3] ?? pts[k + 2];
            const w0 = g * g * g / 6, w1 = (3 * f * f * f - 6 * f * f + 4) / 6, w2 = (3 * g * g * g - 6 * g * g + 4) / 6, w3 = f * f * f / 6, d0 = -g * g / 2, d1 = (3 * f * f - 4 * f) / 2, d2 = -(3 * g * g - 4 * g) / 2, d3 = f * f / 2;
            const dx = d0 * A.x + d1 * B.x + d2 * C.x + d3 * D.x, dy = d0 * A.y + d1 * B.y + d2 * C.y + d3 * D.y, ex = Math.min(0, s), l = Math.hypot(dx, dy) || 1;
            let x = w0 * A.x + w1 * B.x + w2 * C.x + w3 * D.x + dx * ex, y = w0 * A.y + w1 * B.y + w2 * C.y + w3 * D.y + dy * ex, tx = -dx / l * (1 - m) + this.dx * m, ty = -dy / l * (1 - m) + this.dy * m;
            const wave = s > 2.2 ? sway * ((s - 2.2) / 5.8) ** 1.6 * Math.sin(this.wag - s * .95) : 0; // ekornya melambai: gelombangnya merambat ke belakang dan membesar ke ujung
            x += dy / l * wave; y -= dx / l * wave;
            const o = 14 * (2.5 - s); x += (this.cx + this.dx * o - x) * curl; y += (this.cy + this.dy * o - y) * curl;
            line[j * 6] = x; line[j * 6 + 1] = y; line[j * 6 + 2] = tx; line[j * 6 + 3] = ty;
        }
        if (this.rise) this._lift();
        // Arahnya dihaluskan sepanjang setengah ruas, lalu lengkungnya diukur: di sisi dalam tikungan seratnya merapat dan tidak pernah saling menyilang.
        const dir = this.dir ??= new Float64Array(ROWS * 2);
        for (let j = 0; j < ROWS; j++) { let x = 0, y = 0; for (let i = -4; i <= 4; i++) { const k = clamp(j + i, 0, ROWS - 1) * 6, w = 5 - Math.abs(i); x += line[k + 2] * w; y += line[k + 3] * w; } const l = Math.hypot(x, y); dir[j * 2] = l > .01 ? x / l : this.dx; dir[j * 2 + 1] = l > .01 ? y / l : this.dy; }
        for (let j = 0; j < ROWS; j++) {
            const a = Math.max(0, j - 2), b = Math.min(ROWS - 1, j + 2), long = Math.hypot(line[a * 6] - line[b * 6], line[a * 6 + 1] - line[b * 6 + 1]);
            line[j * 6 + 4] = Math.asin(clamp(dir[b * 2] * dir[a * 2 + 1] - dir[b * 2 + 1] * dir[a * 2], -1, 1)) / Math.max(4, long);
        }
        for (let j = 0; j < ROWS; j++) { line[j * 6 + 2] = -dir[j * 2 + 1]; line[j * 6 + 3] = dir[j * 2]; }
    }

    // Berbicara: satu ujung badannya terangkat dan menjadi pangkal lehernya, jadi serat punggungnya sendiri yang berbelok naik.
    // rise: {path: garis tengah leher dari tengah badan, titik tiap LIFT piksel; k: seberapa terangkat; tail: ujung belakang yang naik}. Dari talk.js.
    raised(s) { return this.rise ? this.rise.tail ? s - MID : MID - s : 0; }
    _lift() {
        const {line, rise: {path, k, tail}} = this, last = path.length - 1, way = tail ? -1 : 1;
        for (let j = 0; j < ROWS; j++) {
            const d = this.raised(FROM + j / FINE); if (d <= 0) continue;
            const q = Math.min(last - .001, d * 19 * (1 + .45 * smooth(d / 2)) / LIFT), i = Math.floor(q), f = q - i, a = path[i], b = path[i + 1], w = k * smooth(d / 1.1), o = j * 6, tx = (b[0] - a[0]) / LIFT * way, ty = (b[1] - a[1]) / LIFT * way;
            line[o] += (a[0] + (b[0] - a[0]) * f - line[o]) * w; line[o + 1] += (a[1] + (b[1] - a[1]) * f - line[o + 1]) * w; line[o + 2] += (tx - line[o + 2]) * w; line[o + 3] += (ty - line[o + 3]) * w;
        }
    }

    // Terbang ia memanjang searah lajunya; membentur atau mendarat ia tergencet, lalu bergoyang kenyal sampai reda. Isinya tetap: yang memanjang menipis.
    _squash(dt) {
        const {sq, veno} = this, {vx, vy} = veno.spine[2], v = Math.hypot(vx, vy), hit = veno.impact, fly = veno.adrift && !veno.grab && !hit ? clamp((v - 160) / 1500, 0, .34) : 0;
        if (hit) { sq.x = hit[0]; sq.y = hit[1]; sq.v -= 9 * hit[2]; veno.impact = null; }
        else if (fly > .02) { const k = (sq.x * vx + sq.y * vy < 0 ? -1 : 1) * (1 - Math.exp(-dt * 12)); sq.x += (vx / v * Math.sign(k) - sq.x) * Math.abs(k); sq.y += (vy / v * Math.sign(k) - sq.y) * Math.abs(k); const l = Math.hypot(sq.x, sq.y) || 1; sq.x /= l; sq.y /= l; }
        for (let i = 0; i < 2; i++) { sq.v += ((fly - sq.q) * 260 - sq.v * 10) * dt / 2; sq.q = clamp(sq.q + sq.v * dt / 2, -.4, .4); }
    }

    // Isi tubuh adalah cairan kental dengan volume tetap. Ia mengalir di antara enam ruas dengan kelembamannya sendiri:
    // tertinggal saat tubuh melaju, menyerbu ke depan saat berhenti, dan turun mengikuti beratnya saat terangkat.
    _flow(dt, loose) {
        const {veno, vol, flux, off} = this, c = veno.spine[2], old = this.seen ?? {vx: c.vx, vy: c.vy}, k = 1 - Math.exp(-dt * 22);
        const vx = old.vx + (c.vx - old.vx) * k, vy = old.vy + (c.vy - old.vy) * k;
        const ax = (vx - old.vx) / dt, ay = (vy - old.vy) / dt, l = Math.hypot(ax, ay), lim = l > 1100 ? 1100 / l : 1;
        this.seen = {vx, vy};
        const fx = -ax * lim, fy = -ay * lim + 900 * (loose ? 1 : .28), along = clamp(fx * this.dx + fy * this.dy, -900, 900);
        const swell = Math.min(1, veno.pace / 45) * (loose ? 0 : 1), gulp = veno.mode === 'eat' && !loose ? 1 : 0;
        const press = i => 1.2 * swell * Math.sin(veno.phase - i * .95) + 11 * gulp * Math.sin(veno.t * 7 + i * 1.1);
        for (let n = 0; n < 2; n++) {
            const h = dt / 2;
            for (let i = 0; i < 5; i++) flux[i] = (flux[i] + (180 * (vol[i + 1] - vol[i]) + .075 * along + press(i + 1) - press(i)) * h) / (1 + 6.5 * h);
            for (let i = 0; i < 5; i++) { // tidak bisa mengalir dari ruas yang sudah kosong atau ke yang sudah penuh
                const from = flux[i] > 0 ? i + 1 : i, to = flux[i] > 0 ? i : i + 1, q = Math.max(0, Math.min(Math.abs(flux[i]) * h, vol[from] - .6, 1.5 - vol[to]));
                if (q < Math.abs(flux[i]) * h) flux[i] = Math.sign(flux[i]) * q / h;
                vol[from] -= q; vol[to] += q;
            }
        }
        // Seluruh isinya juga terayun di dalam kulitnya, lalu reda.
        off.vx = (off.vx + (fx * 1.4 - 121 * off.x) * dt) / (1 + 6.4 * dt); off.vy = (off.vy + (fy * 1.4 - 121 * off.y) * dt) / (1 + 6.4 * dt);
        off.x += off.vx * dt; off.y += off.vy * dt;
        const d = Math.hypot(off.x, off.y);
        if (d > 15) { off.x *= 15 / d; off.y *= 15 / d; off.vx *= .6; off.vy *= .6; }
        // Diam sebentar, ia merebah dan melebar seperti genangan; begitu bergerak, ia menghimpun diri lagi.
        const speed = Math.hypot(vx, vy);
        this.puddle += ((loose || speed > 14 ? 0 : 1) - this.puddle) * (1 - Math.exp(-dt * (speed > 14 || loose ? 3.5 : .9)));
    }

    // Titik pada tubuh: s sepanjang punggung (0 depan, 5 belakang), w melintang (-1..1).
    at(s, w) {
        const {line, ball: curl} = this, r = clamp((s - FROM) * FINE, 0, ROWS - 1.001), j = Math.floor(r), f = r - j, o6 = j * 6, get = i => line[o6 + i] + (line[o6 + 6 + i] - line[o6 + i]) * f;
        let x = get(0), y = get(1), nx = get(2), ny = get(3); const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
        const ooze = 1 + (.085 + .075 * this.flow) * Math.abs(w) * (1 - curl) * (.7 * Math.sin(2.1 * s + this.tide * .7 + this.veno.t * .9 + (w > 0 ? 0 : 2.3)) + .3 * Math.sin(3.7 * s + this.tide * 1.3 + (w > 0 ? 1.1 : 4))); // tepinya merembes: kedua sisinya menonjol bergantian, lebarnya sendiri tetap
        const u = clamp(s, 0, 5) * 4, u0 = Math.min(19, Math.floor(u)), full = this.bulge[w > 0 ? 1 : 0], fat = 1 + (full[u0] + (full[u0 + 1] - full[u0]) * (u - u0) - 1) * (1 - curl); let h = this.half(s) * ooze * fat * w; const into = h * get(4); if (into > .5) h *= (1 - .5 * Math.exp(1 - 2 * into)) / into; // sisi dalam tikungan: merapat ke pusat lengkungnya, tidak pernah melewatinya
        const o = .3 + .7 * .16 * s * (5 - s); // bagian tengah paling banyak terayun
        const rock = this.swing * Math.sin(this.veno.t * 6.5 - s * 1.15); // goyangannya merambat dari kepala ke ekor
        const lean = this.veno.lean * 16 * (.35 + .65 * .16 * s * (5 - s)) * (1 - curl); // di tikungan bobotnya bergeser ke sisi dalam, paling jauh di perutnya
        x += nx * (h + rock + lean) + this.off.x * o; y += ny * (h + rock + lean) + this.off.y * o - this.hop;
        if (s < 2.6) { const k = (1 - Math.max(0, s) / 2.6) ** 1.6; x += this.nose[0] * k; y += this.nose[1] * k; } // kepalanya ikut menjulur bersama tentakel depannya
        const {q} = this.sq; if (Math.abs(q) > .004) { const {x: ax, y: ay} = this.sq, ex = x - this.cx, ey = y - this.cy, a = ex * ax + ey * ay, long = a * q, thin = 1 / (1 + q) - 1; x += ax * long + (ex - ax * a) * thin; y += ay * long + (ey - ay * a) * thin; }
        if (this.press > .01) { // tergencet rata di dinding jendela
            const q = this.wall, d = ((x - q.x) * q.nx + (y - q.y) * q.ny) * this.press;
            if (d < 0) { x -= q.nx * d; y -= q.ny * d; }
        }
        if (this.veno.touch.slot) [x, y] = this.veno.touch.fit(x, y); // menyelip: badannya mengisi celahnya
        const v = this.veno.world?.bounds;
        if (v) { // batas layar: badannya memipih menempel di sana, tidak terpotong
            x = v.x + flat(x - v.x); x = v.x + v.width - flat(v.x + v.width - x);
            y = v.y + flat(y - v.y); y = v.y + v.height - flat(v.y + v.height - y);
        }
        return [x, y];
    }

    // Lebar tubuh dihitung sekali per langkah, lalu dibaca ribuan kali oleh serat.
    half(s) {
        const q = clamp(s, 0, 5) * 12, k = Math.min(59, Math.floor(q)), over = Math.max(0, -s, s - 5), w = this.width;
        const h = (w[k] + (w[k + 1] - w[k]) * (q - k)) * (1 - .55 * Math.min(1, over));
        return this.rise ? h + (THROAT - h) * this.rise.k * smooth((this.raised(s) - .5) / 1.6) : h; // menyempit sampai selebar lehernya
    }

    _half(s) {
        const q = clamp(s, 0, 5), k = Math.min(4, Math.floor(q));
        return (this.body[k] + (this.body[k + 1] - this.body[k]) * (q - k)) * this.size * (1 + .12 * this.puddle) * this.breath(s)
            * (1 + this.roll * Math.sin(1.75 * s + this.tide)) * this._lip(q, k); // gulungan yang berjalan dari ekor ke kepala, hanya sekuat jalannya
    }

    // Tepi jendela yang sedang dilewatinya menjepit badannya.
    _lip(q, k) { const {touch, spine: p} = this.veno; return touch.lips.size ? touch.pinch(p[k].x + (p[k + 1].x - p[k].x) * (q - k), p[k].y + (p[k + 1].y - p[k].y) * (q - k)) : 1; }

    dome(s, w) {
        const over = Math.max(0, -s, s - 5);
        return this.half(s) * .85 * this.high * (1 - .22 * this.puddle) * Math.sqrt(Math.max(0, 1 - w * w)) * Math.max(0, 1 - over * over * 1.3);
    }

    // Rumpun baru menyembur dari dalam tubuh; saat berjalan hampir selalu dari bagian depan.
    _burst(c, v) {
        const {rand} = this, p = this.veno.spine[2], front = v > 12 && rand() < .7;
        c.s = front ? 1.5 * rand() ** 1.3 : .2 + 4.6 * rand();
        const flow = this.flow, step = flow > .3 && rand() < .8 ? (this.turn = -this.turn) : rand() < .5 ? -1 : 1; // melangkah bergantian kiri dan kanan
        c.w = step * (front ? .8 * rand() ** (1 - .5 * flow) : .45 + .4 * rand());
        const tail = Math.max(0, c.s - 2.2) / 2.6; // arah terhadap hadapan tubuh
        c.a = front ? c.w * 1.7 + (rand() - .5) * .5 : Math.sign(c.w) * (.75 + .5 * rand() + 1.2 * tail + .75 * flow * (.4 + tail)); // yang belakang terseret mengikuti arah jalannya
        if (!front && flow > 0) { const k = flow * Math.min(1, tail * 1.3); c.w *= 1 - .75 * k; c.a += (Math.sign(c.w) * (Math.PI - .15) - c.a) * k; } // yang tumbuh di ekor menjulur lurus ke belakang, bukan menyerong seperti kaki
        c.len = (26 + 38 * rand() ** 1.6) * (this.veno.curl > .5 ? Math.max(.7, this.spread) : this.spread) * (v > 12 ? .88 * (1 - (this.veno.lean * c.w > 0 ? .55 : .25) * this.veno.lean * Math.sign(c.w)) : 1) * // di tikungan: sisi dalam pendek jadi tumpuan, sisi luar menjulur menahan
             (1 - .15 * this.veno.curl) * (1 + .3 * Math.max(this.veno.brace ?? 0, this.veno.load?.[1] > this.veno.t ? this.veno.load[0] * .8 : 0));
        // Meraba dulu: beberapa rumpun depan menjulur jauh ke arah tujuannya dan menempel, baru badannya menyusul.
        const probe = this.veno.gait.feel(this.veno); c.probe = false;
        if (!loose0(this.veno) && probe > 0 && rand() < probe * (v > 12 ? .5 : .4)) {
            c.probe = true; c.s = .9 * rand(); c.w = .7 * (rand() - .5); c.a = this.veno.turnTo + (rand() - .5) * .9; c.len = 52 + 34 * rand();
        }
        c.sticky = v > 12 && c.s > 1.6 && rand() < .5; // yang ini enggan lepas: melar, lalu menyentak
        c.bend = rand() < .5 ? -1 : 1; c.seed = rand() * TAU;
        c.time = clamp(34 / (v + 75), .1, .46) * (.8 + .5 * rand()) * (c.probe ? 1.5 : 1);
        const [x, y] = this.at(c.s, c.w), go = c.time * .9;
        if (this.veno.curl > .5) c.a = Math.atan2(y - this.cy, x - this.cx) - Math.atan2(this.dy, this.dx) + (rand() - .5) * .5; // meringkuk: ke segala arah
        const ca = Math.cos(c.a), sa = Math.sin(c.a);
        c.tx = x + (this.dx * ca - this.dy * sa) * c.len + p.vx * go; c.ty = y + (this.dy * ca + this.dx * sa) * c.len + p.vy * go;
        c.lobe = 0; c.fringe = false; if (flow > .3 && (!c.probe || c.lead) && this.veno.curl < .5 && !loose0(this.veno)) { c.probe = false; if (!this._reachOut(c, go)) { c.state = 'tunggu'; c.wait = .04; c.grow = 0; return; } }
        const b = this.veno.world?.bounds;
        if (b) { c.tx = clamp(c.tx, b.x + 4, b.x + b.width - 4); c.ty = clamp(c.ty, b.y + 4, b.y + b.height - 4); } // ujungnya menempel di batas layar
        c.x = c.ox = x; c.y = c.oy = y; c.u = 0; c.grow = 0; c.state = 'sembur';
        c.live = 1.8 + 4.5 * rand();
        for (const f of c.fibres) f.set = false;
    }

    // Lendirnya melekat pada serat yang membentang ke belakang: menyelimutinya selama menempel. Saat seratnya lepas, lendirnya tertinggal sekejap di titik tempelnya, lalu ditarik pulang.
    _slime(dt, lax) {
        const {ooze: rand} = this, ease = r => 1 - Math.exp(-dt * r), [ax, ay] = this.at(4.5, 0);
        if (lax) this.slime.length = 0; // terangkat dari permukaannya
        else if (this.flow > .3) for (const c of this.clumps) if (this.slime.length < THREADS && c.state === 'tempel' && !c.tow && !c.probe && (c.aft ?? 0) > .2 && !this.slime.some(q => q.c === c)) this.slime.push({c, x: c.x, y: c.y, ax, ay, mx: c.x, my: c.y, seed: TAU * rand(), size: .7 + .6 * rand(), grow: 0, wait: 0, v: 0});
        for (const q of this.slime) {
            const {c} = q;
            if (c) {
                if (c.state !== 'tempel' || c.tow) { Object.assign(q, {c: null, wait: .04 + .12 * rand()}); continue; }
                const f = c.fibres[0]; [q.ax, q.ay] = this.at(c.s, c.w); q.x = c.x; q.y = c.y; if (f.set) { q.mx = f.mx; q.my = f.my; }
                const on = this.flow > .3 && this.veno.pace < 130; q.grow += (on ? 1 - q.grow : -q.grow) * ease(on ? 4 : this.veno.pace > 130 ? 14 : 2.5);
            } else {
                q.ax += (ax - q.ax) * ease(12); q.ay += (ay - q.ay) * ease(12);
                const ex = q.ax - q.x, ey = q.ay - q.y, d = Math.hypot(ex, ey) || 1; q.wait -= dt;
                if (q.wait <= 0 || d > TRAIL) { q.v = Math.min(620, q.v + 1500 * dt); const go = Math.min(d, Math.max(q.v * dt, d - TRAIL)); q.x += ex / d * go; q.y += ey / d * go; } // seperti karet: makin lama makin cepat
                const sway = 9 * Math.sin(this.veno.t * 11 + q.seed) * Math.min(1, d / 60); q.mx += ((q.ax + q.x) / 2 - ey / d * sway - q.mx) * ease(14); q.my += ((q.ay + q.y) / 2 + ex / d * sway - q.my) * ease(14);
                if (d < 12) q.grow = 0; else if (this.veno.pace > 130) q.grow *= 1 - ease(14); // melesat: tidak ada lendir yang tertinggal
            }
        }
        this.slime = this.slime.filter(q => q.c ? q.grow > .03 || this.flow > .3 : q.grow > .03);
    }

    // Berjalan seperti symbiote tanpa inang: beberapa rumpun bergabung menjadi lidah yang lebar dan meruncing, merayap ke depan, lalu badannya mengalir melewatinya.
    // Rumpun sisanya menjadi tirai pendek yang memegang tepi badannya. Hasil: false bila pengikut belum punya lidah untuk diikuti.
    _reachOut(c, go) {
        const {rand, veno} = this, l = c.lead;
        if (l && l !== c) {
            if (!l.lobe || l.state !== 'sembur' && !(l.state === 'tempel' && l.s < 1.9) || l.tow) return false;
            const [x, y] = this.at(l.s + c.ds, l.w + c.dw), back = .5 * c.short, ex = l.tx - x, ey = l.ty - y, d = Math.hypot(ex, ey) || 1;
            c.tx = l.tx - ex * back - ey / d * c.across; c.ty = l.ty - ey * back + ex / d * c.across; // jarinya tidak sama panjang dan berjajar di ujung lidahnya
            Object.assign(c, {s: clamp(l.s + c.ds, 0, 5), w: clamp(l.w + c.dw, -.95, .95), len: l.len * (1 - back), x, y, ox: x, oy: y, time: l.time * (.75 + .3 * rand()), lobe: l.lobe, fringe: false});
        } else {
            const lobe = l === c, side = lobe ? (this.turn = -this.turn) : Math.sign(c.w) || 1, nose = lobe && rand() < .4, inner = clamp(veno.lean * side, -1, 1), brace = 1 - (inner > 0 ? .8 : .65) * inner; // di tikungan: sisi dalam pendek jadi tumpuan, sisi luar menjulur menahan
            c.s = lobe ? nose ? .3 + .6 * rand() : .8 + 1.1 * rand() : .6 + 3.2 * rand(); c.w = side * (nose ? .1 + .5 * rand() : lobe ? .5 + .25 * rand() : .8 + .15 * rand());
            const k = Math.min(4, Math.floor(c.s)), [nx, ny] = this.norm[k], half = this.half(c.s), root = half * c.w, a = nose ? clamp(veno.turnTo, -.7, .7) : 0, ca = Math.cos(a), sa = Math.sin(a), tx = ny * ca + nx * sa, ty = -nx * ca + ny * sa; // arah badan di pangkalnya, dibelokkan ke tujuannya
            const out = side * (nose ? 6 + 24 * rand() : lobe ? Math.min(WIDE, half + 2 + 10 * rand()) : (half + (3 + 5 * rand()) * brace) / brace) * brace - root, ahead = (lobe ? 34 + 30 * rand() : 9 + 13 * rand()) * brace * Math.min(1.25, this.spread);
            const [x, y] = this.at(c.s, c.w), {vx, vy} = veno.spine[2]; c.time = (lobe ? clamp(46 / (Math.hypot(vx, vy) + 60), .24, .55) * (.85 + .3 * rand()) : c.time) * clamp(brace, .5, 1.2); // yang pendek juga lebih cepat menempel, jadi tidak perlu mendahului badannya sejauh sisi luar
            c.tx = x + tx * ahead + nx * out + vx * c.time; c.ty = y + ty * ahead + ny * out + vy * c.time; c.len = Math.hypot(ahead, out) + (lobe ? 14 : 6); c.ox = c.x = x; c.oy = c.y = y;
            c.lobe = lobe ? ++this.count : 0; c.fringe = !lobe;
        }
        c.aft = c.rush = 0; c.slow = .3 + .4 * rand(); c.hang = c.fringe ? -12 + 16 * rand() : 16 * rand() ** 1.7; // pangkalnya tidak sama cepat tergeser, dan tidak semuanya lepas pada saat yang sama
        return true;
    }
    // Isi badannya mengalir ke arah lidah yang sedang memegang: sisi itu menggembung, jadi bentuknya terus berubah dan tidak simetris.
    _swell(ease) {
        for (const c of this.clumps) if (c.lead === c) c.full = (c.full ?? 0) + ((c.lobe && this.flow > .2 && (c.state === 'sembur' || c.state === 'tempel' && !c.aft) ? c.grow : 0) - (c.full ?? 0)) * ease(3.2);
        for (const [k, side] of [[0, -1], [1, 1]]) for (let i = 0; i <= 20; i++) { let q = 0; for (const c of this.clumps) if (c.full > .02 && c.lead === c) q += c.full * Math.exp(-(((i / 4 - c.s) / .85) ** 2)) * clamp(.5 + 1.4 * side * c.w, 0, 1); this.bulge[k][i] = 1 + .34 * Math.min(1, q) * this.flow; }
    }
    // Selagi berjalan titik tempelnya tidak bergeser; badannya yang lewat dan pangkalnya yang mengalir ke ekor.
    // Hasil: seratnya sudah membentang lurus ke belakang, sejajar dengan badannya, jadi boleh lepas.
    _trail(c, rx, ry, dt) {
        const k = clamp(Math.round(c.s), 0, 5), bx = -this.norm[k][1], by = this.norm[k][0], ex = c.x - rx, ey = c.y - ry, d = Math.hypot(ex, ey);
        const skew = (ex * by - ey * bx) / (d || 1); // seberapa ia melintang terhadap badannya; tandanya menurut sisinya
        if (d > 34 && ex * bx + ey * by > -.5 * d) { // yang mulai tegang atau melintang: pangkalnya meluncur ke belakang dan ke sisi titik tempelnya, tempat badannya masih searah dengannya
            const rush = c.rush = (c.rush ?? 0) + (clamp(d / 45 - 1, 0, 1) + clamp(2.4 * (Math.abs(skew) - .45), 0, 1.3) * smooth((d - 34) / 40) - (c.rush ?? 0)) * (1 - Math.exp(-dt * 6));
            c.s = Math.max(c.s, Math.min(HIP, c.s + dt * 5 * rush)); c.w += (clamp(1.4 * skew, -.85, .85) - c.w) * (1 - Math.exp(-dt * 4.5 * Math.min(1, rush)));
        }
        if (this.speedy > 240 && d > most(this.speedy)) return true; // melaju: yang tertinggal dilepas, tidak pernah diseret
        if (this.veno.gait.slinging && d > TRAIL * (1.35 - .7 * clamp((this.veno.pace - 130) / 170, 0, 1))) return true; // melesat: yang tertinggal dilepas lebih awal, bukan diseret, supaya tidak menjadi sapu panjang
        const far = TRAIL * 1.35; if (d > far) { c.x = rx + ex * far / d; c.y = ry + ey * far / d; } // jaring pengaman: sudah semelar-melarnya, terseret pun tetap tidak terlepas
        c.bx = bx; c.by = by; const along = ex * bx + ey * by, off = Math.abs(ex * by - ey * bx), line = LINE * (1 + Math.max(0, d - 62) / 80); const taut = d > 95; if (c.s < 1.8 || !taut && (d > 60 ? .15 : .7) * along <= (d > 60 ? .05 : 1) * off) return false; // makin jauh tertinggal, makin longgar ukurannya
        if (off < line * along) return true;
        let near = Infinity; for (const q of this.veno.trail ?? []) near = Math.min(near, (q.x - c.x) ** 2 + (q.y - c.y) ** 2); // di tikungan yang dihitung jejak yang dilalui badannya, bukan arah ekornya sesaat
        return near < ((taut ? 1 : .6) * line * d) ** 2;
    }
    _tow(c, m) {
        if (!c.tow) for (const f of c.fibres) f.set = false;
        c.tow = true; c.s = .75; c.w = Math.sign(m.home) * .3; c.a = m.home; c.state = 'tempel'; c.live = 1; c.was = 1;
        c.x = m.x; c.y = m.y;
        const [x, y] = this.at(c.s, c.w);
        c.len = Math.max(22, Math.hypot(m.x - x, m.y - y) * (m.grip ? .78 : 1));
        c.grow = m.grip ? 1 : Math.max(c.grow, .15 + .85 * m.k); c.lift = m.grip ? 1 : 13 * Math.sin(Math.PI * m.k);
    }

    // Sentakan pada isi badannya, searah (x, y).
    _jolt(x, y, k) { const d = Math.hypot(x, y) || 1; this.off.vx += x / d * k; this.off.vy += y / d * k; }

    // Napas: menghirup, mengembus lebih lama, lalu jeda. Mulainya di perut dan merambat ke kedua ujung, jadi badannya tidak membesar serentak.
    breath(s) {
        const u = (((this.air - .035 * Math.abs(s - 2.5)) % 1) + 1) % 1, k = u < .38 ? u / .38 : u < .86 ? 1 - (u - .38) / .48 : 0;
        return 1 + (.026 * this.deep + .02 * this.veno.mood.now.beat) * (k * k * (3 - 2 * k) - .4) * (1.15 - .12 * Math.abs(s - 2.5));
    }
    get roll() { return .018 + .008 * Math.min(1, this.veno.pace / 45); }

    // drawn: berapa banyak massa yang sedang mengalir keluar menjadi tentakel (0..1)
    step(dt, drawn = 0) {
        const {veno, rand} = this, p = veno.spine, now = veno.mood.now, c2 = p[2];
        const ease = r => 1 - Math.exp(-dt * r);
        const [mx, my] = veno.carried; // serat yang menempel ikut terbawa jendelanya
        if (mx || my) {
            for (const q of [...this.slime, ...this.tail]) { q.x += mx; q.y += my; }
            for (const c of this.clumps) { c.x += mx; c.y += my; c.tx += mx; c.ty += my; for (const f of c.fibres) { f.mx += mx; f.my += my; } }
            veno.carried = [0, 0];
        }
        this.wall = veno.act?.wall ?? this.wall; this.press += ((veno.act?.wall ? 1 : 0) - this.press) * ease(5);
        this.size += (now.big - .26 * drawn + .2 * veno.full - this.size) * ease(5);
        this.spread += (now.spread - this.spread) * ease(9); this.high += (now.high - this.high) * ease(5);
        this.cx = p.reduce((s, q) => s + q.x, 0) / 6; this.cy = p.reduce((s, q) => s + q.y, 0) / 6;
        const hx = p[0].x + p[1].x - p[4].x - p[5].x, hy = p[0].y + p[1].y - p[4].y - p[5].y, h = Math.hypot(hx, hy);
        if (h > 14 && veno.curl < .6) { this.dx += (hx / h - this.dx) * ease(9); this.dy += (hy / h - this.dy) * ease(9); }
        const n = Math.hypot(this.dx, this.dy);
        if (n > .05) { this.dx /= n; this.dy /= n; } else { this.dx = Math.cos(veno.face); this.dy = Math.sin(veno.face); }
        // Terangkat dan terlipat dua: badannya menggumpal jadi bola, bukan patah seperti kertas.
        const firm = Math.max(0, 1 - Math.hypot(c2.vx, c2.vy) / 160) * (veno.act?.attached ? .4 : 1); // sambil berlari ia tidak menari
        this.swing = 8 * now.sway * firm; this.hop = 11 * now.bounce * firm * Math.abs(Math.sin(veno.t * 6.5));
        const lax = !!veno.grab || veno.adrift || !!veno.act?.swing, wide = Math.hypot(p[0].x - p[5].x, p[0].y - p[5].y);
        this.fold += ((lax ? clamp((80 - wide) / 30, 0, 1) * (veno.fling ? .35 : 1) : 0) - this.fold) * ease(lax ? 16 : 6);
        this.ball = Math.max(veno.curl, this.fold);
        this.flow += ((this.ball > .1 || lax ? 0 : Math.min(1, veno.pace / 42)) - this.flow) * ease(2.6); // seberapa ia sedang berjalan
        this._tail(dt, lax); this._squash(dt); this._line();
        this._slime(dt, lax || this.ball > .4);
        this._flow(dt, lax); this._swell(ease);
        this._frame(ease(14));
        // Satu napas sekitar lima detik; lebih cepat sesudah berlari, lebih lambat saat tidur. Tidak ada dua napas yang sama dalamnya.
        const old = this.air;
        this.air = (this.air + dt / (veno.sleeping ? 7.5 : 5.2 - 2 * Math.min(1, Math.hypot(c2.vx, c2.vy) / 170 + veno.mood.tired * .5))) % 1;
        if (this.air < old) this.deep = .75 + .5 * rand();
        this.tide = (this.tide + 1.75 / 19 * ((c2.vx * this.dx + c2.vy * this.dy) + 1.6 * Math.min(1.5, Math.abs(now.churn))) * dt) % TAU;
        this.travel += (c2.vx * this.dx + c2.vy * this.dy) * dt + now.churn * dt * 5;

        // Kepalanya condong ke tentakel yang sedang menjulur, lalu ditarik ke tempat ia menempel.
        let tx = 0, ty = 0;
        if (!lax) for (const m of veno.tows) if (m.on) { const ex = m.x - p[0].x, ey = m.y - p[0].y, d = Math.hypot(ex, ey) || 1, k = 19 * (m.grip ? 1 : m.k * m.k) * Math.min(1, d / 45); tx += ex / d * k; ty += ey / d * k; }
        const nod = !lax && veno.nod?.[2] > veno.t; this.calm += ((nod ? 1 : 0) - this.calm) * ease(3.5);
        if (nod) { tx += veno.nod[0]; ty += veno.nod[1]; }
        const tl = Math.max(1, Math.hypot(tx, ty) / 20);
        for (const [i, to] of [tx / tl, ty / tl].entries()) { this.push[i] = (this.push[i] + (to - this.nose[i]) * 46 * dt) / (1 + 9.5 * dt); this.nose[i] += this.push[i] * dt; } // berbobot: menyusul, lewat sedikit, lalu reda
        const v = Math.hypot(c2.vx, c2.vy), ahead = c2.vx * this.dx + c2.vy * this.dy, loose = lax; const fast = this.speedy = v + (veno.gait.slinging ? 90 : 0); // melesat dengan belalai: seratnya dilepas lebih awal lagi
        for (const [x, y, k] of veno.tugs.splice(0)) this._jolt(x, y, 150 * k);
        for (const [i, c] of this.clumps.entries()) {
            c.hit = Math.max(0, (c.hit ?? 0) - dt / .38);
            const m = veno.tows[i];
            if (m?.on && !loose) this._tow(c, m);
            else if (c.tow) { c.tow = false; c.state = 'serap'; c.u = 0; c.time = .2; c.was = 1; c.ox = 1e3; }
            if (c.state === 'tunggu') { if ((c.wait -= dt) > 0 || loose) { c.grow = 0; continue; } this._burst(c, v); if (c.state === 'tunggu') continue; }
            const guide = c.lobe && c.lead !== c && c.lead.lobe === c.lobe ? c.lead : null; // lidah yang diikutinya
            // Tubuh berguling melewatinya: seperti roda, pangkalnya mundur setengah laju tubuh, jadi ujungnya
            // yang menempel berpindah dari depan, ke samping, lalu tertinggal di belakang.
            if (!loose && !c.tow) { const s0 = c.s; c.s += ahead * dt / 19 * (c.state === 'sembur' ? .3 : this.flow > .3 && c.s > 1.5 ? c.slow ?? .3 : .5); c.w += Math.sign(c.w) * Math.min(.06, Math.abs(ahead) * dt / 160) * (Math.abs(c.w) < .85 ? 1 : 0); if (this.flow > .3 && c.state === 'tempel' && c.s > HIP) c.s = Math.max(HIP, Math.min(s0, c.s)); }
            const over = c.s > 4.7 || c.s < -.4;
            c.s = clamp(c.s, 0, 5); if (guide && !loose && !c.tow) { c.s += (clamp(guide.s + c.ds, 0, 5) - c.s) * ease(9); c.w += (clamp(guide.w + c.dw, -.95, .95) - c.w) * ease(9); }
            const [rx, ry] = this.at(c.s, c.w);
            const walk = this.flow > .35 && !c.tow && !loose && c.state === 'tempel'; if (walk && c.s > 1.6) c.probe = false; // yang tadinya meraba menjadi serat biasa setelah badannya sampai
            const straight = walk && !c.probe && this._trail(c, rx, ry, dt);
            const ex = c.x - rx, ey = c.y - ry, d = Math.hypot(ex, ey) || 1, sweep = c.tow || loose ? 0 : this.flow * smooth((-(ex * this.dx + ey * this.dy) - 6) / 38); // seberapa ia sudah tertinggal di belakang pangkalnya
            c.aft = (c.aft ?? 0) + (sweep - (c.aft ?? 0)) * ease(8);
            if (c.tow) { /* ujungnya sudah diatur tentakel penarik */ }
            else if (loose) { // tercabut dari permukaan: serat terseret dan menggantung oleh beratnya
                c.lobe = 0; c.fringe = false; // lidahnya terurai
                if (!veno.grab && !veno.act?.swing) { // di udara: semuanya ikut badannya. Tiap rumpun punya arah dan panjangnya sendiri, dan makin cepat makin tersapu ke belakang, jadi satu jumbai dan bukan dua sayap
                    c.len = Math.min(c.len, 58); const sweep = Math.min(1.5, v / 380), fan = Math.sign(c.w || 1) * (1.5 - .32 * (2.5 - c.s)) + .9 * Math.sin(c.seed * 5), cf = Math.cos(fan), sf = Math.sin(fan), hum = .16 * Math.sin(veno.t * (8 + 4 * Math.abs(Math.sin(c.seed))) + c.seed * 3);
                    let ox = this.dx * cf - this.dy * sf - c2.vx / (v || 1) * sweep, oy = this.dy * cf + this.dx * sf - c2.vy / (v || 1) * sweep; const l = Math.hypot(ox, oy) || 1, far = c.len * (.34 + .3 * Math.abs(Math.sin(c.seed * 2.3))) * (1 + .22 * sweep); ox /= l; oy /= l;
                    c.x += c2.vx * dt * .9 + (rx + (ox - oy * hum) * far - c.x) * ease(15); c.y += c2.vy * dt * .9 + (ry + (oy + ox * hum) * far - c.y) * ease(15);
                    const gx = c.x - rx, gy = c.y - ry, gd = Math.hypot(gx, gy), top = far * 1.35 + 6; if (gd > top) { const k = 1 - (1 - top / gd) * ease(20); c.x = rx + gx * k; c.y = ry + gy * k; }
                    c.grow += (1 - c.grow) * ease(8); c.state = 'tempel'; c.lift = 9;
                } else {
                // Meronta: tiap rumpun mencambuk dengan iramanya sendiri, lebih panjang dan lebih cepat.
                const wild = veno.fight, whip = wild * 1.25 * Math.sin(veno.t * (12 + 7 * Math.abs(Math.sin(c.seed))) + c.seed * 3), l = c.len * (.55 + .6 * wild);
                const o0 = Math.sign(c.w) || 1, b0 = (c.s - 2.5) * -.35, cw = Math.cos(whip), sw = Math.sin(whip), out = o0 * cw + b0 * sw, back = b0 * cw - o0 * sw;
                const gx = rx + (this.dx * back - this.dy * out) * l - clamp(c2.vx * .05, -38, 38), gy = ry + (this.dy * back + this.dx * out) * l - clamp(c2.vy * .05, -38, 38) + 16;
                c.x += (gx - c.x) * ease(13 + 12 * wild); c.y += (gy - c.y) * ease(13 + 12 * wild); c.grow += (1 - c.grow) * ease(8); c.state = 'tempel'; c.lift = 9;
                }
            } else if (c.state === 'sembur') { // melesat keluar, melambat, lalu menempel
                c.u = Math.min(1, c.u + dt / c.time);
                const u = c.lobe ? .55 * smooth(c.u) + .45 * (1 - (1 - c.u) ** 2) : 1 - (1 - c.u) ** 2.2; // lidahnya mengalir ke depan, tidak menyembur
                if (fast > 240) { const top = .8 * most(fast), gx = c.tx - rx, gy = c.ty - ry, gd = Math.hypot(gx, gy); if (gd > top) { c.tx = rx + gx * top / gd; c.ty = ry + gy * top / gd; } } // hinggapnya sejauh yang sanggup ditahannya
                if (veno.touch.slot) [c.tx, c.ty] = veno.touch.fit(c.tx, c.ty, true); // di celah ia hinggap di dindingnya, bukan di seberangnya
                c.x = rx + (c.tx - rx) * u; c.y = ry + (c.ty - ry) * u;
                c.grow = u; c.lift = 12 * Math.sin(Math.PI * c.u);
                if (c.u >= 1) { c.state = 'tempel'; c.x = c.tx; c.y = c.ty; c.hit = 1; if (c.lobe && c.lead === c) this._jolt(c.x - rx, c.y - ry, 60); } // menempel: ujungnya memipih, isi badannya tersentak ke sana
            } else if (c.state === 'tempel') { // ujungnya diam di permukaan
                c.grow += (1 - c.grow) * ease(8); c.lift *= .6; c.live -= dt * (v > 12 ? .4 : 1) * (veno.sleeping ? .15 : 1);
                const [sx, sy] = veno.touch.slot ? veno.touch.fit(c.x, c.y, true) : [c.x, c.y], under = Math.hypot(sx - c.x, sy - c.y) > 4 || fast > 240 && d > most(fast) || veno.curl > .8 && Math.hypot(c.x - this.cx, c.y - this.cy) < Math.hypot(rx - this.cx, ry - this.cy) + 8; // tertindih tubuh yang meringkuk
                if (walk || d > 60) c.live = Math.max(c.live, .9); // yang membentang panjang tidak dilepas begitu saja saat ia berhenti
                if (under || (walk && !c.probe ? straight && (guide?.state === 'serap' || d > 30 + (c.hang ?? 20) || veno.gait.slinging) : over || d > (v > 12 ? (c.sticky && c.s > 2 ? Math.min(90, c.len * 1.9 + 20) : Math.min(c.probe ? 108 : Infinity, c.len * 1.45 + 14 - 16 * Math.max(0, this.veno.lean * Math.sign(c.w)))) : c.len * 1.75 + 14) || // saat berjalan ia dilepas sebelum meregang: yang menarik hanya tentakel depan
                    c.len > (c.probe ? 96 : 78 * now.spread) || c.live < 0 || rand() < dt * now.restless * .5)) { c.state = 'serap'; c.u = 0; c.time = walk ? (.17 + Math.min(.2, d / 420)) * (.8 + .5 * rand()) * (veno.gait.slinging || v > 300 ? .4 : 1) : c.sticky && d > 60 ? .13 : clamp(42 / (v + 70), .16, .6) * (.8 + .5 * rand()); c.ox = d; c.peel = walk && d > 34 ? .3 : 0; if (c.peel && (c.lobe ? c.lead === c : c.sticky)) this._jolt(rx - c.x, ry - c.y, 45); }
            } else { // terserap: ditarik masuk
                c.u = Math.min(1, c.u + dt / c.time);
                const p = c.peel ?? 0, u = Math.max(0, (c.u - p) / (1 - p)), keep = (1 - (p ? .35 * u + .65 * u * u : u * u * (3 - 2 * u))) * (p && c.u < p ? 1 : Math.min(1, c.ox / d)); // yang masih lengket bertahan sekejap sambil melar, lalu menyentak pulang seperti karet
                if (p && c.u >= p && !c.snap) { c.snap = true; for (const f of c.fibres) { const k = 210 * f.side * c.bend; f.vx = (f.vx ?? 0) - ey / d * k; f.vy = (f.vy ?? 0) + ex / d * k; } }
                c.x = rx + ex * Math.min(1, keep / Math.max(.02, c.was ?? 1)); c.y = ry + ey * Math.min(1, keep / Math.max(.02, c.was ?? 1));
                c.was = keep; c.grow = 1 - c.u ** 3; c.lift = 5 * c.u;
                if (c.u >= 1) { c.state = 'tunggu'; c.wait = rand() * clamp(9 / (v + 20), .03, .45); c.grow = 0; c.was = 1; c.snap = false; continue; }
            }
            if (!c.tow && !loose && fast > 240 && c.state !== 'tempel') { const top = most(fast), gx = c.x - rx, gy = c.y - ry, gd = Math.hypot(gx, gy); if (gd > top) { const k = 1 - (1 - top / gd) * ease(45); c.x = rx + gx * k; c.y = ry + gy * k; } } // melaju: tidak ada rumpun yang terseret panjang di belakangnya
            if (veno.touch.slot && (c.state !== 'tempel' || c.tow || loose)) [c.x, c.y] = veno.touch.fit(c.x, c.y, true); // di celah ujungnya menempel di dindingnya
            c.k = c.tow ? +veno.tows[i].grip : c.state === 'tempel' && !loose ? 1 : 0;
            const live = c.k ? .12 : 1, len = c.len, qx0 = c.x - rx, qy0 = c.y - ry, qd = Math.hypot(qx0, qy0) || 1, soft = c.tow ? 1 : 1 - this.flow * (1 - Math.min(1, qd / 30)), ux = qx0 / qd * soft, uy = qy0 / qd * soft; // soft: saat ujungnya tepat melewati pangkalnya, lengkungnya berbalik berangsur
            const lay = 1 - .72 * this.calm * clamp(1.5 * (ux * (veno.nod?.[3][0] ?? 0) + uy * (veno.nod?.[3][1] ?? 0)), 0, 1); // berpikir: serat di sisi kepala yang digaruk merebah, supaya peragaannya terbaca
            for (const f of c.fibres) { // satu titik tengah yang tertinggal oleh kelembamannya
                f.turn = (f.turn ?? f.seed) - dt * 9 * live; f.bend = (f.bend ?? 1) + ((c.k ? 1 : 1.7) - (f.bend ?? 1)) * ease(6);
                const root = clamp(c.s + f.ds * (1 + 1.2 * c.aft), 0, 5); // yang tertinggal di belakang berpangkal tersebar di sisi badannya, jadi jaring dan bukan satu batang
                const [fx, fy] = this.at(root, c.w + f.dw * .5 * (1 + c.aft));
                f.x0 = fx; f.y0 = fy; f.z0 = 5 + this.dome(root, c.w + f.dw * .5 * (1 + c.aft)) * (.6 + .5 * clamp(1.6 - c.s, 0, 1)); // di depan pangkalnya di atas punggung, jadi seratnya terlihat menyambung
                const tuft = c.grow * (1 - .72 * c.aft) * (c.lobe ? .5 : 1), comb = c.tow ? 0 : .75 * this.flow * (f.ey * this.dx - f.ex * this.dy), lx = (c.x + (f.ex + comb * this.dy) * tuft - fx) * lay, ly = (c.y + (f.ey - comb * this.dx) * tuft - fy) * lay, // comb: saat berjalan ujungnya tersisir searah jalan, tidak berdiri ke samping
                    ll = Math.hypot(lx, ly) || 1, full = Math.max(ll, len * 1.25 * c.grow * (1 - .45 * this.flow * !c.tow));
                const slack = Math.sqrt(Math.max(0, full * full - ll * ll)) * .34 * f.side * (1 - .85 * c.aft) * (c.tow ? c.bend * 1.25 : c.bend * (1 - this.flow) + this.flow * 1.15 * clamp(2 * (lx * this.dy - ly * this.dx) / (ll + 20), -1, 1)); // saat berjalan semua lengkungnya searah: lututnya di depan, ujungnya tertinggal
                const cut = c.tow ? f === c.fibres[0] ? 1 : .55 + .42 * f.cut : f.cut; // satu serat tentakel penarik benar-benar sampai; yang lain menyusul sepanjang kemampuannya
                const ex = fx + lx * cut, ey = fy + ly * cut;
                if (c.tow && f.set && f.x1 !== undefined) { const lag = ease(f === c.fibres[0] ? 30 : 5 + 5 * f.side); f.x1 += c2.vx * dt * .5 + (ex - f.x1) * lag; f.y1 += c2.vy * dt * .5 + (ey - f.y1) * lag; } else { f.x1 = c.tow ? fx : ex; f.y1 = c.tow ? fy : ey; }
                let qx = fx + lx * .5 - ly / ll * slack + ux * 5, qy = fy + ly * .5 + lx / ll * slack + uy * 5;
                const aft = c.tow || c.bx === undefined ? 0 : .5 * c.aft, run = aft ? Math.max(0, lx * c.bx + ly * c.by) * (.5 + .12 * f.side) : 0; if (run) { qx += (fx + c.bx * run - qx) * aft; qy += (fy + c.by * run - qy) * aft; } // keluar searah ekornya dulu, baru melengkung ke titik tempelnya
                if (!f.set) { f.mx = fx; f.my = fy; f.vx = f.vy = 0; f.set = true; }
                f.vx = (f.vx + (qx - f.mx) * 230 * dt) / (1 + 24 * dt); f.vy = (f.vy + (qy - f.my) * 230 * dt) / (1 + 24 * dt); // kental: tertinggal, lalu menyusul
                f.mx += f.vx * dt; f.my += f.vy * dt;
                f.thin = clamp(Math.sqrt(len * f.cut / (ll + 8)), .62, 1.3) * (c.tow ? 1.3 : 1 - .34 * c.aft); // makin melar makin tipis, volumenya tetap
                const gx = f.mx - qx, gy = f.my - qy, gd = Math.hypot(gx, gy), lim = 18;
                if (gd > lim) { f.mx = qx + gx / gd * lim; f.my = qy + gy / gd * lim; }
            }
        }
    }
}
