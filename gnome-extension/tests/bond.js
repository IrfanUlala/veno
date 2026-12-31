// gjs -m gnome-extension/tests/bond.js : cara Veno bepergian, suasana hatinya, dan hubungannya dengan orang di depannya.
import {Symbiote} from '../preview/symbiote.js';
import {Mass} from '../preview/mass.js';
import {Reach} from '../preview/reach.js';
import {draw} from '../preview/mass-draw.js';
import {BODY} from '../preview/mood.js';
import {Watcher} from '../preview/watcher.js';
import {PROPS} from '../preview/props.js';
import {lines, LANGS} from '../preview/lines.js';
const DT = .04, bounds = {x: 0, y: 32, width: 1366, height: 736};
let seed = 11, count = 0;
const rand = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const ok = (c, m) => { if (!c) throw new Error(m); count++; };

const make = (x = 683, y = 400) => {
    const v = new Symbiote(x, y, rand), m = new Mass(v, rand), r = new Reach(rand), said = [], w = {v, m, r, said, pointer: [20, 60], more: {}, stay: true};
    w.go = (secs, each = () => {}) => {
        for (let i = 0; i < Math.round(secs / DT); i++) {
            each(i * DT);
            if (w.stay) { v.left = 60; v.next = 9; } // tidak pulang dan tidak mengunjungi jendela
            v.step(DT, {pointer: w.pointer, rects: [], bounds, ...w.more}); r.step(DT, v); m.step(DT, r.drawn);
            if (v.news) { said.push(v.news); v.news = null; }
            if (!v.spine.every(p => Number.isFinite(p.x + p.y) && p.x >= 15 && p.x <= 1351 && p.y >= 47 && p.y <= 753)) throw new Error('keluar layar atau NaN');
            if (r.arms.length > 5) throw new Error(`tentakel menumpuk: ${r.arms.map(q => q.tag)}`);
        }
    };
    // Tangan yang mendekat pelan, tidak menyambar.
    w.near = () => { for (let i = 0; i < 300 && Math.hypot(v.x - w.pointer[0], v.y - w.pointer[1]) > 12; i++) w.go(DT, () => { const dx = v.x - w.pointer[0], dy = v.y - w.pointer[1], d = Math.hypot(dx, dy) || 1, s = Math.min(d, 14); if (d > 8) w.pointer = [w.pointer[0] + dx / d * s, w.pointer[1] + dy / d * s]; v.pause = 1; v.walk = 9; }); };
    w.stroke = secs => { if (Math.hypot(v.x - w.pointer[0], v.y - w.pointer[1]) > 40) w.near(); const c = [v.x, v.y]; w.go(secs, t => { w.pointer = [c[0] + 26 * Math.sin(t * 7), c[1] - 4]; c[0] += (v.x - c[0]) * .1; c[1] += (v.y - c[1]) * .1; }); };
    w.circle = (secs, turns = 1) => { let a = 0; w.go(secs, () => { if (v.bond.play > 0) return; a += turns * Math.PI * 2 * DT; w.pointer = [v.x + 165 * Math.cos(a), v.y + 165 * Math.sin(a)]; }); };
    w.go(2);
    return w;
};

