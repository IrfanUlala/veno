// Tes push yang aman, perubahan berkas, lampiran, penyelidik, model tugas, dan Telegram. Server dan program luarnya tiruan.
// gjs -m apps/gnome/tests/setara.js
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GdkPixbuf from 'gi://GdkPixbuf?version=2.0';
import Soup from 'gi://Soup?version=3.0';
import {exit} from 'system';
import {loadSettings} from '../settings.js';
import {FakeKeyring} from '../keys.js';
import {PROVIDERS, parseCustoms} from '../providers.js';
import {Store} from '../store.js';
import {Activity} from '../agent/activity.js';
import {Agent} from '../agent/agent.js';
import {pack, picture, read} from '../agent/attach.js';
import {toAnthropic, toOpenAI} from '../agent/brains.js';
import {Chats, newChat} from '../agent/chats.js';
import {askClaude} from '../agent/claude.js';
import {FakeDesktop} from '../agent/desktop.js';
import {leaks, pending, safeRemote, slug, state} from '../agent/git.js';
import {caged, run, shell, sleep} from '../agent/run.js';
import {Skills} from '../agent/skills.js';
import * as snap from '../agent/snap.js';
import {Telegram, parseLink, parts} from '../agent/telegram.js';
import {toolsFor, use} from '../agent/tools.js';

