// Halaman sambungan: server MCP dan layanan API yang boleh dipakai Veno. Token dan kuncinya disimpan di keyring.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import {parseApis, parseServers, safeUrl, splitCommand} from './agent/links.js';
import {telegramGroup} from './remote.js';
import {textRow} from './row.js';
import {bin, boxed, padded, pressed, sheet, small} from './sheet.js';

// Mengizinkan program lain memakai Veno lewat MCP.
function remoteGroup(app) {
    const g = new Adw.PreferencesGroup({title: 'Kendali dari luar', description: 'Program lain di akun Anda, misalnya Claude Code, bisa memakai Veno lewat MCP.'}), on = new Adw.SwitchRow({title: 'Izinkan kendali penuh', subtitle: 'Termasuk mengirim tugas, mengubah pengaturan, dan menyetujui izin atas nama Anda'});
    app.settings.bind('remote-control', on, 'active', Gio.SettingsBindFlags.DEFAULT);
    const how = textRow(Adw.ActionRow, {title: 'Perintah untuk Claude Code', subtitle: `claude mcp add --scope user veno -- python3 ${GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0])}/agent/kendali.py`, subtitle_lines: 4, subtitle_selectable: true});
    on.bind_property('active', how, 'visible', 2);
    g.add(on); g.add(how);
    return g;
}

const fresh = kind => `${kind}-${GLib.uuid_string_random().slice(0, 8)}`;
export class LinkPage {
    // app: VenoWindow
    constructor(app) {
        Object.assign(this, {app, rows: []});
        this.widget = new Adw.PreferencesPage();
        this.servers = new Adw.PreferencesGroup({title: 'Server MCP', description: 'Program atau alamat web yang memberi Veno alat tambahan. Program di komputer ini berjalan dengan hak Anda, jadi pasang hanya yang Anda percaya.'});
        this.apis = new Adw.PreferencesGroup({title: 'Layanan API', description: 'Veno hanya bisa memanggil alamat yang Anda daftarkan. Kuncinya tidak pernah dikirim ke otak.'});
        this.trust = new Adw.PreferencesGroup({title: 'Yang selalu diizinkan'});
        const more = (title, run) => { const g = new Adw.PreferencesGroup(); g.add(pressed(title, run, {start_icon_name: 'list-add-symbolic'})); return g; };
        for (const g of [this.servers, more('Tambah server MCP', () => this.editServer()), this.apis, more('Tambah layanan API', () => this.editApi()), this.telegram = telegramGroup(app), remoteGroup(app), this.trust]) this.widget.add(g);
        for (const k of ['mcp', 'apis', 'link-trust']) app.settings.connect(`changed::${k}`, () => this.refresh());
        this.refresh();
    }
    get _servers() { return parseServers(this.app.settings.get_string('mcp')); }
    get _apis() { return parseApis(this.app.settings.get_string('apis')); }
    _save(key, list) { this.app.settings.set_string(key, JSON.stringify(list)); }

