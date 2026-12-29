// Halaman obrolan dan halaman tugas: daftar pesan, kartu persetujuan, kotak tulis, dan pemilih otak.
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import {card as changed} from './changes.js';
import {find, parse, skillOf, suggest} from './commands.js';
import {EFFORTS, modelOf} from './providers.js';
import {MOST, pack, picture, read} from './agent/attach.js';
import {newChat} from './agent/chats.js';
import {cancelled} from './agent/http.js';
import {useText} from './agent/loop.js';
import {describe, folderProblem} from './agent/tools.js';
import {plain, toMarkup} from './markup.js';
import {hush} from './agent/voice.js';

const V = Gtk.Orientation.VERTICAL;
const MARK = {belum: ['○', 'Belum'], jalan: ['▸', 'Sedang dikerjakan'], selesai: ['✓', 'Selesai'], batal: ['✕', 'Dibatalkan']};
const TRY = {
    chat: ['Buka browser', 'Jangan ganggu, aku lagi kerja', 'Ingat, aku suka kopi tanpa gula'],
    work: ['Jelaskan isi proyek ini', 'Jalankan tesnya dan perbaiki yang gagal', 'Rapikan README'],
};
// Karakter yang bisa menyamarkan isi perintah diperlihatkan sebagai kodenya.
const reveal = s => s.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

export class ChatPage {
    // app: VenoWindow
    constructor(app, mode = 'chat') {
        Object.assign(this, {app, mode, items: [], cancel: null, chat: newChat(mode, mode === 'work' ? app.settings.get_string('work-folder') : '')});
        this.list = new Gtk.Box({orientation: V, spacing: 10});
        this.busy = new Gtk.Box({spacing: 8, visible: false, css_classes: ['dimmed']});
        this.busy.append(new Adw.Spinner()); this.busy.append(this.doing = new Gtk.Label({css_classes: ['caption']}));
        const inner = new Gtk.Box({orientation: V, spacing: 10, margin_top: 18, margin_bottom: 18, margin_start: 18, margin_end: 18, valign: Gtk.Align.END, vexpand: true});
        inner.append(this.list); inner.append(this.busy);
        this.scroll = new Gtk.ScrolledWindow({vexpand: true, hscrollbar_policy: Gtk.PolicyType.NEVER, child: new Adw.Clamp({maximum_size: 720, child: inner})});
        // Tetap di bawah saat pesan baru masuk, kecuali pengguna sedang membaca ke atas.
        const adj = this.scroll.vadjustment;
        let bottom = true;
        adj.connect('value-changed', () => { bottom = adj.value + adj.page_size >= adj.upper - 40; });
        adj.connect('changed', () => { if (bottom) adj.value = adj.upper - adj.page_size; });
        this.toBottom = () => { bottom = true; };

        this.stack = new Gtk.Stack({vexpand: true, transition_type: Gtk.StackTransitionType.CROSSFADE});
        this.stack.add_named(this._empty(), 'empty');
        if (mode === 'work') this.stack.add_named(this._locked(), 'locked');
        this.stack.add_named(this.scroll, 'list');
        this.widget = new Gtk.Box({orientation: V});
        this.widget.append(this.stack);
        this.widget.append(this.composer = new Adw.Clamp({maximum_size: 720, child: this._composer()}));
        if (mode === 'work') app.settings.connect('changed::allow-work', () => this.refresh());
    }

    _intro(title, text) {
        const box = new Gtk.Box({orientation: V, spacing: 8, valign: Gtk.Align.CENTER, halign: Gtk.Align.CENTER, margin_start: 18, margin_end: 18});
        box.append(new Gtk.Label({label: title, css_classes: ['title-1'], wrap: true, justify: Gtk.Justification.CENTER}));
        box.append(new Gtk.Label({label: text, css_classes: ['dimmed'], wrap: true, max_width_chars: 52, justify: Gtk.Justification.CENTER, margin_bottom: 10}));
        return box;
    }

