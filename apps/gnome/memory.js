// Halaman ingatan: semua yang Veno ingat bisa dilihat, diubah, dan dihapus.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import {textRow} from './row.js';
import {KINDS} from './store.js';
import {appName, isApp} from './agent/lore.js';
import {nameOf} from './projects.js';
import {folderProblem} from './agent/tools.js';
import {bin, pressed} from './sheet.js';

const IDS = Object.keys(KINDS);

export class MemoryPage {
    // app: {settings, store, toast(text, button?, run?)}
    constructor(app) {
        this.app = app;
        this.widget = new Adw.PreferencesPage();
        this.groups = [];
        const top = new Adw.PreferencesGroup();
        const auto = new Adw.SwitchRow({title: 'Ingat otomatis', subtitle: 'Veno menyimpan hal penting dari obrolan dan selalu memberi tahu Anda. Jika mati, ia hanya mengingat saat diminta.'});
        app.settings.bind('auto-remember', auto, 'active', Gio.SettingsBindFlags.DEFAULT);
        top.add(auto);
        this.search = new Gtk.SearchEntry({placeholder_text: 'Cari ingatan', hexpand: true});
        this.search.connect('search-changed', () => this.refresh());
        const add = new Gtk.Button({label: 'Tambah'});
        add.connect('clicked', () => this.open());
        const tools = new Adw.PreferencesGroup(), bar = new Gtk.Box({spacing: 8});
        bar.append(this.search); bar.append(add);
        tools.add(bar);
        this.widget.add(top); this.widget.add(tools);
        this.docs = new Adw.PreferencesGroup({title: 'Dokumen yang boleh dicari', description: 'Teks, Markdown, dan PDF di folder ini diindeks di komputer Anda. Hanya potongan yang cocok yang dikirim ke otak.'});
        this.docRows = [];
        const pick = pressed('Tambah folder', () => this.pickFolder(), {start_icon_name: 'list-add-symbolic'}), g = new Adw.PreferencesGroup();
        g.add(pick); this.widget.add(this.docs); this.widget.add(g);
        app.settings.connect('changed::doc-folders', () => this._docs()); this._docs();
        this.taught = new Adw.PreferencesGroup({title: 'Pelajaran dari pekerjaan', description: 'Dari koreksi Anda, dari tes yang gagal lalu berhasil, dan dari pekerjaan di layar. Dipakai lagi di proyek atau aplikasi yang sama, dan dibuang sendiri bila tidak membantu.'});
        const learn = new Adw.SwitchRow({title: 'Belajar dari pekerjaan', subtitle: 'Setiap pelajaran memakai satu permintaan kecil ke model yang sedang dipakai.'});
        app.settings.bind('learn', learn, 'active', Gio.SettingsBindFlags.DEFAULT);
        this.taught.add(learn); this.taughtRows = [];
        this.widget.add(this.taught); this.lessons();
        this.atlas = new Adw.PreferencesGroup({title: 'Peta aplikasi', description: 'Nama tombol yang pernah berhasil ditekan Veno, supaya pekerjaan berikutnya lebih cepat. Dipakai di semua percakapan dan proyek. Isi pesan dan jendela bank, sandi, atau penjelajahan pribadi tidak dicatat.'});
        this.atlasRows = []; this.widget.add(this.atlas); this.map();
        app.store.watch(() => this.refresh());
        this.refresh();
    }

    refresh() {
        for (const g of this.groups) this.widget.remove(g);
        this.groups = [];
        const put = g => { this.groups.push(g); this.widget.add(g); }, {store} = this.app, found = store.search(this.search.text);
        if (store.damaged) put(new Adw.PreferencesGroup({title: 'Ingatan lama tidak terbaca', description: GLib.markup_escape_text(`Berkasnya tidak dihapus, hanya dipindahkan ke ${store.damaged}`, -1)}));
        for (const kind of IDS) {
            const items = found.filter(i => i.kind === kind);
            if (!items.length) continue;
            const g = new Adw.PreferencesGroup({title: KINDS[kind]});
            for (const i of items) g.add(this._row(i));
            put(g);
        }
        if (!found.length) put(new Adw.PreferencesGroup(store.items.length
            ? {title: 'Tidak ada yang cocok', description: 'Coba kata lain.'}
            : {title: 'Belum ada ingatan', description: 'Tambahkan sendiri, misalnya nama panggilan Anda atau jam kerja Anda.'}));
        if (store.items.length && !this.search.text) {
            const g = new Adw.PreferencesGroup(), b = new Adw.ButtonRow({title: 'Lupakan semuanya'});
            b.add_css_class('destructive-action');
            b.connect('activated', () => this._clear());
            g.add(b); put(g);
        }
    }

