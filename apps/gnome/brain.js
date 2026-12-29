// Halaman otak: satu penyedia aktif, masing-masing dengan alamat, kunci, dan modelnya sendiri.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import {textRow} from './row.js';
import {APIS, EFFORTS, cleanUrl, modelOf, validUrl} from './providers.js';
import {listModels} from './agent/brains.js';
import {take} from './agent/find.js';
import {padded, sheet} from './sheet.js';

const VOICES = {kita: 'Kita, dingin dan jenaka', ramah: 'Ramah', singkat: 'Singkat saja'};
const up = s => s[0].toUpperCase() + s.slice(1);

export class BrainPage {
    // app: VenoWindow
    constructor(app) {
        Object.assign(this, {app, rows: {}, group: null});
        this.widget = new Adw.PreferencesPage();
        const top = new Adw.PreferencesGroup(), find = new Adw.ButtonRow({title: 'Cari yang sudah ada di laptop ini', start_icon_name: 'system-search-symbolic'});
        find.connect('activated', () => this.import());
        top.add(find);
        this.widget.add(top);

        this.holder = new Adw.PreferencesGroup({title: 'Penyedia', description: 'Pilih satu sebagai otak. Obrolan dan ingatan yang relevan dikirim ke penyedia yang aktif.'});
        this.widget.add(this.holder);
        const more = new Adw.PreferencesGroup(), add = new Adw.ButtonRow({title: 'Tambah penyedia lain', start_icon_name: 'list-add-symbolic'});
        add.connect('activated', () => this.editCustom());
        more.add(add);
        this.widget.add(more);

        const talk = new Adw.PreferencesGroup({title: 'Cara bicara dan batas'});
        const ids = Object.keys(VOICES), voice = new Adw.ComboRow({title: 'Gaya bicara', model: Gtk.StringList.new(Object.values(VOICES)), selected: ids.indexOf(app.settings.get_string('voice'))});
        voice.connect('notify::selected', () => app.settings.set_string('voice', ids[voice.selected]));
        const limit = Adw.SpinRow.new_with_range(0, 1000, 10);
        limit.title = 'Batas pesan per hari'; limit.subtitle = 'Mencegah tagihan membengkak. 0 berarti tanpa batas.';
        app.settings.bind('daily-limit', limit, 'value', Gio.SettingsBindFlags.DEFAULT);
        const cap = Adw.SpinRow.new_with_range(0, 5000, 50);
        cap.title = 'Batas token per pesan, dalam ribuan'; cap.subtitle = 'Tugas panjang berhenti dulu di batas ini. 0 berarti tanpa batas. Tidak berlaku untuk Claude Code.';
        app.settings.bind('task-tokens', cap, 'value', Gio.SettingsBindFlags.DEFAULT);
        this.spare = new Adw.ComboRow({title: 'Otak cadangan', subtitle: 'Dipakai hanya saat otak utama sedang terganggu. Obrolannya ikut dikirim ke sana.'});
        this.spare.connect('notify::selected', () => { if (!this._filling && this.spareIds) app.settings.set_string('backup-brain', this.spareIds[this.spare.selected] ?? ''); });
        this.light = textRow(Adw.ActionRow, {title: 'Model hemat', activatable: true}); this.light.add_suffix(new Gtk.Image({icon_name: 'go-next-symbolic'}));
        this.light.connect('activated', () => { if (app.active) this.pickModel(app.active, 'light'); });
        this.heavy = textRow(Adw.ActionRow, {title: 'Model untuk pekerjaan proyek', activatable: true}); this.heavy.add_suffix(new Gtk.Image({icon_name: 'go-next-symbolic'}));
        this.heavy.connect('activated', () => { if (app.active) this.pickModel(app.active, 'heavy'); });
        const tiers = ['', ...Object.keys(EFFORTS)];
        this.tiers = tiers;
        this.effort = new Adw.ComboRow({title: 'Effort', model: Gtk.StringList.new(['Bawaan model', ...Object.values(EFFORTS)])});
        this.effort.connect('notify::selected', () => { if (!this._filling && app.active) app.setEffort(app.active.id, tiers[this.effort.selected] ?? ''); });
        for (const r of [voice, this.effort, limit, cap, this.spare, this.heavy, this.light]) talk.add(r);
        this.widget.add(talk);
        this.build();
    }

