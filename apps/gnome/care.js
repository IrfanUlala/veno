// Halaman aktivitas: keadaan Veno, masalah yang berulang beserta perbaikannya, jadwal, dan log.
import {MOST} from './threads.js';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import {answers, known, meaning, repeats} from './agent/health.js';
import * as repair from './agent/repair.js';
import {REPEAT, when} from './agent/schedule.js';
import {order} from './agent/wants.js';
import {textRow} from './row.js';
import {bin, boxed, padded, pressed, sheet, small} from './sheet.js';

const SHOWN = 60, EACH = 10, RESULT = {berhasil: 'object-select-symbolic', gagal: 'dialog-warning-symbolic', ditolak: 'action-unavailable-symbolic', dihentikan: 'media-playback-stop-symbolic'};
const clock = iso => GLib.DateTime.new_from_iso8601(iso, null)?.to_local().format('%d/%m %H:%M') ?? '';
const span = ms => ms < 1000 ? 'kurang dari 1 detik' : ms < 60000 ? `${Math.round(ms / 1000)} detik` : `${Math.round(ms / 60000)} menit`;

export class CarePage {
    // app: VenoWindow
    constructor(app) {
        Object.assign(this, {app, rows: new Map(), shop: null, probs: [], mends: null});
        this.widget = new Adw.PreferencesPage();
        const g = (title, description = '') => { const x = new Adw.PreferencesGroup({title, description}); this.widget.add(x); this.rows.set(x, []); return x; };
        const again = new Gtk.Button({icon_name: 'view-refresh-symbolic', tooltip_text: 'Periksa lagi', css_classes: ['flat'], valign: Gtk.Align.CENTER});
        again.connect('clicked', () => this.refresh());
        this.state = g('Keadaan'); this.state.header_suffix = again;
        this.trouble = g('Masalah yang berulang', 'Kegagalan yang sama paling sedikit tiga kali dalam seminggu, atau sekali bila Veno berputar-putar tanpa hasil.');
        this.lacks = g('Alat yang kurang', 'Dilaporkan otaknya saat bekerja. Tekan Tambahkan supaya Veno membuatnya.');
        const care = new Adw.PreferencesGroup(), watch = new Adw.SwitchRow({title: 'Kabari bila ada masalah berulang', subtitle: 'Diperiksa dari log tanpa memakai otak, paling banyak sekali sehari'});
        app.settings.bind('self-watch', watch, 'active', Gio.SettingsBindFlags.DEFAULT);
        this.source = textRow(Adw.ActionRow, {title: 'Folder kode Veno', activatable: true}); this.source.add_suffix(new Gtk.Image({icon_name: 'folder-symbolic'}));
        this.source.connect('activated', () => this._pick());
        care.add(watch); care.add(this.source); this.widget.add(care);
        this.plans = g('Jadwal', 'Dijalankan dengan otak yang aktif. Aksi yang butuh persetujuan tidak dijalankan, hanya dilaporkan.');
        const back = new Adw.PreferencesGroup(), latar = new Adw.SwitchRow({title: 'Berjalan di latar', subtitle: 'Mulai tersembunyi saat Anda masuk ke sesi, dan tetap berjalan saat jendelanya ditutup'});
        app.settings.bind('background', latar, 'active', Gio.SettingsBindFlags.DEFAULT);
        back.add(pressed('Tambah jadwal', () => this.editPlan(), {start_icon_name: 'list-add-symbolic'})); back.add(latar);
        this.quit = pressed('Keluar sepenuhnya', () => app.quit()); app.settings.bind('background', this.quit, 'visible', Gio.SettingsBindFlags.GET); back.add(this.quit);
        this.widget.add(back);
        this.log = g('Log aktivitas', 'Hanya ada di komputer ini dan dibuang setelah 30 hari. Isi ketikan, berkas, dan jendela tidak pernah dicatat.');
        this.search = new Gtk.SearchEntry({placeholder_text: 'Saring, misalnya gagal atau klik', hexpand: true});
        this.search.connect('search-changed', () => this._log());
        const wipe = new Gtk.Button({label: 'Hapus log'}), bar = new Gtk.Box({spacing: 8});
        wipe.connect('clicked', () => this._wipe());
        bar.append(this.search); bar.append(wipe); this.log.add(bar);
        if (app.wants) app.wants.changed = () => this._trouble();
        app.schedule?.watchers.add(() => this._plans());
        app.settings.connect('changed::ignored-problems', () => this._trouble());
        app.settings.connect('changed::source-folder', () => { this._source(); this._mends(); });
        this.widget.connect('map', () => this.refresh());
        this._source(); this._plans();
    }