    _empty() {
        const box = this.mode === 'work' ? this._intro('Beri perintah. Kita menonton.', 'Veno membaca dan mengubah berkas di folder yang Anda pilih. Setiap perintah terminal dan perubahan diperlihatkan dulu. Misalnya:')
            : this._intro('Kita mendengarkan.', 'Tulis dengan bahasa Anda sendiri. Misalnya:');
        for (const t of TRY[this.mode]) {
            const b = new Gtk.Button({label: t, halign: Gtk.Align.CENTER, css_classes: ['pill', 'saran']});
            b.connect('clicked', () => { this.text.buffer.text = t; this.focus(); });
            box.append(b);
        }
        return box;
    }

    _locked() {
        const box = this._intro('Mode tugas masih mati', 'Jika dinyalakan, otak yang aktif bisa membaca berkas, mengubahnya, dan menjalankan perintah terminal di satu folder pilihan Anda. Isi berkas yang dibaca dikirim ke penyedia otak itu. Perintah dan perubahan selalu menunggu persetujuan Anda.');
        this.unlock = new Gtk.Button({label: 'Nyalakan mode tugas', halign: Gtk.Align.CENTER, css_classes: ['pill', 'suggested-action']});
        this.unlock.connect('clicked', () => this.app.settings.set_boolean('allow-work', true));
        box.append(this.unlock);
        return box;
    }

    _composer() {
        this.text = new Gtk.TextView({wrap_mode: Gtk.WrapMode.WORD_CHAR, hexpand: true, accepts_tab: false, top_margin: 10, bottom_margin: 4, left_margin: 12, right_margin: 12});
        this.text.update_property([Gtk.AccessibleProperty.LABEL], [this.mode === 'work' ? 'Tugas untuk Veno' : 'Pesan untuk Veno']);
        const hint = new Gtk.Label({label: this.mode === 'work' ? 'Apa yang harus dikerjakan?' : 'Bicara dengan Veno, atau / untuk perintah…', css_classes: ['dimmed'], halign: Gtk.Align.START, valign: Gtk.Align.START, margin_start: 12, margin_top: 10, can_target: false});
        const over = new Gtk.Overlay({child: new Gtk.ScrolledWindow({child: this.text, propagate_natural_height: true, max_content_height: 150, hscrollbar_policy: Gtk.PolicyType.NEVER})});
        over.add_overlay(hint);
        this.go = new Gtk.Button({css_classes: ['circular', 'suggested-action']});
        this.go.connect('clicked', () => { if (this.cancel && !this.text.buffer.text.trim()) this.cancel.cancel(); else this.send(); });
        this.text.buffer.connect('changed', b => {
            hint.visible = !b.text; this._button(); this._suggest();
            if (b.text) this.app.tank.feel('penasaran', 1.5);
        });
        const keys = new Gtk.EventControllerKey({propagation_phase: Gtk.PropagationPhase.CAPTURE});
        keys.connect('key-pressed', (_c, k, _code, mods) => {
            if (this.tips.visible && this._pickTip(k, mods)) return true;
            if ((k === Gdk.KEY_v || k === Gdk.KEY_V) && mods & Gdk.ModifierType.CONTROL_MASK && this._paste()) return true;
            if (k === Gdk.KEY_Escape && this.cancel) { this.cancel.cancel(); return true; }
            if (k !== Gdk.KEY_Return && k !== Gdk.KEY_KP_Enter || mods & Gdk.ModifierType.SHIFT_MASK) return false;
            this.send();
            return true;
        });
        this.text.add_controller(keys);

        this.brain = new Gtk.MenuButton({css_classes: ['flat', 'otak'], tooltip_text: 'Pilih otak', always_show_arrow: true, direction: Gtk.ArrowType.UP});
        const row = new Gtk.Box({margin_start: 6, margin_end: 6, margin_bottom: 6, spacing: 2});
        if (this.mode === 'work') {
            const b = new Gtk.Box({spacing: 6});
            b.append(new Gtk.Image({icon_name: 'folder-symbolic'})); b.append(this.where = new Gtk.Label({ellipsize: 1, max_width_chars: 22}));
            this.folder = new Gtk.Button({child: b, css_classes: ['flat', 'folder']});
            this.folder.connect('clicked', () => this.pickFolder());
            row.append(this.folder);
        }
        const clip = new Gtk.Button({icon_name: 'mail-attachment-symbolic', tooltip_text: 'Lampirkan gambar atau dokumen', css_classes: ['flat', 'circular']});
        clip.connect('clicked', () => this.pickFiles());
        row.append(this.brain); row.append(new Gtk.Box({hexpand: true})); row.append(clip); row.append(this.go);
        const box = new Gtk.Box({orientation: V, css_classes: ['tulis'], margin_start: 18, margin_end: 18, margin_bottom: 18});
        this.tipList = new Gtk.ListBox({css_classes: ['navigation-sidebar'], can_focus: false});
        this.tipList.connect('row-activated', (_l, r) => this._useTip(r.get_index(), true));
        this.tips = new Gtk.ScrolledWindow({child: this.tipList, visible: false, propagate_natural_height: true, max_content_height: 260, hscrollbar_policy: Gtk.PolicyType.NEVER, css_classes: ['perintah']});
        this.shelf = new Gtk.FlowBox({selection_mode: Gtk.SelectionMode.NONE, visible: false, margin_start: 10, margin_end: 10, margin_top: 8, column_spacing: 6, row_spacing: 6, max_children_per_line: 6});
        box.append(this.tips); box.append(this.shelf); box.append(over); box.append(row);
        const drop = Gtk.DropTarget.new(Gdk.FileList.$gtype, Gdk.DragAction.COPY);
        drop.connect('drop', (_d, v) => { this.dropped = this.attach(v.get_files().map(f => f.get_path()).filter(Boolean)); return true; });
        box.add_controller(drop);
        this._button();
        return box;
    }

