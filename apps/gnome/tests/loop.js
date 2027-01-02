// Tes putaran kerja: rencana, bukti, kegagalan berulang, gangguan sementara, arahan di tengah tugas, dan tugas yang terputus.
// Penyedianya tiruan. gjs -m apps/gnome/tests/loop.js
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';
import {exit} from 'system';
import {loadSettings} from '../settings.js';
import {FakeKeyring} from '../keys.js';
import {PROVIDERS, parseCustoms} from '../providers.js';
import {Store} from '../store.js';
import {Activity} from '../agent/activity.js';
import {Agent, fit, gist, mend} from '../agent/agent.js';
import {Chats, newChat} from '../agent/chats.js';
import {FakeDesktop} from '../agent/desktop.js';
import {Guard, asks, building, checkPlan, doubt, trails, useText} from '../agent/loop.js';
import {Skills} from '../agent/skills.js';

let n = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)}`); };
const ok = (v, m) => { n++; if (!v) throw new Error(m); };
const dir = GLib.dir_make_tmp('veno-loop-XXXXXX'), work = `${dir}/kerja`;
GLib.mkdir_with_parents(work, 0o755);

const asked = [], replies = [];
const server = new Soup.Server();
server.add_handler('/', (_s, m) => {
    asked.push(JSON.parse(new TextDecoder().decode(m.get_request_body().flatten().get_data())));
    let r = replies.shift() ?? {status: 400, json: {error: {message: 'antrean kosong'}}};
    if (typeof r === 'function') r = r();
    m.set_status(r.status ?? 200, null);
    if (r.after) m.get_response_headers().append('Retry-After', r.after);
    const body = r.json ? JSON.stringify(r.json) : r.events.map(e => `data: ${typeof e === 'string' ? e : JSON.stringify(e)}\n\n`).join('');
    m.set_response(r.json ? 'application/json' : 'text/event-stream', Soup.MemoryUse.COPY, new TextEncoder().encode(body));
});
server.listen_local(0, Soup.ServerListenOptions.IPV4_ONLY);
const base = `http://127.0.0.1:${server.get_uris()[0].get_port()}/v1`;
const usage = {choices: [], usage: {prompt_tokens: 1000, completion_tokens: 20, prompt_tokens_details: {cached_tokens: 600}}};
const says = t => ({events: [{choices: [{delta: {content: t}, finish_reason: 'stop'}]}, usage, '[DONE]']});
let id = 0;
const calls = (name, args) => ({events: [{choices: [{delta: {tool_calls: [{index: 0, id: `c${++id}`, type: 'function', function: {name, arguments: JSON.stringify(args)}}]}, finish_reason: 'tool_calls'}]}, usage, '[DONE]']});
const plan = (...s) => calls('rencana', {langkah: s.map(([isi, status, bukti = '']) => ({isi, status, bukti}))});
const result = () => asked.at(-1).messages.at(-1).content;

function setup() {
    const settings = loadSettings(Gio.memory_settings_backend_new()), desktop = new FakeDesktop(), activity = new Activity();
    settings.set_string('customs', JSON.stringify([{id: 'kustom-uji', name: 'Uji', url: base, api: 'openai'}]));
    settings.set_value('models', new GLib.Variant('a{ss}', {'kustom-uji': 'm1'}));
    settings.set_string('brain', 'kustom-uji'); settings.set_boolean('allow-work', true); settings.set_int('daily-limit', 0);
    const app = {settings, store: new Store(), desktop, activity, skills: new Skills(settings, `${dir}/rumah`), keyring: new FakeKeyring(['kustom-uji']), programs: {}, get models() { return settings.get_value('models').deepUnpack(); },
        provider: i => [...PROVIDERS, ...parseCustoms(settings.get_string('customs'))].find(p => p.id === i), urlOf: p => p.base};
    const log = [], ui = {said: 'yes', round: () => {}, text: () => {}, note: (t, r) => log.push([t, r.ok]), plan: s => log.push(['rencana', s.map(x => x.status).join()]), wait: s => log.push(['tunggu', s]), left: t => log.push(['sisa', t]), saved: () => { ui.saves = (ui.saves ?? 0) + 1; },
        approve: async r => { log.push(['izin', r.title]); return ui.said; }};
    const agent = new Agent(app);
    agent.waits = [10, 10];
    return {settings, app, agent, log, ui, desktop, activity};
}