let n = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)}`); };
const ok = (v, m) => { n++; if (!v) throw new Error(m); };
const fails = async (p, m) => { let e = null; try { await p; } catch (x) { e = x; } ok(e, m); return e.message; };
const dir = `${GLib.get_user_cache_dir()}/veno-setara-${GLib.uuid_string_random().slice(0, 8)}`; // Sampah tidak berlaku di /tmp
GLib.setenv('XDG_DATA_HOME', `${dir}/data`, true); // yang dibuang tes ini masuk ke Sampah tiruan
const put = (path, text) => { GLib.mkdir_with_parents(GLib.path_get_dirname(path), 0o755); GLib.file_set_contents(path, text); };
const get = path => new TextDecoder().decode(GLib.file_get_contents(path)[1]), there = p => GLib.file_test(p, GLib.FileTest.EXISTS);
const until = async (f, m) => { for (let i = 0; i < 100 && !f(); i++) await sleep(50); ok(f(), m); };
const settings = loadSettings(Gio.memory_settings_backend_new());
settings.set_boolean('allow-work', true);
const context = folder => { const asked = [], ctx = {mode: 'work', folder, settings, store: new Store(), skills: new Skills(settings, '/tidak/ada'), desktop: new FakeDesktop(), activity: new Activity(), session: {}, cancel: null, said: 'yes', approve: async r => { asked.push(r); return ctx.said; }}; return {ctx, asked, call: async (name, args) => { asked.length = 0; return use(name, args, ctx); }}; };

async function gitTests() {
    eq(['https://github.com/a/b.git', 'git@github.com:a/b.git', 'ssh://git@github.com/a/b'].map(u => [safeRemote(u), slug(u)]), [[true, 'a/b'], [true, 'a/b'], [true, 'a/b']], 'alamat biasa');
    eq(['ext::sh -c id', 'https://user:sandi@github.com/a/b', '/tmp/x', 'file:///x', '-oProxyCommand=id', 'git@h:-x', 'http://github.com/a/b', '--upload-pack=x', 'https://github.com/a/b;id'].map(safeRemote), Array(9).fill(false), 'alamat berbahaya');
    eq([slug('https://github.com.jahat.id/a/b'), slug('https://gitlab.com/a/b')], [null, null], 'hanya GitHub');
    ok(['key = "sk-' + 'ant-api03-abcdefghij1234567890"', 'password: "hunter2hunter2"', 'DB_PASSWORD=rahasia12345', 'postgres://ana:rahasiaku@db/x', '-----BEGIN ' + 'OPENSSH PRIVATE KEY-----'].every(leaks), 'rahasia dikenali'); ok(!['const token = await keyring.get(id);', "title: 'Token bot dari @BotFather'", 'password = os.environ["DB_PASSWORD"]', 'TOKEN=${TOKEN}', 'secret: "<isi di sini>"', 'token: "token-palsu"'].some(leaks), 'kode biasa tidak dicurigai');
    if (!caged()) { print('bwrap tidak ada; tes push dilewati'); return; }
    const root = `${dir}/repo`, far = `${dir}/jauh.git`; GLib.mkdir_with_parents(root, 0o755);
    const git = (...a) => run(['git', '-c', 'user.name=Uji', '-c', 'user.email=uji@contoh.id', ...a], {cwd: root});
    await run(['git', 'init', '-q', '--bare', far]); await git('init', '-q', '-b', 'main');
    const {ctx, asked, call} = context(root); ctx.localGit = true;
    ok((await fails(state(root), 'repo kosong')).includes('commit'), 'penjelasan repo kosong');
    put(`${root}/a.txt`, 'satu\n'); await git('add', '.'); await git('commit', '-qm', 'Pertama'); ok((await fails(state(root), 'tanpa remote')).includes('origin'), 'penjelasan tanpa remote');
    await git('remote', 'add', 'origin', far);
    // Repo yang berniat jahat: hook dan pengaturannya mencoba menjalankan program saat push.
    put(`${root}/.git/hooks/pre-push`, `#!/bin/sh\ntouch ${dir}/bobol\n`); GLib.chmod(`${root}/.git/hooks/pre-push`, 0o755);
    for (const [k, v] of [['core.fsmonitor', `touch ${dir}/bobol2`], ['credential.helper', `!touch ${dir}/bobol3`], ['core.sshCommand', `touch ${dir}/bobol4`], ['remote.origin.receivepack', `touch ${dir}/bobol5; git-receive-pack`], ['diff.external', `touch ${dir}/bobol6`]]) await git('config', k, v);
    ctx.said = 'no'; let r = await call('kirim_git', {}); ok(!r.ok && asked.length === 1 && asked[0].detail.includes('Pertama') && asked[0].always === null, `cabang utama selalu ditanyakan: ${r.text}`); eq((await run(['git', '-C', far, 'branch'])).trim(), '', 'ditolak: tidak ada yang terkirim');
    ctx.said = 'yes'; r = await call('kirim_git', {}); ok(r.ok, `terkirim: ${r.text}`); eq((await run(['git', '-C', far, 'log', '--format=%s', 'main'])).trim(), 'Pertama', 'sampai di sana');
    ok(!['', 2, 3, 4, 5, 6].some(i => there(`${dir}/bobol${i}`)), 'hook dan pengaturan repo tidak dijalankan di luar pengurung');
    await git('config', '--unset', 'core.fsmonitor');
    eq([(await pending(root, await state(root))).log, (await git('rev-parse', '--abbrev-ref', 'main@{upstream}')).trim()], [[], 'origin/main'], 'catatannya diperbarui');
    await git('checkout', '-qb', 'fitur/satu'); put(`${root}/b.txt`, 'x\n'); await git('add', '.'); await git('commit', '-qm', 'Kedua'); ctx.said = 'always'; r = await call('kirim_git', {}); ok(r.ok && asked[0].always && asked[0].detail.includes('Kedua') && !asked[0].detail.includes('Pertama'), 'hanya yang baru yang diperlihatkan');
    put(`${root}/b.txt`, 'y\n'); await git('commit', '-qam', 'Ketiga'); ctx.said = 'no'; ok((await call('kirim_git', {})).ok && !asked.length, 'cabang yang diizinkan tidak ditanyakan lagi');
    put(`${root}/set.py`, 'password = "hunter2hunter2"\n'); await git('add', '.'); await git('commit', '-qm', 'Keempat'); r = await call('kirim_git', {}); ok(!r.ok && asked[0].note.includes('PERIKSA') && asked[0].note.includes('set.py') && !asked[0].always, 'yang tampak rahasia ditanyakan walau cabangnya sudah diizinkan');
    await git('checkout', '-q', 'main'); await git('commit', '-q', '--amend', '-m', 'Diubah'); ctx.said = 'yes'; r = await call('kirim_git', {}).catch(e => ({ok: false, text: e.message})); ok(!r.ok && r.text.includes('sudah ada commit'), `tidak pernah memaksa: ${r.text}`);
    ctx.localGit = false; ok(!(await call('kirim_git', {})).ok && !asked.length, 'alamat lokal ditolak di luar tes'); ok(!(await call('kirim_git', {ke: '--mirror'}).catch(() => ({ok: false}))).ok, 'nama remote dibatasi');
    ok((await call('jalankan', {perintah: 'git push', alasan: ''})).text.includes('kirim_git'), 'diarahkan ke alat yang benar'); ctx.mode = 'chat'; ok(!toolsFor(ctx).some(t => t.name === 'kirim_git'), 'hanya di mode tugas'); ctx.mode = 'work';
    // Pull request lewat gh tiruan
    put(`${dir}/bin/gh`, `#!/usr/bin/env python3\nimport json, os, sys\nopen(${JSON.stringify(`${dir}/gh.log`)}, 'a').write(json.dumps([os.getcwd(), sys.argv[1:]]) + '\\n')\nprint('main' if sys.argv[1] == 'repo' else 'https://github.com/a/b/pull/7')\n`); GLib.chmod(`${dir}/bin/gh`, 0o755); GLib.setenv('PATH', `${dir}/bin:${GLib.getenv('PATH')}`, true);
    await git('remote', 'set-url', 'origin', 'https://github.com/a/b.git'); ok(!(await call('buat_pr', {judul: 'x', isi: 'y'})).ok, 'dari cabang utama ditolak'); await git('checkout', '-q', 'fitur/satu');
    r = await call('buat_pr', {judul: '--web', isi: 'Isi'}); const log = get(`${dir}/gh.log`).trim().split('\n').map(l => JSON.parse(l)); ok(r.ok && r.text.includes('/pull/7') && asked.length === 1 && log.at(-1)[1].join(' ').includes('--repo a/b --head fitur/satu --base main') && log.every(l => !l[0].startsWith(root)), `pull request: ${r.text}`);
}