    pickFiles() {
        const d = new Gtk.FileDialog({title: 'Lampirkan', modal: true});
        d.open_multiple(this.app.win, null, (_d, r) => {
            let all;
            try { all = d.open_multiple_finish(r); } catch { return; } // dibatalkan
            this.attach(Array.from({length: all.get_n_items()}, (_v, i) => all.get_item(i).get_path()).filter(Boolean));
        });
    }
    async attach(paths) {
        for (const p of paths) {
            if (this.items.length >= MOST) { this.app.toast(`Paling banyak ${MOST} lampiran per pesan.`); break; }
            try { this.items.push(await read(p)); } catch (e) { this.app.toast(e.message); }
        }
        this._shelf(); this.focus();
    }
    // Gambar di papan klip menjadi lampiran; teks ditempel seperti biasa.
    _paste() {
        const c = this.app.win.get_clipboard(), f = c.get_formats();
        if (f.contain_gtype(Gdk.FileList.$gtype) || f.contain_mime_type('text/plain') || !f.contain_gtype(Gdk.Texture.$gtype)) return false;
        c.read_texture_async(null, (_c, r) => {
            try {
                if (this.items.length >= MOST) throw new Error(`Paling banyak ${MOST} lampiran per pesan.`);
                this.items.push({name: 'tempelan.png', image: picture(c.read_texture_finish(r).save_to_png_bytes().toArray())}); this._shelf();
            } catch (e) { this.app.toast(e.message); }
        });
        return true;
    }
    _shelf() {
        for (let c; (c = this.shelf.get_first_child());) this.shelf.remove(c);
        this.items.forEach((item, i) => {
            const b = new Gtk.Button({tooltip_text: `Lepas ${item.name}`, css_classes: ['flat', 'folder']}), in_ = new Gtk.Box({spacing: 6});
            in_.append(new Gtk.Image({icon_name: item.image ? 'image-x-generic-symbolic' : 'text-x-generic-symbolic'})); in_.append(new Gtk.Label({label: item.name, ellipsize: 2, max_width_chars: 18})); in_.append(new Gtk.Image({icon_name: 'window-close-symbolic'}));
            b.child = in_; b.connect('clicked', () => { this.items.splice(i, 1); this._shelf(); });
            this.shelf.append(b);
        });
        this.shelf.visible = this.items.length > 0;
        this._button();
    }

