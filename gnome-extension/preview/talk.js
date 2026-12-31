// Berbicara: serat di badan Veno menyembur menjadi leher dan kepala, kepalanya bergerak mengikuti suaranya, lalu terserap lagi.
// Hanya sikap dan geraknya; gambarnya di head.js. Suaranya dibaca lewat clock(), letak yang sedang terdengar, jadi mulutnya tidak bisa melenceng.
import {read} from './lips.js';

const LEAD = .05;  // mulut membuka sedikit sebelum bunyinya terdengar
export const RISE = 1.5, SINK = .8, SIZE = 72; // detik keluar dan terserap; besar kepala dalam piksel
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const REST = {yaw: .5, pitch: .1, roll: 0, x: 0, y: 0, near: 0};
// Anggukan: turun cepat menjelang tekanan kata, naik lebih lambat.
const dip = d => d < 0 ? Math.exp(-((d / .1) ** 2)) : Math.exp(-((d / .2) ** 2));

export class Talk {
    constructor(rand = Math.random) {
        Object.assign(this, {rand, on: false, t: 0, out: 0, track: null, clock: null, begin: null, end: null, phase: 'diam', side: 1, jaw: 0, wide: 0, round: 0, squint: .2, idle: 0, plan: [], pose: {...REST}, speed: {yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, near: 0}, at: null, root: [0, 0], push: [0, 0]});
    }

    // track dari lips.js. begin: dipanggil saat kepalanya siap, untuk mulai membunyikan. clock: detik yang sedang terdengar, null sesudah habis. end: sesudah kepalanya terserap.
    start(track, {begin = null, clock, end = null}) {
        const {rand} = this; let turn = rand() < .5 ? -1 : 1;
        this.plan = track.phrases.map(p => { turn = -turn; return {...p, yaw: .48 + turn * (.14 + .2 * rand()), roll: turn * (.05 + .1 * rand()), near: .3 + .7 * rand()}; }); // tiap penggal punya hadapan sendiri
        Object.assign(this, {on: true, track, begin, clock, end, phase: 'keluar', idle: 0});
    }
    stop() { if (this.on && this.phase !== 'masuk') { this.phase = 'masuk'; this.track = null; } }

    step(dt, mass, bounds) {
        if (!this.on) return;
        this.t += dt;
        const {pose, speed, t} = this, root = mass.at(1.2, 0), mid = bounds.x + bounds.width / 2;
        if (!this.at) this.side = root[0] > mid ? -1 : 1; // menghadap ke tengah layar
        if (this.phase === 'keluar') { this.out = Math.min(1, this.out + dt / RISE); if (this.out >= 1) { this.phase = 'bicara'; this.begin?.(); } }
        else if (this.phase === 'masuk') { this.out -= dt / SINK; if (this.out <= 0) { const {end} = this; Object.assign(this, {on: false, out: 0, at: null, phase: 'diam', jaw: 0, end: null, clock: null}); end?.(); return; } }
        const now = this.phase === 'bicara' ? this.clock?.() ?? null : null;
        if (this.phase === 'bicara') { this.idle = now === null ? this.idle + dt : 0; if (this.idle > .7) this.stop(); }

        // Mulut: langsung dari jejaknya. Saat baru keluar ia menganga, seperti menarik napas pertama.
        const {track} = this, s = (now ?? -9) + LEAD, on = track && now !== null, k = 1 - Math.exp(-dt * 32), yawn = this.phase === 'keluar' ? .75 * Math.sin(Math.PI * clamp((this.out - .4) / .6, 0, 1)) : 0;
        this.jaw += ((on ? read(track.open, s) : yawn) - this.jaw) * k;
        this.wide += ((on ? read(track.wide, s) : 0) - this.wide) * k; this.round += ((on ? read(track.round, s) : 0) - this.round) * k;

        // Kepala: hadapan tiap penggal kalimat, anggukan di tiap tekanan, dan ayunan pelan yang tidak pernah berhenti.
        const go = {...REST}; let nod = 0, tilt = 0, glare = .16;
        if (on) {
            const i = this.plan.findLastIndex(p => p.from - .28 <= now), p = this.plan[i];
            if (p) {
                const u = clamp((now - p.from) / Math.max(.4, p.to - p.from), 0, 1), said = now < p.to + .1;
                go.yaw = p.yaw; go.roll = p.roll; go.near = said ? p.near : 0;
                go.pitch = now < p.from ? -.14 : said ? .02 + .24 * u : .02; // mendongak menarik napas, lalu menunduk pelan sampai penggalnya habis
            }
            track.beats.forEach((b, i) => { const d = now + LEAD - b.at; if (Math.abs(d) < .7) { const q = dip(d) * b.force; nod += q; tilt += q * (i % 2 ? 1 : -1); } });
            glare = .12 + .4 * Math.min(1, nod);
        }
        go.yaw += .07 * Math.sin(t * .83) + .03 * Math.sin(t * 2.1); go.roll += .035 * Math.sin(t * .67 + 1); go.pitch += .03 * Math.sin(t * 1.07);
        go.x += 10 * Math.sin(t * .71); go.y += 7 * Math.sin(t * 1.21) + 4 * this.jaw;
        for (const q in go) { speed[q] = (speed[q] + (go[q] - pose[q]) * 42 * dt) / (1 + 10.5 * dt); pose[q] += speed[q] * dt; }
        this.squint += (glare - this.squint) * (1 - Math.exp(-dt * 12));
        this.nod = nod; this.tilt = tilt;

        // Letaknya di atas badan, tertinggal sedikit saat badannya bergerak, dan tidak pernah keluar layar.
        const up = Math.min(1, this.out * 1.7), rise = 1 - (1 - up) ** 3, S = SIZE, side = this.side;
        const want = [root[0] + side * 42 * rise + pose.x + side * (17 * nod + 20 * pose.near), root[1] - 192 * rise + pose.y + 14 * nod + 10 * pose.near];
        want[0] = clamp(want[0], bounds.x + S * 1.35, bounds.x + bounds.width - S * 1.35); want[1] = clamp(want[1], bounds.y + S * 1.3, bounds.y + bounds.height - S * 1.25);
        this.at ??= [...root];
        const f = this.phase === 'masuk' ? 1 : 1 - Math.exp(-dt * 13);
        if (this.phase === 'masuk') { const u = clamp(this.out, 0, 1); this.at = [root[0] + (this.at[0] - root[0]) * Math.min(1, u + .12), root[1] + (this.at[1] - root[1]) * Math.min(1, u + .12)]; }
        else for (const i of [0, 1]) this.at[i] += (want[i] - this.at[i]) * f;
        this.root = root;
    }

    // Sikap akhirnya, sudah termasuk anggukan.
    get view() {
        const {pose: p, nod = 0, tilt = 0, side} = this;
        return {yaw: side * p.yaw, pitch: p.pitch + .27 * nod - .05 * this.jaw, roll: side * (p.roll + .07 * tilt), size: SIZE * (1 + .07 * p.near + .05 * nod)};
    }
}