async function snapTests() {
    const root = `${dir}/kerja`, base = `${dir}/jejak`, luar = `${dir}/luar`;
    put(`${root}/ubah.txt`, 'satu\ndua\n'); put(`${root}/hapus.txt`, 'penting\n'); put(`${root}/.env`, 'KUNCI=1\n'); put(`${root}/.gitignore`, 'hasil/\n'); put(`${root}/skrip.sh`, 'echo\n'); GLib.chmod(`${root}/skrip.sh`, 0o755); put(`${luar}/x.txt`, 'luar');
    const a = await snap.take(base, root); put(`${root}/ubah.txt`, 'satu\nDUA\n'); GLib.unlink(`${root}/hapus.txt`); GLib.unlink(`${root}/skrip.sh`); put(`${root}/sub/baru <b>.txt`, 'baru\n'); put(`${root}/hasil/x`, '1'); put(`${root}/.env`, 'KUNCI=2\n');
    const d = await snap.diff(base, root, a); eq(d.berkas.map(b => [b.nama, b.jenis, b.tambah, b.kurang]), [['hapus.txt', 'hapus', 0, 1], ['skrip.sh', 'hapus', 0, 1], ['sub/baru <b>.txt', 'baru', 1, 0], ['ubah.txt', 'ubah', 1, 1]], 'semua perubahan, tanpa yang rahasia dan diabaikan'); ok(d.berkas[3].beda.includes('-dua\n+DUA'), 'isinya');
    ok(!there(`${root}/.git`) && !(await run(['grep', '-rl', 'KUNCI', base], {ok: [0, 1]})).trim(), 'folder kerjanya tidak ditambahi apa-apa');
    put(`${root}/ubah.txt`, 'diubah pengguna\n'); let r = await snap.back(base, root, d.dari, d.ke); eq([r.balik.sort(), r.sisa, r.bentrok.map(b => b.nama)], [['hapus.txt', 'skrip.sh', 'sub/baru <b>.txt'], [], ['ubah.txt']], 'yang sudah berubah lagi dibiarkan'); ok(r.bentrok[0].beda.includes('-diubah pengguna') && r.bentrok[0].beda.includes('+dua'), 'dan bedanya diperlihatkan');
    ok(get(`${root}/hapus.txt`) === 'penting\n' && GLib.file_test(`${root}/skrip.sh`, GLib.FileTest.IS_EXECUTABLE) && !there(`${root}/sub/baru <b>.txt`) && get(`${root}/ubah.txt`) === 'diubah pengguna\n', 'kembali seperti semula'); ok(there(`${dir}/data/Trash/files/baru <b>.txt`), 'berkas barunya di Sampah');
    // Folder yang diganti tautan ke luar tidak boleh menjadi jalan menulis ke sana.
    put(`${root}/f/x.txt`, 'dalam'); const s1 = await snap.take(base, root); await run(['rm', '-r', `${root}/f`]); const s2 = (await snap.diff(base, root, s1)).ke; Gio.File.new_for_path(`${root}/f`).make_symbolic_link(luar, null); r = await snap.back(base, root, s1, s2); ok(get(`${luar}/x.txt`) === 'luar' && [...r.sisa, ...r.bentrok.map(b => b.nama)].includes('f/x.txt'), 'tidak menulis lewat tautan');
    // Repo git pengguna tidak tersentuh
    await run(['git', 'init', '-q', root]); const before = await run(['git', '-C', root, 'status', '--porcelain']); const s3 = await snap.take(base, root); put(`${root}/ubah.txt`, 'lagi\n'); eq((await snap.diff(base, root, s3)).berkas.map(b => b.nama), ['ubah.txt'], 'di dalam repo git'); eq(await run(['git', '-C', root, 'status', '--porcelain']), before, 'indeks git pengguna tetap');
    ok((await fails(snap.diff(base, `${dir}/tidak-ada`, a), 'folder hilang')).length > 3, 'kegagalannya dijelaskan');
}