    // Saran perintah selama mengetik garis miring. Panah memilih, Tab melengkapi, Enter menjalankan, Esc menutup.
    _suggest() {
        const text = this.text.buffer.text, list = text.startsWith('/') ? suggest(text, this.app) : [];
        for (let c; (c = this.tipList.get_first_child());) this.tipList.remove(c);
        this.found = list; this.tips.visible = list.length > 0;
        for (const s of list) {
            const row = new Gtk.Box({spacing: 12});
            row.append(new Gtk.Label({label: s.name, xalign: 0, width_chars: 13, ellipsize: 3, max_width_chars: 30}));
            row.append(new Gtk.Label({label: s.about, xalign: 0, hexpand: true, ellipsize: 3, css_classes: ['dimmed', 'caption']}));
            this.tipList.append(new Gtk.ListBoxRow({child: row, can_focus: false}));
        }
        if (list.length) { this.tipList.select_row(this.tipList.get_row_at_index(0)); this.tips.vadjustment.value = 0; }
    }
    _pickTip(k, mods) {
        const at = this.tipList.get_selected_row()?.get_index() ?? 0, step = {[Gdk.KEY_Down]: 1, [Gdk.KEY_Up]: -1}[k];
        if (step) {
            const row = this.tipList.get_row_at_index((at + step + this.found.length) % this.found.length), adj = this.tips.vadjustment, [, b] = row.compute_bounds(this.tipList);
            this.tipList.select_row(row);
            adj.value = Math.min(b.get_y(), Math.max(adj.value, b.get_y() + b.get_height() - adj.page_size));
            return true;
        }
        if (k === Gdk.KEY_Escape) { this.tips.visible = false; return true; }
        if (k === Gdk.KEY_Tab) { this._useTip(at, false); return true; }
        if ((k === Gdk.KEY_Return || k === Gdk.KEY_KP_Enter) && !(mods & Gdk.ModifierType.SHIFT_MASK)) { this._useTip(at, true); return true; }
        return false;
    }
    _useTip(i, run) {
        const s = this.found[i];
        if (!s) return;
        this.text.buffer.text = s.more || !run ? `${s.put} ` : s.put;
        this.focus();
        if (run && !s.more) this.send();
    }

    // Perintah dijalankan di sini juga, walau Veno sedang bekerja. Hasilnya tampil di obrolan tetapi tidak dikirim ke model.
    async _command(c, arg, typed) {
        this.tips.visible = false;
        try {
            const said = await c.run(this, arg);
            if (said) { this.toBottom(); this.say('anda', typed); this.note(said); }
        } catch (e) { if (!(e instanceof Error)) logError(e, 'Veno'); this.app.toast(e.message); }
    }

    async compact(note) {
        const {app, chat} = this;
        if (this.cancel) throw new Error('Tunggu sampai tugasnya selesai, atau hentikan dulu.');
        if (!app.active || app.brainMissing()) throw new Error('Otaknya belum siap dipakai.');
        const cancel = this.cancel = new Gio.Cancellable();
        this.busy.visible = true; this.doing.label = 'Meringkas percakapan…'; this._button();
        try {
            const said = await app.agent.compact(chat, note, cancel);
            app.chats.save(chat, false);
            return `Percakapan sebelumnya sudah diringkas. Riwayatnya tetap bisa dibaca di sini, tetapi yang dibawa ke model hanya ini:\n\n${said}`;
        } catch (e) { if (cancel.is_cancelled() || cancelled(e)) throw new Error('Peringkasannya dihentikan.'); throw e; } finally { this.busy.visible = false; if (this.cancel === cancel) this.cancel = null; this._button(); }
    }

    export(text) {
        const d = new Gtk.FileDialog({title: 'Simpan percakapan', modal: true, initial_name: `${(this.chat.title || 'obrolan-veno').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'obrolan-veno'}.md`});
        d.save(this.app.win, null, (_d, r) => {
            let file;
            try { file = d.save_finish(r); } catch { return; } // dibatalkan
            try { file.replace_contents(new TextEncoder().encode(text), null, false, Gio.FileCreateFlags.PRIVATE, null); this.app.toast('Percakapannya disimpan.'); } catch (e) { this.app.toast(`Tidak bisa disimpan: ${e.message}`); }
        });
    }

    _button() {
        // Selama bekerja: kotak kosong berarti tombol berhenti, kotak berisi berarti menyampaikan arahan.
        const full = !!this.text.buffer.text.trim() || !this.cancel && this.items.length > 0, stop = this.cancel && !full;
        this.go.icon_name = stop ? 'media-playback-stop-symbolic' : 'go-up-symbolic';
        this.go.tooltip_text = stop ? 'Berhenti (Esc)' : this.cancel ? 'Sampaikan sekarang (Enter)' : 'Kirim (Enter)';
        this.go.sensitive = !!this.cancel || full;
    }