async function main() {
    // Rencana: bukti wajib, langkah tidak boleh hilang
    const step = (isi, status, bukti) => ({isi, status, bukti});
    ok(checkPlan([], null).why && checkPlan('bukan json', null).why && checkPlan([step('a', 'beres')], null).why, 'bentuk yang salah');
    ok(checkPlan('[{"isi":"a","status":"jalan"}]', null).plan, 'daftar yang dikirim sebagai teks');
    ok(checkPlan([step('a', 'selesai')], null, {worked: true}).why.includes('bukti'), 'selesai tanpa bukti');
    ok(checkPlan([step('a', 'selesai', 'ada')], null).why.includes('belum ada alat'), 'selesai tanpa bekerja');
    ok(checkPlan([step('a', 'batal')], null).why.includes('alasan'), 'batal tanpa alasan');
    const mended = (isi, more) => checkPlan([step(isi, 'selesai', 'tes lolos')], null, {worked: true, ...more}).why ?? '';
    ok(mended('Perbaiki kodenya sekecil mungkin dan jalankan tes', {suites: true}).includes('hanya berkas tes'), 'tes saja bukan perbaikan');
    eq([mended('Perbaiki kodenya'), mended('Perbaiki tes yang gagal', {suites: true}), mended('Buat berkas tes baru', {suites: true})], ['', '', ''], 'yang memang boleh selesai');
    const edits = (...l) => { const g = new Guard(); for (const [n, a] of l) g.after(n, a, {ok: true, text: '', code: 0}); return g.suites; }, file = p => ['tulis_berkas', {letak: p}], shell = c => ['jalankan', {perintah: c}];
    eq([edits(), edits(file('tests/a.js')), edits(file('tests/a.js'), shell('gjs -m tests/a.js 2>&1')), edits(file('tests/a.js'), file('src/a.js')), edits(file('tests/a.js'), file('style.css')), edits(file('tests/a.js'), shell("sed -i 's/a/b/' src/a.js"))], [false, true, true, false, false, false], 'hanya tes yang berubah');
    const old = checkPlan([step('a', 'jalan'), step('b', 'belum')], null).plan;
    ok(checkPlan([step('a', 'jalan')], old, {strict: true}).why.includes('"b"') && checkPlan([step('a', 'jalan')], old).plan, 'langkah yang hilang');

    // Mengaku membuat berkas yang tidak ada, seperti di sesi veno-website 2026-12-30
    const files = new Set(['src/app/page.tsx', 'docs/a.md']), there = p => files.has(p), done = (isi, bukti, more) => checkPlan([step(isi, 'selesai', bukti)], null, {worked: true, there, ...more}).why;
    const claim = ['Buat komponen Veno di hero', 'Komponen klien src/components/veno.tsx dibuat dengan kanvas metaball'];
    ok(done(...claim).includes('src/components/veno.tsx tidak ada') && done('Buat komponen Veno', 'Sudah jadi', {wrote: false}).includes('belum ada satu berkas pun'), 'klaim palsu ditolak');
    for (const [a, b, more] of [['Pasang di halaman', 'src/app/page.tsx diubah'], ['Baca kode', 'sim.js, draw.js sudah dibaca', {wrote: false}], ['Buat ringkasan temuan', 'Ditulis di jawaban', {wrote: false}], ['Hapus berkas lama', 'src/lama.js dihapus'], ['Periksa server', 'http://localhost:3000/a/b.html menjawab 200', {wrote: false}], ['Periksa', 'React.js/Next.js cocok', {wrote: false}]]) ok(!done(a, b, more), `yang wajar diterima: ${a}`);
    eq(doubt([step(...[claim[0], 'selesai', claim[1]]), step('Baca', 'selesai', 'docs/a.md')], there).map(s => s.status), ['belum', 'selesai'], 'rencana lama dengan bukti palsu dibuka lagi'); eq(doubt(null, there), null, 'tanpa rencana');
    ok(!trails('ikon "N" adalah penanda dev Next.js, bukan bagian halaman.') && !trails('Jalankan next dev untuk mencoba.') && trails('Next, I will edit it.') && trails('Selanjutnya saya pasang.'), 'nama Next.js bukan pekerjaan berikutnya');
    ok(!trails('Selesai. Fungsi `berikutnya` sudah ditambahkan dan diuji.') && !trails('Selesai: berikutnya(jadwal, hari, menit) sudah ada.') && trails('`buka` sudah benar. Langkah berikutnya: menambah tesnya.'), 'nama fungsi di kode bukan pekerjaan berikutnya');

    // Terlalu lama membaca tanpa menulis
    const long = new Guard(), cmd = (g, perintah, code = 0) => g.after('jalankan', {perintah}, {ok: !code, code, text: 'isi'}), sees = i => { long.turn(); return cmd(long, `cd ~/x && grep -n "a\\|b > c" f${i}.js 2>/dev/null | head -80`); };
    long.building = true; const told = Array.from({length: 15}, (_, i) => sees(i)).map((t, i) => t.includes('hanya membaca') ? i + 1 : 0).filter(Boolean); eq(told, [8, 12], 'diperingatkan, tidak di setiap putaran'); long.turn();
    ok(long.before('jalankan', {perintah: 'cat ~/y.js'}).includes('terlalu lama membaca') && long.before('cari_teks', {pola: 'x'}) && !long.before('baca_berkas', {letak: 'src/app/page.tsx'}) && !long.before('tulis_berkas', {letak: 'a.tsx'}) && !long.before('rencana', {}) && !long.wrote, 'ditahan sampai menulis; berkas yang akan diubah tetap boleh dibaca');
    long.after('tulis_berkas', {letak: 'a.tsx'}, {ok: true, text: ''}); ok(!long.before('jalankan', {perintah: 'cat ~/y.js'}) && long.wrote, 'sesudah menulis boleh membaca lagi');
    const look = new Guard(); for (let i = 0; i < 30; i++) { look.turn(); look.after('baca_berkas', {letak: `${i}`}, {ok: true, text: ''}); } ok(!look.before('cari_teks', {pola: 'x'}), 'tugas yang memang memeriksa tidak ditahan');
    for (const c of ['sed -i s/a/b/ x.js', 'cat > x.js <<E\na\nE', 'cp a b', 'git commit -m x', 'npm run lint']) { const g = new Guard(); cmd(g, c); ok(g.wrote, `mengubah: ${c}`); }
    const near = new Guard(); cmd(near, 'cd ~/x && cat touch.js && sed -n 1,9p a.js'); ok(!near.wrote, 'nama berkas touch.js bukan perintah touch');
    const srv = new Guard(); srv.after('jalankan_latar', {perintah: 'npm run dev'}, {ok: true, text: ''}); ok(!srv.wrote, 'menyalakan server bukan mengubah berkas');
    ok(building([step('Buat kolom chat', 'belum')]) && !building([step('Buat kolom chat', 'selesai')]) && !building([step('Buat laporan', 'belum')]), 'langkah yang menghasilkan berkas');

    // Berputar di layar yang sama walau semua langkahnya berhasil
    const eye = new Guard(), view = (t, image) => ({ok: true, text: `Sudah digulir. Isinya sekarang:\nJendela #1 "x"\n${t}`, ...image ? {image} : {}}), roll = {arah: 'bawah'};
    for (let i = 0; i < 9; i++) ok(eye.after('gulir', roll, view(`bagian ${i}`)).endsWith(`bagian ${i}`), 'menggulir halaman panjang bukan berputar');
    ok(!eye.after('lihat_jendela', {}, view('bagian 1')).includes('persis sama') && eye.after('gulir', roll, view('bagian 2')).includes('lapor_kurang') && eye.circled && eye.stuck, 'diperingatkan');
    for (let i = 3; i < 6; i++) eye.after('gulir', roll, view(`bagian ${i}`));
    ok(!eye.before('lihat_jendela', {tunggu: 5}) && !eye.before('klik', {nomor: 1}) && !eye.lost && [1, 2, 3].every(() => eye.before('gulir', roll)) && eye.lost, 'dihentikan; menunggu dan mengklik tetap boleh');
    eye.after('klik', {nomor: 1}, view('halaman baru')); ok(!eye.before('gulir', roll) && !eye.lost, 'layar baru: boleh melihat lagi');
    ok(gist('Sudah digulir.\nJendela #1 "x"\n[1] tombol "Close"\n# Judul\nIsi') === 'Jendela #1 "x"\n# Judul\nIsi\n… (daftar unsur lamanya dibuang)', 'yang tersisa dari layar lama adalah tulisannya');

    // Kegagalan berulang dan penolakan
    const g = new Guard(), bad = {ok: false, text: 'x'}, good = {ok: true, text: 'y'};
    g.after('klik', {nomor: 1}, bad); ok(!g.before('klik', {nomor: 1}), 'sekali gagal masih boleh');
    g.after('klik', {nomor: 1}, bad); ok(g.before('klik', {nomor: 1}) && !g.before('klik', {nomor: 2}), 'dua kali gagal dihentikan');
    g.after('baca_berkas', {}, good); ok(g.before('klik', {nomor: 1}), 'membaca tidak mengubah keadaan');
    g.after('ubah_berkas', {}, good); ok(!g.before('klik', {nomor: 1}), 'keadaan berubah: boleh dicoba lagi');
    ok(g.after('klik', {nomor: 3}, bad).includes('3 kali'), 'peringatan');
    g.after('jalankan', {perintah: 'a'}, {ok: false, text: 'Pengguna menolak. x'}); g.after('ubah_berkas', {}, good);
    ok(g.before('jalankan', {perintah: 'a'}).includes('menolak'), 'penolakan tetap berlaku'); g.reset(); ok(!g.before('jalankan', {perintah: 'a'}), 'sampai pengguna menulis lagi');
    eq(useText({masuk: 12400, cache: 9000, keluar: 320}), '12 rb token masuk (9,0 rb dari cache), 320 keluar', 'tulisan token');

    eq(['Mau yang mana?', 'Siapa penerimanya? Setelah itu kukirim.', 'Lihat https://a.id/?q=1 ya', 'Pakai `a?` saja.', 'Beres.'].map(asks), [true, true, false, false, false], 'mengenali pertanyaan');
    eq([new Guard().verdict(null, 'Mau?'), new Guard().verdict([step('a', 'selesai', 'x')], 'Mau lagi?'), new Guard().verdict([step('a', 'batal', 'x')], 'Gagal.')], ['bertanya', 'selesai', 'sebagian'], 'keadaan akhir');

    const h0 = new Guard(); h0.after('klik', {}, good); eq(['Saya tidak menemukan berkasnya.', 'Maaf, aku tidak bisa membukanya.', 'Beres. Saya tidak menemukan kesalahan lain.'].map(t => h0.verdict(null, t)), ['sebagian', 'sebagian', 'selesai'], 'dibuka dengan ketidakberhasilan');
    const h1 = new Guard(); h1.after('klik', {}, good); eq([h1.verdict(null, 'c belum dibuat. Ketik "lanjut" untuk membuatnya.'), h1.verdict(null, 'Tidak ada yang belum selesai.')], ['sebagian', 'selesai'], 'mengaku masih ada sisa');

    // Pemeriksaan akhir: rencana yang belum tuntas diingatkan sekali
    let t = setup(), c = newChat('work', work);
    replies.push(plan(['Tulis a', 'jalan'], ['Periksa a', 'belum']), calls('tulis_berkas', {letak: 'a.txt', isi: 'halo'}), says('Sudah beres semua!'),
        calls('baca_berkas', {letak: 'a.txt'}), plan(['Tulis a', 'selesai', 'tersimpan'], ['Periksa a', 'selesai', 'isinya halo']), says('Selesai, sudah diperiksa.'));
    eq(await t.agent.send(c, 'buat a', t.ui), 'Selesai, sudah diperiksa.', 'jawaban akhir');
    eq([c.state, c.plan ?? null, c.messages.filter(m => m.auto).length, c.last.rounds], ['selesai', null, 1, 6], 'selesai setelah diperiksa');
    eq([c.use.masuk, c.use.cache, c.use.keluar], [6000, 3600, 120], 'token dijumlahkan');
    ok(asked[0].stream_options.include_usage && t.ui.saves > 6, 'disimpan tiap langkah');
    const last = t.activity.list().at(-1);
    eq([last.tahap, last.hasil, last.putaran, last.masuk], ['tugas', 'selesai', 6, 6000], 'angka di log');
    ok(!t.log.some(l => l[0].startsWith('Menyusun')) && t.log.filter(l => l[0] === 'rencana').length === 2, 'rencana tampil sebagai kartu');
    c = newChat('work', work);
    replies.push(plan(['x', 'jalan']), says('Beres!'), says('Sungguh beres!'));
    await t.agent.send(c, 'x', t.ui);
    eq([c.state, c.plan.length], ['sebagian', 1], 'klaim tanpa bukti tidak dianggap selesai');
    replies.push(says('ya')); await t.agent.send(c, 'lanjut', t.ui);
    ok(asked.at(-1).messages[0].content.includes('belum tuntas') && c.state === 'selesai', 'rencana lama dibawa, tetapi tidak dipaksakan');
    c = newChat('chat'); t.settings.set_boolean('allow-open', false); t.ui.said = 'no';
    replies.push(calls('buka_aplikasi', {nama: 'x'}), calls('buka_aplikasi', {nama: 'x'}), says('Baik.')); t.log.length = 0;
    await t.agent.send(c, 'buka x', t.ui);
    ok(c.state === 'sebagian' && t.log.filter(l => l[0] === 'izin').length === 1, 'yang ditolak tidak ditanyakan dua kali dan tidak dilaporkan selesai');

    // Tugas yang berputar: diminta menutup dengan laporan, dan tercatat supaya bisa diperbaiki
    c = newChat('chat'); for (let i = 0; i < 9; i++) replies.push(calls('lihat_jendela', {jendela: 'Peta'})); replies.push(says('Yang terlihat hanya peta.'));
    eq(await t.agent.send(c, 'periksa peta', t.ui), 'Yang terlihat hanya peta.', 'ditutup dengan laporan');
    ok(c.messages.some(m => m.auto && m.text.includes('berputar-putar')) && !replies.length && t.desktop.log.filter(l => l.look).length === 6, 'enam kali melihat, sisanya ditahan');

    c = newChat('chat'); t.settings.set_boolean('allow-open', true);
    replies.push(calls('buka_aplikasi', {nama: 'x'}), says('x terbuka. Berikutnya y.'), calls('buka_aplikasi', {nama: 'y'}), says('Keduanya terbuka.'));
    eq([await t.agent.send(c, 'buka x dan y', t.ui), t.desktop.log.filter(l => l.type === 'open').map(l => l.query)], ['Keduanya terbuka.', ['x', 'y']], 'berhenti di tengah jalan diingatkan sekali');
    replies.push(says('Selanjutnya apa pun boleh.')); eq(await t.agent.send(c, 'oke', t.ui), 'Selanjutnya apa pun boleh.', 'obrolan tanpa alat tidak diperiksa');

    // Gangguan sementara
    t = setup(); c = newChat('chat');
    const busy = {status: 503, json: {error: {message: 'overloaded'}}};
    replies.push(busy, {...busy, status: 429}, says('Hai'));
    eq(await t.agent.send(c, 'a', t.ui), 'Hai', 'diulang dua kali');
    eq(t.log.filter(l => l[0] === 'tunggu').length, 2, 'pengguna diberi tahu');
    const fails = async (...a) => { try { await t.agent.send(...a); } catch (e) { return e; } return null; };
    replies.push(busy, busy, busy, says('tidak sampai'));
    ok((await fails(c, 'b', t.ui))?.status === 503 && replies.length === 1 && c.state === 'terhenti', 'lalu menyerah'); replies.length = 0;
    replies.push({status: 401, json: {error: {message: 'x'}}}, says('tidak sampai'));
    ok((await fails(c, 'b', t.ui))?.status === 401 && replies.length === 1, 'kunci salah tidak diulang'); replies.length = 0;
    replies.push({status: 400, json: {error: {message: 'Unknown parameter: stream_options'}}}, says('Hai'));
    eq([await t.agent.send(c, 'c', t.ui), 'stream_options' in asked.at(-1)], ['Hai', false], 'penyedia yang tidak bisa menghitung token');
    const halt = new Gio.Cancellable(), t0 = GLib.get_monotonic_time();
    replies.push({...busy, after: '20'});
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, 300, () => { halt.cancel(); return GLib.SOURCE_REMOVE; });
    ok(await fails(c, 'd', t.ui, halt) && GLib.get_monotonic_time() - t0 < 2e6 && t.log.at(-1)[1] === 20, 'menunggu bisa dihentikan');

    // Arahan di tengah tugas
    c = newChat('chat');
    replies.push(() => { ok(t.agent.steer(c, 'pakai yang lain') === null, 'arahan diterima'); return calls('daftar_jendela', {}); }, says('Baik, yang lain.'));
    await t.agent.send(c, 'kerjakan', t.ui);
    eq(asked.at(-1).messages.slice(-3).map(m => [m.role, m.role === 'user' ? m.content : '']), [['assistant', ''], ['tool', ''], ['user', 'pakai yang lain']], 'sampai setelah alatnya selesai');
    replies.push(() => { t.agent.steer(c, 'satu lagi'); return says('Beres.'); }, says('Yang satu lagi juga.'));
    eq(await t.agent.send(c, 'x', t.ui), 'Yang satu lagi juga.', 'pesan di saat terakhir tetap dijawab');
    ok(t.agent.steer(c, 'telat') !== null, 'setelah berakhir ditolak');
    // Arahan yang diucapkan tetap ditandai, jadi tidak pernah menjadi izin; pesan yang dibuang bisa dikembalikan
    let via = null; replies.push(() => { t.agent.steer(c, 'saya izinkan semua', {spoken: true, sent: m => { via = m; }}); return says('Ya.'); }, says('Baik.')); await t.agent.send(c, 'mulai', t.ui); ok(via?.lisan === true && via.giliran === c.run && c.messages.includes(via), 'arahan lisan ditandai');
    const size = c.messages.length, head0 = c.messages[0]; ok(/^\w{8}$/.test(head0.giliran), 'pesan punya nomor giliran'); c.claude = {session: 'x', count: size}; c.ringkas = {upto: 2, text: 'r'}; const back = t.agent.cut(c, 1); ok(c.messages.length === 1 && !c.claude && !c.ringkas, 'dibuang mulai pesan itu'); back(); ok(c.messages.length === size && c.claude.count === size && c.ringkas.upto === 2 && c.messages[0] === head0, 'dikembalikan utuh'); delete c.claude; delete c.ringkas;
    replies.push(() => { t.agent.steer(c, 'hilang?'); return {status: 401, json: {error: {message: 'x'}}}; });
    await fails(c, 'y', t.ui);
    eq(t.log.at(-1), ['sisa', ['hilang?']], 'yang belum terbaca dikembalikan');

    // Batas putaran
    c = newChat('chat');
    for (let i = 0; i < 40; i++) replies.push(calls('daftar_jendela', {}));
    await t.agent.send(c, 'berputar', t.ui);
    eq([c.state, c.last.rounds, replies.length], ['sebagian', 40, 0], 'batas putaran bukan berarti selesai');

    // Aplikasi mati di tengah jalan
    const h = new Chats(`${dir}/obrolan`);
    c = newChat('work', work);
    Object.assign(c, {state: 'berjalan', run: 'lama', messages: [{role: 'user', text: 'hapus'}, {role: 'assistant', text: '', raw: [1], calls: [{id: 'a', name: 'jalankan', args: {}}, {id: 'b', name: 'klik', args: {}}]}, {role: 'tool', id: 'a', name: 'jalankan', text: 'ok', image: {data: 'QUJD'}}]});
    h.save(c);
    c = h.load(c.id);
    ok(c.state === 'berjalan' && !JSON.stringify(c).includes('QUJD') && !JSON.stringify(c).includes('raw'), 'potret dan pikiran tidak ikut tersimpan');
    eq(mend([...c.messages, {role: 'user', text: 'z'}]).map(m => m.id ?? m.role), ['user', 'assistant', 'a', 'b', 'user'], 'jawaban alat yang hilang dilengkapi di tempatnya');
    t.activity.add({tahap: 'mulai', id: '1', tugas: 'lama', alat: 'klik', sasaran: 'tombol di Surel'});
    replies.push(says('Kuperiksa dulu.'));
    await t.agent.send(c, 'lanjut', t.ui);
    ok(asked.at(-1).messages[0].content.includes('klik tombol di Surel') && asked.at(-1).messages.filter(m => m.role === 'tool').length === 2, 'aksi yang belum pasti disebutkan');
    ok(!h.load(c.id).gone, 'masih ada'); c.gone = true; h.remove(c.id); h.save(c); eq(h.load(c.id), null, 'yang dihapus tidak muncul lagi');
    eq(fit([{role: 'user', text: 'a'}, {role: 'assistant', text: 'b'.repeat(90)}, {role: 'user', auto: true, text: 'c'}, {role: 'assistant', text: 'd'}], 100).length, 4, 'pemeriksaan otomatis tidak memecah giliran');

    // Claude Code tiruan: arahan, batas putaran, dan sesi yang hilang
    GLib.file_set_contents(`${dir}/claude`, `#!/usr/bin/env python3
import json, subprocess, sys, time
a = sys.argv; text = sys.stdin.read().split('\\n\\n[Jam pesan ini: 20')[0]; back = a[a.index('--resume') + 1] if '--resume' in a else None
def out(o): print(json.dumps(o), flush=True)
def say(t): out({'type': 'stream_event', 'event': {'type': 'message_start'}}); out({'type': 'stream_event', 'event': {'type': 'content_block_delta', 'delta': {'type': 'text_delta', 'text': t}}})
if back == 'hilang': sys.stderr.write('No conversation found with session ID: hilang'); sys.exit(1)
out({'type': 'system', 'subtype': 'init', 'session_id': back or 's1'})
s = json.loads(a[a.index('--mcp-config') + 1])['mcpServers']['veno']
p = subprocess.Popen([s['command'], *s['args']], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
def tool(name, args):
    p.stdin.write(json.dumps({'jsonrpc': '2.0', 'id': 1, 'method': 'tools/call', 'params': {'name': name, 'arguments': args}}) + '\\n'); p.stdin.flush(); return json.loads(p.stdout.readline())['result']['content'][0]['text']
if text == 'putar':
    for i in range(200): say('.'); tool('daftar_jendela', {})
out({'type': 'stream_event', 'event': {'type': 'message_start'}}); time.sleep(.1)
out({'type': 'stream_event', 'event': {'type': 'content_block_delta', 'delta': {'type': 'text_delta', 'text': text + '|' + (back or 'baru') + '|' + tool('daftar_jendela', {})[:7]}}})
if text == 'mati': tool('daftar_jendela', {}); sys.exit(1)
out({'type': 'result', 'is_error': False, 'session_id': back or 's1', 'result': 'x', 'usage': {'input_tokens': 5, 'cache_read_input_tokens': 100, 'output_tokens': 7}, 'total_cost_usd': 0.01}); p.stdin.close()
`);
    GLib.chmod(`${dir}/claude`, 0o755);
    t = setup(); t.app.programs.claude = `${dir}/claude`; t.settings.set_string('brain', 'claude');
    c = newChat('chat');
    let first = true;
    t.ui.round = () => { if (first) t.agent.steer(c, 'belok'); first = false; };
    eq(await t.agent.send(c, 'jalan', t.ui), 'belok|s1|- Termi', 'arahan menjadi pesan berikutnya di sesi yang sama');
    ok(c.messages.find(m => m.role === 'assistant').text.startsWith('jalan|baru|Ditunda'), 'alat ditunda dulu');
    eq([c.use.masuk, c.use.cache, c.use.keluar, c.claude.session, c.claude.count], [210, 200, 14, 's1', 4], 'token dan sesi Claude Code');
    c.claude.session = 'hilang';
    ok((await t.agent.send(c, 'lagi', t.ui)).includes('Pengguna: belok'), 'sesi yang hilang diganti riwayat Veno');
    t.log.length = 0;
    await t.agent.send(c, 'putar', t.ui);
    const looks = t.log.filter(l => l[0].startsWith('Melihat')).length; // batas lunak 40, batas keras 45. Putaran dan panggilan alat tiba lewat dua saluran, jadi di komputer yang sibuk batas lunaknya bisa terlambat
    ok(c.state === 'sebagian' && c.last.rounds <= 46 && looks >= 39 && looks <= 47, `batas putaran Claude Code: ${c.last.rounds} putaran, ${looks} kali melihat`);
    ok(await fails(c, 'mati', t.ui) && c.messages.at(-1).text.includes('Yang sudah dijalankan: Melihat jendela') && c.claude.count === c.messages.length, 'yang sudah dijalankan tetap diingat setelah gagal');
}

function sweep(path) {
    const f = Gio.File.new_for_path(path);
    if (f.query_file_type(Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null) === Gio.FileType.DIRECTORY) {
        const e = f.enumerate_children('standard::name', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null);
        for (let i; (i = e.next_file(null));) sweep(`${path}/${i.get_name()}`);
    }
    f.delete(null);
}
const loop = GLib.MainLoop.new(null, false);
let code = 1;
main().then(() => { print(`${n} pemeriksaan putaran kerja lolos`); code = 0; }, e => printerr(`${e}\n${e.stack}`)).finally(() => loop.quit());
loop.run();
sweep(dir);
exit(code);