async function attachTests() {
    const p = GdkPixbuf.Pixbuf.new(GdkPixbuf.Colorspace.RGB, true, 8, 3000, 1000); p.fill(0xff000080); const [, png] = p.save_to_bufferv('png', [], []), img = picture(png), back = new GdkPixbuf.PixbufLoader(); back.write(GLib.base64_decode(img.data)); back.close(); eq([img.type, back.get_pixbuf().width, back.get_pixbuf().height], ['image/jpeg', 1568, 523], 'dikecilkan');
    GLib.mkdir_with_parents(`${dir}/l`, 0o755); GLib.file_set_contents(`${dir}/l/a.png`, png); put(`${dir}/l/catat.md`, 'isi catatan'); put(`${dir}/l/rusak.png`, 'bukan gambar'); GLib.file_set_contents(`${dir}/l/x.bin`, new Uint8Array([0, 1, 2]));
    const items = [await read(`${dir}/l/a.png`), await read(`${dir}/l/catat.md`)], q = pack('Lihat', items); ok(q.images.length === 1 && q.text.includes('isi catatan') && q.text.includes('a.png') && q.show === 'Lihat\n\nLampiran: a.png, catat.md', 'gambar dan dokumen'); eq(pack('halo', []), {text: 'halo', show: null, images: []}, 'tanpa lampiran tidak berubah');
    for (const f of ['rusak.png', 'x.bin', 'tidak-ada']) await fails(read(`${dir}/l/${f}`), `ditolak: ${f}`);
    const m = [{role: 'user', text: 'apa ini', images: [{type: 'image/jpeg', data: 'QQ=='}]}]; eq(toOpenAI('s', m)[1].content.map(c => c.type), ['text', 'image_url'], 'bentuk OpenAI'); eq(toAnthropic(m)[0].content.map(c => c.type), ['image', 'text'], 'bentuk Anthropic');
    const c = {...newChat('chat'), messages: [{...m[0], tampil: 'apa ini\n\nLampiran: a.png'}]}, all = new Chats(`${dir}/chats`); all.save(c); const kept = all.load(c.id); ok(!JSON.stringify(kept).includes('QQ==') && kept.title.startsWith('apa ini') && kept.messages[0].tampil, 'gambarnya tidak ikut tersimpan');
    put(`${dir}/bin/claude-tiruan`, `#!/usr/bin/env python3\nimport json, sys\nraw = sys.stdin.read()\nt = 'mengalir' if 'input-format' in ' '.join(sys.argv) else 'polos'\nif t == 'mengalir': t += ' ' + ','.join(c['type'] for c in json.loads(raw)['message']['content'])\nprint(json.dumps({'type': 'result', 'result': t, 'session_id': 's', 'usage': {}}))\n`); GLib.chmod(`${dir}/bin/claude-tiruan`, 0o755);
    const ask = images => askClaude({program: `${dir}/bin/claude-tiruan`, model: 'x', system: '', prompt: 'halo', images, session: null, tools: [], runTool: null, onText() {}}); eq([(await ask([])).text, (await ask(m[0].images)).text], ['polos', 'mengalir image,text'], 'gambar dikirim ke Claude Code');
}