    _fill(group, rows) { for (const r of this.rows.get(group)) group.remove(r); this.rows.set(group, rows); for (const r of rows) group.add(r); }
    _source() { this.source.subtitle = this.app.settings.get_string('source-folder') || 'Belum dipilih. Diperlukan supaya Veno bisa memperbaiki kodenya sendiri'; }

    refresh() {
        this._trouble(); this._log();
        return (this.ready = this.app.checkup().then(parts => this._fill(this.state, parts.map(p => {
            const row = textRow(Adw.ActionRow, {title: p.nama, subtitle: p.ok ? 'Baik' : p.saran});
            row.add_prefix(new Gtk.Image({icon_name: p.ok ? 'object-select-symbolic' : 'dialog-warning-symbolic', css_classes: [p.ok ? 'success' : 'warning']}));
            return row;
        }))).catch(e => logError(e, 'Veno')));
    }

    _trouble() {
        this.probs = known(repeats(this.app.activity?.list() ?? []), this.app.settings);
        this._fill(this.trouble, this._problems(p => this.fix(p)));
        this._fill(this.lacks, this._wanted(p => this.fix(p))); this.lacks.visible = !!this.app.wants?.open.length;
        this._mends();
    }

    // Satu baris untuk tiap alat yang dilaporkan kurang.
    _wanted(mend, free = true) {
        const {wants} = this.app;
        return (wants?.open ?? []).map(i => {
            const row = textRow(Adw.ExpanderRow, {title: i.alat, subtitle: i.guna}), add = new Gtk.Button({label: 'Tambahkan', valign: Gtk.Align.CENTER, sensitive: free}), skip = new Gtk.Button({label: 'Abaikan', valign: Gtk.Align.CENTER, css_classes: ['flat']});
            add.connect('clicked', () => { this.fixing = mend(order(i)); });
            skip.connect('clicked', () => wants.ignore(i.id));
            row.add_suffix(add); row.add_suffix(skip);
            if (i.kurang) row.add_row(textRow(Adw.ActionRow, {title: 'Kenapa alat yang ada tidak cukup', subtitle: i.kurang}));
            row.add_row(textRow(Adw.ActionRow, {title: 'Dilaporkan', subtitle: `${i.kali} kali, terakhir ${clock(i.akhir)}`}));
            return row;
        });
    }

    // Satu baris untuk tiap masalah. mend: yang dijalankan tombol Perbaiki.
    _problems(mend, free = true) {
        const {app, probs} = this;
        return probs.length ? probs.map(p => {
            const row = textRow(Adw.ExpanderRow, {title: `${p.alat}: ${p.sebab}`, subtitle: `${p.kali} kali, terakhir ${p.akhir.slice(0, 10)}`}), fix = new Gtk.Button({label: 'Perbaiki', valign: Gtk.Align.CENTER, sensitive: free}), skip = new Gtk.Button({label: 'Abaikan', valign: Gtk.Align.CENTER, css_classes: ['flat']});
            fix.connect('clicked', () => { this.fixing = mend(p); });
            skip.connect('clicked', () => app.settings.set_strv('ignored-problems', [...app.settings.get_strv('ignored-problems').filter(l => !l.startsWith(`${p.key}\t`)), `${p.key}\t${p.kali}`]));
            row.add_suffix(fix); row.add_suffix(skip); // ExpanderRow menaruh yang terbaru paling kiri
            const more = p.kali - EACH, rest = more > 0 ? ` Di bawah ini ${EACH} yang terakhir; ${more} yang lebih lama tidak ditampilkan.` : '';
            row.add_row(textRow(Adw.ActionRow, {title: 'Artinya', subtitle: `${meaning(p.sebab)} Teks kesalahan aslinya tidak dicatat karena bisa memuat hal pribadi.${rest}`}));
            for (const e of p.daftar.slice(-EACH).reverse()) row.add_row(textRow(Adw.ActionRow, {title: clock(e.waktu), subtitle: [e.model ?? e.sasaran, e.putaran && `berhenti di putaran ${e.putaran}`, e.ms !== undefined && `setelah ${span(e.ms)}`].filter(Boolean).join(' · ')}));
            return row;
        }) : [new Adw.ActionRow({title: 'Tidak ada', css_classes: ['dimmed']})];
    }

