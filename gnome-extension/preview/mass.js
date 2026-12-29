// Massa serat: seluruh tubuh Veno adalah tali-tali basah, tanpa wajah dan tanpa anggota tubuh.
// Tubuhnya berguling: punggungnya bergerak ke depan, menukik di ujung, lalu masuk ke bawah. Rumpun serat tidak
// punya pangkal tetap: menyembur dari depan, menempel, digilas tubuh, muncul di belakang, lalu terserap habis. Tidak bergantung pada GTK maupun Shell.
const TAU = Math.PI * 2;
export const CLUMPS = 34, PER = 5, MATS = 150;
const HALF = [17, 28, 34, 34, 28, 17];  // setengah lebar tubuh di tiap ruas punggung
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export class Mass {
    constructor(veno, rand = Math.random) {
        Object.assign(this, {veno, rand, travel: 0, size: 1, dx: Math.cos(veno.face), dy: Math.sin(veno.face), cx: veno.x, cy: veno.y, spread: 1, high: 1, fat: [1, 1, 1, 1, 1, 1], norm: [], ball: 0, fold: 0, vol: [1, 1, 1, 1, 1, 1], flux: [0, 0, 0, 0, 0], off: {x: 0, y: 0, vx: 0, vy: 0}, seen: null, puddle: 0, wall: null, press: 0, swing: 0, hop: 0, width: new Float64Array(61)});
        this._frame(1);
        this.mats = Array.from({length: MATS}, (_, i) => ({
            phase: rand(), turn: TAU * (i + rand()) / MATS, len: 2 + 2.4 * rand(), r: 1.7 + 2.7 * rand() ** 2,
            seed: rand() * TAU, drift: .05 + .17 * rand()}));
        this.clumps = Array.from({length: CLUMPS}, (_, i) => {
            const c = {s: 0, w: 0, a: 0, bend: 1, len: 40, seed: rand() * TAU, x: 0, y: 0, ox: 0, oy: 0, tx: 0, ty: 0, state: 'tunggu', wait: 0, u: 0, grow: 0, time: .3, live: 0, lift: 0, k: 0};
            c.fibres = Array.from({length: PER}, () => ({ds: (rand() - .5) * 1.1, dw: (rand() - .5) * .5, ex: (rand() - .5) * 19, ey: (rand() - .5) * 19,
                cut: .62 + .5 * rand(), r: 1.5 + 2.1 * rand() ** 1.6, side: .5 + .9 * rand(), wave: 1.5 + 3 * rand(), seed: rand() * TAU, mx: 0, my: 0, set: false}));
            return c;
        });
        for (const c of this.clumps) { this._burst(c, 0); c.u = 1; c.state = 'tempel'; c.x = c.tx; c.y = c.ty; c.live = 1 + 4 * rand(); }
    }

    // Arah melintang tiap ruas, dan volume yang tetap: bagian yang memendek menggembung, yang memanjang menipis.
    _frame(k) {
        this.body = HALF.map((h, i) => h * this.fat[i] * this.vol[i] ** (.6 - .4 * this.ball));
        for (let i = 0; i <= 60; i++) this.width[i] = this._half(i / 12);
        const {spine: p} = this.veno, curl = this.ball;
        for (let i = 0; i < 6; i++) {
            const a = p[Math.max(0, i - 1)], b = p[Math.min(5, i + 1)], x = a.x - b.x, y = a.y - b.y, d = Math.hypot(x, y) || 1, n = i % 5 ? 2 : 1;
            const m = Math.min(1, curl * 1.6), tx = x / d * (1 - m) + this.dx * m, ty = y / d * (1 - m) + this.dy * m, l = Math.hypot(tx, ty) || 1;
            this.norm[i] = [-ty / l, tx / l];
            this.fat[i] += ((1 + (clamp(Math.sqrt(19 / Math.max(6, d / n)), .8, 1.24) - 1) * (1 - m)) - this.fat[i]) * k;
        }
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
        const press = i => 8 * swell * Math.sin(veno.phase - i * .95) + 11 * gulp * Math.sin(veno.t * 7 + i * 1.1);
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
        const p = this.veno.spine, k = clamp(Math.floor(s), 0, 4), f = s - k, curl = this.ball;
        const g = 14 * (2.5 - s), bx = this.cx + this.dx * g, by = this.cy + this.dy * g;
        let x = p[k].x + (p[k + 1].x - p[k].x) * f, y = p[k].y + (p[k + 1].y - p[k].y) * f;
        x += (bx - x) * curl; y += (by - y) * curl;
        const a = this.norm[k], b = this.norm[k + 1], nx = a[0] + (b[0] - a[0]) * f, ny = a[1] + (b[1] - a[1]) * f;
        const h = this.half(s) * w / Math.max(.45, Math.hypot(nx, ny)); // melintang terhadap lekuk tubuh; di tikungan tajam tetap selebar tubuh
        const o = .3 + .7 * .16 * s * (5 - s); // bagian tengah paling banyak terayun
        const rock = this.swing * Math.sin(this.veno.t * 6.5 - s * 1.15); // goyangannya merambat dari kepala ke ekor
        x += nx * (h + rock) + this.off.x * o; y += ny * (h + rock) + this.off.y * o - this.hop;
        if (this.press > .01) { // tergencet rata di dinding jendela
            const q = this.wall, d = ((x - q.x) * q.nx + (y - q.y) * q.ny) * this.press;
            if (d < 0) { x -= q.nx * d; y -= q.ny * d; }
        }
        return [x, y];
    }

    // Lebar tubuh dihitung sekali per langkah, lalu dibaca ribuan kali oleh serat.
    half(s) {
        const q = clamp(s, 0, 5) * 12, k = Math.min(59, Math.floor(q)), over = Math.max(0, -s, s - 5), w = this.width;
        return (w[k] + (w[k + 1] - w[k]) * (q - k)) * (1 - .55 * Math.min(1, over));
    }

    _half(s) {
        const q = clamp(s, 0, 5), k = Math.min(4, Math.floor(q));
        return (this.body[k] + (this.body[k + 1] - this.body[k]) * (q - k)) * this.size * (1 + .12 * this.puddle) * this.breath
            * (1 + .08 * Math.sin(1.75 * (s + this.travel / 19))); // gulungan yang berjalan dari ekor ke kepala
    }

    dome(s, w) {
        const over = Math.max(0, -s, s - 5);
        return this.half(s) * .85 * this.high * (1 - .22 * this.puddle) * Math.sqrt(Math.max(0, 1 - w * w)) * Math.max(0, 1 - over * over * 1.3);
    }

    // Rumpun baru menyembur dari dalam tubuh; saat berjalan hampir selalu dari bagian depan.
    _burst(c, v) {
        const {rand} = this, p = this.veno.spine[2], front = v > 12 && rand() < .5;
        c.front = front; c.slide = v > 12 && !front; // di samping dan belakang: ujungnya hanya menyentuh dan ikut terseret, sebagai penyeimbang
        c.s = front ? 1.2 * rand() ** 1.3 : c.slide ? 1 + 3.8 * rand() : .2 + 4.6 * rand();
        c.w = front ? (rand() * 2 - 1) * .8 : (rand() < .5 ? -1 : 1) * (.45 + .4 * rand());
        const tail = Math.max(0, c.s - 2.2) / 2.6; // arah terhadap hadapan tubuh
        c.a = front ? c.w * .6 + (rand() - .5) * .3 : c.slide ? Math.sign(c.w) * (1.35 + .4 * rand() + .7 * tail) : Math.sign(c.w) * (.75 + .5 * rand() + 1.2 * tail);
        c.len = (26 + 38 * rand() ** 1.6) * (this.veno.curl > .5 ? Math.max(.7, this.spread) : this.spread) * (front ? 1.05 : c.slide ? .72 : 1) * (1 - .15 * this.veno.curl);
        c.bend = rand() < .5 ? -1 : 1; c.seed = rand() * TAU;
        c.time = clamp(34 / (v + 75), .1, .46) * (.8 + .5 * rand());
        const [x, y] = this.at(c.s, c.w), go = c.time * .9;
        if (this.veno.curl > .5) c.a = Math.atan2(y - this.cy, x - this.cx) - Math.atan2(this.dy, this.dx) + (rand() - .5) * .5; // meringkuk: ke segala arah
        const ca = Math.cos(c.a), sa = Math.sin(c.a);
        c.tx = x + (this.dx * ca - this.dy * sa) * c.len + p.vx * go; c.ty = y + (this.dy * ca + this.dx * sa) * c.len + p.vy * go;
        c.x = c.ox = x; c.y = c.oy = y; c.u = 0; c.grow = 0; c.state = 'sembur';
        c.live = 1.8 + 4.5 * rand();
        for (const f of c.fibres) f.set = false;
    }

    // Rumpun yang menjadi tentakel penarik: berpangkal di ujung kepala, dan lurus menegang selama menarik.
    _tow(c, m) {
        if (!c.tow) for (const f of c.fibres) f.set = false;
        c.tow = true; c.front = true; c.slide = false; c.s = .1; c.w = Math.sign(m.home) * .28; c.a = m.home; c.state = 'tempel'; c.live = 1; c.was = 1;
        c.x = m.x; c.y = m.y;
        const [x, y] = this.at(c.s, c.w);
        c.len = Math.max(22, Math.hypot(m.x - x, m.y - y) * (m.grip ? .78 : 1));
        c.grow = m.grip ? 1 : Math.max(c.grow, .35 + .65 * m.k); c.lift = m.grip ? 1 : 13 * Math.sin(Math.PI * m.k);
    }

    get breath() { return 1 + .035 * Math.sin(this.veno.t * (this.veno.sleeping ? 1.2 : 2.2)) + .028 * this.veno.mood.now.beat * Math.sin(this.veno.t * 23); }

    // drawn: berapa banyak massa yang sedang mengalir keluar menjadi tentakel (0..1)
    step(dt, drawn = 0) {
        const {veno, rand} = this, p = veno.spine, now = veno.mood.now, c2 = p[2];
        const ease = r => 1 - Math.exp(-dt * r);
        const [mx, my] = veno.carried; // serat yang menempel ikut terbawa jendelanya
        if (mx || my) {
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
        const lax = !!veno.grab || veno.grips < 2 || !!veno.act?.swing, wide = Math.hypot(p[0].x - p[5].x, p[0].y - p[5].y);
        this.fold += ((lax ? clamp((80 - wide) / 30, 0, 1) : 0) - this.fold) * ease(lax ? 16 : 6);
        this.ball = Math.max(veno.curl, this.fold);
        this._flow(dt, lax);
        this._frame(ease(14));
        this.travel += (c2.vx * this.dx + c2.vy * this.dy) * dt + now.churn * dt * 5;

        const v = Math.hypot(c2.vx, c2.vy), ahead = c2.vx * this.dx + c2.vy * this.dy, loose = lax;
        for (const [i, c] of this.clumps.entries()) {
            const m = veno.tows[i];
            if (m?.on && !loose) this._tow(c, m);
            else if (c.tow) { c.tow = false; c.state = 'serap'; c.u = 0; c.time = .2; c.was = 1; c.ox = 1e3; }
            if (c.state === 'tunggu') { if ((c.wait -= dt) > 0 || loose) { c.grow = 0; continue; } this._burst(c, v); }
            // Tubuh berguling melewatinya: seperti roda, pangkalnya mundur setengah laju tubuh, jadi ujungnya
            // yang menempel berpindah dari depan, ke samping, lalu tertinggal di belakang.
            if (!loose && !c.tow) { c.s += ahead * dt / 19 * (c.slide ? .06 : c.state === 'sembur' ? .3 : .5); c.w += Math.sign(c.w) * Math.min(.06, Math.abs(ahead) * dt / 160) * (Math.abs(c.w) < .85 ? 1 : 0); }
            const over = c.s > 4.7 || c.s < -.4;
            c.s = clamp(c.s, 0, 5);
            const [rx, ry] = this.at(c.s, c.w), ex = c.x - rx, ey = c.y - ry, d = Math.hypot(ex, ey) || 1;
            if (c.tow) { /* ujungnya sudah diatur tentakel penarik */ }
            else if (loose) { // tercabut dari permukaan: serat terseret dan menggantung oleh beratnya
                // Meronta: tiap rumpun mencambuk dengan iramanya sendiri, lebih panjang dan lebih cepat.
                const wild = veno.fight, whip = wild * 1.25 * Math.sin(veno.t * (12 + 7 * Math.abs(Math.sin(c.seed))) + c.seed * 3), l = c.len * (.55 + .6 * wild);
                const o0 = Math.sign(c.w) || 1, b0 = (c.s - 2.5) * -.35, cw = Math.cos(whip), sw = Math.sin(whip), out = o0 * cw + b0 * sw, back = b0 * cw - o0 * sw;
                const gx = rx + (this.dx * back - this.dy * out) * l - clamp(c2.vx * .05, -38, 38), gy = ry + (this.dy * back + this.dx * out) * l - clamp(c2.vy * .05, -38, 38) + 16;
                c.x += (gx - c.x) * ease(13 + 12 * wild); c.y += (gy - c.y) * ease(13 + 12 * wild); c.grow += (1 - c.grow) * ease(8); c.state = 'tempel'; c.lift = 9;
            } else if (c.state === 'sembur') { // melesat keluar, melambat, lalu menempel
                c.u = Math.min(1, c.u + dt / c.time);
                const u = 1 - (1 - c.u) ** 2.2;
                c.x = rx + (c.tx - rx) * u; c.y = ry + (c.ty - ry) * u;
                c.grow = u; c.lift = 12 * Math.sin(Math.PI * c.u);
                if (c.u >= 1) { c.state = 'tempel'; c.x = c.tx; c.y = c.ty; }
            } else if (c.state === 'tempel') { // ujungnya diam di permukaan
                if (v > 12) { // saat berjalan tidak ada ujung yang menancap lalu tersapu ke belakang
                    const fore = ex * this.dx + ey * this.dy;
                    if (!c.slide && (!c.front || c.s > 1.8 || fore < d * .35)) { if (c.front) { c.state = 'serap'; c.u = 0; c.time = .22; c.ox = d; c.was = 1; } else { c.slide = true; c.a = Math.atan2(ey * this.dx - ex * this.dy, fore); } }
                    if (c.slide) { const ca = Math.cos(c.a), sa = Math.sin(c.a), l = Math.min(c.len, 44); c.x += (rx + (this.dx * ca - this.dy * sa) * l - c.x) * ease(7); c.y += (ry + (this.dy * ca + this.dx * sa) * l - c.y) * ease(7); }
                }
                c.grow += (1 - c.grow) * ease(8); c.lift *= .6; c.live -= dt * (v > 12 ? .4 : 1) * (veno.sleeping ? .15 : 1);
                const under = veno.curl > .8 && Math.hypot(c.x - this.cx, c.y - this.cy) < Math.hypot(rx - this.cx, ry - this.cy) + 8; // tertindih tubuh yang meringkuk
                if (c.state === 'serap') { /* sudah dilepas */ } else if (over || under || d > c.len * 1.75 + 14 || c.len > 78 * now.spread || c.live < 0 || rand() < dt * now.restless * .5) { c.state = 'serap'; c.u = 0; c.time = clamp(42 / (v + 70), .16, .6) * (.8 + .5 * rand()); c.ox = d; }
            } else { // terserap: ditarik masuk, makin lama makin cepat
                c.u = Math.min(1, c.u + dt / c.time);
                const keep = (1 - c.u * c.u) * Math.min(1, c.ox / d);
                c.x = rx + ex * Math.min(1, keep / Math.max(.02, c.was ?? 1)); c.y = ry + ey * Math.min(1, keep / Math.max(.02, c.was ?? 1));
                c.was = keep; c.grow = 1 - c.u ** 3; c.lift = 5 * c.u;
                if (c.u >= 1) { c.state = 'tunggu'; c.wait = rand() * clamp(9 / (v + 20), .03, .45); c.grow = 0; c.was = 1; continue; }
            }
            c.k = c.tow ? +veno.tows[i].grip : c.state === 'tempel' && !loose && (v <= 12 || c.front && c.s <= 1.8) ? 1 : 0;
            const live = c.k ? .12 : 1, len = c.len, qx0 = c.x - rx, qy0 = c.y - ry, qd = Math.hypot(qx0, qy0) || 1, ux = qx0 / qd, uy = qy0 / qd;
            for (const f of c.fibres) { // satu titik tengah yang tertinggal oleh kelembamannya
                f.turn = (f.turn ?? f.seed) - dt * 9 * live; f.bend = (f.bend ?? 1) + ((c.k ? 1 : 1.7) - (f.bend ?? 1)) * ease(6);
                const [fx, fy] = this.at(clamp(c.s + f.ds, 0, 5), c.w + f.dw * .5);
                f.x0 = fx; f.y0 = fy; f.z0 = 5 + this.dome(clamp(c.s + f.ds, 0, 5), c.w + f.dw * .5) * .6;
                const lx = c.x + f.ex * c.grow - fx, ly = c.y + f.ey * c.grow - fy, ll = Math.hypot(lx, ly) || 1, full = Math.max(ll, len * 1.25 * c.grow);
                const slack = Math.sqrt(Math.max(0, full * full - ll * ll)) * .34 * f.side * c.bend;
                const cut = c.tow ? Math.max(.94, Math.min(1.04, f.cut)) : f.cut; // tentakel penarik benar-benar sampai ke titik tempelnya
                f.x1 = fx + lx * cut; f.y1 = fy + ly * cut;
                const qx = fx + lx * .5 - ly / ll * slack + ux * 5, qy = fy + ly * .5 + lx / ll * slack + uy * 5;
                if (!f.set) { f.mx = fx; f.my = fy; f.vx = f.vy = 0; f.set = true; }
                f.vx = (f.vx + (qx - f.mx) * 230 * dt) / (1 + 24 * dt); f.vy = (f.vy + (qy - f.my) * 230 * dt) / (1 + 24 * dt); // kental: tertinggal, lalu menyusul
                f.mx += f.vx * dt; f.my += f.vy * dt;
                f.thin = clamp(Math.sqrt(len * f.cut / (ll + 8)), .62, 1.3) * (c.tow ? 1.3 : 1); // makin melar makin tipis, volumenya tetap
                const gx = f.mx - qx, gy = f.my - qy, gd = Math.hypot(gx, gy), lim = 18;
                if (gd > lim) { f.mx = qx + gx / gd * lim; f.my = qy + gy / gd * lim; }
            }
        }
    }
}