    refresh() {
        const {app} = this, p = app.active, lack = app.brainMissing();
        const menu = new Gio.Menu(), brains = new Gio.Menu(), more = new Gio.Menu();
        for (const q of app.providers) brains.append(q.name, `set.brain::${q.id}`);
        if (p) {
            const tiers = new Gio.Menu();
            tiers.append('Bawaan model', 'win.effort::');
            for (const [id, name] of Object.entries(EFFORTS)) tiers.append(`${name} (${id})`, `win.effort::${id}`);
            more.append('Pilih model…', 'win.model');
            more.append_submenu('Effort', tiers);
        }
        more.append('Atur otak…', 'win.page::brain');
        menu.append_section(null, brains); menu.append_section(null, more);
        this.brain.menu_model = menu;
        const m = p ? this.mode === 'work' && app.heavy?.(p.id) || modelOf(p, app.models) : '', e = p && app.effort(p.id);
        this.brain.label = !p ? 'Pilih otak' : lack ? `${p.name} · belum lengkap` : `${p.name} · ${m.length > 26 ? `${m.slice(0, 25)}…` : m}${e ? ` · ${e}` : ''}`;
        if (this.mode !== 'work') return;
        const on = app.settings.get_boolean('allow-work');
        this.composer.visible = on;
        this.stack.visible_child_name = !on ? 'locked' : this.list.get_first_child() ? 'list' : 'empty';
        this.where.label = this.chat.folder ? GLib.path_get_basename(this.chat.folder) : 'Pilih folder';
        this.folder.tooltip_text = this.chat.folder || 'Folder tempat Veno boleh bekerja';
    }

    focus() { this.text.grab_focus(); const b = this.text.buffer; b.place_cursor(b.get_end_iter()); }

    pickFolder() {
        const d = new Gtk.FileDialog({title: 'Folder tempat Veno boleh bekerja', modal: true});
        if (this.chat.folder) d.initial_folder = Gio.File.new_for_path(this.chat.folder);
        d.select_folder(this.app.win, null, (_d, r) => {
            let path;
            try { path = d.select_folder_finish(r)?.get_path(); } catch { return; } // dibatalkan
            if (path) this.setFolder(path);
        });
    }
    // Berganti folder berarti tugas baru: izin dan riwayatnya tidak ikut pindah.
    setFolder(path) {
        const bad = folderProblem(path);
        if (bad) { this.app.toast(bad); return; }
        this.app.settings.set_string('work-folder', path);
        this.clear();
    }

    // Tugas baru yang dimulai Veno sendiri atas permintaan pengguna, misalnya perbaikan. Folder pilihan pengguna tidak berubah.
    start(folder, text, session = {}) {
        this.clear();
        Object.assign(this.chat, {folder, session});
        this.text.buffer.text = text; this.refresh(); this.send();
    }

    send() {
        let text = this.text.buffer.text.trim();
        if (!text && (this.cancel || !this.items.length)) return;
        const cmd = parse(text);
        if (cmd) {
            const c = find(cmd.name), skill = c ? null : skillOf(cmd.name, this.app);
            if (!c && !skill) { this.app.toast(`Tidak ada perintah /${cmd.name}. Ketik / untuk melihat semuanya.`); return; }
            if (c) { this.text.buffer.text = ''; this.done = this._command(c, cmd.arg, text); return; }
            text = `Pakai skill "${skill.id}"${cmd.arg ? ` untuk ini: ${cmd.arg}` : '.'}`;
        }
        if (this.cancel) {
            if (this.items.length) { this.app.toast('Lampiran baru bisa dikirim setelah tugas ini selesai.'); return; }
            const bad = this.app.agent.steer(this.chat, text);
            if (bad) { this.app.toast(bad); return; }
            this.text.buffer.text = '';
            this.toBottom();
            this.say('anda', text); this.note('Disampaikan setelah langkah yang sedang berjalan.');
            return;
        }
        const {app} = this, p = app.active, lack = app.brainMissing(), bad = this.mode === 'work' ? folderProblem(this.chat.folder) : null;
        if (bad) { app.toast(bad, 'Pilih folder', () => this.pickFolder()); return; }
        this.text.buffer.text = '';
        this.toBottom(); hush();
        const items = this.items, load = pack(text, items);
        this.items = []; this._shelf();
        this.say('anda', load.show ?? text);
        app.tank.feed();
        if (!p) this.note('Belum ada otak yang dipilih.', 'Pilih otak', () => app.go('brain'));
        else if (lack) this.note(`${p.name} belum bisa dipakai: ${lack}.`, 'Lengkapi', () => app.go('brain'));
        else if (app.demo) this.note('Ini hanya contoh tampilan. Jalankan Veno tanpa --demo untuk mengobrol.');
        else { this.done = this._run(text, load, items); return; }
        this.items = items; this._shelf();
        this.text.buffer.text = text; // belum terkirim, jadi jangan sampai hilang
    }