    lessons() {
        const {app} = this, day = i => GLib.DateTime.new_from_unix_local(Math.floor(i.at / 1000)).format('%d/%m/%Y');
        for (const r of this.taughtRows) this.taught.remove(r);
        this.taughtRows = [...app.lessons?.items ?? []].reverse().map(i => {
            const row = textRow(Adw.ActionRow, {title: i.teks, subtitle: `${isApp(i.proyek) ? appName(i.proyek) : GLib.path_get_basename(i.proyek)} · ${day(i)} · ${{koreksi: 'dari koreksi Anda', tes: 'dari tes'}[i.asal] ?? 'dari pekerjaan di layar'}${i.dipakai ? ` · membantu ${i.baik} dari ${i.dipakai} kali` : ''}`, title_lines: 0});
            row.add_suffix(bin('Buang pelajaran ini', () => { app.lessons.remove(i.id); this.lessons(); }));
            this.taught.add(row);
            return row;
        });
    }

    // Yang dikenal Veno di tiap aplikasi, nama lain aplikasinya, dan kanal tiap proyek.
    map() {
        const {app} = this, {peta} = app, out = [], put = (title, subtitle, tip, drop) => {
            const row = textRow(Adw.ActionRow, {title, subtitle, title_lines: 0, subtitle_lines: 3});
            row.add_suffix(bin(tip, () => { drop(); this.map(); }));
            out.push(row);
        };
        for (const r of this.atlasRows) this.atlas.remove(r);
        for (const [root, k] of Object.entries(peta?.kanal ?? {})) put(`Kanal proyek ${nameOf(root)}`, `${k.nama || 'tanpa nama'} · ${k.id}`, 'Lepaskan kanal ini dari proyeknya', () => peta.unbind(root));
        for (const [said, name] of Object.entries(peta?.nama ?? {})) put(`"${said}" berarti ${name}`, 'nama lain aplikasi', 'Hapus nama ini', () => peta.unname(said));
        for (const [place, a] of Object.entries(peta?.apps ?? {}).sort((a, b) => b[1].at - a[1].at)) put(appName(place), `${a.tombol.length} tombol: ${a.tombol.map(t => t.nama).join(', ')}`, 'Hapus peta aplikasi ini', () => peta.forget(place));
        if (!out.length) out.push(new Adw.ActionRow({title: 'Belum ada yang dipetakan', css_classes: ['dimmed']}));
        for (const r of out) this.atlas.add(r);
        this.atlasRows = out;
    }

    _docs() {
        const {app} = this, all = app.settings.get_strv('doc-folders');
        for (const r of this.docRows) this.docs.remove(r);
        this.docRows = all.map(f => {
            const row = textRow(Adw.ActionRow, {title: GLib.path_get_basename(f), subtitle: f});
            // Melepas folder juga menghapus isinya dari indeks saat itu juga.
            row.add_suffix(bin('Lepaskan folder ini', () => { app.settings.set_strv('doc-folders', app.settings.get_strv('doc-folders').filter(x => x !== f)); this.synced = app.recall?.ask('segarkan', 'dokumen').catch(e => app.toast(e.message)); }));
            this.docs.add(row);
            return row;
        });
        if (!all.length) { const r = new Adw.ActionRow({title: 'Belum ada folder', css_classes: ['dimmed']}); this.docs.add(r); this.docRows = [r]; }
    }
    pickFolder() {
        const d = new Gtk.FileDialog({title: 'Folder dokumen yang boleh dicari Veno', modal: true});
        d.select_folder(this.app.win, null, (_d, r) => { let path; try { path = d.select_folder_finish(r)?.get_path(); } catch { return; } if (path) this.addFolder(path); });
    }
    addFolder(path) {
        const {app} = this, bad = folderProblem(path), all = app.settings.get_strv('doc-folders');
        if (bad) { app.toast('Folder itu terlalu luas atau berisi hal pribadi. Pilih folder dokumennya saja.'); return; }
        if (!all.includes(path)) app.settings.set_strv('doc-folders', [...all, path]);
        this.synced = app.recall?.ask('segarkan', 'dokumen').then(r => app.toast(`${r.berkas - r.sisa} dokumen siap dicari${r.sisa ? `, ${r.sisa} menyusul` : ''}.`), e => app.toast(e.message));
    }

