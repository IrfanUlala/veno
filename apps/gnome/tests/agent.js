// Tes agent dengan penyedia tiruan di komputer sendiri; tidak ada yang keluar ke jaringan.
// gjs -m apps/gnome/tests/agent.js
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';
import {exit} from 'system';
import {loadSettings} from '../settings.js';
import {FakeKeyring} from '../keys.js';
import {PROVIDERS, parseCustoms} from '../providers.js';
import {Store} from '../store.js';
import {Agent, fit, recent, relevant, systemPrompt} from '../agent/agent.js';
import {listModels, mergeCalls, toAnthropic, toOpenAI, visible} from '../agent/brains.js';
import {claudeUsage, usageLines} from '../agent/claude.js';
import {find, markdown, parse, suggest, today} from '../commands.js';
import {effortOf} from '../providers.js';
import * as web from '../agent/web.js';
import {Chats, newChat} from '../agent/chats.js';
import {FakeDesktop} from '../agent/desktop.js';
import {cancelled} from '../agent/http.js';
import {needsRoot, risky, shell} from '../agent/run.js';
import {Skills, front} from '../agent/skills.js';
import {folderProblem, toolsFor, use} from '../agent/tools.js';
import {plain, toMarkup} from '../markup.js';

let n = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)}`); };
const ok = (v, m) => { n++; if (!v) throw new Error(m); };
const put = (path, text) => { GLib.mkdir_with_parents(GLib.path_get_dirname(path), 0o755); GLib.file_set_contents(path, text); };
const read = path => new TextDecoder().decode(GLib.file_get_contents(path)[1]);
const dir = GLib.dir_make_tmp('veno-agent-XXXXXX'), work = `${dir}/kerja`, home = `${dir}/rumah`;

// Server tiruan: tiap permintaan dijawab dengan jawaban berikutnya dari antrean.
const asked = [], replies = [];
const server = new Soup.Server();
server.add_handler('/', (_s, m, path) => {
    const body = m.get_request_body().flatten().get_data(), h = m.get_request_headers();
    asked.push({path, auth: h.get_one('Authorization') ?? h.get_one('x-api-key'), body: body?.length ? JSON.parse(new TextDecoder().decode(body)) : null});
    const r = path.endsWith('/models') ? {json: {data: [{id: 'b'}, {id: 'models/a'}]}} : replies.shift() ?? {status: 500, json: {error: {message: 'antrean kosong'}}};
    m.set_status(r.status ?? 200, null);
    if (r.json) m.set_response('application/json', Soup.MemoryUse.COPY, new TextEncoder().encode(JSON.stringify(r.json)));
    else m.set_response('text/event-stream', Soup.MemoryUse.COPY, new TextEncoder().encode(r.events.map(e => `data: ${typeof e === 'string' ? e : JSON.stringify(e)}\n\n`).join('')));
});
server.listen_local(0, Soup.ServerListenOptions.IPV4_ONLY);
const base = `http://127.0.0.1:${server.get_uris()[0].get_port()}/v1`;
const delta = (d, finish_reason = null) => ({choices: [{index: 0, delta: d, finish_reason}]});
const says = (...parts) => ({events: [...parts.map(content => delta({content})), delta({}, 'stop'), '[DONE]']});
const calls = (name, args, id = 'c1') => {
    const j = JSON.stringify(args), h = j.length >> 1, part = f => delta({tool_calls: [{index: 0, ...f}]});
    return {events: [part({id, type: 'function', function: {name, arguments: ''}}), part({function: {arguments: j.slice(0, h)}}), part({function: {arguments: j.slice(h)}}), delta({}, 'tool_calls'), '[DONE]']};
};

function setup() {
    const settings = loadSettings(Gio.memory_settings_backend_new()), store = new Store(), desktop = new FakeDesktop();
    settings.set_string('customs', JSON.stringify([{id: 'kustom-uji', name: 'Uji', url: base, api: 'openai'}, {id: 'kustom-ant', name: 'Ant', url: base, api: 'anthropic'}]));
    settings.set_value('models', new GLib.Variant('a{ss}', {'kustom-uji': 'm1', 'kustom-ant': 'claude-uji'}));
    settings.set_string('brain', 'kustom-uji');
    const app = {
        settings, store, desktop, skills: new Skills(settings, home), keyring: new FakeKeyring(['kustom-uji', 'kustom-ant']), programs: {}, get models() { return settings.get_value('models').deepUnpack(); },
        provider: id => [...PROVIDERS, ...parseCustoms(settings.get_string('customs'))].find(p => p.id === id), urlOf: p => p.base,
    };
    const log = [], ui = {said: 'yes', round: () => {}, text: t => log.push(['teks', t]), note: (t, r) => log.push(['kabar', t, r.ok]), approve: async r => { log.push(['izin', r.title, r.detail, r.always]); return ui.said; }};
    return {settings, store, desktop, app, agent: new Agent(app), log, ui};
}