// Tiap tahap punya bendanya sendiri: terbentuk, tetap di layar, bertahan selama tahapnya, dan berhenti bersama tugasnya dengan ceklis atau silang.
// Pangkal yang masih di dalam badannya sendiri tidak dihitung: badan yang menempel di tepi boleh sedikit terpotong.
const inside = p => p.x > -2 && p.x < 1368 && p.y > 30 && p.y < 770, held = w => w.r.arms.filter(q => q.tag === 'benda' && q.phase === 'hold');
for (const [n, stage] of ['pikir', 'baca', 'cari', 'tulis', 'perintah', 'jawab', 'ringkas', 'layar', 'izin', 'entah'].entries()) for (const [x, y] of [[60, 80], [683, 400], [1300, 720]]) {
    const w = make(x, y), k = new Watcher(rand), good = n % 2 === 0; let on = 0, all = 0, out = 0, drawn = 0, move = 0, from = null;
    k.start(); k.stage = stage; const each = () => { k.step(DT); w.v.watching = k.on; if (k.on) w.v.mood.feel(k.mood, 1); if (k.showing) k.act(w.v, bounds, DT); };
    w.go(3, each); from = [w.v.x, w.v.y];
    w.go(9, () => { each(); all++; const a = held(w); if (!a.length) return; on++; for (const q of a) for (const p of q.p) if (!inside(p) && Math.hypot(p.x - w.v.x, p.y - w.v.y) > 45) out++; if (all % 25 === 0) { const e = a.find(q => q.extra).extra(); if (e.on === 1 && draw(w.m, w.r, bounds).width > 60) drawn++; } });
    move = Math.hypot(w.v.x - from[0], w.v.y - from[1]);
    if (stage === 'entah') { ok(!on, 'tahap yang tidak dikenal diperagakan'); continue; }
    ok(on > all * .9, `${stage} terputus-putus: ${on}/${all}`); ok(drawn > 5, `${stage} tidak tergambar`); ok(out < on * .15, `${stage} keluar layar: ${out}/${on}`); ok(move < 60, `${stage} sambil berjalan: ${move}`);
    k.stop(good); let sign = 0; const seen = new Set(); w.go(3, () => { each(); if (k.prop) seen.add(k.prop.name); sign += held(w).length ? 1 : 0; }); ok(sign > 30 && seen.has(good ? 'selesai' : 'gagal') && !seen.has(good ? 'gagal' : 'selesai'), `tanda akhir ${stage}: ${[...seen]} ${sign}`);
    w.go(3, each); ok(!k.showing && !w.r.arms.some(q => q.tag === 'benda'), `${stage} masih tertinggal`);
}
// Benda berganti dengan meleleh, tanpa kembali ke badan dulu dan tanpa melompat; yang gagal sebagian punya tandanya sendiri; dan ia berhenti mendengarkan saat diminta.
{
    const w = make(683, 500), k = new Watcher(rand), each = () => { k.step(DT); if (k.showing) k.act(w.v, bounds, DT); }; let gone = 0, jump = 0, old = null, mixed = 0;
    k.start(); k.stage = 'baca'; w.go(4, each);
    for (const s of ['tulis', 'layar', 'izin', 'cari']) { k.stage = s; w.go(3.2, () => { each(); const a = w.r.arms.find(q => q.tag === 'benda' && q.extra); if (!a || !held(w).length) { gone++; old = null; return; } const p = a.p[16]; if (old) jump = Math.max(jump, Math.hypot(p.x - old[0], p.y - old[1])); old = [p.x, p.y]; if (k.prop?.old) mixed++; }); ok(k.prop.name === s, `${s} tidak muncul: ${k.prop.name}`); }
    ok(!gone && mixed > 30 && jump < 30, `pergantiannya terputus: ${gone} kosong, ${mixed} berganti, lompatan ${jump.toFixed(0)} px`);
    const seen = new Set(), see = () => { each(); if (k.prop) seen.add(k.prop.name); };
    k.stop('sebagian'); w.go(3, see); ok(seen.has('sebagian') && !seen.has('selesai'), `tanda sebagian: ${[...seen]}`); w.go(4, each); ok(!k.showing, 'tandanya tertinggal');
    k.listen(true, .8); w.go(8, see); ok(k.prop?.name === 'dengar' && held(w).length, 'telinganya tidak bertahan'); k.listen(false); w.go(4, each); ok(!k.showing && !w.r.arms.some(q => q.tag === 'benda'), 'telinganya tertinggal');
}
// Semua benda sah di setiap saat, di atas maupun di bawah badan, dalam keempat bahasa.
for (const [name, f] of Object.entries(PROPS)) for (const dn of [1, -1]) for (const lang of Object.keys(LANGS)) for (let t = 0; t < 12; t += .13) {
    const {w, h, arms, fill, ink} = f(t, dn, {lang}); ok(w > 20 && h > 20 && arms.length > 0 && arms.length < 3, `${name}: ukurannya`);
    if (![...arms.map(a => a.p), ...fill, ...ink.map(l => l.p)].every(p => p.length && p.every(([x, y]) => Math.abs(x) < 175 && Math.abs(y) < 160)) || !ink.every(l => l.r >= 0)) throw new Error(`${name}: titik yang rusak pada ${t}`);
}