    build() {
        for (const {row} of Object.values(this.rows)) this.holder.remove(row);
        this.rows = {};
        const {app} = this;
        let first = null;
        for (const p of app.providers) {
            const radio = new Gtk.CheckButton({valign: Gtk.Align.CENTER, tooltip_text: `Jadikan ${p.name} sebagai otak`});
            if (first) radio.group = first; else first = radio;
            const row = textRow(Adw.ExpanderRow, {title: p.name, subtitle: p.about}), state = new Gtk.Label({css_classes: ['caption'], valign: Gtk.Align.CENTER});
            row.add_prefix(radio); row.add_suffix(state);
            radio.connect('toggled', () => { if (radio.active) { app.settings.set_string('brain', p.id); if (app.lack(p)) row.expanded = true; } });
            this.rows[p.id] = {row, radio, state, p};
            if (p.url) this._url(p, row);
            if (p.key !== 'none') this._key(p, row);
            const model = textRow(Adw.ActionRow, {title: 'Model', activatable: true});
            model.add_suffix(new Gtk.Image({icon_name: 'go-next-symbolic'}));
            model.connect('activated', () => this.pickModel(p));
            row.add_row(model);
            this.rows[p.id].model = model;
            if (p.id === '9router') {
                const b = this.rows[p.id].start = new Adw.ButtonRow({title: 'Nyalakan 9router'});
                b.connect('activated', () => app.startRouter());
                row.add_row(b);
            }
            if (p.custom) {
                const edit = new Adw.ButtonRow({title: 'Ubah nama, alamat, atau jenisnya'}), del = new Adw.ButtonRow({title: 'Hapus penyedia ini'});
                del.add_css_class('destructive-action');
                edit.connect('activated', () => this.editCustom(p)); del.connect('activated', () => this._drop(p));
                row.add_row(edit); row.add_row(del);
            }
            this.holder.add(row);
        }
        this.none = new Gtk.CheckButton({group: first}); // tombol bayangan: keadaan "belum memilih"
        this.refresh();
    }

    _url(p, row) {
        const {settings} = this.app, e = new Adw.EntryRow({title: 'Alamat', text: settings.get_string(p.url), show_apply_button: true, input_purpose: Gtk.InputPurpose.URL});
        e.connect('changed', () => e.remove_css_class('error'));
        e.connect('apply', () => {
            const u = cleanUrl(e.text);
            if (validUrl(u)) settings.set_string(p.url, u);
            else { e.add_css_class('error'); this.app.toast('Alamat harus diawali http:// atau https://'); }
        });
        row.add_row(e);
    }

    _key(p, row) {
        const e = new Adw.PasswordEntryRow({show_apply_button: true});
        const del = new Gtk.Button({icon_name: 'user-trash-symbolic', tooltip_text: `Hapus kunci ${p.name}`, valign: Gtk.Align.CENTER, css_classes: ['flat']});
        e.add_suffix(del);
        const run = async (work, on, done) => {
            e.sensitive = false;
            try { await work(); this.app.setKey(p.id, on); this.app.toast(done); }
            catch (err) { logError(err, 'Veno'); this.app.toast('Keyring sistem tidak bisa dipakai. Pastikan sudah terbuka, lalu coba lagi.'); }
            finally { e.sensitive = true; }
        };
        e.connect('apply', () => {
            const key = e.text.trim();
            if (key) run(async () => { await this.app.keyring.save(p.id, key); e.text = ''; }, true, `Kunci ${p.name} tersimpan di keyring`);
        });
        del.connect('clicked', () => run(() => this.app.keyring.forget(p.id), false, `Kunci ${p.name} dihapus`));
        Object.assign(this.rows[p.id], {key: e, del});
        row.add_row(e);
    }

