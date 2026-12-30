// Kendali dari luar: server MCP di soket pribadi, supaya program lain milik pengguna yang sama (misalnya Claude Code) bisa memakai Veno sepenuhnya, termasuk menjawab izin.
// Mati secara bawaan. Yang dikerjakan lewat jendela yang sama, jadi semuanya terlihat dan tercatat seperti biasa.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Graphene from 'gi://Graphene';
import Gtk from 'gi://Gtk?version=4.0';
import {serve} from './agent/claude.js';
import {B, N, S, T} from './agent/def.js';
import {sleep} from './agent/run.js';
import {folderProblem} from './agent/tools.js';

export const spot = () => `${GLib.get_user_runtime_dir()}/veno-kendali`;
const SELF = 'remote-control', LONG = 600;
const sesi = S('Nomor sesinya, dari "kirim" atau "daftar_sesi"'), detik = N(`Paling lama menunggu berapa detik, bawaan 60, paling banyak ${LONG}`);
export const TOOLS = [
    T('keadaan', 'Keadaan Veno sekarang: otak, model, sesi yang berjalan, dan izin yang menunggu.', {}),
    T('kirim', 'Mengirim pesan ke Veno. Tanpa "sesi" dimulai sesi baru: di proyek bila "folder" diisi, selain itu obrolan umum. Bila sesinya sedang bekerja, pesannya menjadi arahan di tengah jalan. Kembali saat selesai, saat butuh izin, atau setelah "detik".', {pesan: S('Pesannya, atau perintah seperti "/undo"'), folder: S('Folder proyek, letak lengkap'), sesi, detik}, ['pesan']),
    T('tunggu', 'Menunggu sebuah sesi selesai atau butuh izin, lalu mengembalikan keadaannya.', {sesi, detik}, ['sesi']),
    T('jawab_izin', 'Menjawab permintaan izin yang sedang menunggu di sebuah sesi. Sama dengan menekan tombolnya di jendela Veno.', {sesi, jawaban: S('Jawabannya', {enum: ['yes', 'always', 'no']}), detik}, ['sesi', 'jawaban']),
    T('hentikan', 'Menghentikan pekerjaan di sebuah sesi.', {sesi}),
    T('daftar_sesi', 'Sesi terbaru, dari yang paling baru dipakai.', {jumlah: N('Bawaan 20')}, []),
    T('baca_sesi', 'Isi sebuah sesi: pesan, alat yang dipakai, dan hasilnya.', {sesi, jumlah: N('Berapa pesan terakhir, bawaan 20'), panjang: N('Huruf paling banyak untuk tiap pesan, bawaan 1500')}, ['sesi']),
    T('pengaturan', 'Tanpa "nama": semua pengaturan dan nilainya. Dengan "nama" dan "nilai": mengubahnya. Nilainya ditulis seperti di gsettings, misalnya true, 5, atau \'teks\'.', {nama: S('Nama pengaturannya'), nilai: S('Nilai barunya')}, []),
    T('potret', 'Gambar jendela Veno sekarang.', {halaman: S('Buka halaman ini dulu, misalnya "work", "chat", "brain", "link", "care"')}, []),
    T('tutup', 'Menutup Veno. Pekerjaan yang berjalan dihentikan.', {yakin: B('Harus true')}),
];

export class Kendali {
    // app: VenoWindow
    constructor(app, path = spot()) { Object.assign(this, {app, path, service: null}); app.settings.connect(`changed::${SELF}`, () => this.sync()); }
    sync() { try { if (this.app.settings.get_boolean(SELF)) this.start(); else this.stop(); } catch (e) { logError(e, 'Veno'); this.app.toast('Kendali dari luar tidak bisa dinyalakan.'); } }
    start() {
        if (this.service) return;
        if (GLib.mkdir_with_parents(this.path, 0o700) !== 0) throw new Error('Tidak bisa membuat folder soket.');
        GLib.chmod(this.path, 0o700); // hanya pengguna ini yang bisa menyambung
        const at = `${this.path}/soket`;
        if (GLib.file_test(at, GLib.FileTest.EXISTS)) GLib.unlink(at); // sisa dari Veno yang mati mendadak
        const s = new Gio.SocketService();
        s.add_address(new Gio.UnixSocketAddress({path: at}), Gio.SocketType.STREAM, Gio.SocketProtocol.DEFAULT, null);
        s.connect('incoming', (_s, c) => { serve(c, TOOLS, (name, args) => this.call(name, args)).catch(e => logError(e, 'Veno')); return true; });
        s.start(); this.service = s;
    }
    stop() { if (!this.service) return; this.service.stop(); this.service.close(); this.service = null; GLib.unlink(`${this.path}/soket`); }