// Bepergian: menghimpun badan dulu, sampai di tujuan, tanpa hentakan, dan perjalanan jauh kadang memakai belalai.
{
    let throws = 0, stops = 0, jerk = 0, slow = 0;
    for (let k = 0; k < 14; k++) {
        const w = make(200, 600), {v} = w;
        v.pause = 3; w.go(2, () => { v.pause = 3; v.walk = 9; });
        const at = [1150, 150]; v.feed(...at);
        let short = 1, long = 1, old = [v.x, v.y], left = null, was = 0;
        w.go(12, t => {
            short = Math.min(short, v.gait.long); long = Math.max(long, v.gait.long);
            const s = Math.hypot(v.x - old[0], v.y - old[1]) / DT; jerk = Math.max(jerk, Math.abs(s - was)); was = s; old = [v.x, v.y];
            if (left === null && Math.hypot(v.x - 200, v.y - 600) > 90) left = t;
        });
        ok(!v.food && Math.hypot(v.x - at[0], v.y - at[1]) < 260, `tidak sampai ke makanan: ${v.x.toFixed(0)},${v.y.toFixed(0)}`);
        ok(short < .85 && long > 1.12, `badannya tidak memampat lalu melar: ${short.toFixed(2)}..${long.toFixed(2)}`);
        throws += v.gait.throws; slow = Math.max(slow, left ?? 99);
    }
    ok(throws >= 10, `belalai penarik jarang dipakai: ${throws}`);
    ok(jerk < 260, `lajunya melompat ${jerk.toFixed(0)} px/s dalam satu gambar`);
    ok(slow < 3.5, `terlalu lama ancang-ancang: ${slow}`);
    for (let k = 0; k < 6; k++) { const w = make(150, 650); w.more.rects = [{id: 1, x: 900, y: 80, width: 400, height: 300}]; w.go(25); stops += w.v.gait.stops; }
    ok(stops > 0, 'tidak pernah berhenti mengendus');
    const w = make(150, 650); w.v.type(400, 300); w.v.feed(1200, 150); // sedang mengetik: tidak ada belalai yang melintasi layar
    w.go(8, () => w.v.type(400, 300)); ok(w.v.gait.throws === 0, 'melempar belalai saat pengguna mengetik');
}

// Ingatan: gagal berkali-kali membuatnya lesu dan lambat, tugas besar lama dibanggakan, keduanya terlupakan; larut malam ia melambat; dan ia meregang saat disambut.
{
    const tally = f => { const w = make(), n = {}; f(w.v.mood); w.go(40, () => { w.v.next = 9; w.v.left = 60; n[w.v.mood.name] = (n[w.v.mood.name] ?? 0) + 1; }); return [w, n, k => k.reduce((a, q) => a + (n[q] ?? 0), 0) / 1000]; };
    const [low, a, share] = tally(m => { for (let i = 0; i < 3; i++) m.remember(false); }); ok(share(['lesu', 'sedih', 'bosan', 'capek', 'menguap', 'ngantuk']) > .9 && low.v.mood.pace < .8, `sesudah tiga kali gagal: ${JSON.stringify(a)}`);
    const [, b, proud] = tally(m => m.remember(true, 300)); ok(proud(['bangga']) > .3 && !b.lesu, `sesudah tugas besar: ${JSON.stringify(b)}`);
    const [, c, small] = tally(m => m.remember(true, 10)); ok(small(['bangga']) < proud(['bangga']), `sesudah tugas kecil: ${JSON.stringify(c)}`);
    low.v.mood.remember(true); ok(low.v.mood.luck > 0 && low.v.mood.fails === 0, 'keberhasilan tidak menghiburnya'); low.v.mood.luck = -1; for (let i = 0; i < 12000; i++) low.v.mood.step(DT, low.v, false); ok(low.v.mood.luck === 0, 'tidak pernah lupa');
    const m = make().v.mood, late = h => { m.hour = h; return m.late; }; ok(late(12) === 0 && late(20) === 0 && late(0) === 1 && late(3) === 1 && late(7) === 0 && late(22.5) > .3 && late(22.5) < .7, 'jam malamnya salah'); m.hour = 1; ok(m.pace < .75, 'larut malam tetap cepat');
    const g = make(); g.v.bond.greet(g.v, 'kembali'); g.go(.5); ok(g.v.mood.name === 'meregang', 'tidak meregang saat disambut'); g.go(2.5); ok(g.v.mood.name === 'gembira', `sesudah meregang: ${g.v.mood.name}`);
}
// Suasana hati: semuanya bisa digambar, dan bentuknya berbeda dari yang netral.
for (const name of Object.keys(BODY)) {
    const w = make(); w.go(1.6, () => { w.v.pause = 9; w.v.mood.feel(name, 1); });
    const d = draw(w.m, w.r, bounds);
    ok(d.width > 60 && d.height > 50 && d.width < 420 && d.height < 420, `${name}: ukurannya ${d.width}x${d.height}`);
}
{
    const w = make(); w.v.mood.feel('tidak ada', 3); ok(w.v.mood.forced !== 'tidak ada', 'suasana hati yang tidak dikenal diterima');
    w.go(2, () => { w.v.pause = 9; w.v.walk = 9; w.v.mood.next = 9; w.v.mood.left = 0; });
    ok(!w.v.lively, 'saat diam tenang pun gambarnya tidak dihemat');
    w.v.sleeping = true; w.go(2); w.v.sleeping = false; w.go(.2); ok(w.v.mood.name === 'meregang', `bangun tidur: ${w.v.mood.name}`);
}