    // Jendela kecil dari tombol di sebelah bantuan: yang sedang diperbaiki dan yang bisa diperbaiki.
    showMends() {
        if (this.mends) return this.mends;
        const {app} = this, page = new Adw.PreferencesPage(), s = sheet('Perbaikan Veno', page, null);
        const g = (title, description) => { const x = new Adw.PreferencesGroup({title, description}); page.add(x); this.rows.set(x, []); return x; };
        const now = g('Sedang diperbaiki', ''), lacks = g('Alat yang kurang', 'Dilaporkan otaknya saat bekerja. Tekan Tambahkan supaya Veno membuatnya.'), next = g('Bisa diperbaiki', 'Kegagalan yang berulang seminggu terakhir. Klik untuk melihat rinciannya.'), how = g('Cara kerjanya', '');
        this._fill(how, [
            ['Menunggu Anda', 'Tidak ada yang diperbaiki sebelum Anda menekan Perbaiki atau Tambahkan.'],
            ['Dikerjakan di salinan', 'Veno mencari penyebabnya, memperbaiki salinan kodenya, lalu menjalankan semua tes. Hasilnya baru dipasang setelah Anda setujui.'],
            ['Masalah lain', 'Ketik /perbaiki di kotak tulis, lalu masalahnya.'],
        ].map(([title, subtitle]) => textRow(Adw.ActionRow, {title, subtitle})));
        const more = textRow(Adw.ActionRow, {title: 'Buka halaman Aktivitas', subtitle: 'Keadaan Veno dan log lengkapnya', activatable: true});
        more.add_suffix(new Gtk.Image({icon_name: 'go-next-symbolic'})); more.connect('activated', () => { s.close(); app.go('care'); });
        this.rows.get(how).push(more); how.add(more);
        this.mends = Object.assign(s, {now, next, lacks});
        s.dialog.connect('closed', () => { this.mends = null; for (const x of [now, lacks, next, how]) this.rows.delete(x); });
        Object.assign(s.dialog, {content_width: 560, content_height: 600});
        this._trouble(); s.dialog.present(app.win);
        return s;
    }

    // Menyamakan tombol di kepala jendela, dan jendela kecilnya bila terbuka, dengan keadaan sekarang.
    _mends() {
        const {app, shop, mends: s} = this;
        app.mendable?.(this.probs.length + (app.wants?.open.length ?? 0), !shop ? '' : shop.done ? 'siap' : 'jalan');
        if (!s) return;
        s.now.visible = !!shop; s.lacks.visible = !!app.wants?.open.length;
        this._fill(s.lacks, this._wanted(p => { s.close(); return this.fix(p); }, !shop));
        this._fill(s.next, this._problems(p => { s.close(); return this.fix(p); }, !shop));
        if (!shop) { this._fill(s.now, []); return; }
        const row = textRow(Adw.ActionRow, {title: shop.title ?? 'Kode Veno', subtitle: shop.done ? 'Pengerjaannya sudah berakhir. Menunggu keputusan Anda.' : 'Masih dikerjakan di salinan', title_lines: 2}), b = new Gtk.Button({label: shop.done ? 'Periksa' : 'Lihat', valign: Gtk.Align.CENTER});
        b.connect('clicked', () => { s.close(); if (shop.done) this.check(); else app.openChat(shop.chat); });
        row.add_suffix(b); this._fill(s.now, [row]);
    }

    _pick() {
        const d = new Gtk.FileDialog({title: 'Folder kode Veno', modal: true});
        d.select_folder(this.app.win, null, (_d, r) => {
            let path;
            try { path = d.select_folder_finish(r)?.get_path(); } catch { return; } // dibatalkan
            if (repair.isSource(path)) this.app.settings.set_string('source-folder', path); else this.app.toast('Itu bukan folder kode Veno.');
        });
    }

