// Tes giliran memakai layar. Tanpa otak, tanpa server, dan tanpa menyentuh layar.
// gjs -m apps/gnome/tests/giliran.js
import GLib from 'gi://GLib';
import {exit} from 'system';
import {AWAY, LONG, Line, PATIENCE} from '../agent/giliran.js';
import {LOUD, SCREEN, outdated} from '../agent/tools.js';

let n = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)}`); };
// Jamnya dimajukan sendiri, jadi tidak ada yang benar-benar menunggu.
const setup = () => { const c = {at: 1000}; return [new Line(async () => { await null; }, () => c.at), c]; };
const turns = async () => { for (let i = 0; i < 40; i++) await null; };
const queue = (line, got, id, more) => line.take(id, id, more).then(() => got.push(id), () => got.push(`${id} batal`));

async function main() {
    { // Urut menurut kedatangan, dan yang menunggu tahu siapa pemakainya
        const [line] = setup(), got = [], told = [];
        await line.take('a', 'Unggah video'); queue(line, got, 'b', {tell: (...t) => told.push(t)}); queue(line, got, 'c', {tell: (...t) => told.push(t)}); await turns();
        eq([got, told], [[], [['Unggah video', 0], ['Unggah video', 1]]], 'menunggu, dengan nama pemakai dan urutannya');
        line.leave('a'); await turns(); eq(got, ['b'], 'yang datang lebih dulu'); line.leave('b'); await turns(); eq(got, ['b', 'c'], 'lalu berikutnya'); eq(line.user, 'c', 'pemakainya');
    }
    { // Berpikir di antara langkah layar tidak melepasnya; langkah lain melepasnya
        const [line, c] = setup(), got = [];
        await line.take('a', 'a'); line.rest('a'); queue(line, got, 'b'); c.at += 10 * LONG; await turns(); eq(got, [], 'model yang lambat tidak disela');
        line.aside('a')(); c.at += 10 * LONG; await turns(); eq(got, [], 'satu selingan singkat'); await line.take('a', 'a'); line.rest('a'); line.aside('a')(); await turns(); eq(got, [], 'hitungannya mulai lagi setelah memakai layar');
        for (let i = 1; i < AWAY; i++) line.aside('a')(); await turns(); eq([got, line.user], [['b'], 'b'], 'dilepas sebelum tugasnya selesai');
        line.rest('a'); line.leave('a'); eq(line.user, 'b', 'yang lama tidak melepas giliran orang lain');
    }
    { // Langkah lain yang lama, dan langkah layar yang masih berjalan
        const [line, c] = setup(), got = [];
        await line.take('a', 'a'); line.aside('a'); line.aside('a'); c.at += 2 * LONG; queue(line, got, 'b'); await turns(); eq(got, [], 'tidak pernah di tengah aksi'); line.rest('a'); await turns(); eq(got, ['b'], 'sesudahnya');
        const [two, d] = setup(), had = []; await two.take('a', 'a'); two.rest('a'); two.aside('a'); queue(two, had, 'b'); await turns(); eq(had, [], 'baru dimulai'); d.at += LONG + 1; await turns(); eq(had, ['b'], 'perintah yang lama');
    }
    { // Izin yang dibiarkan
        const [line, c] = setup(), got = []; let answer;
        await line.take('a', 'a'); const quick = await line.asking('a', async () => 'yes'); eq(quick, ['yes', true], 'dijawab cepat');
        const asked = line.asking('a', () => new Promise(yes => { answer = yes; })); queue(line, got, 'b'); c.at += PATIENCE - 1; await turns(); eq(got, [], 'masih ditunggu'); c.at += 2; await turns(); eq(got, ['b'], 'terlalu lama'); answer('yes'); eq(await asked, ['yes', false], 'diberi tahu gilirannya sudah lewat');
    }
    { // Dibatalkan saat mengantre
        const [line] = setup(), got = []; let stop = false;
        await line.take('a', 'a'); queue(line, got, 'b', {check: () => { if (stop) throw new Error('batal'); }}); queue(line, got, 'c'); await turns(); stop = true; await turns(); line.leave('a'); await turns(); eq(got, ['b batal', 'c'], 'yang batal tidak menahan antrean');
    }
    { // Memunculkan satu tab
        const [line] = setup(); await line.take('a', 'a'); eq([line.once('a'), line.once('b')], [true, false], 'tidak di tengah pekerjaan orang lain'); line.leave('a'); const was = line.turn; eq([line.once('b'), line.user, line.turn > was], [true, null, true], 'layarnya tidak ikut ditahan');
    }
    // Yang terakhir dilihat hanya berlaku selama layarnya belum dipakai percakapan lain
    const s = {view: {id: '#1'}, form: {id: '#1'}, layar: {view: 3, form: 2}};
    eq([outdated('klik', s, 3), !!outdated('klik', s, 4), !!outdated('beruntun', s, 4), !!outdated('isi_formulir', s, 3), outdated('isi_formulir', s, 2)], [null, true, true, true, null], 'yang basi ditolak');
    eq([outdated('lihat_jendela', s, 9), outdated('buka_web', s, 9), outdated('tekan', {}, 9)], [null, null, null], 'melihat dan membuka selalu boleh');
    eq([SCREEN.has('buka_aplikasi'), LOUD.has('buka_aplikasi')], [true, false], 'ikut mengantre, tetapi tugas terjadwal tetap boleh memakainya');
}

const loop = GLib.MainLoop.new(null, false);
let code = 1;
main().then(() => { print(`${n} pemeriksaan giliran lolos`); code = 0; }, e => printerr(`${e}\n${e.stack}`)).finally(() => loop.quit());
loop.run();
exit(code);
