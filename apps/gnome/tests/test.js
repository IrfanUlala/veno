// Tes tanpa layar: gjs -m apps/gnome/tests/test.js
import GLib from 'gi://GLib';
import {PROVIDERS, cleanUrl, missing, modelOf, validUrl} from '../providers.js';
import {TINT} from '../../../gnome-extension/preview/tint.js';
import {detail, stageOf} from '../status.js';
import {Store, looksSecret} from '../store.js';
const find = id => PROVIDERS.find(p => p.id === id);
let n = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)}`); };
const fails = (f, m) => { n++; try { f(); } catch { return; } throw new Error(`${m}: seharusnya gagal`); };

eq(PROVIDERS.map(p => p.id), ['9router', 'anthropic', 'claude', 'gemini', 'gpt', 'ollama'], 'penyedia');
const have = {key: true, program: true, url: 'http://localhost:20128/v1', models: {gemini: 'x', '9router': 'y'}};
eq(missing(null, have), 'belum dipilih', 'kosong');
eq(missing(find('gemini'), have), null, 'gemini lengkap');
eq(missing(find('gemini'), {...have, key: false}), 'kunci API belum diisi', 'gemini tanpa kunci');
eq(missing(find('gpt'), have), 'model belum dipilih', 'gpt tanpa model');
eq(missing(find('9router'), {...have, key: false}), null, 'kunci 9router tidak wajib');
eq(missing(find('9router'), {...have, url: 'localhost'}), 'alamatnya tidak valid', 'alamat');
eq(missing(find('claude'), {...have, program: false}), 'claude belum terpasang', 'program');
eq(modelOf(find('anthropic'), {anthropic: 'z'}), 'z', 'model pilihan');
eq([validUrl('https://a.b/v1'), validUrl('file:///etc/passwd'), validUrl('http://')], [true, false, false], 'url');

eq(['https://a.b/v1/', ' https://a.b/v1/chat/completions '].map(cleanUrl), ['https://a.b/v1', 'https://a.b/v1'], 'alamat dirapikan');
eq(['sk-ant-abcdefghijk', 'password: rahasia', 'kata sandi saya adalah kucing'].map(looksSecret), [true, true, true], 'rahasia');
eq(['Suka kopi tanpa gula', 'Sering lupa password', 'Memakai pin di papan tulis'].map(looksSecret), [false, false, false], 'bukan rahasia');

const dir = GLib.dir_make_tmp('veno-tes-XXXXXX'), path = `${dir}/dalam/memory.json`;
const s = new Store(path);
let calls = 0;
s.watch(() => calls++);
const a = s.add('  satu ', 'anda'), b = s.add('dua kata'), c = s.add('tiga');
eq(a.text, 'satu', 'dirapikan');
fails(() => s.add('   '), 'kosong'); fails(() => s.add('token = abc123'), 'rahasia');
s.edit(b.id, 'dua ubah', 'kebiasaan');
const undo = s.remove(b.id);
eq(new Store(path).items.map(i => i.text), ['tiga', 'satu'], 'terhapus di berkas');
undo(); undo();
eq(new Store(path).items.map(i => [i.text, i.kind]), [['tiga', 'lain'], ['dua ubah', 'kebiasaan'], ['satu', 'anda']], 'urungkan');
eq(s.search('UBAH dua').map(i => i.id), [b.id], 'cari');
eq(calls, 6, 'pemberitahuan');
eq(GLib.spawn_command_line_sync(`stat -c %a ${path}`)[1].length && new TextDecoder().decode(GLib.spawn_command_line_sync(`stat -c %a ${path}`)[1]).trim(), '600', 'hak akses');
GLib.file_set_contents(path, '{rusak');
const bad = new Store(path);
eq([bad.items.length, new TextDecoder().decode(GLib.file_get_contents(bad.damaged)[1])], [0, '{rusak'], 'berkas rusak diamankan');
c; GLib.spawn_command_line_sync(`rm -r ${dir}`);
// Warna tubuh harus sama di lima tempat, kalau tidak pilihannya ada tetapi tidak berpengaruh.
{
    const read = p => new TextDecoder().decode(GLib.file_get_contents(GLib.filename_from_uri(import.meta.url)[0].replace(/tests\/test\.js$/, p))[1]), names = (t, r) => [...t.matchAll(r)].map(m => m[1]).sort(), want = ['biru', ...Object.keys(TINT)].sort();
    eq(names(read('style.css'), /^\.warna\.(\w+)/gm), want, 'warna di style.css');
    eq(names(read('body.js').match(/COLORS = \{(.*?)\}/)[1], /(\w+): '/g), want, 'warna di body.js');
    eq(names(read('agent/tools.js').match(/'body-color': \[(.*?)\]/)[1], /'(\w+)'/g), want, 'warna di tools.js');
    eq(names(read('schemas/io.github.irfanulala.veno.gschema.xml').match(/name="body-color".*/)[0], /choice value="(\w+)"/g), want, 'warna di skema');
}
// Tahap pekerjaan di baris status
eq(['baca_berkas', 'cari_teks', 'baca_web', 'ubah_berkas', 'jalankan', 'klik', 'rencana', 'entah'].map(stageOf), ['baca', 'cari', 'cari', 'tulis', 'perintah', 'layar', 'pikir', 'pikir'], 'tahap tiap alat');
eq([detail(44, {keluar: 4000}, 'medium'), detail(125, {masuk: 12000, keluar: 340}), detail(0)], ['44 dtk · ↓ 4,0 rb token · effort medium · Esc untuk berhenti', '2 mnt 5 dtk · ↑ 12 rb ↓ 340 token · Esc untuk berhenti', '0 dtk · Esc untuk berhenti'], 'keterangannya');
print(`${n} pemeriksaan lolos`);