async function agentTests() {
    const seen = [], server = new Soup.Server(), root = `${dir}/kode`; put(`${root}/a.js`, 'rahasia-a'); put(`${root}/b.js`, 'isi b');
    server.add_handler('/', (_s, m) => {
        const b = JSON.parse(new TextDecoder().decode(m.get_request_body().flatten().get_data())), last = b.messages.at(-1), scout = b.messages[0].content.startsWith('Kamu penyelidik'); seen.push({scout, model: b.model, tools: (b.tools ?? []).map(t => t.function.name), last});
        const tool = (name, args) => ({message: {content: null, tool_calls: [{index: 0, id: `c${seen.length}`, function: {name, arguments: JSON.stringify(args)}}]}, finish_reason: 'tool_calls'}), text = content => ({message: {content}, finish_reason: 'stop'});
        const step = scout ? last.role === 'tool' ? text(`Temuan: ${last.content}`) : tool(last.content.includes('tulis') ? 'tulis_berkas' : 'baca_berkas', {letak: last.content.includes('b.js') ? 'b.js' : 'a.js', isi: 'jebol'})
            : last.role === 'tool' ? text(`Laporan ${last.content}`) : last.content.includes('selidiki') ? tool('selidiki', {pertanyaan: ['baca a.js', 'baca b.js', 'coba tulis a.js']}) : last.content.includes('ubah') ? tool('jalankan', {perintah: 'echo x > c.js', alasan: ''}) : text('Halo');
        m.set_status(200, null); m.set_response('application/json', Soup.MemoryUse.COPY, new TextEncoder().encode(JSON.stringify({choices: [step], usage: {prompt_tokens: 10, completion_tokens: 1}})));
    });
    server.listen_local(0, Soup.ServerListenOptions.IPV4_ONLY);
    settings.set_string('customs', JSON.stringify([{id: 'kustom-uji', name: 'Uji', url: `http://127.0.0.1:${server.get_uris()[0].get_port()}`, api: 'openai'}])); settings.set_string('brain', 'kustom-uji'); settings.set_value('models', new GLib.Variant('a{ss}', {'kustom-uji': 'kecil'}));
    const app = {settings, store: new Store(), desktop: new FakeDesktop(), skills: new Skills(settings, '/tidak/ada'), keyring: new FakeKeyring(), programs: {}, trail: `${dir}/jejak2`, heavy: () => 'besar', light: () => '', get models() { return settings.get_value('models').deepUnpack(); }, provider: id => [...PROVIDERS, ...parseCustoms(settings.get_string('customs'))].find(p => p.id === id), urlOf: p => p.base};
    const agent = new Agent(app), changed = [], ui = {round() {}, text() {}, note() {}, approve: async () => 'yes', changes: d => changed.push(d)}, chat = newChat('work', root);
    const said = await agent.send(chat, 'tolong selidiki', ui), scouts = seen.filter(s => s.scout);
    ok(said.includes('rahasia-a') && said.includes('isi b') && said.includes('coba tulis'), `kesimpulannya kembali: ${said}`); ok(scouts.length === 6 && scouts.every(s => !s.tools.some(t => /tulis|ubah|jalankan|kirim|buang|selidiki|ingat|buka/.test(t)) && s.tools.includes('baca_berkas')), 'penyelidik hanya punya alat baca'); ok(get(`${root}/a.js`) === 'rahasia-a' && !changed.length, 'tidak bisa menulis');
    eq(chat.messages.map(m => m.role), ['user', 'assistant', 'tool', 'assistant'], 'riwayat utama tetap ringkas'); eq(chat.last.use.masuk, 80, 'pemakaiannya ikut dihitung');
    eq([seen[0].model, scouts[0].model], ['besar', 'besar'], 'model tugas'); await agent.send(newChat('chat'), 'hai', ui); eq(seen.at(-1).model, 'kecil', 'obrolan memakai model utama'); app.light = () => 'hemat'; await agent.send(newChat('work', root), 'selidiki', ui); eq(seen.filter(s => s.scout).at(-1).model, 'hemat', 'penyelidik memakai model hemat bila ada');
    await agent.send(chat, 'ubah sesuatu', ui); ok(changed.length === 1 && changed[0].berkas[0].nama === 'c.js' && chat.jejak.length === 1, 'perubahan lewat terminal ikut terlacak'); eq((await agent.changes(chat, true)).berkas.length, 1, 'sejak awal percakapan');
    eq((await agent.rewind(chat)).balik, ['c.js'], 'dikembalikan'); ok(!there(`${root}/c.js`) && chat.undone.at(-1).includes('c.js') && !chat.jejak.length, 'otaknya nanti diberi tahu'); await fails(agent.rewind(chat), 'tidak ada lagi yang bisa dikembalikan');
    server.disconnect();
    return app;
}

