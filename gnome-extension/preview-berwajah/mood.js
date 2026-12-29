// Emosi Veno: ekspresi adalah sekumpulan angka yang selalu berbaur halus dari satu ke yang lain.
// open: bukaan mata, lop: beda besar kedua mata, slant: miring galak (+) atau sayu (-), lid: kelopak bawah naik,
// gape: bukaan mulut, wide: lebar mulut, curve: senyum (+) atau cemberut (-), skew: mulut mencong,
// tongue: panjang lidah, loll: lidah terkulai, roll: kepala miring, shake: getaran, drool: liur.
const BASE = {open: .9, lop: 0, slant: .12, lid: 0, size: 1, gape: .3, wide: 21, curve: 5, skew: 0, tongue: 0, loll: 0, roll: 0, shake: 0, drool: 0};
const face = o => ({...BASE, ...o});
export const FACES = {
    netral: face({}),
    marah: face({open: .8, slant: .5, size: 1.12, gape: 1.1, wide: 23, curve: 1, tongue: 1, shake: 1, drool: .6}),
    garang: face({open: .7, slant: .4, gape: .7, wide: 23, curve: 5, tongue: .7, shake: .3}),
    lapar: face({open: 1.05, slant: .25, gape: .85, wide: 23, curve: 7, tongue: 1, drool: 1}),
    bingung: face({open: 1, lop: .5, slant: -.08, gape: .16, wide: 12, curve: -3, skew: 5, roll: .34}),
    gatal: face({open: .42, lid: .15, slant: .3, gape: .4, wide: 18, curve: -2, skew: 4, roll: .2, shake: .8}),
    capek: face({open: .45, slant: -.32, gape: .6, wide: 17, curve: -3, tongue: .75, loll: 1, drool: .5, roll: -.1}),
    ngantuk: face({open: .28, slant: -.22, gape: .14, wide: 14, curve: 1, roll: .16, drool: .3}),
    menguap: face({open: .05, slant: -.2, gape: 1.35, wide: 15, curve: -4, tongue: .25, loll: 1}),
    tidur: face({open: .03, slant: -.15, gape: .12, wide: 13, curve: 3, roll: .22, drool: .7}),
    kaget: face({open: 1.35, slant: -.12, size: 1.15, gape: .9, wide: 12, curve: -4}),
    senang: face({open: .85, lid: .75, slant: 0, gape: .65, wide: 25, curve: 11, tongue: .45, loll: 1}),
    usil: face({open: .6, lop: -.25, slant: .35, lid: .3, gape: .38, wide: 25, curve: 10, skew: 4, roll: -.14}),
    penasaran: face({open: 1.15, lop: .15, slant: -.05, gape: .15, wide: 14, curve: 3, roll: -.24}),
};
const IDLE = ['gatal', 'bingung', 'penasaran', 'usil', 'senang', 'gatal', 'menguap'];

export class Mood {
    constructor(rand = Math.random) {
        Object.assign(this, {rand, name: 'netral', now: {...BASE}, forced: null, left: 0, tired: 0, worn: false, idle: 0, next: 3, held: 0, ate: false});
    }

    // Dipanggil saat ada kejadian, mis. feel('bingung', 2.5) ketika perintah tidak dipahami.
    feel(name, secs) { this.forced = name; this.left = secs; }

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

        let name;
        if (v.sleeping) name = 'tidur';
        else if (v.grab) name = this.held < .45 ? 'kaget' : 'marah';
        else if (v.flinch > 0) name = 'kaget';
        else if (v.rage > 0) name = 'marah';
        else if (this.left > 0) name = this.forced;
        else if (v.food) name = 'lapar';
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
        for (const k in BASE) this.now[k] += (FACES[name][k] - this.now[k]) * f;
    }
}