    refresh() {
        const {app} = this, active = app.settings.get_string('brain');
        if (!this.rows[active]) this.none.active = true;
        this._filling = true;
        const others = app.providers.filter(p => p.id !== active), sign = JSON.stringify(others.map(p => [p.id, p.name]));
        // Mengganti isi daftarnya dari dalam sinyal pilihannya sendiri membuat GTK mogok, jadi hanya bila memang berubah.
        if (this._spareSign !== sign) { this._spareSign = sign; this.spareIds = ['', ...others.map(p => p.id)]; this.spare.model = Gtk.StringList.new(['Tidak ada', ...others.map(p => p.name)]); }
        const at = Math.max(0, this.spareIds.indexOf(app.settings.get_string('backup-brain')));
        if (this.spare.selected !== at) this.spare.selected = at;
        const tier = Math.max(0, this.tiers.indexOf(app.active ? app.effort(active) : ''));
        if (this.effort.selected !== tier) this.effort.selected = tier;
        this._filling = false;
        this.effort.visible = !!app.active; this.effort.subtitle = `Seberapa dalam ${app.active?.name ?? 'modelnya'} berpikir. Lebih tinggi lebih teliti, tetapi lebih lambat dan boros.`;
        this.heavy.visible = !!app.active; this.heavy.subtitle = `Dipakai di dalam proyek. ${app.heavy(active) || 'Sama dengan model utama'}`;
        this.light.visible = !!app.active; this.light.subtitle = `Untuk meringkas percakapan panjang dan menyelidik. ${app.light(active) || 'Sama dengan model utama'}`;
        for (const {row, radio, state, p, key, del, model, start} of Object.values(this.rows)) {
            const on = p.id === active, lack = app.lack(p);
            if (on && !radio.active) radio.active = true;
            state.label = lack ? up(lack) : on ? 'Aktif' : 'Siap diaktifkan';
            state.css_classes = ['caption', lack ? on ? 'warning' : 'dimmed' : on ? 'accent' : 'dimmed'];
            row.remove_css_class('aktif'); if (on) row.add_css_class('aktif');
            model.subtitle = modelOf(p, app.models) || 'Belum dipilih';
            if (start) start.visible = !!app.programs['9router'];
            if (!key) continue;
            const has = !!app.has[p.id];
            del.visible = has;
            key.title = has ? 'Kunci tersimpan. Isi untuk mengganti' : p.key === 'optional' ? 'Token atau kunci API (bila diminta)' : 'Kunci API';
        }
    }

