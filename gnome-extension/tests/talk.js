// gjs -m talk.js: mulut dan kepala Veno harus mengikuti suaranya, bukan sekadar bergerak.
import {draw} from '../preview/mass-draw.js';
import {Head} from '../preview/head.js';
import {listen, read} from '../preview/lips.js';
import {Mass} from '../preview/mass.js';
import {Reach} from '../preview/reach.js';
import {Symbiote} from '../preview/symbiote.js';
import {QUICK, RISE, Talk} from '../preview/talk.js';
import {tint} from '../preview/tint.js';

let seed = 5;
const rand = () => (seed = seed * 48271 % 2147483647) / 2147483647;
const must = (ok, what) => { if (!ok) throw new Error(what); };

// Suara buatan: tiap bunyi [mulai, selesai, jenis]. a: rahang terbuka, i: rahang sempit, s: desis.
const R = 44100, tone = {a: [[140, .3], [700, 1], [1100, .6]], i: [[140, .3], [300, 1], [2300, .5]]};
const make = (secs, sounds) => {
    const pcm = new Int16Array(R * secs);
    for (const [from, to, kind] of sounds) for (let i = Math.floor(from * R); i < to * R; i++) {
        const t = i / R, fade = Math.min(1, (t - from) / .02, (to - t) / .02);
        pcm[i] = 9000 * fade * (kind === 's' ? (rand() - .5) * 1.4 * Math.sin(2 * Math.PI * 6000 * t) : tone[kind].reduce((s, [f, a]) => s + a * Math.sin(2 * Math.PI * f * t), 0) / 1.9);
    }
    return pcm;
};
const syllables = [.5, .9, 1.35, 2.6, 3.1], k = listen(make(4.2, [...syllables.map(t => [t, t + .16, 'a']), [1.8, 2, 'i'], [3.6, 3.8, 's']]), R);
for (const t of syllables) { // puncak bukaan jatuh di tengah suku katanya
    let best = 0, at = 0; for (let q = t - .15; q < t + .31; q += .01) if (read(k.open, q) > best) { best = read(k.open, q); at = q; }
    must(best > .7, `suku kata di ${t} hanya membuka ${best.toFixed(2)}`);
    must(Math.abs(at - t - .08) < .05, `mulut meleset ${((at - t - .08) * 1000).toFixed(0)} ms di ${t}`);
}
for (const t of [.2, .78, 1.2, 2.35, 4.1]) must(read(k.open, t) < .12, `mulut masih terbuka saat diam di ${t}`);
must(read(k.open, 1.9) < .6 * read(k.open, .58), 'i membuka selebar a');
must(read(k.open, 3.7) < .3, 'desis membuka mulut');
must(read(k.wide, 1.9) > read(k.wide, .58) + .2, 'bibir tidak melebar saat i');
must(k.beats.length >= 4 && k.phrases.length >= 2, 'tekanan atau penggal kalimat tidak terbaca');
must(listen(new Int16Array(R), R).open.every(v => v < .05), 'mulut bergerak tanpa suara');