    _row(i) {
        const day = GLib.DateTime.new_from_unix_local(i.at).format('%d/%m/%Y');
        const row = textRow(Adw.ActionRow, {title: i.text, subtitle: [day, i.scope && `hanya di ${GLib.path_get_basename(i.scope)}`, i.by && 'dicatat Veno', i.old && `menggantikan "${i.old}"`].filter(Boolean).join(' · '), activatable: true, title_lines: 0});
        const del = new Gtk.Button({icon_name: 'user-trash-symbolic', tooltip_text: 'Lupakan', valign: Gtk.Align.CENTER, css_classes: ['flat']});
        del.connect('clicked', () => this._try(() => { const undo = this.app.store.remove(i.id); this.app.toast('Dilupakan', 'Urungkan', () => this._try(undo)); }));
        row.add_suffix(del);
        row.connect('activated', () => this.open(i));
        return row;
    }

    _try(f) { try { f(); return true; } catch (e) { this.app.toast(e.message); return false; } }

    open(item = null) {
        const list = new Gtk.ListBox({css_classes: ['boxed-list'], selection_mode: Gtk.SelectionMode.NONE});
        const text = new Adw.EntryRow({title: 'Yang diingat', text: item?.text ?? '', activates_default: true});
        const kind = new Adw.ComboRow({title: 'Jenis', model: Gtk.StringList.new(Object.values(KINDS)), selected: Math.max(0, IDS.indexOf(item?.kind ?? 'anda'))});
        list.append(text); list.append(kind);
        const why = new Gtk.Label({wrap: true, xalign: 0, css_classes: ['error', 'caption'], visible: false});
        const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 10});
        box.append(list); box.append(why);
        const d = new Adw.Dialog({title: item ? 'Ubah ingatan' : 'Ingatan baru', content_width: 420});
        const save = new Gtk.Button({label: 'Simpan', css_classes: ['suggested-action']}), cancel = new Gtk.Button({label: 'Batal'});
        const bar = new Adw.HeaderBar({show_start_title_buttons: false, show_end_title_buttons: false});
        bar.pack_start(cancel); bar.pack_end(save);
        const view = new Adw.ToolbarView({content: new Adw.Bin({child: box, margin_top: 12, margin_bottom: 18, margin_start: 18, margin_end: 18})});
        view.add_top_bar(bar);
        d.child = view; d.default_widget = save; d.focus_widget = text;
        cancel.connect('clicked', () => d.close());
        save.connect('clicked', () => {
            try {
                if (item) this.app.store.edit(item.id, text.text, IDS[kind.selected]); else this.app.store.add(text.text, IDS[kind.selected]);
                d.close();
            } catch (e) { why.label = e.message; why.visible = true; }
        });
        d.present(this.widget);
        return {text, save, why, dialog: d};
    }

    _clear() {
        const n = this.app.store.items.length;
        const d = new Adw.AlertDialog({heading: 'Lupakan semuanya?', body: `${n} ingatan akan dihapus dan tidak bisa dikembalikan.`, close_response: 'no', default_response: 'no'});
        d.add_response('no', 'Batal'); d.add_response('yes', 'Lupakan');
        d.set_response_appearance('yes', Adw.ResponseAppearance.DESTRUCTIVE);
        d.connect('response', (_d, r) => { if (r === 'yes') this._try(() => { this.app.store.clear(); this.app.forgotten(); }); });
        d.present(this.widget);
    }
}