// Diusap pelan: tidak ada tanggapan khusus, apalagi belalai atau ucapan. Digulir: kegelian.
{
    const w = make(400, 300); w.stroke(6); ok(!w.said.length && !w.r.arms.some(q => q.tag !== 'tepi'), `usapan masih ditanggapi: ${w.said}`);
    const s = make(); s.v.sleeping = true; s.go(1); s.stroke(2); ok(s.v.sleeping && !s.said.length, 'usapan membangunkannya');
    const g = make(); g.v.bond.tickle(g.v); g.go(.3); ok(g.v.mood.name === 'geli' && g.said.includes('geli'), 'digelitik'); g.go(3); ok(g.v.mood.name !== 'geli', 'geli terus');
}

// Kaget, lalu merajuk kalau keterlaluan; reda sendiri.
const scare = w => { w.pointer = [w.v.x + 300, w.v.y]; w.go(.08); w.pointer = [w.v.x + 60, w.v.y]; w.go(.08); };
{
    const w = make(); scare(w); ok(w.v.fear > 0, 'tidak kaget');
    const c = make(); c.more.startle = false; scare(c); ok(c.v.fear === 0, 'kaget padahal dimatikan');
    for (let i = 0; i < 6 && !w.v.bond.sulking; i++) { w.pointer = [20, 60]; w.go(2.2); scare(w); w.go(2); }
    ok(w.said.includes('merajuk') && w.v.bond.sulking > 0, 'tidak pernah merajuk');
    w.go(1); ok(w.v.mood.name === 'merajuk', w.v.mood.name);
    w.pointer = [20, 60]; w.go(10); ok(w.v.bond.sulking === 0, 'merajuk terus');
}

// Dikitari penunjuk: mengejar dan menepuk, lalu selesai sendiri.
{
    let caught = 0, refused = 0;
    for (let k = 0; k < 6; k++) {
        const w = make(); w.circle(4); if (!w.said.includes('main')) { ok(++refused < 2, 'tidak mau diajak main'); continue; } // sesekali perhatiannya teralih
        const from = Math.hypot(w.pointer[0] - w.v.x, w.pointer[1] - w.v.y); w.go(4); caught += w.v.bond.caught;
        ok(Math.hypot(w.pointer[0] - w.v.x, w.pointer[1] - w.v.y) < Math.max(150, from), 'tidak mengejar');
        w.go(8); ok(w.v.bond.play === 0, 'tidak berhenti bermain');
    }
    ok(caught >= 5, `jarang menangkap: ${caught}`);
    const t = make(); t.go(.1); let a = 0; t.go(5, () => { t.v.type(300, 300); a += .25; t.pointer = [t.v.x + 165 * Math.cos(a), t.v.y + 165 * Math.sin(a)]; }); ok(!t.said.includes('main'), 'mengajak main saat pengguna mengetik');
    const o = make(); o.more = {social: false, startle: false}; o.circle(4); o.stroke(3); o.v.bond.greet(o.v, 'kembali'); o.go(1); ok(!o.said.length && !o.r.arms.some(q => ['tepuk', 'colek'].includes(q.tag)), `tetap bermain padahal dimatikan: ${o.said} ${o.r.arms.map(q => q.tag)}`);
}