    // Daftar model diambil langsung dari penyedianya; nama apa pun juga bisa ditulis sendiri.
    // kind: kosong untuk model utama, 'light' untuk model hemat, 'heavy' untuk model di dalam proyek.
    pickModel(p, kind = '') {
        const {app} = this, now = () => kind ? app[kind](p.id) : modelOf(p, app.models), set = name => kind === 'light' ? app.setLight(p.id, name) : kind ? app.setHeavy(p.id, name) : app.setModel(p.id, name), search = new Gtk.SearchEntry({placeholder_text: 'Cari atau tulis nama model'}), list = new Gtk.ListBox({css_classes: ['boxed-list'], selection_mode: Gtk.SelectionMode.NONE});
        const status = new Gtk.Label({wrap: true, xalign: 0, css_classes: ['caption', 'dimmed'], label: 'Mengambil daftar model…'});
        const s = sheet(`${{light: 'Model hemat', heavy: 'Model tugas'}[kind] ?? 'Model'} ${p.name}`, padded(search, status, new Gtk.ScrolledWindow({child: list, vexpand: true, hscrollbar_policy: Gtk.PolicyType.NEVER})), null);
        s.dialog.content_height = 560; s.dialog.focus_widget = search;
        let all = p.models ?? [];
        const fill = () => {
            list.remove_all();
            const q = search.text.trim(), found = all.filter(m => m.toLowerCase().includes(q.toLowerCase()));
            const put = (title, name) => {
                const r = textRow(Adw.ActionRow, {title, activatable: true});
                if (name === now()) r.add_suffix(new Gtk.Image({icon_name: 'object-select-symbolic'}));
                r.connect('activated', () => { set(name); s.close(); });
                list.append(r);
            };
            if (kind && !q) put('Sama dengan model utama', '');
            for (const m of found.slice(0, 100)) put(m, m);
            if (q && !all.includes(q)) put(`Pakai "${q}"`, q);
            list.visible = !!list.get_first_child();
        };
        search.connect('search-changed', fill);
        s.ready = (async () => {
            if (p.models) { status.label = 'Nama lengkap model juga bisa ditulis sendiri.'; fill(); return; }
            try {
                all = (await listModels(await app.agent.config(p))).sort();
                status.label = all.length ? `${all.length} model tersedia.` : 'Penyedianya tidak memberi daftar model. Tulis sendiri namanya.';
            } catch (e) {
                all = app.found?.find(f => f.brain === p.id)?.suggest ?? [];
                status.label = `${e.message} ${all.length ? 'Yang tampil adalah hasil pemindaian laptop.' : 'Anda tetap bisa menulis namanya sendiri.'}`;
            }
            fill();
        })();
        fill();
        s.dialog.present(app.win);
        return {...s, search, list, status};
    }

