// Suasana hati Veno. Tanpa wajah, semuanya terbaca dari cara massanya bergerak.
// spread: jauhnya serat menjulur, high: tinggi punuk, churn: gulungan saat diam,
// restless: seringnya rumpun serat berpindah, shake: getaran, sway: goyangan ke samping, bounce: lonjakan di tempat,
// beat: dengkur atau debar yang terlihat di kulitnya, long: panjang badan, big: besarnya.
const BASE = {spread: 1, high: 1, churn: .6, restless: .1, shake: 0, sway: 0, bounce: 0, beat: 0, long: 1, big: 1};
const body = o => ({...BASE, ...o});
export const BODY = {
    netral: body({}),
    marah: body({spread: 1.5, high: 1.2, churn: 8, restless: 5, shake: .6}),
    garang: body({spread: 1.2, high: 1.15, churn: 4, restless: 1}),
    lapar: body({spread: 1.3, churn: 3, restless: .8}),
    bingung: body({spread: .85, churn: -5, restless: 1.5}),
    gatal: body({spread: .9, churn: 2, restless: 2.5, shake: 1}),
    capek: body({spread: 1.2, high: .6, churn: .1, restless: 0}),
    ngantuk: body({spread: 1.05, high: .72, churn: .1, restless: 0}),
    bosan: body({spread: .95, high: .62, churn: .12, restless: .12}),
    menguap: body({spread: 1.4, high: .8, churn: .4, restless: 0}),
    tidur: body({spread: .85, high: .78, churn: 0, restless: 0}),
    kaget: body({spread: .55, high: 1.35, churn: 0, restless: 3}),
    senang: body({spread: 1.1, high: 1.15, churn: 7, restless: 1}),
    usil: body({spread: 1.15, churn: 5, restless: 1.2}),
    penasaran: body({spread: 1.25, high: 1.1, churn: 1.5, restless: .8}),
    gembira: body({big: 1.05, spread: 1.2, high: 1.15, churn: 6, restless: 1.4, sway: .7, bounce: 1}),
    manja: body({big: 1.07, spread: .8, high: 1.2, churn: .3, restless: 0, beat: 1, sway: .15, long: .92}),
    geli: body({spread: 1.05, high: 1.05, churn: 3, restless: 3, shake: .45, sway: 1, long: .85}),
    malu: body({big: .82, spread: .5, high: .8, churn: -.6, restless: 0, long: .78}),
    merajuk: body({big: .9, spread: .62, high: .7, churn: .05, restless: 0, long: .85}),
    bangga: body({big: 1.17, spread: 1.15, high: 1.4, churn: 1, beat: .35, long: .93}),
    waspada: body({big: .95, spread: .7, high: 1.3, churn: 0, restless: 0, long: 1.12}),
    meregang: body({spread: 1.35, high: .72, churn: .1, restless: 0, long: 1.36}),
    sedih: body({big: .92, spread: .8, high: .55, churn: .05, restless: 0, sway: .12, long: 1.1}),
};
const IDLE = ['gatal', 'bingung', 'penasaran', 'usil', 'senang', 'waspada', 'menguap', 'meregang', 'gembira'];

export class Mood {
    constructor(rand = Math.random) {
        Object.assign(this, {rand, name: 'netral', now: {...BASE}, forced: null, left: 0, tired: 0, worn: false, idle: 0, next: 3, held: 0, ate: false, slept: false, purr: 0});
    }

    // Dipanggil saat ada kejadian, mis. feel('bingung', 2.5) ketika perintah tidak dipahami.
    feel(name, secs) { if (!BODY[name]) return; this.forced = name; this.left = secs; }

    step(dt, v, moved) {
        const speed = Math.hypot(v.spine[2].vx, v.spine[2].vy), working = v.work > v.t;
        this.left -= dt; this.next -= dt;
        this.idle = moved || working || v.grab || v.food ? 0 : this.idle + dt;
        this.tired = Math.max(0, Math.min(1.5, this.tired + dt * ((speed > 130 ? .13 : 0) + (working ? .08 : 0) + (v.rage > 0 ? .2 : 0) + (v.grab ? .08 : 0) - .045)));
        if (this.tired > 1) this.worn = true; else if (this.tired < .55) this.worn = false;

        // Peralihan: kenyang jadi senang, dilepas jadi pusing.
        if (this.ate && !v.food) this.feel('senang', 2.4);
        this.ate = !!v.food;
        if (this.held > .4 && !v.grab) this.feel('bingung', 2);
        this.held = v.grab ? this.held + dt : 0;

        if (this.slept && !v.sleeping) this.feel('meregang', 1.9); // bangun tidur
        this.slept = v.sleeping;
        this.purr = Math.max(0, this.purr - dt);

        let name;
        if (v.sleeping) name = 'tidur';
        else if (v.grab) name = this.held < .45 ? 'kaget' : 'marah';
        else if (v.flinch > 0) name = 'kaget';
        else if (v.rage > 0) name = 'marah';
        else if (this.left > 0) name = this.forced;
        else if (v.food || v.mode === 'eat') name = 'lapar';
        else if (v.fear > 0) name = 'kaget';
        else if (working || v.mode === 'weave') name = 'garang';
        else if (this.worn) name = 'capek';
        else if (this.idle > 35) name = this.idle % 11 < 2.2 ? 'menguap' : 'ngantuk';
        else {
            name = 'netral';
            if (this.next <= 0) {
                name = IDLE[Math.floor(this.rand() * IDLE.length)];
                this.feel(name, 2 + 1.6 * this.rand());
                this.next = this.left + 2.5 + 4 * this.rand();
            }
        }
        this.name = name;
        const f = 1 - Math.exp(-dt * (name === 'kaget' || name === 'marah' ? 22 : 8));
        for (const k in BASE) this.now[k] += ((k === 'beat' && this.purr > 0 ? 1 : BODY[name][k]) - this.now[k]) * f;
    }
}