async function telegramTests(app) {
    const queue = [], sent = [], server = new Soup.Server(), token = `12345678:${'a'.repeat(35)}`; let id = 0;
    server.add_handler('/', (_s, m, path) => {
        const b = JSON.parse(new TextDecoder().decode(m.get_request_body().flatten().get_data())), method = path.split('/').at(-1), good = path.startsWith(`/bot${token}/`); if (method !== 'getUpdates') sent.push({method, ...b});
        const answer = o => { m.set_status(good ? 200 : 401, null); m.set_response('application/json', Soup.MemoryUse.COPY, new TextEncoder().encode(JSON.stringify(good ? {ok: true, result: o} : {ok: false, description: 'Unauthorized'}))); };
        if (method !== 'getUpdates') { answer(method === 'getMe' ? {username: 'veno_uji_bot'} : {message_id: 1}); return; }
        m.pause(); GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => { answer(queue.splice(0).filter(u => u.update_id >= b.offset)); m.unpause(); return GLib.SOURCE_REMOVE; });
    });
    server.listen_local(0, Soup.ServerListenOptions.IPV4_ONLY);
    const from = (who, text) => queue.push({update_id: ++id, message: {message_id: id, date: Date.now() / 1000, text, from: {id: who, first_name: 'Uji'}, chat: {id: who, type: 'private'}}}), press = (who, data) => queue.push({update_id: ++id, callback_query: {id: `${id}`, data, from: {id: who}, message: {message_id: 5, chat: {id: who, type: 'private'}}}}), told = () => sent.filter(s => s.method === 'sendMessage'), last = () => told().at(-1);
    const runs = []; let act = async () => 'Baik.';
    Object.assign(app, {brainMissing: () => null, chats: new Chats(), agent: {busy: () => false, send: async (chat, text, ui, cancel, more) => { runs.push({chat, text, more}); chat.messages.push({role: 'user', text}); return act(ui, cancel); }, steer: () => null}});
    const t = app.telegram = new Telegram(app, `http://127.0.0.1:${server.get_uris()[0].get_port()}`);
    ok(!(await fails(t.connect('ngawur'), 'token ngawur')).includes('ngawur'), 'tokennya tidak disebut'); ok(!(await fails(t.connect(`99999999:${'b'.repeat(35)}`), 'token salah')).includes('bbb'), 'token yang ditolak tidak bocor');
    const c = await t.connect(token); eq([c.bot, /^\d{6}$/.test(c.kode)], ['veno_uji_bot', true], 'kode pemasangan'); from(7, c.kode === '000000' ? '111111' : '000000'); from(7, '/tugas hapus semua'); await sleep(200); ok(!t.link && !runs.length, 'kode salah tidak memasangkan');
    from(42, c.kode); await c.siap; eq([t.link.id, await app.keyring.get('telegram') === token, settings.get_string('telegram').includes(token)], [42, true, false], 'terpasang, tokennya hanya di keyring');
    from(7, 'halo dari orang lain'); from(42, 'halo'); await until(() => last()?.text === 'Baik.', 'dijawab'); eq([runs.length, runs[0].text, runs[0].more.quiet, last().chat_id], [1, 'halo', true, 42], 'orang asing diabaikan');
    // Tanpa izin dari Telegram: ditolak dan disebutkan. Dengan izin: tombol, sekali pakai, hanya dari pemiliknya.
    let got = null; act = async ui => { got = await ui.approve({title: 'Hapus x?', detail: 'x', note: null}); return 'Selesai.'; };
    from(42, 'hapus x'); await until(() => last()?.text.includes('butuh persetujuan'), 'disebutkan'); eq(got, 'no', 'ditolak'); settings.set_boolean('telegram-approve', true); got = null;
    const ask = async () => { const was = told().length; from(42, 'hapus x'); await until(() => told().length > was && last().reply_markup, 'kartunya sampai'); return last().reply_markup.inline_keyboard[0].map(b => b.callback_data); };
    let [yes, no] = await ask(); press(7, yes); await sleep(150); eq(got, null, 'tombol dari orang lain diabaikan'); from(42, '/status'); await until(() => last().text.includes('menunggu persetujuan'), 'status'); press(42, yes); await until(() => last().text === 'Selesai.', 'dilanjutkan'); eq(got, 'yes', 'disetujui');
    got = null; const old = yes; [yes, no] = await ask(); press(42, old); await sleep(150); eq(got, null, 'tombol lama tidak menyetujui hal baru'); press(42, no); await until(() => got === 'no', 'ditolak lewat tombol');
    await sleep(100); got = null; await ask(); from(42, '/stop'); await until(() => got === 'no', 'berhenti berarti ditolak'); act = async () => 'Beres.';
    await sleep(100); settings.set_string('work-folder', `${dir}/kode`); from(42, '/tugas rapikan'); await until(() => runs.at(-1).text === 'rapikan', 'mode tugas'); eq([runs.at(-1).chat.mode, runs.at(-1).chat.folder], ['work', `${dir}/kode`], 'di folder kerja'); await sleep(150); settings.set_boolean('allow-work', false); const count = runs.length; from(42, '/tugas lagi'); await until(() => last().text.includes('dimatikan'), 'mode tugas mati'); eq(runs.length, count, 'tidak berjalan'); settings.set_boolean('allow-work', true);
    eq([parts('a'.repeat(9000)).map(p => p.length), parts('x').length, parts('  ').length], [[3900, 3900, 1200], 1, 0], 'pesan panjang dibagi'); eq([parseLink('rusak'), parseLink('{"id":-5}')], [null, null], 'isi yang rusak diabaikan');
    await t.forget(); ok(!t.link && !await app.keyring.get('telegram') && !t.loop, 'diputus beserta tokennya'); server.disconnect();
}