// Menyapa, mencolek, malu ditatap, dan penunjuk yang tidak ada.
{
    const w = make(); w.v.pause = 0; w.v.bond.greet(w.v, 'kembali'); let arms = 0; w.go(2, () => { arms += w.r.arms.filter(q => q.tag !== 'lontar').length; }); // belalai penarik yang sedang pulang bukan lambaian
    ok(w.said.includes('kembali') && !arms, 'menyapa masih dengan lambaian');
    const z = make(); z.v.sleeping = true; z.v.bond.greet(z.v, 'kembali'); z.go(1); ok(!z.said.length && z.v.sleeping, 'menyapa sambil tidur');
    const n = make(); n.v.bond.nudge = 0; n.go(7, () => { n.v.pause = 9; n.v.walk = 9; }); n.pointer = [n.v.x + 150, n.v.y]; n.go(8, () => { n.v.pause = 9; n.v.walk = 9; }); ok(n.said.includes('colek'), 'tidak mencolek');
    const s = make(); s.go(1, () => { s.v.pause = 9; }); s.pointer = [s.v.x + 90, s.v.y]; s.go(.5); s.go(4, () => { s.v.pause = 9; s.v.walk = 9; s.pointer = [Math.round(s.pointer[0] + (s.v.x - s.pointer[0]) * .1), Math.round(s.pointer[1] + (s.v.y - s.pointer[1]) * .1)]; });
    s.go(3, () => { s.v.pause = 9; s.v.walk = 9; }); ok(s.v.mood.name === 'malu', `ditatap: ${s.v.mood.name}`);
    const g = make(); g.pointer = [-9999, -9999]; g.go(1); g.pointer = [g.v.x + 100, g.v.y]; g.go(.04); ok(g.v.fear === 0, 'kaget oleh penunjuk yang baru muncul');
}
for (const lang of Object.keys(LANGS)) if (lang !== 'ikut') for (const voice of ['kita', 'ramah'])
    for (const key of ['geli', 'merajuk', 'main', 'kena', 'colek', 'kembali', 'pagi', 'malam', 'istirahat']) ok(lines(lang, key, voice).length, `ucapan ${key} (${lang}, ${voice}) kosong`);
// Alat yang selesai dalam sekejap tetap diperagakan sekali, lalu kembali ke tahapnya. Berpikir tanpa celetukan dan tidak berubah bosan.
for (const stage of ['baca', 'perintah', 'jawab']) {
    const w = make(), k = new Watcher(rand), seen = [], moods = new Set();
    k.start(); k.step(DT); k.stage = stage; k.step(DT); k.stage = 'pikir';
    w.go(20, t => { ok(k.step(DT) === null, 'berceletuk sambil berpikir'); if (t > 1) moods.add(k.mood); k.act(w.v, bounds, DT); if (k.prop && seen.at(-1) !== k.prop.name) seen.push(k.prop.name); });
    ok(seen.join() === `${stage},pikir`, `${stage} sekejap: ${seen}`); ok([...moods].join() === 'penasaran', `suasananya berganti: ${[...moods]}`);
}

// Selama agent bekerja ia keluar dari sarangnya dan tetap di luar; sesudahnya ia pulang.
{
    const w = make(), {v} = w; w.stay = false;
    v.goHome(); for (let i = 0; i < 60 && v.mode !== 'nest'; i++) w.go(1);
    ok(v.mode === 'nest', 'sarangnya jadi');
    let out = 0, all = 0; w.go(40, () => { v.attend(); all++; if (v.mode === 'roam') out++; });
    ok(out === all, `di luar selama bekerja: ${out}/${all}`);
    let home = false; w.go(60, () => { home ||= v.mode === 'nest'; });
    ok(home, 'pulang sesudahnya');
}

print(`Gerak dan hubungan: ${count} lulus`);
