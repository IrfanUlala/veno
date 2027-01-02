// Halaman sebuah proyek: semua yang dibaca Veno sebelum bekerja di sana, dan sesi-sesinya.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import {WHEN} from './agent/hooks.js';
import {homeOf, nameOf, robot, rootOf, tilde} from './projects.js';
import {textRow} from './row.js';
import {bin, boxed, padded, pressed, sheet, small} from './sheet.js';

const RULES = ['AGENTS.md', 'CLAUDE.md', '.claude/CLAUDE.md'], MANY = 15;
const day = ms => GLib.DateTime.new_from_unix_local(Math.floor(ms / 1000)).format('%d/%m/%Y %H:%M');

export class DetailPage {
    // app: VenoWindow
    constructor(app) {
        Object.assign(this, {app, root: '', groups: []});
        this.widget = new Adw.PreferencesPage();
        app.briefs.watchers.add(root => { if (root === this.root) this.refresh(); });
        app.store.watch(() => this.refresh());
    }
    show(root) { this.root = root; this.refresh(); this.widget.scroll_to_top?.(); }

    refresh() {
        // Catatan yang sedang ditulis tidak hilang karena halaman digambar ulang.
        const {app, root} = this, typed = this.draft?.root === root ? this.draft.text : null;
        for (const g of this.groups) this.widget.remove(g);
        this.groups = []; this.draft = null;
        if (!root) return;
        const put = (title, description, ...rows) => { const g = new Adw.PreferencesGroup({title, description}); for (const r of rows) g.add(r); this.widget.add(g); this.groups.push(g); return g; };
        const mine = folder => !!folder && rootOf(folder) === root, b = app.briefs.get(root), making = app.briefs.busy.has(root), old = b.teks ? app.briefs.changed(root) : [];

        put('', '', pressed('Sesi baru di proyek ini', () => app.toProject(root, true), {start_icon_name: 'list-add-symbolic'}));

        // Rangkuman
        const sum = put('Rangkuman', 'Dibaca Veno di awal setiap sesi, supaya kodenya tidak dibaca ulang.');
        if (b.teks) {
            const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, margin_top: 10, margin_bottom: 10, margin_start: 12, margin_end: 12});
            box.append(new Gtk.Label({label: b.teks, wrap: true, wrap_mode: 2, xalign: 0, selectable: true}));
            const row = textRow(Adw.ExpanderRow, {title: `Dibuat ${day(b.at)}`, subtitle: [b.model, `dari ${Object.keys(b.sumber).length} berkas`, old.length ? `${old.length} sudah berubah: ${old.slice(0, 3).join(', ')}` : 'masih sesuai'].filter(Boolean).join(' · ')});
            row.add_row(new Gtk.ListBoxRow({child: box, activatable: false})); row.add_suffix(bin('Buang rangkuman ini', () => this._try(() => app.briefs.forget(root))));
            sum.add(row);
        } else sum.add(textRow(Adw.ActionRow, {title: 'Belum ada rangkuman', subtitle: 'Dibuat sendiri setelah tugas yang membaca banyak berkas, atau sekarang lewat tombol di bawah.'}));
        const make = pressed(making ? 'Sedang merangkum…' : b.teks ? 'Perbarui rangkuman' : 'Buat rangkuman sekarang', () => this.make(), {start_icon_name: 'view-refresh-symbolic', sensitive: !making});
        const auto = new Adw.SwitchRow({title: 'Rangkum otomatis', subtitle: 'Untuk semua proyek. Memakai satu permintaan ke model saat belum ada, atau saat tiga berkas sumbernya berubah.', active: app.settings.get_boolean('brief')});
        auto.connect('notify::active', () => app.settings.set_boolean('brief', auto.active));
        sum.add(make); sum.add(auto);

        // Catatan
        const text = new Gtk.TextView({wrap_mode: Gtk.WrapMode.WORD_CHAR, top_margin: 10, bottom_margin: 10, left_margin: 12, right_margin: 12, accepts_tab: false}), save = new Gtk.Button({label: 'Simpan', halign: Gtk.Align.END, margin_top: 8, sensitive: false});
        text.buffer.text = typed ?? b.catatan; save.sensitive = typed !== null;
        text.update_property([Gtk.AccessibleProperty.LABEL], ['Catatan Anda untuk proyek ini']);
        text.buffer.connect('changed', () => { save.sensitive = text.buffer.text.trim() !== b.catatan; this.draft = save.sensitive ? {root, text: text.buffer.text} : null; });
        if (typed !== null) this.draft = {root, text: typed};
        save.connect('clicked', () => this._try(() => { const said = text.buffer.text; this.draft = null; try { app.briefs.note(root, said); } catch (e) { this.draft = {root, text: said}; throw e; } app.toast('Catatannya disimpan.'); }));
        this.notes = {text, save};
        put('Catatan Anda', 'Ikut dibaca di setiap sesi dan tidak pernah diubah oleh rangkuman.', new Gtk.ScrolledWindow({child: text, css_classes: ['card'], min_content_height: 90, max_content_height: 240, propagate_natural_height: true, hscrollbar_policy: Gtk.PolicyType.NEVER}), save);

        // Petunjuk yang ditulis di dalam proyeknya
        const rules = RULES.filter(f => GLib.file_test(`${root}/${f}`, GLib.FileTest.IS_REGULAR)).map(f => {
            const row = textRow(Adw.ActionRow, {title: f, subtitle: 'Buka di editor', activatable: true});
            row.add_suffix(new Gtk.Image({icon_name: 'document-open-symbolic'}));
            row.connect('activated', () => { const l = new Gtk.FileLauncher({file: Gio.File.new_for_path(`${root}/${f}`)}); l.launch(app.win, null, (_l, r) => { try { l.launch_finish(r); } catch { app.toast('Berkasnya tidak bisa dibuka.'); } }); });
            return row;
        });
        put('Petunjuk proyek', 'Berkas di folder proyek yang dibaca Veno apa adanya.', ...rules.length ? rules : [new Adw.ActionRow({title: 'Tidak ada AGENTS.md atau CLAUDE.md', css_classes: ['dimmed']})]);

        // Hook
        put('Hook', 'Perintah Anda yang selalu dijalankan Veno di proyek ini, tanpa bertanya. Bila gagal, Veno diminta memperbaikinya dulu.', ...app.hooks.of(root).map(h => {
            const row = textRow(Adw.SwitchRow, {title: h.perintah, subtitle: `${WHEN[h.kapan]}${h.pola ? ` · ${h.pola}` : ''}`, title_lines: 0, active: h.aktif});
            row.connect('notify::active', () => app.hooks.toggle(h.id, row.active));
            row.add_prefix(bin('Buang hook ini', () => this._try(() => { const undo = app.hooks.remove(h.id); this.refresh(); app.toast('Hooknya dibuang.', 'Urungkan', () => this._try(() => { undo(); this.refresh(); })); }))); return row;
        }), pressed('Tambah hook…', () => this.addHook(), {start_icon_name: 'list-add-symbolic'}));

        // Ingatan dan pelajaran
        const known = [...app.store.items.filter(i => mine(i.scope)).map(i => {
            const row = textRow(Adw.ActionRow, {title: i.text, subtitle: `Ingatan · ${day(i.at * 1000)}`, title_lines: 0});
            row.add_suffix(bin('Lupakan', () => this._try(() => { const undo = app.store.remove(i.id); app.toast('Dilupakan', 'Urungkan', () => this._try(undo)); }))); return row;
        }), ...app.lessons.items.filter(i => mine(i.proyek)).map(i => {
            const row = textRow(Adw.ActionRow, {title: i.teks, subtitle: `Pelajaran ${i.asal === 'koreksi' ? 'dari koreksi Anda' : 'dari tes'} · ${day(i.at)}`, title_lines: 0});
            row.add_suffix(bin('Buang pelajaran ini', () => { app.lessons.remove(i.id); this.refresh(); })); return row;
        })];
        const wide = app.store.items.filter(i => !i.scope).length;
        put('Ingatan dan pelajaran', `Khusus proyek ini.${wide ? ` ${wide} ingatan umum juga ikut dibaca; lihat halaman Ingatan.` : ''}`, ...known.length ? known : [new Adw.ActionRow({title: 'Belum ada', css_classes: ['dimmed']})]);

        // Sesi
        const all = app.chats.heads().filter(c => !robot(c) && mine(homeOf(c))).sort((a, c) => c.at - a.at);
        put(`Sesi (${all.length})`, all.length > MANY ? `${MANY} yang terakhir. Selebihnya ada di daftar kiri.` : '', ...all.length ? all.slice(0, MANY).map(c => {
            const row = textRow(Adw.ActionRow, {title: (c.title || 'Tanpa judul').replace(/\s+/g, ' '), subtitle: [c.state, day(c.at), c.isi ? `konteks ${c.isi}%` : ''].filter(Boolean).join(' · '), title_lines: 1, activatable: true});
            row.add_suffix(new Gtk.Image({icon_name: 'go-next-symbolic'})); row.connect('activated', () => app.openChat(c.id)); return row;
        }) : [new Adw.ActionRow({title: 'Belum ada sesi', css_classes: ['dimmed']})]);
        this.groups.at(-1).add(small(tilde(root)));
    }

    addHook() {
        const {app, root} = this, keys = Object.keys(WHEN).reverse();
        const when = new Adw.ComboRow({title: 'Kapan', model: Gtk.StringList.new(keys.map(k => WHEN[k]))}), command = new Adw.EntryRow({title: 'Perintah, misalnya npm run lint'}), only = new Adw.EntryRow({title: 'Hanya berkas ini, misalnya *.js, *.ts (boleh kosong)', visible: false});
        const about = small(''), tell = () => {
            const edit = keys[when.selected] === 'ubah';
            only.visible = edit;
            about.label = `${edit ? 'Dijalankan setiap kali Veno menulis berkas, paling lama 1 menit. Letak berkasnya ada di "$VENO_BERKAS".' : 'Dijalankan sekali saat tugas yang mengubah berkas hampir ditutup, paling lama 10 menit. Bila tetap gagal, tugasnya ditandai belum tuntas.'} Berjalan di folder kerja tugasnya, dengan pengurung yang sama seperti perintah Veno: tanpa internet, dan hanya folder itu yang bisa diubah. Tanpa bubblewrap, atau bila pengurungnya dimatikan, perintahnya berjalan dengan semua hak Anda. Keluarannya dikirim ke otak yang aktif.`;
        };
        when.connect('notify::selected', tell); tell();
        const save = () => this._try(() => { app.hooks.add(root, keys[when.selected], command.text, only.text); s.close(); this.refresh(); }), s = sheet('Tambah hook', padded(boxed(when, command, only), about), 'Simpan', save);
        for (const e of [command, only]) e.connect('entry-activated', save);
        this.adding = {when, command, only, save};
        s.dialog.present(app.win);
    }

    // Hasil: janji yang selesai setelah rangkumannya jadi atau gagal.
    make() {
        const {app, root} = this;
        return (this.made = app.agent.brief(root).then(() => app.toast(`Proyek ${nameOf(root)} sudah dirangkum.`), e => app.toast(e.message)));
    }
    _try(f) { try { f(); } catch (e) { this.app.toast(e.message); } }
}
