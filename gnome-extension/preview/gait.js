// Cara Veno bepergian: menengok ke tujuan, menghimpun badan, melesat, meluncur, berhenti mengendus, lalu mendarat.
// Hanya mengatur niat: laju, lengkung arah, dan panjang badan. Gaya dan cengkeramannya tetap dihitung di symbiote.js.
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const FAR = 300;           // lebih jauh dari ini ia boleh menarik diri dengan belalai
const ANCHOR = [190, 270]; // jarak lemparan belalainya
// Suasana hati terbaca dari langkahnya.
const PACE = {lesu: .62, capek: .7, ngantuk: .6, bosan: .75, sedih: .55, merajuk: .8, waspada: .8, senang: 1.15, gembira: 1.3, bangga: .9, penasaran: 1.1, garang: 1.15};

export class Gait {
    constructor(rand = Math.random) {
        Object.assign(this, {rand, phase: 'diam', left: 0, rest: 0, long: 1, pull: 0, arc: 0, ahead: null, chain: false, swift: true, mull: .5, sniff: 3, beat: rand() * TAU, boost: 0, plan: false, side: 1, line: null, look: null, throws: 0, stops: 0, glide: 0});
    }

    // swift: boleh melesat dengan belalai.
    // Seratnya meraba ke depan sebelum badannya ikut: 1 saat bersiap, sedikit selama merayap pelan.
    feel(v) { return this.phase === 'siap' || this.phase === 'intai' ? 1 : this.phase === 'jalan' && v.pace > 12 ? clamp(1 - (v.pace - 40) / 90, 0, 1) * .45 : 0; }
    get slinging() { return this.phase === 'lontar' || this.phase === 'tarik'; }

    // Dikagetkan, diseret, atau tertidur: niatnya buyar, belalainya dilepas.
    drop() { this.line = this.ahead = null; this.look = null; this.phase = 'diam'; this.boost = this.glide = 0; }

    // Panjang badan adalah pegas: menghimpun lalu melar melewati ukurannya, dan reda sendiri.
    _spring(dt, want) {
        this.glide = Math.max(0, this.glide - dt);
        this.pull += ((want - this.long) * 90 - this.pull * 9) * dt;
        this.long = clamp(this.long + this.pull * dt, .68, 1.38);
    }

    // Tidak ada tujuan. Laju yang tersisa dipakai untuk mengenali saat ia baru saja berhenti.
    idle(dt, v) {
        this.line = this.ahead = null;
        if (this.phase !== 'diam') { // mendarat: badannya memampat, lalu mengendur
            this.phase = 'diam'; this.rest = 0; this.look = null; this.pull -= clamp(v.pace / 60, 0, 1) * 1.6;
        }
        this.rest += dt;
        this._spring(dt, v.mood.now.long);
    }