    async _run(text, load = {text, show: null, images: []}, items = []) {
        const {app, chat} = this, cancel = this.cancel = new Gio.Cancellable();
        let live = null, shown = '', timer = 0, ok = false, answer = '', card = null, sick = false;
        const save = () => { if (sick) return; try { if (chat.messages.length) app.chats.save(chat); } catch (e) { sick = true; logError(e, 'Veno'); this.note('Riwayat obrolan ini tidak bisa disimpan.'); } };
        const flush = () => { if (timer) GLib.source_remove(timer); timer = 0; if (live) this._fill(live, shown); };
        const ui = {
            round: () => { flush(); live = null; this.doing.label = 'Berpikir…'; },
            text: t => {
                if (!t) return;
                shown = t; live ??= this.say('veno', '');
                timer ||= GLib.timeout_add(GLib.PRIORITY_DEFAULT, 60, () => { timer = 0; if (live) this._fill(live, shown); return GLib.SOURCE_REMOVE; });
            },
            note: (t, r) => {
                flush(); live = null;
                const failed = !r.ok && r.name ? `${t}: ${r.text.split('\n')[0].slice(0, 200)}` : t;
                if (r.name === 'jalankan') this._output(t, r); else this.note(failed, r.undo ? 'Urungkan' : null, r.undo && (() => this._undo(r.undo, chat)));
            },
            plan: steps => { flush(); live = null; if (!card) this._add(card = new Gtk.Box({orientation: V, spacing: 4, css_classes: ['rencana']})); this._plan(card, steps); },
            wait: secs => { this.doing.label = `Penyedianya terganggu. Mencoba lagi dalam ${secs} detik…`; },
            saved: save,
            changes: d => { flush(); live = null; const step = chat.jejak?.at(-1); this._add(changed(d, () => this.rewind(step))); },
            left: texts => { if (!this.text.buffer.text) this.text.buffer.text = texts.join('\n'); }, // belum sempat dibaca, jadi jangan sampai hilang
            approve: async req => {
                flush(); live = null;
                this.doing.label = 'Menunggu jawaban Anda';
                app.asked(req.title);
                const said = await this._card(req, cancel);
                this.doing.label = 'Bekerja…';
                return said;
            },
        };
        this.busy.visible = true; this.doing.label = 'Berpikir…'; this._button();
        if (this.mode === 'work') app.watching(true);
        try {
            answer = await app.agent.send(chat, load.text, ui, cancel, {images: load.images, show: load.show});
            ok = true;
        } catch (e) {
            flush();
            if (cancel.is_cancelled() || cancelled(e)) this.note('Dihentikan.');
            else {
                if (!(e instanceof Error)) logError(e, 'Veno');
                const router = e.offline && app.active?.id === '9router' && app.programs['9router'];
                this.note(e.message, router ? 'Nyalakan 9router' : null, () => app.startRouter());
                if (!chat.messages.some(m => m.text === load.text)) { if (!this.text.buffer.text) this.text.buffer.text = text; if (!this.items.length) { this.items = items; this._shelf(); } }
            }
        }
        app.desktop.done?.(); // beres, gagal, atau dihentikan: mousenya kembali ke pengguna
        flush();
        this.busy.visible = false; this.cancel = null; this._button();
        const state = ok ? chat.state ?? 'selesai' : 'terhenti', used = chat.last?.rounds > 1 ? useText(chat.last.use) : '';
        if (used) this.note(`${chat.last.rounds} putaran, ${used}`);
        if (this.mode === 'work') app.watching(false, state === 'selesai' || state === 'bertanya');
        save();
        app.finished(this.mode, state, plain(answer));
    }