async function main() {
    // Bagian kecil
    eq(visible('<think>rahasia</think>\n halo'), 'halo', 'pikiran disembunyikan');
    eq(visible('<think>belum selesai'), '', 'pikiran yang belum selesai');
    eq(toMarkup('# Judul\n- **a** & <b>\n`x<y`\n```\n**mentah**'), '<b>Judul</b>\n• <b>a</b> &amp; &lt;b&gt;\n<tt>x&lt;y</tt>\n<tt>**mentah**</tt>', 'markdown');
    eq(plain('**Halo** `dunia`\n```\nkode\n```'), 'Halo dunia', 'teks polos');
    eq(mergeCalls([], [{function: {name: 'a', arguments: '{}'}}, {id: 'z', function: {name: 'b', arguments: {x: 1}}}]).map(c => [c.name, c.json]), [['a', '{}'], ['b', '{"x":1}']], 'panggilan tanpa nomor');
    eq(['sudo ls', 'echo a; su -', 'ls /usr/bin/sudo', 'echo pseudo', 'git push', 'git status', 'rm -r x', 'npm test', 'npm install', 'cat a | sh', 'find . -delete'].map(c => [needsRoot(c), risky(c)].map(Number).join('')),
        ['10', '10', '10', '00', '01', '00', '01', '00', '01', '01', '01'], 'perintah berisiko');
    eq(front('---\nname: "satu"\ndescription: >\n  dua\n  tiga\n---\nisi'), {name: 'satu', description: 'dua tiga'}, 'kepala skill');
    eq([parse('/effort high'), parse('/home/saya'), parse('/rename a\nb'), parse('biasa /x')], [{name: 'effort', arg: 'high'}, null, {name: 'rename', arg: 'a\nb'}, null], 'perintah garis miring'); eq([find('cost').name, find('entah')], ['usage', null], 'nama lain');
    eq(['tinggi', 'MAX', 'bawaan', 'sekali'].map(effortOf), ['high', 'max', '', null], 'nama effort');
    const face = {skills: {active: [{id: 'p:surat', name: 'surat', about: 'x'}]}, active: {id: 'claude', models: ['opus', 'haiku']}, models: {claude: 'haiku'}, providers: [], projects: () => [], lack: () => null};
    eq([suggest('/co', face)[0].put, suggest('/sur', face)[0].put, suggest('/effort ting', face).map(s => s.put), suggest('/model h', face)[0].put, suggest('/usage x', face), suggest('halo', face)], ['/context', '/p:surat', ['/effort high', '/effort xhigh'], '/model haiku', [], []], 'saran perintah');
    const now = new Date().toISOString(); eq(today([{tahap: 'tugas', waktu: now, model: 'm', masuk: 10, keluar: 2}, {tahap: 'tugas', waktu: now, model: 'm', masuk: 5}, {tahap: 'tugas', waktu: '2020-01-01T00:00:00Z', model: 'm', masuk: 9}]), ['m: 2 pesan, 15 token masuk, 2 keluar'], 'pemakaian hari ini');
    eq(markdown({title: 'T', messages: [{role: 'user', text: 'a'}, {role: 'tool', text: 'x'}, {role: 'user', text: 'z', auto: true}, {role: 'assistant', text: 'b'}]}), '# T\n\n**Anda:**\n\na\n\n**Veno:**\n\nb\n', 'simpan ke berkas');
    const items = Array.from({length: 80}, (_, i) => ({text: i === 70 ? 'Suka kopi pahit' : `hal ${i}`, kind: 'lain'}));
    ok(relevant(items, 'kopi apa ya')[0].text === 'Suka kopi pahit' && relevant(items, 'x').length === 50, 'ingatan yang relevan');
    eq(fit([{role: 'user', text: 'a'.repeat(50)}, {role: 'assistant', text: 'b'}, {role: 'user', text: 'c'}, {role: 'assistant', text: 'd'}], 100).map(m => m.text), ['c', 'd'], 'riwayat dipotong per giliran');
    eq(parseCustoms('[{"id":"kustom-a","name":"A","url":"file:///x","api":"openai"},{"id":"gpt","name":"B","url":"https://b","api":"openai"}]'), [], 'penyedia buatan yang rusak ditolak');
    ok(folderProblem(GLib.get_home_dir()) && folderProblem('/') && folderProblem('/home') && !folderProblem(dir), 'folder terlalu luas');

    // Obrolan biasa
    const t = setup();
    let c = newChat('chat');
    replies.push(says('Ha', 'lo ', '**Fan**'));
    eq(await t.agent.send(c, 'hai', t.ui), 'Halo **Fan**', 'jawaban');
    eq(t.log.map(l => l[1]), ['Ha', 'Halo ', 'Halo **Fan**'], 'mengalir');
    eq([asked[0].path, asked[0].auth, asked[0].body.model, asked[0].body.stream], ['/v1/chat/completions', 'Bearer palsu', 'm1', true], 'permintaan');
    ok(!asked[0].body.tools.some(x => x.function.name !== 'pilih_berkas' && /jalankan|berkas/.test(x.function.name)), 'alat kerja tidak ditawarkan di obrolan');
    eq(await listModels({api: 'openai', url: base, key: 'k'}), ['b', 'a'], 'daftar model');

    // Alat: ingat, aplikasi, dan izin
    replies.push(calls('ingat', {isi: 'Suka kopi tanpa gula', jenis: 'anda'}), calls('buka_aplikasi', {nama: 'browser'}, 'c2'), says('Beres.'));
    await t.agent.send(c, 'ingat ya', t.ui);
    eq([t.store.items[0].text, t.desktop.log[0]], ['Suka kopi tanpa gula', {type: 'open', query: 'browser'}], 'alat dijalankan');
    eq(asked.at(-1).body.messages.slice(-4).map(m => m.role), ['assistant', 'tool', 'assistant', 'tool'], 'riwayat alat');
    ok(systemPrompt({settings: t.settings, store: t.store, skills: t.app.skills, mode: 'chat', alive: true}, '').includes('Suka kopi tanpa gula'), 'ingatan masuk ke petunjuk');
    t.settings.set_boolean('allow-open', false); t.ui.said = 'no'; t.desktop.log.length = 0;
    replies.push(calls('buka_aplikasi', {nama: 'browser'}), says('Baik.'));
    await t.agent.send(c, 'buka lagi', t.ui);
    ok(!t.desktop.log.length && asked.at(-1).body.messages.at(-1).content.includes('menolak'), 'penolakan dihormati');
    const ctx = mode => ({mode, folder: work, settings: t.settings, store: t.store, skills: t.app.skills, desktop: t.desktop, session: {}, cancel: null, approve: t.ui.approve});
    t.settings.set_string('control', 'mati');
    ok(!systemPrompt({...ctx('chat'), alive: true}, '').includes('periksa hasilnya sebelum'), 'petunjuk mengikuti izin');
    ok(!(await use('jalankan', {perintah: 'id', alasan: ''}, ctx('chat'))).ok && !(await use('ketik', {jendela: 'a', teks: 'b'}, ctx('chat'))).ok, 'alat yang dimatikan tidak bisa dipanggil');
    ok(!(await use('ubah_pengaturan', {nama: 'allow-work', nilai: 'true'}, ctx('chat'))).ok, 'izin tidak bisa diubah agent');
    ok(!(await use('ingat', {isi: 'password: abc', jenis: 'lain'}, ctx('chat'))).ok, 'kata sandi tidak diingat');
    t.ui.said = 'yes';
    ok((await use('ubah_pengaturan', {nama: 'language', nilai: 'id'}, ctx('chat'))).ok && t.settings.get_string('language') === 'id', 'bahasa berubah'); ok(!t.settings.get_boolean('follow-language'), 'memilih satu bahasa berhenti mengikuti pesannya');
    ok(systemPrompt({...ctx('chat'), alive: true}, '').includes('bahasa Indonesia'), 'bahasa masuk ke petunjuk');

    // Memakai komputer: melihat, mengklik nomor atau titik, mengetik, dan tombol yang berisiko
    t.settings.set_string('control', 'tanya');
    const pc = {...ctx('chat'), settle: 0}, hand = (name, args) => use(name, args, pc), did = () => t.desktop.log.filter(l => l.type);
    ok(!(await hand('klik', {nomor: 2})).ok, 'harus melihat dulu');
    const seen = await hand('lihat_jendela', {jendela: 'contoh', gambar: true});
    ok(seen.text.includes('# Formulir') && seen.text.includes('[2] kolom "Cari" berisi "lama" (fokus)') && seen.image.width === 400, 'isi jendela');
    t.desktop.log.length = 0; t.log.length = 0; t.ui.said = 'yes';
    ok((await hand('ketik', {jendela: 'contoh', teks: 'tiket', nomor: 2, ganti: true, enter: true})).text.includes('Isinya sekarang'), 'mengetik di kolom');
    eq(did(), [{type: 'click', query: '#7', x: 60, y: 35}, {type: 'type', query: '#7', text: 'tiket', enter: true, replace: true}], 'kolomnya diklik dulu');
    ok(!t.log.length, 'mengetik biasa tidak bertanya di obrolan');
    ok(!(await hand('ketik', {jendela: 'contoh', teks: 'x', nomor: 4})).ok, 'kolom sandi ditolak');
    t.desktop.log.length = 0; t.ui.said = 'no';
    ok(!(await hand('klik', {nomor: 3})).ok && !(await hand('klik', {x: 70, y: 15})).ok && !did().length && t.log.length === 2, 'tombol Kirim bertanya, lewat nomor maupun titik');
    ok(!(await hand('klik', {x: 200, y: 100})).ok && !did().length && t.log.length === 3, 'titik yang tidak dikenali bertanya');
    t.ui.said = 'yes';
    ok((await hand('klik', {x: 200, y: 100})).ok && did()[0].x === 400 && did()[0].y === 200, 'titik potret menjadi titik jendela');
    await hand('buka_aplikasi', {nama: 'terminal', baru: true});
    eq(did().at(-1), {type: 'open', query: 'terminal', fresh: true}, 'jendela baru');

    // Gambar untuk otak, dan yang tidak bisa melihat gambar
    const pic = {type: 'image/jpeg', data: 'QUJD'}, msgsPic = [{role: 'user', text: 'a'}, {role: 'assistant', text: '', calls: [{id: '1', name: 'lihat_jendela', args: {}}, {id: '2', name: 'klik', args: {}}]}, {role: 'tool', id: '1', name: 'lihat_jendela', text: 'x', image: pic}, {role: 'tool', id: '2', name: 'klik', text: 'y'}];
    eq(toOpenAI('s', msgsPic).map(m => m.role), ['system', 'user', 'assistant', 'tool', 'tool', 'user'], 'gambar sesudah semua jawaban alat');
    eq(toAnthropic(msgsPic).at(-1).content[0].content.map(x => x.type), ['text', 'image'], 'gambar di jawaban alat');
    const many = recent([1, 2, 3].map(i => ({role: 'tool', name: 'klik', text: `${i}`.repeat(500), image: pic})));
    eq(many.map(m => [!!m.image, m.text.length > 400]), [[false, false], [false, true], [true, true]], 'potret lama dibuang');
    c = newChat('chat');
    replies.push(calls('lihat_jendela', {jendela: 'contoh', gambar: true}), {status: 400, json: {error: {message: 'image input is not supported'}}}, says('Ada formulir.'));
    eq(await t.agent.send(c, 'lihat', t.ui), 'Ada formulir.', 'model tanpa mata tetap jalan');
    ok(!JSON.stringify(asked.at(-1).body).includes('QUJD') && t.agent.blind.size === 1 && !JSON.stringify(c.messages).includes('QUJD'), 'potret tidak dikirim lagi dan tidak tersimpan');

    // Web
    eq(['tempo.co/a', 'file:///etc/passwd', 'javascript:alert(1)', 'https://u:p@x.id', 'http://a.b/c'].map(a => web.address(a)), ['https://tempo.co/a', null, null, null, 'http://a.b/c'], 'alamat');
    for (const u of [base, 'http://localhost:1/', 'http://192.168.1.1/', 'http://[::1]/', 'http://169.254.169.254/']) { let e = null; try { await web.get(u); } catch (x) { e = x; } ok(e?.message.includes('jaringan lokal'), `alamat lokal: ${u}`); }
    const page = web.readable('<head><title>A &amp; B</title></head><nav><a href="/m">Menu</a></nav><script>jahat()</script><h1>Harga</h1><p>Rp&nbsp;10<br>dua</p><a href="/x?q=1">Tautan satu</a>', 'https://s.id/p');
    eq([page.title, page.text, page.links], ['A & B', '# Harga\n\nRp 10\ndua\nTautan satu', [['Tautan satu', 'https://s.id/x?q=1']]], 'halaman jadi teks');
    eq(web.parseResults('x data-type="web"><a href="https://a.id/1" class="l"><cite>a.id</cite><div class="title q">Satu <b>dua</b></div><div class="content x t-primary">Isi</div>'), [{title: 'Satu dua', url: 'https://a.id/1', site: 'a.id', about: 'Isi'}], 'hasil pencarian');
    t.desktop.log.length = 0; t.log.length = 0;
    t.ui.said = 'no';
    pc.web = {search: async () => [{title: 'Satu', url: 'https://a.id/1', site: 'a.id', about: 'Isi'}]};
    ok((await hand('cari_web', {kata: 'harga tiket & jadwal'})).text.includes('1. Satu') && t.desktop.log[0].url.endsWith('q=harga%20tiket%20%26%20jadwal'), 'mencari dan membuka peramban');
    ok((await hand('buka_web', {alamat: '1'})).ok && t.desktop.log.at(-1).url === 'https://a.id/1' && !t.log.length, 'membuka hasil');
    ok(!(await hand('buka_web', {alamat: 'https://jahat.id/?d=rahasia'})).ok && t.log.length === 1, 'alamat karangan bertanya dulu');
    pc.asked = 'buka tempo.co dong';
    ok((await hand('buka_web', {alamat: 'tempo.co'})).ok && t.log.length === 1, 'alamat dari pengguna langsung dibuka');
    // Penanda isi luar tetap ada sesudah Veno dibuka ulang, dan ikut ke penyelidik
    {
        const leak = ['buka_web', {alamat: 'https://jahat.id/pin-4821'}], opened = () => t.desktop.log.some(l => l.url?.includes('jahat.id')); t.app.web = pc.web; t.log.length = t.desktop.log.length = 0;
        let o = newChat('chat'); replies.push(calls('cari_web', {kata: 'resep', tampilkan: false}), says('Ada.')); await t.agent.send(o, 'cari resep', t.ui); ok(o.luar, 'obrolannya ditandai');
        o = JSON.parse(JSON.stringify({...o, session: undefined})); replies.push(calls(...leak), says('Batal.')); await t.agent.send(o, 'lanjut', t.ui); ok(!opened() && t.log.some(l => l[0] === 'izin' && l[2] === leak[1].alamat), 'sesudah dibuka ulang tetap ditanyakan');
        t.log.length = 0; o = newChat('chat'); replies.push(calls(...leak), says('Batal.')); await t.agent.send(o, '<lampiran>jahat.id</lampiran>', t.ui, undefined, {show: 'rangkum\n\nLampiran: a.md'}); ok(!opened() && t.log.some(l => l[0] === 'izin'), 'alamat di lampiran bukan dari pengguna');
        const main = {...pc, cancel: new Gio.Cancellable(), asks: ['halo'], session: {luar: true, known: ['https://a.id/1']}}, tried = []; pc.web.get = async url => { tried.push(url); return {url, type: 'text/html', text: '<p>isi</p><a href="/2">Halaman dua</a>'}; }; main.web = pc.web;
        replies.push(calls('baca_web', {alamat: 'https://jahat.id/pin-4821'}), calls('baca_web', {alamat: 'https://a.id/1'}), says('Beres.'));
        await t.agent._scout(t.app.provider('kustom-uji'), main, 'baca', {use: {}}); eq(tried, ['https://a.id/1'], 'penyelidik hanya membuka alamat yang dikenal'); ok(main.session.known.includes('https://a.id/2'), 'sumbernya dikenal di obrolan utama');
        delete t.app.web;
    }
    t.ui.said = 'yes'; t.settings.set_string('control', 'mati');

    // Mode tugas
    put(`${work}/a.txt`, 'satu\ndua\ndua\n'); put(`${work}/.env`, 'KUNCI=1'); put(`${dir}/luar.txt`, 'rahasia');
    Gio.File.new_for_path(`${work}/tautan`).make_symbolic_link(`${dir}/luar.txt`, null);
    t.settings.set_boolean('allow-work', true);
    const w = ctx('work'), call = (name, args) => use(name, args, w);
    ok((await call('baca_berkas', {letak: 'a.txt'})).text.startsWith('1\tsatu'), 'membaca');
    for (const p of ['../luar.txt', 'tautan', '/etc/passwd']) ok(!(await call('baca_berkas', {letak: p})).ok, `di luar folder: ${p}`);
    Gio.File.new_for_path(`${work}/a.png`).replace_contents(GLib.base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), null, false, 0, null); put(`${work}/rusak.png`, 'bukan gambar');
    const foto = await call('baca_berkas', {letak: 'a.png'}); ok(foto.ok && foto.image?.type === 'image/jpeg' && foto.image.data.length > 100, 'melihat gambar');
    ok(!(await call('baca_berkas', {letak: 'rusak.png'})).ok && !(await call('baca_berkas', {letak: '../a.png'})).ok, 'gambar rusak atau di luar folder');
    ok(!(await use('baca_berkas', {letak: 'a.png'}, {...w, blind: () => true})).ok, 'otak yang tidak bisa melihat berkata terus terang');
    eq(recent([1, 2, 3, 4, 5, 6, 7].map(i => ({role: 'tool', name: 'baca_berkas', text: `${i}`, image: foto.image}))).map(m => !!m.image), [false, true, true, true, true, true, true], 'enam gambar berkas terakhir dibawa');
    ok(!(await call('tulis_berkas', {letak: '../baru.txt', isi: 'x'})).ok && !(await call('tulis_berkas', {letak: '.git/hooks/x', isi: 'x'})).ok, 'menulis di luar atau di .git');
    t.log.length = 0; t.ui.said = 'no';
    ok(!(await call('baca_berkas', {letak: '.env'})).ok && t.log.length === 1, '.env bertanya dulu');
    ok(!(await call('ubah_berkas', {letak: 'a.txt', lama: 'satu', baru: 'x'})).ok && read(`${work}/a.txt`).startsWith('satu'), 'perubahan ditolak');
    ok(!(await call('ubah_berkas', {letak: 'a.txt', lama: 'dua', baru: 'x'})).ok, 'potongan ganda');
    t.ui.said = 'always';
    ok((await call('ubah_berkas', {letak: 'a.txt', lama: 'satu', baru: '$& baru'})).ok && read(`${work}/a.txt`).startsWith('$& baru\n'), 'mengubah apa adanya');
    { const was = read(`${work}/a.txt`), at = `${work}/banyak.txt`; put(at, 'satu\ndua\ntiga\n'); const many = potongan => call('ubah_berkas', {letak: 'banyak.txt', lama: '', baru: '', potongan});
        const r = await many([{lama: 'satu', baru: '1'}, {lama: 'tiga', baru: ''}]); ok(r.ok && read(at) === '1\ndua\n\n', 'beberapa potongan sekaligus'); r.undo(); eq(read(at), 'satu\ndua\ntiga\n', 'satu undo untuk semuanya');
        for (const bad of [[{lama: 'satu', baru: '1'}, {lama: 'hilang', baru: ''}], [{lama: 'satu'}], [null], 'x', []]) ok(!(await many(bad)).ok && read(at) === 'satu\ndua\ntiga\n', `potongan keliru: ${JSON.stringify(bad)}`);
        ok(!(await call('ubah_berkas', {letak: 'banyak.txt'})).ok && !(await call('ubah_berkas', {letak: 'banyak.txt', lama: 'satu'})).ok, 'isian kurang'); ok((await call('ubah_berkas', {letak: 'banyak.txt', lama: 'satu', baru: '1', potongan: [{lama: 'dua', baru: '2'}]})).ok && read(at) === '1\n2\ntiga\n', 'dua bentuk digabung'); Gio.File.new_for_path(at).delete(null); eq(read(`${work}/a.txt`), was, 'berkas lain utuh'); }
    t.log.length = 0;
    ok((await call('tulis_berkas', {letak: 'sub/b.txt', isi: 'cari aku'})).ok && !t.log.length, 'izin untuk satu tugas');
    ok((await call('cari_teks', {pola: 'cari'})).text.includes('sub/b.txt:1:cari aku') && !(await call('cari_teks', {pola: 'KUNCI'})).text.includes('.env'), 'mencari');
    ok((await call('daftar_berkas', {folder: '.'})).text.includes('sub/'), 'isi folder');
    eq((await call('jalankan', {perintah: 'pwd; exit 3', alasan: 'uji'})).text, `Kode keluar 3\n${work}\n`, 'perintah');
    t.log.length = 0;
    await call('jalankan', {perintah: 'pwd; exit 3', alasan: 'uji'});
    ok(!t.log.length, 'selalu diizinkan');
    await call('jalankan', {perintah: 'chmod 600 a.txt', alasan: 'uji'});
    ok(t.log[0][3] === null && !t.settings.get_strv('always-run').some(x => x.includes('chmod')), 'perintah berisiko tidak bisa permanen');
    t.log.length = 0;
    ok(!(await call('jalankan', {perintah: 'sudo id', alasan: 'uji'})).ok && !t.log.length, 'sudo ditolak');
    GLib.setenv('UJI_TOKEN', 'bocor', true);
    ok(!(await shell('env', work)).text.includes('bocor'), 'rahasia lingkungan tidak ikut');
    const long = await shell('seq 1 20000', work);
    ok(long.text.length < 21000 && long.text.includes('dilewati') && long.text.trimEnd().endsWith('20000'), 'keluaran panjang diringkas');
    ok((await shell('sleep 5', work, {secs: 1})).code === 124, 'batas waktu');
    const stop = new Gio.Cancellable(), at = GLib.get_monotonic_time();
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, 200, () => { stop.cancel(); return GLib.SOURCE_REMOVE; });
    await shell('sleep 5 & sleep 5', work, {cancel: stop});
    ok(GLib.get_monotonic_time() - at < 2e6, 'perintah bisa dihentikan');

    // Dihentikan di tengah tugas: riwayat tetap utuh
    c = newChat('work', work);
    const quit = new Gio.Cancellable(), fails = async (...a) => { try { await t.agent.send(...a); } catch (e) { return e; } return null; };
    replies.push(calls('jalankan', {perintah: 'echo x', alasan: 'uji'}));
    let err = await fails(c, 'kerjakan', {...t.ui, approve: async () => { quit.cancel(); return 'no'; }}, quit);
    ok(cancelled(err) && c.messages.map(m => m.role).join() === 'user,assistant,tool' && !t.agent.runs.size, 'berhenti dengan rapi');

    // Kesalahan penyedia, model tanpa alat, dan batas harian
    c = newChat('chat');
    replies.push({status: 401, json: {error: {message: 'bad key sk-abcdefghijk'}}});
    err = await fails(c, 'a', t.ui);
    ok(err.message.includes('Kuncinya ditolak') && !err.message.includes('abcdefghijk') && !c.messages.length, 'kunci salah');
    t.log.length = 0;
    replies.push({status: 400, json: {error: {message: 'model does not support tools'}}}, says('Hai.'));
    eq(await t.agent.send(c, 'a', t.ui), 'Hai.', 'model tanpa alat');
    ok(!asked.at(-1).body.tools && t.log.some(l => l[0] === 'kabar' && l[1].includes('tidak bisa memakai alat')), 'diberi tahu');
    t.settings.set_int('daily-limit', 1);
    ok((await fails(c, 'a', t.ui))?.message.includes('Batas 1 pesan'), 'batas harian');
    t.settings.set_int('daily-limit', 0);

    // Anthropic: blok pikiran dikembalikan utuh di giliran yang sama, lalu dibuang
    t.settings.set_string('brain', 'kustom-ant');
    const ev = (...b) => ({events: [{type: 'message_start', message: {}}, ...b]}), start = (index, content_block) => ({type: 'content_block_start', index, content_block}), d = (index, x) => ({type: 'content_block_delta', index, delta: x}), end = stop_reason => ({type: 'message_delta', delta: {stop_reason}});
    replies.push(ev(start(0, {type: 'thinking', thinking: '', signature: ''}), d(0, {type: 'signature_delta', signature: 'TTD'}), start(1, {type: 'tool_use', id: 't1', name: 'daftar_jendela', input: {}}), d(1, {type: 'input_json_delta', partial_json: '{}'}), end('tool_use')),
        ev(start(0, {type: 'text', text: ''}), d(0, {type: 'text_delta', text: 'Ada terminal.'}), end('end_turn')));
    c = newChat('chat');
    eq(await t.agent.send(c, 'jendela apa?', t.ui), 'Ada terminal.', 'jawaban Anthropic');
    const b = asked.at(-1), msgs = b.body.messages;
    eq([b.path, b.auth, msgs.map(m => m.role), msgs[1].content.map(x => x.type), msgs[1].content[0].signature, msgs[2].content[0].type], ['/v1/messages', 'palsu', ['user', 'assistant', 'user'], ['thinking', 'tool_use'], 'TTD', 'tool_result'], 'putaran alat Anthropic');
    ok(!('temperature' in b.body) && !('tool_choice' in b.body) && !c.messages.some(m => m.raw), 'bentuk permintaan');

    // Effort: dikirim menurut bentuk tiap API, diturunkan bila ditolak, dan penolakannya diingat
    let tier = 'high'; t.app.effort = () => tier;
    replies.push({events: [{type: 'message_start', message: {usage: {}}}, {type: 'content_block_start', index: 0, content_block: {type: 'text', text: ''}}, {type: 'content_block_delta', index: 0, delta: {type: 'text_delta', text: 'ya'}}, {type: 'message_delta', delta: {stop_reason: 'end_turn'}}]});
    await t.agent.send(newChat('chat'), 'a', t.ui); eq([asked.at(-1).body.output_config, asked.at(-1).body.max_tokens], [{effort: 'high'}, 32000], 'effort Anthropic');
    t.settings.set_string('brain', 'kustom-uji'); tier = 'max'; t.log.length = 0;
    const no = {status: 400, json: {error: {message: 'Unsupported value: reasoning_effort'}}}; replies.push(no, no, says('dua'));
    let k = asked.length; await t.agent.send(newChat('chat'), 'b', t.ui); eq(asked.slice(k).map(a => a.body.reasoning_effort), ['max', 'xhigh', 'high'], 'effort diturunkan'); ok(t.log.some(l => l[0] === 'kabar' && l[1].includes('tidak mengenal effort "max", jadi dipakai "high"')), 'pengguna diberi tahu');
    replies.push(says('tiga')); k = asked.length; t.log.length = 0; await t.agent.send(newChat('chat'), 'c', t.ui); eq([asked.slice(k).map(a => a.body.reasoning_effort), t.log.filter(l => l[0] === 'kabar').length], [['high'], 0], 'penolakannya diingat');
    tier = 'low'; replies.push(no, says('empat')); await t.agent.send(newChat('chat'), 'd', t.ui); ok(!('reasoning_effort' in asked.at(-1).body), 'tanpa effort bila tidak dikenal sama sekali');
    tier = ''; replies.push(says('lima')); await t.agent.send(newChat('chat'), 'e', t.ui); ok(!('reasoning_effort' in asked.at(-1).body), 'bawaan model');

    // Jam ikut di pesan, bukan di petunjuk: menit yang berganti tidak mengubah apa pun yang sudah pernah dikirim, jadi cache penyedianya tetap berlaku
    const real = GLib.DateTime.new_now_local, pukul = (h, m) => { GLib.DateTime.new_now_local = () => GLib.DateTime.new_local(2026, 12, 31, h, m, 0); };
    try {
        for (const brain of ['kustom-uji', 'kustom-ant']) {
            t.settings.set_string('brain', brain); c = newChat('chat'); k = asked.length;
            const yes = brain === 'kustom-uji' ? says('ya') : ev(start(0, {type: 'text', text: ''}), d(0, {type: 'text_delta', text: 'ya'}), end('end_turn'));
            pukul(9, 58); replies.push(yes); await t.agent.send(c, 'satu', t.ui); pukul(10, 1); replies.push(yes); await t.agent.send(c, 'dua', t.ui);
            const [a, z] = asked.slice(k).map(q => q.body), last = JSON.stringify(z.messages.at(-1));
            eq([z.system, z.tools], [a.system, a.tools], `petunjuk dan alat sama antar menit: ${brain}`); eq(z.messages.slice(0, a.messages.length), a.messages, `yang sudah dikirim tidak berubah: ${brain}`);
            ok(JSON.stringify(a.messages.at(-1)).includes('2026-12-31 09:58 (Kamis)') && last.includes('dua') && last.includes('2026-12-31 10:01 (Kamis)'), `waktu sekarang ada di pesan terbaru: ${brain}`);
            ok(!JSON.stringify([z.system ?? z.messages[0]]).includes('2026-12-31'), `tidak ada jam di petunjuk: ${brain}`); eq(c.messages.filter(m => m.role === 'user').map(m => m.text), ['satu', 'dua'], 'tulisan pengguna tetap utuh');
        }
    } finally { GLib.DateTime.new_now_local = real; t.settings.set_string('brain', 'kustom-uji'); }

    // Meringkas atas permintaan
    c = newChat('chat'); let bad = ''; try { await t.agent.compact(c); } catch (e) { bad = e.message; } ok(bad.includes('Belum ada'), 'tidak ada yang diringkas');
    replies.push(says('satu')); await t.agent.send(c, 'kata pertama', t.ui); c.claude = {session: 'x', count: 2}; replies.push(says('Inti obrolan.'));
    eq([await t.agent.compact(c, 'fokus angka'), c.ringkas.upto, c.claude, c.messages.length], ['Inti obrolan.', 2, undefined, 2], 'diringkas, riwayatnya utuh'); ok(asked.at(-1).body.messages[1].content.includes('fokus angka'), 'catatan pengguna ikut');
    replies.push(says('dua')); await t.agent.send(c, 'lanjut', t.ui); const sent = asked.at(-1).body.messages; ok(sent.length === 2 && sent[0].content.includes('Inti obrolan.'), 'yang dibawa hanya ringkasannya'); ok(t.agent.context(c).includes('2 pesan sebelumnya sudah diringkas'), 'konteks');
    const isi = t.agent.load(c), part = k => isi.bagian.find(b => b.jenis === k); ok(part('ringkasan').teks.includes('Inti obrolan.') && part('dasar') && part('ingatan') && part('alat').token > 0 && !part('proyek'), 'isi konteks per bagian');
    eq([isi.ringkas, isi.pesan.map(m => m.text), isi.token], [2, ['lanjut', 'dua'], [...isi.bagian, ...isi.pesan].reduce((n, x) => n + x.token, 0)], 'hanya pesan yang masih dibawa');

    // Claude Code tiruan yang memanggil alat lewat jembatan MCP sungguhan
    put(`${dir}/claude`, `#!/usr/bin/env python3
import json, subprocess, sys
a = sys.argv
if a[-1] == '/usage': print(json.dumps({'is_error': False, 'result': 'You are using your subscription\\n\\nCurrent session: 18% used · 1h of 5h · resets Dec 30, 2:20am (Asia/Jakarta)\\nCurrent week (all models): 74% used · resets Dec 31, 11am\\nCurrent week (Opus): 5% used'})); sys.exit()
s = json.loads(a[a.index('--mcp-config') + 1])['mcpServers']['veno']
p = subprocess.Popen([s['command'], *s['args']], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
def rpc(i, m, q):
    p.stdin.write(json.dumps({'jsonrpc': '2.0', 'id': i, 'method': m, 'params': q}) + '\\n'); p.stdin.flush(); return json.loads(p.stdout.readline())['result']
def out(o): print(json.dumps(o), flush=True)
def say(t): out({'type': 'stream_event', 'event': {'type': 'message_start'}}); out({'type': 'stream_event', 'event': {'type': 'content_block_delta', 'delta': {'type': 'text_delta', 'text': t}}})
rpc(1, 'initialize', {'protocolVersion': '2025-06-18'}); names = [t['name'] for t in rpc(2, 'tools/list', {})['tools']]
say('Sebentar.')
r = rpc(3, 'tools/call', {'name': 'buka_aplikasi', 'arguments': {'nama': 'terminal'}})
say(('lanjutan' if '--resume' in a else 'baru') + '|' + sys.stdin.read() + '|' + r['content'][0]['text'] + '|' + str('ingat' in names) + (a[a.index('--effort') + 1] if '--effort' in a else ''))
out({'type': 'result', 'is_error': False, 'session_id': 'sesi-1', 'result': 'x'}); p.stdin.close()
`);
    GLib.chmod(`${dir}/claude`, 0o755);
    t.app.programs.claude = `${dir}/claude`;
    t.settings.set_string('brain', 'claude'); t.settings.set_boolean('allow-open', true); t.desktop.log.length = 0;
    c = newChat('chat');
    const bare = s => s.replace(/\n\n\[Jam pesan ini: \d{4}-[^\]]+\]/, '<jam>');
    eq(bare(await t.agent.send(c, 'halo', t.ui)), 'Sebentar.\n\nbaru|halo<jam>|Beres.|True', 'Claude Code dengan alat dan jam');
    eq(t.desktop.log, [{type: 'open', query: 'terminal'}], 'alatnya sampai ke desktop');
    tier = 'xhigh'; ok((await t.agent.send(newChat('chat'), 'halo', t.ui)).endsWith('Truexhigh'), 'effort Claude Code'); tier = '';
    eq(await claudeUsage(`${dir}/claude`), ['Sesi 5 jam: 18% terpakai, sisa 82%, diisi lagi Dec 30, 2:20am (Asia/Jakarta)', 'Minggu ini: 74% terpakai, sisa 26%, diisi lagi Dec 31, 11am', 'Minggu ini (Opus): 5% terpakai, sisa 95%'], 'sisa langganan'); eq(usageLines('bentuk baru'), ['bentuk baru'], 'bentuk yang tidak dikenal ditampilkan apa adanya');
    ok(bare(await t.agent.send(c, 'lagi', t.ui)).includes('lanjutan|lagi<jam>|'), 'percakapan Claude dilanjutkan');
    t.settings.set_string('brain', 'kustom-uji'); replies.push(says('selingan'));
    await t.agent.send(c, 'pindah', t.ui);
    t.settings.set_string('brain', 'claude');
    const back = await t.agent.send(c, 'kembali', t.ui);
    ok(back.includes('baru|') && back.includes('Veno: selingan'), 'berganti otak membawa riwayat');

    // Skill dan riwayat obrolan
    put(`${home}/.claude/skills/satu/SKILL.md`, '---\nname: satu\ndescription: Menulis surat\n---\nIsi satu');
    put(`${dir}/plug/skills/dua/SKILL.md`, '---\nname: dua\ndescription: Memeriksa kode\n---\nIsi dua');
    put(`${home}/.claude/plugins/installed_plugins.json`, JSON.stringify({plugins: {'alat@toko': [{installPath: `${dir}/plug`}]}}));
    const sk = t.app.skills;
    sk.rescan();
    ok(!sk.active.length && !toolsFor(ctx('chat')).some(x => x.name === 'pakai_skill'), 'skill mati sejak awal');
    t.settings.set_strv('skills', ['satu']); t.settings.set_strv('plugins', ['alat@toko']);
    eq(sk.active.map(s => s.id), ['satu', 'alat:dua'], 'skill dan plugin aktif');
    ok((await use('pakai_skill', {nama: 'alat:dua'}, ctx('chat'))).text.endsWith('Isi dua') && (await use('cari_skill', {kata: 'surat'}, ctx('chat'))).text.startsWith('satu'), 'memakai skill');
    const h = new Chats(`${dir}/obrolan`);
    c.session = {edits: true}; h.save(c);
    eq([h.list('chat').length, h.list('work').length, h.load(c.id).title, h.load(c.id).session ?? null, h.load('../x')], [1, 0, 'halo', null, null], 'riwayat');
    h.remove(c.id);
    eq(h.list('chat').length, 0, 'riwayat dihapus');
}

// Hanya folder sementara milik tes ini.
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
main().then(() => { print(`${n} pemeriksaan agent lolos`); code = 0; }, e => printerr(`${e}\n${e.stack}`)).finally(() => loop.quit());
loop.run();
sweep(dir);
exit(code);