    // Perbaikan dikerjakan di salinan sebagai sesi di proyek Veno, jadi setiap langkahnya terlihat dan bisa dihentikan.
    // sure: pengguna tetap ingin kodenya diperiksa walau penyebabnya sambungan.
    async fix(p, sure = false) {
        const {app} = this;
        if (this.shop) { app.toast('Masih ada perbaikan yang belum diputuskan.', 'Lihat', () => this.check()); return; }
        if (!app.settings.get_boolean('allow-work')) { app.toast('Nyalakan dulu mode tugas.', 'Buka', () => app.go('work')); return; }
        if (app.work.threads.running.length >= MOST) { app.toast('Tunggu salah satu tugas yang sedang berjalan selesai.'); return; }
        if (!sure && await this._offline(p)) return;
        try { this.shop = await repair.open(app.settings.get_string('source-folder')); } catch (e) { app.toast(e.message, 'Pilih folder', () => this._pick()); return; }
        app.go('work'); app.work.start(this.shop.work, repair.prompt(p), {edits: true, runs: true}, this.shop.source);
        const t = app.work.now, {shop} = this; // pengguna bisa membuka tugas lain sementara ini berjalan
        Object.assign(shop, {ingin: p.ingin, title: p.keluhan ?? `${p.alat}: ${p.sebab}`, chat: t.chat.id}); this._mends();
        try { await t.done; } finally { shop.done = true; this._mends(); }
        app.work.on(t, () => app.work.note('Perbaikannya baru ada di salinan. Periksa dan jalankan semua tesnya sebelum memasangnya.', 'Periksa', () => this.check()));
    }

    // Otak yang tidak tersambung hampir selalu soal servernya, bukan kode Veno. Hasil: true bila pengguna sudah diberi tahu dan perbaikannya tidak dimulai.
    async _offline(p) {
        const {app} = this, id = p.sebab === 'tidak tersambung' && p.daftar?.at(-1)?.tahap === 'tugas' && p.daftar.at(-1).model?.split(' ')[0], brain = id && app.provider(id), url = brain && app.urlOf(brain);
        if (!url) return false;
        const up = await answers(url);
        app.toast(up ? `${brain.name} sekarang sudah menjawab. Kegagalannya terjadi saat servernya mati, jadi kemungkinan bukan kode Veno.` : `${brain.name} tidak menjawab. Nyalakan dulu servernya; ini kemungkinan bukan kode Veno.`, 'Tetap periksa', () => { this.fixing = this.fix(p, true); });
        return true;
    }

    check() {
        if (!this.shop) return null;
        const {app} = this, status = small('Menjalankan semua tes di salinannya. Ini bisa satu atau dua menit…'), diff = new Gtk.Label({css_classes: ['monospace', 'caption'], xalign: 0, yalign: 0, selectable: true, wrap: true, wrap_mode: 1}), cancel = new Gio.Cancellable();
        const drop = new Gtk.Button({label: 'Buang perbaikan ini', css_classes: ['destructive-action'], halign: Gtk.Align.START});
        const s = sheet('Hasil perbaikan', padded(status, new Gtk.ScrolledWindow({child: diff, vexpand: true, css_classes: ['isi']}), drop), 'Pasang', () => { s.done = put(); });
        Object.assign(s.dialog, {content_width: 720, content_height: 600}); s.ok.sensitive = false;
        s.dialog.connect('closed', () => cancel.cancel());
        drop.connect('clicked', () => { repair.discard(this.shop); this.shop = null; this._mends(); s.close(); app.toast('Perbaikannya dibuang. Kode Veno tidak berubah.'); });
        let found = null;
        s.ready = repair.review(this.shop, cancel).then(r => {
            found = r; diff.label = r.diff.slice(0, 60000) || '(tidak ada perubahan)';
            status.label = r.bad ?? `Semua tes lolos (${r.tests.length} kelompok). Baca dulu perubahannya; setelah dipasang, buka ulang Veno.`; s.ok.sensitive = !r.bad;
        }).catch(e => { if (!cancel.is_cancelled()) status.label = e.message; });
        const put = async () => {
            s.ok.sensitive = drop.sensitive = false; status.label = 'Memasang…';
            try {
                const undo = await repair.install(this.shop, found.changed, {backups: app.backups});
                if (this.shop.ingin) app.wants?.remove(this.shop.ingin);
                repair.discard(this.shop); this.shop = null; this._mends(); s.close();
                app.toast('Perbaikan terpasang. Buka ulang Veno untuk memakainya.', 'Kembalikan', () => undo().then(() => app.toast('Kode lama sudah dikembalikan.'), e => app.toast(e.message)));
            } catch (e) { logError(e, 'Veno'); status.label = `Tidak jadi dipasang: ${e.message}`; drop.sensitive = true; }
        };
        s.dialog.present(app.win);
        return Object.assign(s, {status, diff, drop});
    }