    async call(name, args) {
        try { if (!this.service) throw new Error('Kendali dari luar sudah dimatikan.'); return {ok: true, ...await this[`_${name}`](args ?? {})}; }
        catch (e) { return {ok: false, text: e instanceof TypeError && !Object.hasOwn(Kendali.prototype, `_${name}`) ? `Tidak ada alat bernama "${name}".` : e.message}; }
    }

    _page(id) { return [this.app.work, this.app.chat].find(p => p.threads.find(id)); }
    // Sesi yang sedang terbuka di jendela, dibuka dulu bila hanya ada di riwayat.
    _thread(id) {
        if (!this._page(id)) { if (!/^[\w-]+$/.test(id ?? '') || !this.app.chats.load(id)) throw new Error('Sesi itu tidak ada. Lihat "daftar_sesi".'); this.app.openChat(id); }
        const page = this._page(id);
        if (!page) throw new Error('Sesi itu tidak bisa dibuka.');
        return {page, t: page.threads.find(id)};
    }
    _tell(t) {
        const {chat} = t, last = chat.last, turn = chat.messages.slice(chat.messages.findLastIndex(m => m.role === 'user' && !m.auto) + 1), said = turn.findLast(m => m.role === 'assistant' && m.text)?.text ?? '';
        const files = t.cancel ? [] : [...new Set(turn.filter(m => m.role === 'assistant').flatMap(m => m.calls ?? []).filter(c => /^(tulis|ubah)_berkas$/.test(c.name)).map(c => c.args?.letak))];
        const head = {sesi: chat.id, keadaan: t.ask ? 'menunggu izin' : t.cancel ? 'berjalan' : t.state || chat.state || 'baru', ...t.ask ? {izin: t.ask} : {}, ...chat.plan?.length ? {rencana: chat.plan.map(s => `${s.status}: ${s.isi}`)} : {}, ...files.length ? {berkas: files} : {}, ...!t.cancel && last ? {putaran: last.rounds, token: last.use} : {}, ...t.failed && !t.cancel ? {galat: t.failed} : {}};
        return {text: `${JSON.stringify(head, null, 1)}${said ? `\n\n${said}` : ''}`};
    }
    async _until(t, secs) {
        for (let left = Math.max(0, Math.min(LONG, secs ?? 60)) * 10; left > 0 && t.cancel && !t.ask; left--) await sleep(100);
        if (!t.cancel) await sleep(50); // keadaan akhirnya ditulis sesaat sesudahnya
        return this._tell(t);
    }

