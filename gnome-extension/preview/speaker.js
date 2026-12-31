// Kapan dan di mana Veno berbicara: tandanya dihabiskan dulu, lalu ia berlari ke tempat yang cukup untuk kepalanya dan bicara di sana.
// Dipakai pratinjau dan desktop, jadi yang dinilai di pratinjau sama dengan yang terpasang.
const ROOM = 325, SIDE = 210, LOW = 90; // ruang di atas, di samping, dan di bawah badannya, dalam piksel
const NEAR = 62, LATE = 5;              // dianggap sampai; dan paling lama berlari, dalam detik
const clamp = (x, a, b) => Math.max(a, Math.min(Math.max(a, b), x));

export class Speaker {
    constructor(veno, talk) {
        Object.assign(this, {veno, talk, spot: null, next: null, bait: null, since: 0});
        const goal = veno._goal.bind(veno); veno._goal = world => this.spot && !veno.food ? this.spot : goal(world);
    }
    get busy() { return !!this.next || !!this.spot || this.talk.on; }

    // track dari lips.js; begin, clock, dan end seperti di talk.js. Kalimat berikutnya langsung menyambung bila kepalanya masih di luar.
    say(track, hooks) { this.next = {track, hooks}; }
    // Berhenti bersuara; kepalanya tinggal sebentar dan mendengarkan.
    hush(stay) { this.next = null; if (this.talk.phase === 'keluar') this.talk.stop(); else this.talk.hush(stay); }
    stop() { this.next = null; this.talk.stop(); }

    // Sebelum badannya melangkah. wait: masih ada tanda yang sedang diperagakan.
    before(b, wait = false) {
        const v = this.veno, {talk} = this;
        if (!this.next && !talk.on) { if (this.spot) this._free(); return; }
        const c = v.spine[2];
        if (!this.spot) {
            if (wait || !this.next) return;
            const loose = v.mode === 'roam' || v.mode === 'nest' || v.mode === 'home'; // sarang yang sedang dianyam atau ditelan dibiarkan selesai
            v.sleeping = false; v._leave(9); this.since = v.t;
            this.spot = loose ? [clamp(c.x, b.x + SIDE, b.x + b.width - SIDE), clamp(c.y, b.y + Math.min(ROOM, b.height * .74), b.y + b.height - LOW)] : [c.x, c.y];
            if (loose) { v.mode = 'roam'; v.rect = null; }
            if (Math.hypot(c.x - this.spot[0], c.y - this.spot[1]) > NEAR) { v.feed(...this.spot); this.bait = v.food; }
        }
        const here = Math.hypot(c.x - this.spot[0], c.y - this.spot[1]) < NEAR;
        if (here && this.bait) this._drop();
        v.pause = here ? 9 : 0; v.walk = v.next = 9; if (v.mode === 'roam') v.left = Math.max(v.left, 9);
        if (this.next && (here || talk.on || v.t - this.since > LATE)) { const {track, hooks} = this.next; this.next = null; this._drop(); talk.start(track, hooks); }
    }
    // Sesudah badannya melangkah.
    after(dt, mass, b) { this.talk.step(dt, mass, b); }
    _drop() { if (this.bait && this.veno.food === this.bait) this.veno.food = null; this.bait = null; }
    _free() { this._drop(); this.spot = null; Object.assign(this.veno, {pause: 0, next: .5}); if (this.veno.mode === 'roam') this.veno.left = 8; }
}