    // Penyedia buatan sendiri: nama, alamat, token, dan jenis API-nya.
    editCustom(p = null) {
        const {app} = this, ids = Object.keys(APIS), list = new Gtk.ListBox({css_classes: ['boxed-list'], selection_mode: Gtk.SelectionMode.NONE});
        const name = new Adw.EntryRow({title: 'Nama', text: p?.name ?? '', activates_default: true}), url = new Adw.EntryRow({title: 'Alamat, misalnya https://contoh.com/v1', text: p?.base ?? '', input_purpose: Gtk.InputPurpose.URL, activates_default: true});
        const token = new Adw.PasswordEntryRow({title: p && app.has[p.id] ? 'Token tersimpan. Isi untuk mengganti' : 'Token (bila diminta)', activates_default: true});
        const api = new Adw.ComboRow({title: 'Jenis API', model: Gtk.StringList.new(Object.values(APIS)), selected: Math.max(0, ids.indexOf(p?.api))});
        for (const r of [name, url, token, api]) list.append(r);
        const why = new Gtk.Label({wrap: true, xalign: 0, css_classes: ['error', 'caption'], visible: false}), bad = t => { why.label = t; why.visible = true; };
        const s = sheet(p ? `Ubah ${p.name}` : 'Penyedia baru', padded(list, new Gtk.Label({label: 'Hampir semua penyedia memakai jenis OpenAI. Token disimpan di keyring sistem.', wrap: true, xalign: 0, css_classes: ['caption', 'dimmed']}), why), 'Simpan', () => { s.done = save(); });
        const save = async () => {
            const u = cleanUrl(url.text), n = name.text.trim(), t = token.text.trim();
            if (!n) return bad('Beri nama dulu.');
            if (!validUrl(u)) return bad('Alamat harus diawali http:// atau https://');
            if (t && u.startsWith('http://') && !/^http:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u)) return bad('Token tidak dikirim lewat http:// ke internet karena bisa disadap. Pakai https://');
            const id = p?.id ?? `kustom-${GLib.uuid_string_random().slice(0, 8)}`;
            try { if (t) { await app.keyring.save(id, t); app.has[id] = true; } } catch (e) { logError(e, 'Veno'); return bad('Keyring sistem tidak bisa dipakai. Pastikan sudah terbuka, lalu coba lagi.'); }
            const item = {id, name: n, url: u, api: ids[api.selected]}, old = app.customs;
            app.saveCustoms(p ? old.map(c => c.id === id ? item : c) : [...old, item]);
            s.close();
            const now = app.provider(id);
            if (!modelOf(now, app.models)) this.pickModel(now);
        };
        s.dialog.focus_widget = name;
        s.dialog.present(app.win);
        return Object.assign(s, {name, url, token, api, why});
    }

    _drop(p) {
        const d = new Adw.AlertDialog({heading: `Hapus ${p.name}?`, body: 'Alamat dan tokennya ikut dihapus.', close_response: 'no', default_response: 'no'});
        d.add_response('no', 'Batal'); d.add_response('yes', 'Hapus');
        d.set_response_appearance('yes', Adw.ResponseAppearance.DESTRUCTIVE);
        d.connect('response', async (_d, r) => {
            if (r !== 'yes') return;
            const {app} = this;
            try { await app.keyring.forget(p.id); } catch (e) { logError(e, 'Veno'); app.toast('Tokennya tidak bisa dihapus dari keyring. Penyedianya belum dihapus.'); return; }
            delete app.has[p.id];
            if (app.settings.get_string('brain') === p.id) app.settings.set_string('brain', '');
            if (app.settings.get_string('backup-brain') === p.id) app.settings.set_string('backup-brain', '');
            app.saveCustoms(app.customs.filter(c => c.id !== p.id));
        });
        d.present(this.app.win);
    }

    // Menawarkan otak yang sudah dikonfigurasi di laptop. Kunci baru disalin setelah dipilih.
    import() {
        const {app} = this, list = new Gtk.ListBox({css_classes: ['boxed-list'], selection_mode: Gtk.SelectionMode.NONE, visible: false});
        const status = new Gtk.Label({label: 'Memindai…', wrap: true, xalign: 0, css_classes: ['dimmed']});
        const s = sheet('Ditemukan di laptop ini', padded(status, list), 'Impor', () => { s.done = bring(); });
        const picks = [];
        s.ok.sensitive = false;
        s.ready = (async () => {
            try { await app.scan(); } catch (e) { logError(e, 'Veno'); status.label = 'Pemindaiannya gagal. Anda tetap bisa mengisi kuncinya sendiri.'; return; }
            for (const f of app.found) {
                // Model lokal membebani laptop, jadi Ollama tidak pernah dicentang dari awal.
                const state = f.running === null ? '' : f.running ? ' · sedang berjalan' : ' · belum berjalan', c = new Gtk.CheckButton({valign: Gtk.Align.CENTER, sensitive: f.usable, active: f.usable && !app.has[f.brain] && f.brain !== 'ollama'});
                const row = textRow(Adw.ActionRow, {title: f.title, subtitle: f.detail + state, sensitive: f.usable, activatable_widget: c});
                row.add_prefix(c); list.append(row);
                picks.push([f, c]);
            }
            list.visible = picks.length > 0; s.ok.sensitive = picks.some(([f]) => f.usable);
            status.label = picks.length ? 'Pilih yang ingin dipakai. Kunci yang diimpor disalin ke keyring sistem; berkas aslinya tidak diubah.' : 'Tidak ada otak yang ditemukan. Isi kuncinya sendiri di halaman ini.';
        })();
        const bring = async () => {
            s.ok.sensitive = false;
            const got = [];
            for (const [f, c] of picks) {
                if (!c.active || !f.usable) continue;
                try {
                    if (f.key) { const k = await take(f.id); if (!k) throw new Error('kuncinya kosong'); await app.keyring.save(f.brain, k); app.has[f.brain] = true; }
                    got.push(f.brain);
                } catch (e) { logError(e, 'Veno'); app.toast(`${f.title} tidak bisa diimpor.`); }
            }
            s.close();
            app.refresh();
            if (!got.length) return;
            if (!app.active) app.settings.set_string('brain', got[0]);
            app.toast(`${new Set(got).size} otak siap diatur. Yang aktif: ${app.active.name}`);
            if (app.brainMissing()?.startsWith('model')) this.pickModel(app.active);
        };
        s.dialog.present(app.win);
        return Object.assign(s, {picks, status});
    }
}