    refresh() {
        for (const [g, r] of this.rows) g.remove(r);
        this.rows = [];
        const put = (g, r) => { this.rows.push([g, r]); g.add(r); }, none = (g, title) => put(g, new Adw.ActionRow({title, css_classes: ['dimmed']}));
        const servers = this._servers, apis = this._apis, trust = this.app.settings.get_strv('link-trust');
        for (const s of servers) {
            const row = textRow(Adw.ActionRow, {title: s.name, subtitle: s.url ?? s.command.join(' '), subtitle_lines: 2, activatable: true}), on = new Gtk.Switch({active: !!s.on, valign: Gtk.Align.CENTER, tooltip_text: `Nyalakan ${s.name}`});
            on.connect('notify::active', () => this._save('mcp', this._servers.map(q => q.id === s.id ? {...q, on: on.active} : q)));
            row.add_suffix(on); row.add_suffix(bin(`Hapus ${s.name}`, () => this._drop('mcp', this._servers, s)));
            row.connect('activated', () => this.editServer(s));
            put(this.servers, row);
        }
        for (const a of apis) {
            const row = textRow(Adw.ActionRow, {title: a.name, subtitle: a.url, activatable: true});
            row.add_suffix(bin(`Hapus ${a.name}`, () => this._drop('apis', this._apis, a)));
            row.connect('activated', () => this.editApi(a));
            put(this.apis, row);
        }
        for (const t of trust) {
            const id = /^[\w-]+/.exec(t)[0], what = t.slice(id.length + 1), name = [...servers, ...apis].find(q => q.id === id)?.name ?? 'sudah dihapus', row = textRow(Adw.ActionRow, {title: what.startsWith('GET ') ? 'Membaca data' : what.replace(/#\w+$/, ''), subtitle: name});
            row.add_suffix(bin('Cabut izinnya', () => this.app.settings.set_strv('link-trust', this.app.settings.get_strv('link-trust').filter(q => q !== t))));
            put(this.trust, row);
        }
        if (!servers.length) none(this.servers, 'Belum ada server');
        if (!apis.length) none(this.apis, 'Belum ada layanan');
        this.trust.visible = trust.length > 0;
    }

    // Kuncinya dihapus dulu; kalau gagal, catatannya dibiarkan supaya tidak ada kunci yang tertinggal tanpa pemilik.
    async _drop(key, list, item) {
        const {app} = this;
        try { await app.keyring.forget(item.id); } catch (e) { logError(e, 'Veno'); app.toast('Tokennya tidak bisa dihapus dari keyring, jadi sambungannya belum dihapus.'); return; }
        app.settings.set_strv('link-trust', app.settings.get_strv('link-trust').filter(t => !t.startsWith(`${item.id}/`) && !t.startsWith(`${item.id} `)));
        this._save(key, list.filter(q => q.id !== item.id));
    }

    _form(title, rows, hint, check) {
        const why = small('', ['error', 'caption']), s = sheet(title, padded(boxed(...rows), small(hint), why), 'Simpan', () => { s.done = save(); });
        why.visible = false;
        const save = async () => {
            const r = check();
            if (typeof r === 'string') { why.label = r; why.visible = true; return; }
            try { if (r.token) await this.app.keyring.save(r.item.id, r.token); } catch (e) { logError(e, 'Veno'); why.label = 'Keyring sistem tidak bisa dipakai. Pastikan sudah terbuka, lalu coba lagi.'; why.visible = true; return; }
            const old = r.list; this._save(r.key, old.some(q => q.id === r.item.id) ? old.map(q => q.id === r.item.id ? r.item : q) : [...old, r.item]);
            s.close();
        };
        s.dialog.focus_widget = rows[0]; s.dialog.present(this.app.win);
        return Object.assign(s, {why});
    }

    editServer(s = null) {
        const name = new Adw.EntryRow({title: 'Nama', text: s?.name ?? ''}), at = new Adw.EntryRow({title: 'Perintah atau alamat https://', text: s?.url ?? s?.command.map(c => /^[\w@%+=:,./-]+$/.test(c) ? c : GLib.shell_quote(c)).join(' ') ?? ''});
        const token = new Adw.PasswordEntryRow({title: s ? 'Token baru (kosongkan bila tidak diganti)' : 'Token (bila diminta)'}), secret = new Adw.EntryRow({title: 'Nama variabel tokennya, untuk perintah', text: s?.secret ?? ''});
        return Object.assign(this._form(s ? `Ubah ${s.name}` : 'Server MCP baru', [name, at, token, secret], 'Contoh perintah: npx -y nama-paket. Untuk server web yang meminta login di peramban, pakai: npx -y mcp-remote https://alamatnya', () => {
            const n = name.text.trim(), t = at.text.trim(), v = secret.text.trim(), web = /^https?:/i.test(t), command = web ? null : splitCommand(t), item = {id: s?.id ?? fresh('mcp'), name: n, on: s?.on ?? true, ...web ? {url: t} : {command, ...v ? {secret: v} : {}}};
            if (!n || n.includes('/')) return 'Beri nama, tanpa garis miring.';
            if (this._servers.some(q => q.name === n && q.id !== item.id)) return 'Nama itu sudah dipakai.';
            if (web && !safeUrl(t)) return 'Alamatnya harus https://, tanpa tanda tanya.';
            if (!web && !command?.length) return 'Perintahnya kosong atau tanda kutipnya belum ditutup.';
            if (!web && !GLib.find_program_in_path(command[0])) return `Program "${command[0]}" tidak ada di komputer ini.`;
            if (v && !/^[A-Za-z_]\w*$/.test(v)) return 'Nama variabelnya hanya huruf, angka, dan garis bawah.';
            if (!web && token.text.trim() && !v) return 'Isi juga nama variabel untuk tokennya.';
            return {key: 'mcp', list: this._servers, item, token: token.text.trim()};
        }), {name, at, token, secret});
    }

    editApi(a = null) {
        const name = new Adw.EntryRow({title: 'Nama', text: a?.name ?? ''}), at = new Adw.EntryRow({title: 'Alamat dasar, misalnya https://api.contoh.com/v1', text: a?.url ?? ''}), about = new Adw.EntryRow({title: 'Kegunaannya, untuk dibaca otak', text: a?.about ?? ''});
        const token = new Adw.PasswordEntryRow({title: a ? 'Kunci baru (kosongkan bila tidak diganti)' : 'Kunci (bila diminta)'}), header = new Adw.EntryRow({title: 'Nama header kuncinya (kosong: Authorization Bearer)', text: a?.header ?? ''});
        return Object.assign(this._form(a ? `Ubah ${a.name}` : 'Layanan API baru', [name, at, token, header, about], 'Membaca data bisa Anda izinkan seterusnya. Yang mengubah data selalu ditanyakan.', () => {
            const n = name.text.trim(), url = at.text.trim().replace(/\/+$/, ''), h = header.text.trim(), item = {id: a?.id ?? fresh('api'), name: n, url, header: h, about: about.text.trim().slice(0, 200)};
            if (!n) return 'Beri nama dulu.';
            if (this._apis.some(q => q.name === n && q.id !== item.id)) return 'Nama itu sudah dipakai.';
            if (!safeUrl(url)) return 'Alamatnya harus https://, tanpa tanda tanya.';
            if (h && !/^[A-Za-z][\w-]*$/.test(h)) return 'Nama headernya tidak sah.';
            if (a && a.url !== url && !token.text.trim()) return 'Alamatnya berubah, jadi isi lagi kuncinya supaya tidak terkirim ke tempat yang salah.';
            return {key: 'apis', list: this._apis, item, token: token.text.trim()};
        }), {name, at, token, header, about});
    }
}