    _plans() {
        const list = this.app.schedule?.items ?? [];
        this._fill(this.plans, list.length ? list.map(i => { const row = textRow(Adw.ActionRow, {title: i.isi, subtitle: when(i), title_lines: 2}); row.add_suffix(bin('Hapus jadwal ini', () => this.app.schedule.remove(i.id))); return row; }) : [new Adw.ActionRow({title: 'Belum ada jadwal', css_classes: ['dimmed']})]);
    }

    editPlan() {
        const ids = Object.keys(REPEAT), isi = new Adw.EntryRow({title: 'Yang harus dikerjakan'}), jam = new Adw.EntryRow({title: 'Jam, misalnya 07:30'}), ulang = new Adw.ComboRow({title: 'Pengulangan', model: Gtk.StringList.new(Object.values(REPEAT))}), tanggal = new Adw.EntryRow({title: 'Tanggal (boleh kosong), misalnya 2027-01-31'}), why = small('', ['error', 'caption']);
        why.visible = false;
        const s = sheet('Jadwal baru', padded(boxed(isi, jam, ulang, tanggal), why), 'Simpan', () => {
            try { this.app.schedule.add({isi: isi.text, jam: jam.text, ulang: ids[ulang.selected], tanggal: tanggal.text.trim()}); s.close(); } catch (e) { why.label = e.message; why.visible = true; }
        });
        s.dialog.focus_widget = isi; s.dialog.present(this.app.win);
        return Object.assign(s, {isi, jam, ulang, tanggal, why});
    }

    _log() {
        const q = this.search.text.trim().toLowerCase(), all = (this.app.activity?.list() ?? []).filter(e => e.tahap !== 'mulai').reverse();
        const text = e => e.tahap === 'tugas' ? ['Satu pesan', `${e.hasil}, ${e.putaran} putaran, ${e.model}`] : [e.alat, [e.sasaran, e.hasil, e.sebab].filter(Boolean).join(' · ')];
        const hit = all.filter(e => !q || `${text(e).join(' ')} ${e.waktu}`.toLowerCase().includes(q));
        this._fill(this.log, hit.length ? hit.slice(0, SHOWN).map(e => {
            const [title, sub] = text(e), row = textRow(Adw.ActionRow, {title, subtitle: `${clock(e.waktu)} · ${sub}`});
            row.add_prefix(new Gtk.Image({icon_name: RESULT[e.hasil] ?? 'content-loading-symbolic', css_classes: ['dimmed']}));
            return row;
        }) : [new Adw.ActionRow({title: q ? 'Tidak ada yang cocok' : 'Belum ada aktivitas', css_classes: ['dimmed']})]);
    }

    _wipe() {
        const d = new Adw.AlertDialog({heading: 'Hapus semua log?', body: 'Catatan aktivitas dihapus dan tidak bisa dikembalikan. Obrolan dan ingatan tidak ikut terhapus.', close_response: 'no', default_response: 'no'});
        d.add_response('no', 'Batal'); d.add_response('yes', 'Hapus'); d.set_response_appearance('yes', Adw.ResponseAppearance.DESTRUCTIVE);
        d.connect('response', (_d, r) => { if (r === 'yes') { try { this.app.activity?.clear(); } catch (e) { this.app.toast(e.message); } this.refresh(); } });
        d.present(this.app.win);
    }
}