    // Hasil: [x, y, laju] sasaran yang sebenarnya dituju saat ini.
    step(dt, v, goal, top) {
        const {rand} = this, now = v.mood.now, lead = v.trail?.[0] ?? v.spine[0], d = Math.hypot(goal[0] - lead.x, goal[1] - lead.y);
        const hurry = v.fear > 0, keen = !!v.food || !!v.post || v.bond.play > 0;
        const calm = v.quiet && !(v.curious && v.dodge) || hurry || v.mode === 'weave' || v.mode === 'eat' || !!v.touch.slot || v.mood.name === 'meregang' || !!v.act?.attached;
        this.left -= dt; this.boost = Math.max(0, this.boost - dt);
        if (this.phase === 'diam') {
            if (hurry || d < 60 || this.rest < .35) this._go(0);
            else { this.phase = 'siap'; this.left = (keen ? .16 : .5) + Math.min(.35, d / 1400); this.arc = (rand() < .5 ? -1 : 1) * (.15 + .35 * rand()); }
        }
        if (hurry && this.phase !== 'jalan') this._go(0);
        if (this.phase === 'siap') { // menengok dan menghimpun badan, seperti kucing sebelum melompat
            this.look = goal; this._spring(dt, keen ? .8 : .88);
            if (this.left > 0) return [goal[0], goal[1], 0];
            this.plan = this.swift && !calm && d > FAR && rand() < (keen || v.dodge ? .9 : .75);
            this._go(.45);
        }
        if (this.phase === 'lontar') { // badannya merendah sampai ujung belalainya menempel
            this._spring(dt, .72);
            if (this.line.hit) { this.phase = 'tarik'; this.left = 1.3; this.pull += 3.4; }
            else if (this.left <= 0) this._go(.3); // meleset: berjalan biasa
            else return [...this.line.at, 0];
        }
        if (this.phase === 'tarik') {
            const [x, y] = this.line.at, gone = Math.hypot(x - lead.x, y - lead.y);
            this._spring(dt, 1.3);
            // Tangan berikutnya sudah menjulur sebelum yang ini dilepas, jadi ia menyambung dari tumpuan ke tumpuan tanpa berhenti.
            const rest = Math.hypot(goal[0] - x, goal[1] - y);
            if (this.chain && !this.ahead && !calm && gone < 235 && rest > 190) this.ahead = this._cast(v, goal, rest, {x, y}, 1.7);
            if (this.ahead?.hit && gone < 120) { this.line = this.ahead; this.ahead = null; this.left = 1.3; this.pull += 1.8; this.chain = this.throws % 4 > 0 || rand() < .5; const [nx, ny] = this.line.at; return [nx, ny, 400]; }
            if (gone > 62 && this.left > 0) return [x, y, clamp(150 + gone * 1.9 + (this.ahead ? 90 : 0), 0, 400)]; // makin dekat makin pelan: talinya mengendur
            if (this.ahead) { this.line = this.ahead; this.ahead = null; this.phase = this.line.hit ? 'tarik' : 'lontar'; this.left = 1.2; return [...this.line.at, 170]; } // belum menempel: badannya meluncur menyusulnya
            this._go(0); this.pull -= 1.6; this.glide = .5; // ototnya masih menahan sampai akarnya mencengkeram, jadi ia tidak terpeleset jatuh
        }
        if (this.phase === 'intai') { // berhenti di tengah jalan: mengendus dan melihat sekeliling
            this._spring(dt, .92 * now.long);
            if (this.left <= 0) { this.phase = 'siap'; this.left = .2; }
            return [goal[0], goal[1], 0];
        }
        // Belalai panjang hanya dilempar bila tujuannya sudah di depan kepala; tarikannya selalu searah badan.
        const off = Math.atan2(goal[1] - lead.y, goal[0] - lead.x) - v.heading;
        if (!this.plan && this.swift && !calm && d > FAR && (this.mull -= dt) <= 0) { this.mull = 1.4; this.plan = rand() < (keen || v.dodge ? .9 : .4); } // sudah telanjur merayap, tetapi masih jauh: boleh berubah pikiran
        if (this.plan && (calm || d < FAR)) this.plan = false;
        if (this.plan && Math.cos(off) > .92) { this._throw(v, goal, d); return [...this.line.at, 0]; }
        this.look = null;
        // Mendorong lalu meluncur, tidak pernah dengan irama yang persis sama.
        const wave = Math.sin(v.t * 2.3 + this.beat) * .6 + Math.sin(v.t * 3.7 + this.beat * 2.1) * .4, kick = this.boost > 0 ? 1 : 0;
        this._spring(dt, clamp((1 + .015 * wave + .08 * kick + .3 * clamp((v.pace - 60) / 140, 0, 1)) * now.long * (v.touch.slot ? 1 + .34 * v.touch.slot.k * clamp(1.15 - v.touch.slot.half / 34, 0, 1) : 1), .8, 1.36)); // terjepit di celah ia memanjang; makin cepat makin mencair: badannya memanjang dan menipis
        if (!calm && !keen && d > 260 && (this.sniff -= dt) <= 0) {
            this.sniff = 4 + 5 * rand(); this.phase = 'intai'; this.left = .6 + .8 * rand(); this.stops++;
            const [px, py] = v.lastPointer, a = v.heading + (rand() < .5 ? -1 : 1) * (.9 + rand());
            this.look = Math.hypot(px - lead.x, py - lead.y) < 480 ? [px, py] : [lead.x + Math.cos(a) * 160, lead.y + Math.sin(a) * 160];
            return [goal[0], goal[1], 0];
        }
        // Jalannya melengkung: menyamping saat masih jauh, lurus menjelang sampai.
        const bow = hurry || v.touch.slot ? 0 : this.arc * clamp((d - 90) / 260, 0, 1), c = Math.cos(bow), s = Math.sin(bow), dx = goal[0] - lead.x, dy = goal[1] - lead.y;
        const push = hurry ? 1 : (1 + .1 * wave + .25 * kick) * (PACE[v.mood.name] ?? 1) * v.mood.pace;
        return [lead.x + dx * c - dy * s, lead.y + dx * s + dy * c, top * push];
    }

    _go(boost) { this.phase = 'jalan'; this.line = this.ahead = null; this.look = null; this.boost = boost; if (boost) this.pull += 1.5; }

    // Melontarkan belalai ke depan, menempel, lalu menarik seluruh badannya ke sana.
    _throw(v, goal, d) {
        this.plan = false; this.chain = this.rand() < .85;
        this.line = this._cast(v, goal, d, v.trail?.[0] ?? v.spine[0], 1);
        this.phase = 'lontar'; this.left = 1.2; this.look = this.line.at;
    }
    // Satu belalai ke tumpuan berikutnya. Sisi dan pangkalnya bergantian, seperti tangan kiri dan kanan.
    _cast(v, goal, d, lead, fast) {
        const {rand} = this, b = v.world.bounds, l = Math.min(d - 70, ANCHOR[0] + (ANCHOR[1] - ANCHOR[0]) * rand());
        this.side = -this.side;
        const a = Math.atan2(goal[1] - lead.y, goal[0] - lead.x) + this.side * (.03 + .09 * rand());
        const at = [clamp(lead.x + Math.cos(a) * l, b.x + 24, b.x + b.width - 24), clamp(lead.y + Math.sin(a) * l, b.y + 24, b.y + b.height - 24)];
        const line = {at, hit: false}, kick = v.spine[0];
        this.throws++;
        v.cast.push({at: () => at, hold: 1.6, fat: .95, tag: 'lontar', splay: 18, bend: this.side * .35, root: this.side > 0 ? 0 : 1, on: () => { line.hit = true; v.tugs.push([at[0] - kick.x, at[1] - kick.y, 1]); }, until: () => this.line !== line && this.ahead !== line, more: {fast}});
        return line;
    }
}