    // Rencana kerja: satu kartu per tugas, isinya diganti setiap kali diperbarui.
    _plan(box, steps) {
        for (let c; (c = box.get_first_child());) box.remove(c);
        box.append(new Gtk.Label({label: `Rencana, ${steps.filter(s => s.status === 'selesai').length} dari ${steps.length} selesai`, css_classes: ['heading'], xalign: 0}));
        for (const s of steps) {
            const row = new Gtk.Box({spacing: 8, css_classes: [s.status]}), text = new Gtk.Box({orientation: V, hexpand: true}), mark = new Gtk.Label({label: MARK[s.status][0], tooltip_text: MARK[s.status][1], width_chars: 2, valign: Gtk.Align.START});
            mark.update_property([Gtk.AccessibleProperty.LABEL], [MARK[s.status][1]]);
            text.append(new Gtk.Label({label: reveal(s.isi), xalign: 0, wrap: true, wrap_mode: 2}));
            if (s.bukti) text.append(new Gtk.Label({label: reveal(s.bukti), xalign: 0, wrap: true, wrap_mode: 2, css_classes: ['caption', 'dimmed']}));
            row.append(mark); row.append(text); box.append(row);
        }
    }

    _undo(undo, chat) {
        try { undo(); } catch (e) { this.app.toast(e.message); return; }
        this.app.toast('Sudah diurungkan.');
        try { if (!this.cancel) this.app.chats.save(chat); } catch (e) { logError(e, 'Veno'); }
    }

    // Hasil: berhasil atau tidak.
    async rewind(step) {
        const {app, chat} = this;
        try {
            const r = await app.agent.rewind(chat, step);
            app.toast(r.sisa.length ? `${r.balik.length} berkas dikembalikan. Dibiarkan karena sudah berubah lagi atau tidak bisa disentuh: ${r.sisa.slice(0, 3).join(', ')}${r.sisa.length > 3 ? ` dan ${r.sisa.length - 3} lainnya` : ''}` : `${r.balik.length} berkas dikembalikan.`);
            app.chats.save(chat, false);
            return true;
        } catch (e) { app.toast(e.message); return false; }
    }
    async showChanges() {
        const d = await this.app.agent.changes(this.chat, true);
        if (!d.berkas.length) return 'Isi foldernya sama seperti sebelum percakapan ini.';
        this.toBottom(); this._add(changed(d));
        return null;
    }