    _keadaan() {
        const {app} = this, p = app.active, all = [app.work, app.chat].flatMap(q => q.threads.all), lack = app.brainMissing();
        return {text: JSON.stringify({otak: p?.name ?? null, model: p ? app.models[p.id] ?? null : null, siap: !lack, ...lack ? {kurang: lack} : {}, berjalan: all.filter(t => t.cancel).map(t => ({sesi: t.chat.id, judul: t.title || t.chat.title, folder: t.chat.folder, ...t.ask ? {izin: t.ask} : {}}))}, null, 1)};
    }
    async _kirim({pesan, folder = '', sesi: id = '', detik: secs}) {
        const {app} = this, text = String(pesan ?? '').trim();
        if (!text) throw new Error('Pesannya kosong.');
        const lack = app.brainMissing();
        if (lack) throw new Error(`Otaknya belum siap: ${lack}.`);
        if (id) { const {page} = this._thread(id); if (page.shown.chat.id !== id || app.talk !== page) app.openChat(id); }
        else if (folder) {
            const bad = app.settings.get_boolean('allow-work') ? folderProblem(folder) : 'Mode tugas masih dimatikan. Nyalakan "allow-work".';
            if (bad) throw new Error(bad);
            app.toProject(folder, true);
        } else { app.go('chat'); app.chat.clear(); }
        const page = app.talk, t = page.shown;
        if (t.ask) throw new Error('Sesi itu sedang menunggu izin. Jawab dulu dengan "jawab_izin".');
        t.failed = null;
        page.send({said: text});
        if (text.startsWith('/')) await Promise.race([page.done, sleep(1000 * Math.min(LONG, secs ?? 60))]);
        else if (!t.cancel) throw new Error('Pesannya tidak bisa dikirim. Lihat jendela Veno untuk sebabnya.');
        return this._until(t, secs);
    }
    _tunggu({sesi: id, detik: secs}) { return this._until(this._thread(id).t, secs); }
    async _jawab_izin({sesi: id, jawaban, detik: secs}) {
        const {t} = this._thread(id), b = t.card?.[jawaban];
        if (!t.ask || !t.card) throw new Error('Tidak ada izin yang menunggu di sesi itu.');
        if (!b) throw new Error(`Pilihannya: ${Object.keys(t.card).join(', ')}.`);
        b.emit('clicked'); await sleep(50);
        return this._until(t, secs ?? 60);
    }
    async _hentikan({sesi: id}) { const {t} = this._thread(id); if (!t.cancel) throw new Error('Sesi itu tidak sedang bekerja.'); t.cancel.cancel(); t.ask = null; return this._until(t, 15); }
    _daftar_sesi({jumlah = 20}) { return {text: JSON.stringify(this.app.chats.heads().sort((a, b) => b.at - a.at).slice(0, Math.max(1, Math.min(200, jumlah))).map(c => ({sesi: c.id, judul: c.title, jenis: c.mode === 'work' ? 'tugas' : 'obrolan', folder: c.folder, keadaan: c.state, waktu: new Date(c.at).toISOString()})), null, 1)}; }
    _baca_sesi({sesi: id, jumlah = 20, panjang = 1500}) {
        const c = this._page(id)?.threads.find(id).chat ?? (/^[\w-]+$/.test(id ?? '') ? this.app.chats.load(id) : null);
        if (!c) throw new Error('Sesi itu tidak ada. Lihat "daftar_sesi".');
        const cut = s => { const x = String(s ?? ''); return x.length > panjang ? `${x.slice(0, panjang)}\n… (${x.length - panjang} huruf lagi)` : x; };
        return {text: c.messages.slice(-Math.max(1, jumlah)).map(m => `## ${m.auto ? 'pemeriksaan otomatis' : {user: 'pengguna', assistant: 'veno', tool: `hasil ${m.name}${m.error ? ' (gagal)' : ''}`}[m.role]}\n${cut(m.text)}${(m.calls ?? []).map(k => `\n→ ${k.name} ${cut(JSON.stringify(k.args))}`).join('')}`).join('\n\n') || 'Belum ada isinya.'};
    }
    _pengaturan({nama, nilai}) {
        const s = this.app.settings, keys = s.settings_schema.list_keys();
        if (!nama) return {text: keys.sort().map(k => `${k} = ${s.get_value(k).print(false)}`).join('\n')};
        if (!keys.includes(nama)) throw new Error('Pengaturan itu tidak ada.');
        if (nilai === undefined) return {text: s.get_value(nama).print(false)};
        const key = s.settings_schema.get_key(nama);
        let v;
        try { v = GLib.Variant.parse(key.get_value_type(), String(nilai), null, null); } catch { throw new Error(`Nilainya tidak cocok. Bentuknya seperti: ${s.get_value(nama).print(false)}`); }
        if (!key.range_check(v)) throw new Error('Nilainya di luar jangkauan.');
        s.set_value(nama, v);
        return {text: `${nama} = ${s.get_value(nama).print(false)}`};
    }
    async _potret({halaman}) {
        const {win} = this.app;
        if (halaman) this.app.go(halaman);
        if (!win.get_mapped()) win.present();
        await sleep(600);
        const p = new Gtk.WidgetPaintable({widget: win}), W = win.get_width(), H = win.get_height();
        for (let i = 0; i < 20; i++) { // di antara dua bingkai gambarnya bisa kosong
            const s = new Gtk.Snapshot(); p.snapshot(s, W, H);
            const node = s.to_node();
            if (node) return {text: `Jendela Veno, ${W}x${H}.`, image: {type: 'image/png', data: GLib.base64_encode(win.get_renderer().render_texture(node, new Graphene.Rect().init(0, 0, W, H)).save_to_png_bytes().toArray())}};
            await sleep(15);
        }
        throw new Error('Jendelanya belum tergambar.');
    }
    _tutup({yakin}) { if (yakin !== true) throw new Error('Isi "yakin" dengan true.'); GLib.timeout_add(GLib.PRIORITY_DEFAULT, 300, () => { this.app.quit(); return GLib.SOURCE_REMOVE; }); return {text: 'Veno ditutup.'}; }
}