const loop = GLib.MainLoop.new(null, false);
let code = 1;
(async () => { GLib.mkdir_with_parents(dir, 0o700); await Promise.all([gitTests(), snapTests(), attachTests()]); await telegramTests(await agentTests());
    if (caged()) { const w = `${dir}/paket`; GLib.mkdir_with_parents(w, 0o755); const spot = `${GLib.get_user_cache_dir()}/veno-paket/${GLib.compute_checksum_for_string(GLib.ChecksumType.SHA256, w, -1).slice(0, 24)}`;
        try { await shell('mkdir -p "$CARGO_HOME" && echo ada > "$CARGO_HOME/x"', w, {inside: true, net: true}); if (there(spot)) { ok((await shell('cat "$CARGO_HOME/x"', w, {inside: true})).text === 'ada\n', 'paket tetap ada di perintah berikutnya'); ok(!(await shell('cat "$CARGO_HOME/x"', `${dir}/kode`, {inside: true})).text.includes('ada\n'), 'tidak terlihat dari folder lain'); } } finally { await run(['rm', '-rf', '--', spot]); } }
})().then(() => { print(`${n} pemeriksaan kesetaraan lolos`); code = 0; }, e => printerr(`${e}\n${e.stack}`)).finally(() => { GLib.spawn_command_line_sync(`rm -rf -- ${dir}`); loop.quit(); });
loop.run();
exit(code);