    // Kartu persetujuan. Tidak merebut fokus supaya Enter yang sedang diketik tidak menyetujui apa pun.
    _card({title, detail = null, note = null, always = null}, cancel) {
        return new Promise(done => {
            const box = new Gtk.Box({orientation: V, spacing: 8, css_classes: ['izin']});
            box.append(new Gtk.Label({label: reveal(title), css_classes: ['heading'], xalign: 0, wrap: true, wrap_mode: 2}));
            if (detail) {
                const l = new Gtk.Label({label: reveal(detail), css_classes: ['monospace', 'caption'], xalign: 0, yalign: 0, selectable: true, focusable: false, wrap: true, wrap_mode: 1});
                box.append(new Gtk.ScrolledWindow({child: l, propagate_natural_height: true, max_content_height: 240, hscrollbar_policy: Gtk.PolicyType.NEVER, css_classes: ['isi']}));
            }
            if (note) box.append(new Gtk.Label({label: reveal(note), css_classes: ['caption', 'dimmed'], xalign: 0, wrap: true, wrap_mode: 2}));
            const row = new Gtk.Box({spacing: 8}), buttons = {};
            let over = false, stop = 0;
            const end = said => {
                if (over) return;
                over = true;
                box.remove(row);
                box.append(new Gtk.Label({label: {no: 'Ditolak', yes: 'Diizinkan', always: 'Diizinkan seterusnya'}[said], css_classes: ['caption', 'dimmed'], xalign: 0}));
                if (stop) GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { cancel.disconnect(stop); return GLib.SOURCE_REMOVE; }); // tidak boleh dari dalam sinyalnya sendiri
                this.card = null;
                done(said);
            };
            for (const [id, label, css] of [['yes', 'Izinkan', ['suggested-action']], ...always ? [['always', always, []]] : [], ['no', 'Tolak', []]]) {
                const b = buttons[id] = new Gtk.Button({label, css_classes: css});
                b.connect('clicked', () => end(id));
                row.append(b);
            }
            box.append(row);
            this.toBottom();
            this._add(box);
            this.card = buttons;
            stop = cancel.connect(() => end('no'));
        });
    }

    _output(title, r) {
        const l = new Gtk.Label({label: reveal(r.text), css_classes: ['monospace', 'caption'], xalign: 0, yalign: 0, selectable: true, wrap: true, wrap_mode: 1});
        const e = new Gtk.Expander({label: r.ok ? title : `${title} (gagal)`, css_classes: ['kabar', 'caption'],
            child: new Gtk.ScrolledWindow({child: l, propagate_natural_height: true, max_content_height: 260, hscrollbar_policy: Gtk.PolicyType.NEVER, css_classes: ['isi']})});
        e.label_widget.ellipsize = 3;
        this._add(e);
    }

    _fill(l, text) { l.set_markup(toMarkup(text)); }

    // who: 'anda' atau 'veno'
    say(who, text) {
        const mine = who === 'anda';
        const l = new Gtk.Label({wrap: true, wrap_mode: 2, natural_wrap_mode: Gtk.NaturalWrapMode.WORD, selectable: true, xalign: 0, max_width_chars: 58,
            halign: mine ? Gtk.Align.END : Gtk.Align.START, css_classes: ['pesan', who]});
        if (mine) { l.margin_start = 48; l.label = text; } else { l.margin_end = 48; this._fill(l, text); }
        this._add(l);
        return l;
    }

    // Kabar di antara pesan: aksi yang dijalankan, ingatan baru, atau masalah.
    note(text, button = null, run = null) {
        const box = new Gtk.Box({spacing: 8, css_classes: ['kabar'], halign: Gtk.Align.START});
        box.append(new Gtk.Label({label: text, wrap: true, wrap_mode: 2, xalign: 0, css_classes: ['caption'], max_width_chars: 64, selectable: true, focusable: false}));
        if (button) {
            const b = new Gtk.Button({label: button, css_classes: ['flat', 'caption-heading'], valign: Gtk.Align.CENTER});
            b.connect('clicked', () => { if (button === 'Urungkan') b.sensitive = false; run(); });
            box.append(b);
        }
        this._add(box);
    }

    _add(w) { this.list.append(w); this.stack.visible_child_name = 'list'; }

    _wipe() {
        this.cancel?.cancel();
        for (let c; (c = this.list.get_first_child());) this.list.remove(c);
    }

    clear() {
        this._wipe();
        this.chat = newChat(this.mode, this.mode === 'work' ? this.app.settings.get_string('work-folder') : '');
        this.stack.visible_child_name = 'empty';
        this.refresh();
        GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => { if (this.widget.get_mapped()) this.focus(); return GLib.SOURCE_REMOVE; });
    }

    // Membuka obrolan lama dari riwayat.
    open(id) {
        const c = this.app.chats.load(id);
        if (!c) { this.app.toast('Obrolan itu tidak bisa dibuka.'); return; }
        this._wipe();
        this.chat = c;
        const args = {};
        for (const m of c.messages) {
            for (const q of m.calls ?? []) args[q.id] = q.args;
            if (m.role === 'tool') this.note(`${describe(m.name, args[m.id])}${m.error ? ' (gagal)' : ''}`);
            else if (m.text && !m.auto) this.say(m.role === 'user' ? 'anda' : 'veno', m.tampil ?? m.text);
        }
        if (c.plan) { const card = new Gtk.Box({orientation: V, spacing: 4, css_classes: ['rencana']}); this._plan(card, c.plan); this._add(card); }
        if (['berjalan', 'terputus'].includes(c.state)) this.note('Pekerjaan ini terputus sebelum selesai.', 'Lanjutkan', () => { if (!this.cancel) { this.text.buffer.text = 'Lanjutkan pekerjaan yang terputus tadi.'; this.send(); } });
        this.toBottom();
        this.refresh();
    }
}