// Satu ucapan penuh: kepalanya keluar, rahangnya mengikuti jejak, mengangguk di tiap tekanan, lalu terserap habis.
const bounds = {x: 0, y: 0, width: 900, height: 600}, world = {pointer: [-999, -999], rects: [], bounds};
const v = new Symbiote(450, 420, rand), m = new Mass(v, rand), r = new Reach(rand), talk = new Talk(rand), head = new Head(talk, rand);
let clock = null, ended = false, gap = 0, frames = 0, down = [], up = [], spots = 0, crept = false, low = 0, smiles = 0, teeth = [0, Infinity], lag = 0, bend = [], seam = 0, leap = 0, rest = null, lifted = 0;
const spots4 = () => [0, 1, 2, 3, 4, 5].flatMap(s => [-.8, 0, .8].map(w => m.at(s, w)));
const ivory = o => { let c = 0; for (let j = 0; j < o.width * o.height; j++) if (o.keep[j] === 255 && o.px[j * 4] > 120 && o.px[j * 4] > o.px[j * 4 + 2] * 1.15 && o.px[j * 4 + 1] > o.px[j * 4] * .72) c++; return c; };
talk.start(k, {begin: () => { clock = 0; }, clock: () => clock > k.seconds ? null : clock, end: () => { ended = true; }});
for (let i = 0; i < 520 && !ended; i++) {
    v.pause = v.next = v.walk = v.left = 9; v.step(.04, world); m.step(.04); talk.step(.04, m, bounds);
    const here = spots4(); if (rest) here.forEach((q, j) => { leap = Math.max(leap, Math.hypot(q[0] - rest[j][0], q[1] - rest[j][1])); }); rest = here;
    if (!talk.on) break;
    if (talk.phase === 'bicara' && clock > .3) { // ujung badannya sendiri yang menjadi pangkal lehernya: letaknya di garis leher, bukan di sebelahnya
        const [x, y] = m.at(talk.tail ? 5 : 0, 0), away = Math.min(...m.rise.path.map(q => Math.hypot(q[0] - x, q[1] - y))); seam = Math.max(seam, away); lifted = Math.max(lifted, talk.root[1] - y);
    }
    if (clock !== null) {
        if (clock > .3 && clock < 3.9) { gap += Math.abs(talk.jaw - read(k.open, clock + .03)); frames++; const d = Math.min(...k.beats.map(b => Math.abs(b.at - clock))); (d < .05 ? down : d > .22 ? up : []).push(talk.view.pitch); }
        clock += .04;
    }
    must(talk.at.every(Number.isFinite) && talk.at[0] > 0 && talk.at[0] < 900 && talk.at[1] > 0 && talk.at[1] < 600, 'kepalanya keluar layar');
    if (talk.phase === 'keluar' && talk.out < .3) { crept ||= Math.abs(talk.at[0] - talk.root[0]) > 45; low = Math.max(low, talk.root[1] - talk.at[1]); }
    if (talk.phase === 'bicara' && clock > .3) { const n = talk.neck, a = n[4], b = n[8]; bend.push(Math.hypot(a[0] - talk.at[0], a[1] - talk.at[1]) / Math.hypot(b[0] - talk.root[0], b[1] - talk.root[1])); lag = Math.max(lag, Math.hypot(n[6][2], n[6][3])); }
    if (i === 84) teeth[0] = ivory(draw(m, r, bounds, head));
    if ((talk.phase === 'dengar' && talk.idle > .1 || talk.phase === 'masuk' && talk.out > .93) && i % 5 === 0) { smiles++; teeth[1] = Math.min(teeth[1], ivory(draw(m, r, bounds, head))); }
    if (i === 60) { // giginya tetap gading walau badannya diwarnai
        const o = draw(m, r, bounds, head), n = o.keep.subarray(0, o.width * o.height).findLastIndex((q, j) => q === 255 && o.px[j * 4] > 150);
        must(n >= 0, 'gigi dan matanya tidak tergambar'); const old = o.px[n * 4]; tint(o.px, 'hijau', o.keep); must(Math.abs(o.px[n * 4] - old) < 3, 'giginya ikut diwarnai'); spots++;
        const black = name => { head.color = name; const q = draw(m, r, bounds, head); let c = 0; for (let j = 0; j < q.width * q.height; j++) if (q.keep[j] === 255 && q.px[j * 4] < 45 && q.px[j * 4 + 2] >= q.px[j * 4]) c++; head.color = 'biru'; return c; };
        must(black('putih') > black('biru') + 300, 'mata dan mulutnya tidak dibingkai pada badan yang terang');
    }
}
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
must(ended && !talk.on && spots, 'kepalanya tidak terserap kembali');
must(gap / frames < .12, `rahang menyimpang ${(gap / frames).toFixed(2)} dari suaranya`);
must(mean(down) > mean(up) + .05, 'kepala tidak mengangguk di tekanan kata');
must(seam < 20 && lifted > 25, `lehernya tidak tumbuh dari badannya (meleset ${seam.toFixed(0)} px, terangkat ${lifted.toFixed(0)} px)`);
must(leap < 30 && m.rise === null, `badannya melompat ${leap.toFixed(0)} px saat kepalanya keluar atau masuk`);
must(draw(m, r, bounds, head).keep === null, 'kepalanya masih digambar sesudah selesai');
must(crept && low < 40, `kemunculannya tidak merayap dulu (${low.toFixed(0)} px)`);
must(smiles > 10 && teeth[1] > teeth[0] * .45, `giginya tidak tetap terlihat sesudah bicara (${teeth})`);
must(Math.max(...bend) / Math.min(...bend) > 1.15 && lag > 8, `lengkung lehernya tetap (${(Math.max(...bend) / Math.min(...bend)).toFixed(2)}, ${lag.toFixed(0)} px/dtk)`);

// Jawaban berikutnya: kemunculannya singkat, dan selagi kepalanya masih mendengarkan ia langsung menyambung.
let begun = 0; talk.start(k, {begin: () => { begun++; }, clock: () => null}); must(talk.rise === QUICK && QUICK < RISE, 'kemunculan berikutnya tetap lama');
for (let i = 0; i < 80 && talk.phase !== 'dengar'; i++) talk.step(.04, m, bounds);
must(begun === 1 && talk.phase === 'dengar', 'tidak mendengarkan sesudah bicara'); talk.start(k, {begin: () => { begun++; }, clock: () => 0}); must(begun === 2 && talk.phase === 'bicara', 'tidak menyambung selagi masih di luar');
talk.stop(); for (let i = 0; i < 40; i++) talk.step(.04, m, bounds); must(!talk.on, 'tidak berhenti saat disuruh');
print(`Bicara lulus: selisih rahang ${(gap / frames).toFixed(3)}, anggukan ${(mean(down) - mean(up)).toFixed(2)} rad, sambungan leher ${seam.toFixed(0)} px, gerak badan terbesar ${leap.toFixed(0)} px`);
