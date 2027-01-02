// Halaman obrolan dan halaman tugas: daftar pesan, kartu persetujuan, kotak tulis, dan pemilih otak.
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import {card as changed, clash, reach} from './changes.js';
import {contextSheet} from './context.js';
import {find, parse, skillOf, suggest} from './commands.js';
import {NONE, chooser, homeOf, nameOf, tilde} from './projects.js';
import {EFFORTS, modelOf} from './providers.js';
import {KINDS, MOST, pack, picture, read, unpack} from './agent/attach.js';
import {carried, fullness, newChat} from './agent/chats.js';
import {cancelled} from './agent/http.js';
import {short, useText} from './agent/loop.js';
import {appName, isApp} from './agent/lore.js';
import {describe, folderProblem} from './agent/tools.js';
import {ROUTINE, photo} from './potret.js';
import {preview} from './pratinjau.js';
import {plain, toMarkup} from './markup.js';
import {Background, terminal} from './terminal.js';
import {stageOf} from './status.js';
import {MOST as TASKS, Thread, Threads} from './threads.js';
import {hush} from './agent/voice.js';
import {readOut, voiceButton} from './suara.js';

const V = Gtk.Orientation.VERTICAL;
const BUSY = 'Tunggu sampai jawabannya selesai, atau hentikan dulu.';
const LOST = /^\(\d+ gambar terlampir: /m; // gambarnya sendiri tidak pernah disimpan di riwayat
const MARK = {belum: ['○', 'Belum'], jalan: ['▸', 'Sedang dikerjakan'], selesai: ['✓', 'Selesai'], batal: ['✕', 'Dibatalkan']};
const TRY = {
    chat: ['Buka browser', 'Jangan ganggu, aku lagi kerja', 'Ingat, aku suka kopi tanpa gula'],
    work: ['Jelaskan isi proyek ini', 'Jalankan tesnya dan perbaiki yang gagal', 'Rapikan README'],
};
// Karakter yang bisa menyamarkan isi perintah diperlihatkan sebagai kodenya.
const reveal = s => s.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

// Pesan terakhir memang minta sesuatu dibukakan, dan itu langkah penutupnya: biarkan pengguna di sana.
const typed = m => m.tampil?.replace(/(^|\n\n)Lampiran: [^\n]*$/, '') ?? m.text; // yang ditulis pengguna, tanpa daftar lampirannya
const goal = chat => { const turn = chat.messages.slice(chat.messages.findLastIndex(m => m.role === 'user' && !m.auto) + 1); return ['buka_aplikasi', 'buka_web', 'fokus_jendela', 'pindah_workspace'].includes(turn.findLast(m => m.calls?.length)?.calls.at(-1).name); };

export class ChatPage {
    // app: VenoWindow
    constructor(app, mode = 'chat') {
        Object.assign(this, {app, mode, items: [], home: mode === 'work' ? app.settings.get_string('work-folder') : ''}); // home: folder untuk sesi berikutnya
        this.threads = new Threads(this);
        this.plain = () => app.settings.get_string('voice') === 'singkat';
        this.now = this.shown = this.threads.add(new Thread(this._new(), this.plain));
        this.pane = new Adw.Bin({child: this.shown.scroll});

        this.stack = new Gtk.Stack({vexpand: true, transition_type: Gtk.StackTransitionType.CROSSFADE});
        this.stack.add_named(this._empty(), 'empty');
        if (mode === 'work') this.stack.add_named(this._locked(), 'locked');
        this.stack.add_named(this.pane, 'list');
        this.widget = new Gtk.Box({orientation: V});
        this.widget.append(this.threads.strip);
        this.widget.append(this.stack);
        if (mode === 'work') this.widget.append(new Adw.Clamp({maximum_size: 720, child: (this.background = new Background(j => this._halted(j))).widget}));
        this.widget.append(new Adw.Clamp({maximum_size: 720, child: this.under = new Adw.Bin({child: this.shown.busy})}));
        this.widget.append(this.composer = new Adw.Clamp({maximum_size: 720, child: this._composer()}));
        if (mode === 'work') app.settings.connect('changed::allow-work', () => this.refresh());
    }

    // Percakapan yang dituju: biasanya yang sedang dibuka, kecuali selama kabar dari tugas lain dituliskan lewat on().
    get chat() { return this.now.chat; } get list() { return this.now.list; } get busy() { return this.now.busy; } get scroll() { return this.now.scroll; }
    get cancel() { return this.now.cancel; } set cancel(v) { this.now.cancel = v; }
    get card() { return this.now.card; } set card(v) { this.now.card = v; }
    get done() { return this.now.done; } set done(v) { this.now.done = v; }
    toBottom() { this.now.toBottom(); }
    on(t, f) { const was = this.now; this.now = t; try { return f(); } finally { this.now = was; } }
    _new() { return newChat(this.mode, this.home); }

    // Menampilkan percakapan lain. Yang ditinggalkan tetap bekerja.
    show(t) {
        const old = this.shown;
        this._edit(null);
        this.now = this.shown = t;
        if (old !== t) this.threads.leave(old);
        this.pane.child = t.scroll; this.under.child = t.busy;
        this.tips.visible = false;
        const home = this.mode === 'work' && !t.chat.proyek && (t.chat.salinan?.asal ?? t.chat.folder);
        if (home && home !== this.home && !folderProblem(home)) { this.home = home; this.app.settings.set_string('work-folder', home); } // sesi baru mengikuti proyek yang dibuka
        this.refresh(); this._button(); this._strip();
    }
    // Dicatat juga di percakapannya, bila yang dibuka memang mengerjakan folder itu.
    _halted(j) {
        const t = this.shown;
        if (!t.empty && (t.chat.salinan?.folder ?? t.chat.folder) === j.root) this.on(t, () => this.note(`Anda menghentikan perintah latar: ${j.command}`, 'Lihat riwayat', () => this.background.showPast()));
    }
    _strip() { this.threads.draw(this.shown); this.app.title?.(); this._weigh(); }
    // Angka konteks di kotak tulis. Petunjuk dan ingatannya dihitung sekali sesudah semua kabar yang datang bersamaan.
    _weigh() {
        if (this.mode !== 'work') return;
        this.due ||= GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this.due = 0;
            try { this.shown.base = this.app.agent.load(this.shown.chat).bagian.reduce((n, b) => n + b.token, 0); } catch (e) { logError(e, 'Veno'); this.shown.base = 0; }
            this._meter();
            return GLib.SOURCE_REMOVE;
        });
    }
    _meter() {
        if (this.mode !== 'work') return;
        const {chat, base = 0} = this.shown, list = carried(chat), full = fullness(list), sum = short(base + list.reduce((n, m) => n + Math.ceil(JSON.stringify(m).length / 4), 0));
        this.meter.visible = !!homeOf(chat); this.meter.label = `${sum} · ${full}%`;
        this.meter.tooltip_text = `Konteks: sekitar ${sum} token dibawa ke model. Percakapannya ${full}% dari batas sebelum diringkas otomatis. Klik untuk melihat isinya.`;
        this.meter.update_property([Gtk.AccessibleProperty.LABEL], [`Konteks sekitar ${sum} token, percakapan ${full} persen penuh`]);
    }
    // Isi konteks percakapan yang sedang dibuka.
    showContext() { this.sheet = contextSheet(this); }
    _state(t, state) { t.state = state; this._strip(); }
    // Dihapus dari riwayat: pekerjaannya ikut berhenti.
    forget(id) {
        const t = this.threads.find(id);
        if (!t) return;
        t.chat.gone = true; t.cancel?.cancel(); t.keep = false;
        if (t === this.shown) this.clear(); else { this.threads.drop(t); this._strip(); }
    }

    _intro(title, text) {
        const box = new Gtk.Box({orientation: V, spacing: 8, valign: Gtk.Align.CENTER, halign: Gtk.Align.CENTER, margin_start: 18, margin_end: 18});
        box.append(box.head = new Gtk.Label({label: title, css_classes: ['title-1'], wrap: true, justify: Gtk.Justification.CENTER}));
        box.append(new Gtk.Label({label: text, css_classes: ['dimmed'], wrap: true, max_width_chars: 52, justify: Gtk.Justification.CENTER, margin_bottom: 10}));
        return box;
    }

    _empty() {
        const box = this.mode === 'work' ? this._intro('Beri perintah. Kita menonton.', 'Veno membaca dan mengubah berkas di folder proyek ini. Setiap perintah terminal dan perubahan diperlihatkan dulu. Misalnya:')
            : this._intro('Kita mendengarkan.', 'Obrolan umum, tanpa proyek. Untuk mengerjakan kode atau berkas, pilih proyeknya di kotak tulis. Misalnya:');
        this.hero = box.head;
        for (const t of TRY[this.mode]) {
            const b = new Gtk.Button({label: t, halign: Gtk.Align.CENTER, css_classes: ['pill', 'saran']});
            b.connect('clicked', () => { this.text.buffer.text = t; this.focus(); });
            box.append(b);
        }
        return box;
    }

    _locked() {
        const box = this._intro('Mode tugas masih mati', 'Jika dinyalakan, otak yang aktif bisa membaca berkas, mengubahnya, dan menjalankan perintah terminal di folder proyek yang Anda buka. Isi berkas yang dibaca dikirim ke penyedia otak itu. Perintah dan perubahan selalu menunggu persetujuan Anda.');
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
            if (k === Gdk.KEY_Escape && this.editing) { this._edit(null); return true; }
            if (k === Gdk.KEY_Escape && this.cancel) { this.cancel.cancel(); return true; }
            if (k !== Gdk.KEY_Return && k !== Gdk.KEY_KP_Enter || mods & Gdk.ModifierType.SHIFT_MASK) return false;
            this.send();
            return true;
        });
        this.text.add_controller(keys);

        this.brain = new Gtk.MenuButton({css_classes: ['flat', 'otak'], tooltip_text: 'Pilih otak', always_show_arrow: true, can_shrink: true, direction: Gtk.ArrowType.UP});
        const row = new Gtk.Box({margin_start: 6, margin_end: 6, margin_bottom: 6, spacing: 2});
        const at = new Gtk.Box({spacing: 6});
        at.append(new Gtk.Image({icon_name: 'folder-symbolic'})); at.append(this.where = new Gtk.Label({ellipsize: 1, max_width_chars: 22}));
        this.folder = new Gtk.MenuButton({child: at, css_classes: ['flat', 'otak'], direction: Gtk.ArrowType.UP, popover: chooser(this.app)});
        row.append(this.folder);
        this.meter = new Gtk.Button({css_classes: ['flat', 'caption', 'konteks'], valign: Gtk.Align.CENTER, visible: false});
        this.meter.connect('clicked', () => this.showContext());
        this.clip = this._clip(); this.voice = voiceButton(this.app);
        row.append(this.brain); row.append(new Gtk.Box({hexpand: true})); row.append(this.meter); row.append(this.voice); row.append(this.clip); row.append(this.go);
        const box = this.box = new Gtk.Box({orientation: V, css_classes: ['tulis'], margin_start: 18, margin_end: 18, margin_bottom: 18});
        this.tipList = new Gtk.ListBox({css_classes: ['navigation-sidebar'], can_focus: false});
        this.tipList.connect('row-activated', (_l, r) => this._useTip(r.get_index(), true));
        this.tips = new Gtk.ScrolledWindow({child: this.tipList, visible: false, propagate_natural_height: true, max_content_height: 260, hscrollbar_policy: Gtk.PolicyType.NEVER, css_classes: ['perintah']});
        this.shelf = new Gtk.FlowBox({selection_mode: Gtk.SelectionMode.NONE, visible: false, margin_start: 10, margin_end: 10, margin_top: 8, column_spacing: 6, row_spacing: 6, max_children_per_line: 6});
        this.fixing = new Gtk.Box({spacing: 8, visible: false, margin_start: 12, margin_end: 6, margin_top: 6});
        this.fixing.append(new Gtk.Image({icon_name: 'document-edit-symbolic'})); this.fixing.append(new Gtk.Label({label: 'Mengubah pesan. Jawaban sesudahnya diganti.', xalign: 0, hexpand: true, wrap: true, css_classes: ['caption', 'dimmed']}));
        const undo = new Gtk.Button({icon_name: 'window-close-symbolic', tooltip_text: 'Batal mengubah (Esc)', css_classes: ['flat', 'circular']}); undo.connect('clicked', () => this._edit(null)); this.fixing.append(undo);
        box.append(this.tips); box.append(this.fixing); box.append(this.shelf); box.append(over); box.append(row);
        const drop = Gtk.DropTarget.new(Gdk.FileList.$gtype, Gdk.DragAction.COPY);
        drop.connect('drop', (_d, v) => { this.dropped = this.attach(v.get_files().map(f => f.get_path()).filter(Boolean)); return true; });
        box.add_controller(drop);
        this._button();
        return box;
    }

    // Tombol penjepit: memilih dulu apa yang dilampirkan.
    _clip() {
        const list = new Gtk.Box({orientation: V}), pop = new Gtk.Popover({child: list}), b = new Gtk.MenuButton({icon_name: 'mail-attachment-symbolic', tooltip_text: 'Lampirkan', css_classes: ['flat', 'lampir'], direction: Gtk.ArrowType.UP, valign: Gtk.Align.CENTER, popover: pop});
        b.kinds = {};
        for (const [id, k] of Object.entries(KINDS)) {
            const in_ = new Gtk.Box({spacing: 12}), text = new Gtk.Box({orientation: V});
            text.append(new Gtk.Label({label: k.name, xalign: 0})); text.append(new Gtk.Label({label: k.about, xalign: 0, css_classes: ['caption', 'dimmed']}));
            in_.append(new Gtk.Image({icon_name: k.icon})); in_.append(text);
            const one = b.kinds[id] = new Gtk.Button({child: in_, css_classes: ['flat']}); one.connect('clicked', () => { pop.popdown(); this.pickFiles(id); });
            list.append(one);
        }
        return b;
    }
    pickFiles(kind) {
        const {name, ends} = KINDS[kind], filters = new Gio.ListStore({item_type: Gtk.FileFilter.$gtype}), only = new Gtk.FileFilter({name}), all = new Gtk.FileFilter({name: 'Semua berkas'});
        for (const e of ends) only.add_suffix(e);
        if (kind === 'dokumen') only.add_mime_type('text/*');
        all.add_pattern('*'); filters.append(only); filters.append(all);
        const d = new Gtk.FileDialog({title: `Lampirkan ${name.toLowerCase()}`, modal: true, filters, default_filter: only});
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
        const t = this.now;
        try {
            const said = await c.run(this, arg);
            if (said) this.on(t, () => { this.toBottom(); this.say('anda', typed); this.note(said); });
        } catch (e) { if (!(e instanceof Error)) logError(e, 'Veno'); this.app.toast(e.message); }
    }

    async compact(note) {
        const {app, chat} = this;
        if (this.cancel) throw new Error('Tunggu sampai tugasnya selesai, atau hentikan dulu.');
        if (!app.active || app.brainMissing()) throw new Error('Otaknya belum siap dipakai.');
        const cancel = this.cancel = new Gio.Cancellable();
        const t = this.now;
        t.status.start(); t.status.set('ringkas'); this._button(); this._state(t, 'jalan');
        app.watching(true); app.staging('ringkas');
        let ok = false;
        try {
            const said = await app.agent.compact(chat, note, cancel);
            app.chats.save(chat, false); ok = true;
            return `Percakapan sebelumnya sudah diringkas. Riwayatnya tetap bisa dibaca di sini, tetapi yang dibawa ke model hanya ini:\n\n${said}`;
        } catch (e) { if (cancel.is_cancelled() || cancelled(e)) throw new Error('Peringkasannya dihentikan.'); throw e; } finally { t.status.stop(); t.cancel = null; this._button(); this._state(t, ''); this._rest(ok); }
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
        const {cancel} = this.shown, full = !!this.text.buffer.text.trim() || !cancel && this.items.length > 0, stop = cancel && !full;
        this.go.icon_name = stop ? 'media-playback-stop-symbolic' : 'go-up-symbolic';
        this.go.tooltip_text = stop ? 'Berhenti (Esc)' : cancel ? 'Sampaikan sekarang (Enter)' : 'Kirim (Enter)';
        this.go.sensitive = !!cancel || full;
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
        const {chat} = this.shown, home = homeOf(chat), lost = this.mode === 'chat' && home; // lost: proyek asalnya sudah tidak ada
        this.where.label = home ? `${nameOf(home)}${chat.salinan ? ' (salinan)' : ''}` : this.mode === 'work' ? 'Pilih proyek' : NONE;
        this.folder.tooltip_text = lost ? `Dulu di ${tilde(home)}. Pilih proyek untuk melanjutkannya di sana` : chat.salinan ? `Salinan dari ${tilde(home)}` : home ? `Proyek di ${tilde(home)}` : 'Pilih proyek yang dikerjakan';
        if (this.mode !== 'work') { this.stack.visible_child_name = this.shown.empty ? 'empty' : 'list'; return; }
        const on = app.settings.get_boolean('allow-work');
        this.hero.label = home ? `Sesi baru di ${nameOf(home)}` : 'Pilih proyeknya dulu';
        this.composer.visible = on;
        this.stack.visible_child_name = !on ? 'locked' : this.shown.empty ? 'empty' : 'list';
    }

    focus() { this.text.grab_focus(); const b = this.text.buffer; b.place_cursor(b.get_end_iter()); }

    pickFolder() {
        const d = new Gtk.FileDialog({title: 'Folder proyek', modal: true});
        const at = this.chat.salinan?.asal ?? this.chat.folder;
        if (at) d.initial_folder = Gio.File.new_for_path(at);
        d.select_folder(this.app.win, null, (_d, r) => {
            let path;
            try { path = d.select_folder_finish(r)?.get_path(); } catch { return; } // dibatalkan
            if (path) this.app.toProject(path);
        });
    }
    // Berganti proyek berarti sesi baru: izin dan riwayatnya tidak ikut pindah. Hasil: berhasil atau tidak.
    setFolder(path) {
        const bad = folderProblem(path);
        if (bad) { this.app.toast(bad); return false; }
        this.home = path; this.app.settings.set_string('work-folder', path);
        this.clear();
        return true;
    }
    // Yang sedang ditulis di halaman lain dibawa ke sini.
    take(from) {
        if (from === this) return;
        from._edit(null);
        const {text} = from.text.buffer, {items} = from;
        if (text) { this.text.buffer.text = text; from.text.buffer.text = ''; }
        if (items.length) { this.items = items; from.items = []; this._shelf(); from._shelf(); }
    }
    // Obrolan umum menjadi sesi di sebuah proyek, beserta isinya. carry: langsung melanjutkan permintaan tadi di sana.
    move(t, path, carry = false) {
        const {app} = this, {chat} = t, bad = t.cancel ? 'Tunggu sampai jawabannya selesai, atau hentikan dulu.' : folderProblem(path);
        if (bad) { app.toast(bad); return; }
        const was = {...chat};
        Object.assign(chat, {mode: 'work', folder: path, session: {}}); delete chat.claude; delete chat.maju; // sesi model di luar proyek tidak berlaku di sini
        try { app.chats.save(chat, false); } catch (e) { Object.assign(chat, was); app.toast(`Tidak bisa dipindahkan: ${e.message}`); return; }
        this.threads.drop(t);
        if (!carry) app.work.take(this);
        if (t === this.shown) this.clear();
        app.openChat(chat.id);
        app.work.note(`Percakapan ini sekarang di proyek ${nameOf(path)}.`);
        if (carry) app.work.send({said: 'Lanjutkan permintaan tadi di proyek ini.', spoken: !!chat.messages.findLast(m => m.role === 'user' && !m.auto)?.lisan});
    }

    // Tugas baru yang dimulai Veno sendiri atas permintaan pengguna, misalnya perbaikan. Folder pilihan pengguna tidak berubah.
    // proyek: folder aslinya, bila yang dikerjakan sebuah salinan.
    start(folder, text, session = {}, proyek = undefined) {
        this.clear();
        Object.assign(this.chat, {folder, session, proyek});
        this.text.buffer.text = text; this.refresh(); this.send();
    }

    // said: teks dari tombol, tanpa menyentuh yang sedang diketik. pick: model lain untuk pesan ini saja.
    // spoken: diucapkan lewat mikrofon.
    // again: {load, items}, pesan lama yang dikirim ulang apa adanya; lihat again().
    send({said = null, pick = null, spoken = false, again = null} = {}) {
        let text = (said ?? this.text.buffer.text).trim();
        const wipe = () => { if (said === null) this.text.buffer.text = ''; };
        if (!text && (this.cancel || !this.items.length)) return;
        const cmd = again ? null : parse(text);
        if (cmd) {
            const c = find(cmd.name), skill = c ? null : skillOf(cmd.name, this.app);
            if (!c && !skill) { this.app.toast(`Tidak ada perintah /${cmd.name}. Ketik / untuk melihat semuanya.`); return; }
            if (c) { if (said === null) this._edit(null); wipe(); this.done = this._command(c, cmd.arg, text); return; }
            text = `Pakai skill "${skill.id}"${cmd.arg ? ` untuk ini: ${cmd.arg}` : '.'}`;
        }
        if (this.cancel) {
            if (this.items.length) { this.app.toast('Lampiran baru bisa dikirim setelah tugas ini selesai.'); return; }
            let box = null;
            const bad = this.app.agent.steer(this.chat, text, {spoken, sent: m => { box.m = m; }});
            if (bad) { this.app.toast(bad); return; }
            wipe();
            this.toBottom();
            box = this.say('anda', text).box; this.note('Disampaikan setelah langkah yang sedang berjalan.');
            return;
        }
        if (this.editing && said === null) { this._change(text); return; }
        const {app} = this, p = pick ? app.provider(pick.id) : app.active, lack = app.lack(p), bad = this.mode === 'work' ? folderProblem(this.chat.folder) : null;
        if (this.threads.running.length >= TASKS) { app.toast(`Paling banyak ${TASKS} pekerjaan sekaligus. Tunggu salah satunya selesai, atau hentikan.`); return; }
        if (bad) { app.toast(bad, 'Pilih proyek', () => this.folder.popup()); return; }
        wipe();
        this.toBottom(); app.reading = null; hush(); if (!spoken) app.calls?.drop();
        const items = again?.items ?? (said === null ? this.items : []), load = again?.load ?? {...pack(text, items), spoken};
        if (said === null) { this.items = []; this._shelf(); }
        const box = Object.assign(this.say('anda', load.show ?? load.text).box, {load, items});
        app.tank.feed();
        if (!p) this.note('Belum ada otak yang dipilih.', 'Pilih otak', () => app.go('brain'));
        else if (lack) this.note(`${p.name} belum bisa dipakai: ${lack}.`, 'Lengkapi', () => app.go('brain'));
        else if (app.demo) this.note('Ini hanya contoh tampilan. Jalankan Veno tanpa --demo untuk mengobrol.');
        else { this.done = this._run(text, load, items, pick, box, !!again); return; }
        if (said !== null) return;
        this.items = items; this._shelf();
        this.text.buffer.text = text; // belum terkirim, jadi jangan sampai hilang
    }

    async _run(text, load = {text, show: null, images: []}, items = [], pick = null, box = null, again = false) {
        const {app} = this, t = this.now, {chat} = t, cancel = t.cancel = new Gio.Cancellable();
        let live = null, shown = '', timer = 0, ok = false, answer = '', card = null, sick = false, to = null;
        // Semua kabar ditulis ke percakapan ini, walau pengguna sedang membuka yang lain.
        const at = f => (...a) => this.on(t, () => f(...a)), away = () => t !== this.shown, name = () => chat.title || text.replace(/\s+/g, ' ').slice(0, 60), doing = (stage, label = null, state = app.agent.hand === chat.id ? 'memakai' : 'jalan') => { if (t.status.stage !== stage) app.staging(stage); t.status.set(stage, label); if (t.state !== state) this._state(t, state); };
        const save = () => { if (sick) return; try { if (chat.messages.length) app.chats.save(chat); } catch (e) { sick = true; logError(e, 'Veno'); this.on(t, () => this.note('Riwayat obrolan ini tidak bisa disimpan.')); } };
        const flush = () => { if (timer) GLib.source_remove(timer); timer = 0; if (live) this._fill(live, shown); };
        const ui = {
            shows: true, // gambar bisa diperlihatkan di sini
            round: () => { flush(); live = null; doing('pikir'); },
            begin: (name, said) => { flush(); doing(stageOf(name), said); },
            usage: use => t.status.count(use),
            text: at(s => {
                if (!s) return;
                shown = s; live ??= this.say('veno', ''); t.status.live = Math.ceil(s.length / 4); doing('jawab');
                timer ||= GLib.timeout_add(GLib.PRIORITY_DEFAULT, 60, () => { timer = 0; if (live) this._fill(live, shown); return GLib.SOURCE_REMOVE; });
            }),
            note: at((s, r) => {
                flush(); live = null;
                if (t.state === 'layar') doing('pikir');
                const failed = !r.ok && r.name ? `${s}: ${r.text.split('\n')[0].slice(0, 200)}` : s;
                const pic = r.show ?? r.image, shot = pic && r.ok ? photo(app, pic, s, ROUTINE.test(r.name)) : null;
                if (r.name === 'jalankan') this._output(s, r); else this.note(failed, r.undo ? 'Urungkan' : null, r.undo && (() => this._undo(r.undo, chat)));
                if (shot) this._add(shot);
            }),
            // Halaman dari server lokal, hidup di dalam percakapan. Hasil: berhasil diperlihatkan atau tidak.
            preview: async page => { const w = await preview(app, page); if (w) this.on(t, () => { flush(); live = null; this._add(w); }); return !!w; },
            plan: at(steps => { flush(); live = null; if (!card) this._add(card = new Gtk.Box({orientation: V, spacing: 4, css_classes: ['rencana']})); this._plan(card, steps); }),
            // Perintah yang sedang berjalan. Setelah selesai diganti hasil akhirnya dari note().
            live: at((title, source) => {
                flush(); live = null; doing('perintah', title);
                const w = terminal(title, source), {list} = t;
                this._add(w.widget);
                return () => { w.end(); list.remove(w.widget); doing('pikir'); };
            }),
            wait: secs => doing('tunggu', `Penyedianya terganggu. Mencoba lagi dalam ${secs} detik`),
            waiting: s => doing('antre', s, 'layar'),
            saved: () => { save(); if (!away()) this._meter(); },
            move: this.mode === 'chat' ? root => { to = root; } : null, // dipindahkan setelah jawabannya selesai
            changes: at(d => { flush(); live = null; const step = chat.jejak?.at(-1); this._add(changed(d, this._back(t, step))); }),
            learned: at(l => { this.note(`Dipelajari untuk ${isApp(l.proyek ?? '') ? appName(l.proyek) : 'proyek ini'}: ${l.teks}`, 'Buang', () => { app.lessons.remove(l.id); app.toast('Pelajarannya dibuang.'); }); save(); }),
            briefed: at(root => this.note('Proyek ini sudah dirangkum. Sesi berikutnya langsung memakai rangkumannya.', 'Lihat', () => app.showProject(root))),
            left: texts => { if (!away() && !this.text.buffer.text) this.text.buffer.text = texts.join('\n'); else this.on(t, () => this.note(`Belum sempat dibaca: ${texts.join(' / ')}`)); }, // jangan sampai hilang
            approve: async req => {
                flush(); live = null;
                const {stage, text: was} = t.status;
                doing('izin', null, 'izin');
                app.asked(req.title);
                t.ask = {judul: req.title, ...req.detail ? {rincian: req.detail} : {}, ...req.note ? {catatan: req.note} : {}}; // dibaca oleh kendali dari luar
                if (away()) app.toast(`Menunggu izin: ${name()}`, 'Buka', () => { app.go(this.mode); this.show(t); });
                const asked = this.on(t, () => this._card(req, cancel));
                app.calls?.ask(t, req, away() ? name() : '');
                const said = await asked;
                app.calls?.settled(t); t.ask = null;
                doing(stage, was);
                return said;
            },
        };
        t.title = name();
        const brain = app.provider(pick?.id ?? app.settings.get_string('brain'));
        t.status.start(brain ? app.agent._effort(brain, this.mode, pick) : ''); this._button(); this._strip();
        app.watching(true); // permainannya mengalah sendiri bila tubuhnya dipakai mengklik atau membuka aplikasi
        doing('pikir');
        try {
            if (this.mode === 'work' && !chat.salinan && app.agent.busy(chat)) {
                doing('salin');
                try { await app.agent.separate(chat); } catch (e) { throw new Error(`Tugas lain sedang bekerja di folder ini, dan salinannya tidak bisa dibuat: ${e.message}`); }
                this.on(t, () => this.note('Tugas lain sedang bekerja di folder ini, jadi yang ini memakai salinannya sendiri. Anda yang memutuskan kapan hasilnya digabungkan.'));
                if (!away()) this.refresh();
                this._strip();
                cancel.set_error_if_cancelled(); doing('pikir');
            }
            answer = await app.agent.send(chat, load.text, ui, cancel, {images: load.images, show: load.show, pick, spoken: load.spoken, sent: m => { if (box) box.m = m; }});
            ok = true;
        } catch (e) {
            flush();
            this.on(t, () => {
                if (cancel.is_cancelled() || cancelled(e)) { this.note('Dihentikan.'); return; }
                if (!(e instanceof Error)) logError(e, 'Veno');
                const router = e.offline && app.active?.id === '9router' && app.programs['9router'];
                t.failed = e.message;
                this.note(e.message, router ? 'Nyalakan 9router' : null, () => app.startRouter());
                if (!away() && !pick && !again && !chat.messages.some(m => m.text === load.text)) { if (!this.text.buffer.text) this.text.buffer.text = text; if (!this.items.length) { this.items = items; this._shelf(); } }
            });
        }
        if (!app.agent.hand) app.desktop.done?.(); // beres, gagal, atau dihentikan: mousenya kembali ke pengguna
        flush();
        t.status.stop(); t.cancel = null; this._button();
        const state = ok ? chat.state ?? 'selesai' : 'terhenti', used = chat.last?.rounds > 1 ? useText(chat.last.use) : '';
        this.on(t, () => {
            if (used) this.note(`${chat.last.rounds} putaran, ${used}`);
            if (ok && chat.last?.kurang?.length) this.note(`Belum terbukti: ${chat.last.kurang.join('; ')}.`);
            const more = ok && chat.last?.macet ? app.agent.stronger(chat) : null;
            if (more) this.note(`Modelnya tampak kesulitan. ${more.nama} bisa mencobanya untuk satu pesan; pemakaiannya masuk ke akun itu.`, `Lanjutkan dengan ${more.nama}`, () => this.send({said: 'Lanjutkan pekerjaan tadi sampai tuntas. Pendekatan sebelumnya belum berhasil, jadi cari penyebabnya dari awal.', pick: more}));
            if (chat.salinan) this._copied(t);
        });
        this._rest(state === 'sebagian' ? state : state !== 'terhenti');
        this._state(t, state);
        save();
        if (to && ok && !chat.gone) { this.move(t, to, true); return; }
        if (!chat.gone && !app.win.is_active && !app.agent.hand && !goal(chat) && await app.desktop.back?.()) { app.go(this.mode); this.show(t); }
        if (away() && !chat.gone) app.toast(`${{selesai: 'Selesai', sebagian: 'Belum tuntas', bertanya: 'Veno bertanya'}[state] ?? 'Berhenti'}: ${name()}`, 'Buka', () => { app.go(this.mode); this.show(t); });
        if (!chat.gone) app.finished(this.mode, state, plain(answer), {id: chat.id, title: this.threads.all.length > 1 ? name() : '', name: name(), away: away(), spoken: load.spoken || chat.messages.findLast(m => m.role === 'user' && !m.auto)?.lisan, failed: ok || cancel.is_cancelled() ? '' : t.failed});
    }

    // Widget yang boleh dimainkan tubuh Veno, selama terlihat.
    get toys() { const t = this.shown; return {tulis: this.box, kirim: this.go, status: t.busy, pesan: t.list.get_last_child(), kartu: t.card?.yes.get_parent()?.get_parent()}; }
    // Tubuhnya berhenti menonton setelah semua pekerjaan selesai. ok: true, false, atau 'sebagian'.
    _rest(ok) { const {app} = this; if (app.tank.watched && ![app.chat, app.work].some(p => p.threads.running.length)) app.watching(false, ok); }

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

    // Tombol di kartu perubahan.
    _back(t, step) {
        const {chat} = t, later = () => { const all = chat.jejak ?? [], i = all.findIndex(j => j.dari === step?.dari && j.ke === step?.ke); return i < 0 ? 0 : all.length - 1 - i; };
        return {
            all: () => { const n = later(); return n ? new Promise(done => { this.ask = reach(this.app.win, n, sampai => done(sampai === null ? false : this.rewind(step, {sampai}, t))); }) : this.rewind(step, {}, t); },
            one: nama => this.rewind(step, {hanya: [nama]}, t),
            redo: () => this.redo(t),
        };
    }
    // Hasil: ada yang kembali atau tidak. Yang sudah berubah lagi ditanyakan satu per satu.
    async rewind(step, how = {}, t = this.now) {
        const {app} = this, {chat} = t;
        try {
            const {balik, sisa, bentrok = []} = await app.agent.rewind(chat, step, how);
            app.chats.save(chat, false);
            const left = sisa.length ? ` Tidak bisa disentuh: ${sisa.slice(0, 3).join(', ')}${sisa.length > 3 ? ` dan ${sisa.length - 3} lainnya` : ''}.` : '';
            app.toast(balik.length || !bentrok.length ? `${balik.length} berkas dikembalikan.${left}` : `Belum ada yang dikembalikan.${left}`);
            if (bentrok.length) this.ask = clash(app.win, bentrok, names => this.rewind(step, {...how, hanya: names, paksa: names}, t));
            return balik.length > 0;
        } catch (e) { app.toast(e.message); return false; }
    }
    async redo(t = this.now) {
        const {app} = this;
        try {
            const r = await app.agent.redo(t.chat), left = [...r.sisa, ...r.bentrok.map(b => b.nama)];
            app.chats.save(t.chat, false);
            app.toast(`Pengembaliannya dibatalkan untuk ${r.balik.length} berkas.${left.length ? ` Dibiarkan karena sudah berubah lagi: ${left.slice(0, 3).join(', ')}.` : ''}`);
            return true;
        } catch (e) { app.toast(e.message); return false; }
    }
    async showChanges() {
        const t = this.now, d = await this.app.agent.changes(t.chat, true);
        if (!d.berkas.length) return 'Isi foldernya sama seperti sebelum percakapan ini.';
        this.on(t, () => { this.toBottom(); this._add(changed(d)); });
        return null;
    }

    // Tugas yang memakai salinan: hasilnya baru masuk ke folder aslinya setelah pengguna setuju.
    _copied(t) {
        const {app} = this, {chat} = t, box = new Gtk.Box({orientation: V, spacing: 8, css_classes: ['rencana']}), row = new Gtk.Box({spacing: 8});
        if (t.join) t.list.remove(t.join);
        box.append(new Gtk.Label({label: 'Hasilnya masih di salinan', css_classes: ['heading'], xalign: 0}));
        box.append(new Gtk.Label({label: `Belum masuk ke ${chat.salinan.asal}. Anda bisa menggabungkannya sekarang, atau melanjutkan percakapan ini dulu.`, css_classes: ['caption', 'dimmed'], xalign: 0, wrap: true, wrap_mode: 2}));
        const put = new Gtk.Button({label: 'Gabungkan', css_classes: ['suggested-action']}), drop = new Gtk.Button({label: 'Buang salinan'}), gone = () => { if (t.join === box) { t.list.remove(box); t.join = null; } if (t === this.shown) this.refresh(); this._strip(); };
        put.connect('clicked', async () => { put.sensitive = drop.sensitive = false; if (await this.merge(t)) gone(); else put.sensitive = drop.sensitive = true; });
        drop.connect('clicked', () => {
            const d = this.ask = new Adw.AlertDialog({heading: 'Buang salinan ini?', body: 'Semua yang dikerjakan di salinan dan belum digabungkan akan hilang. Folder aslinya tidak berubah.', close_response: 'no', default_response: 'no'});
            d.add_response('no', 'Batal'); d.add_response('yes', 'Buang'); d.set_response_appearance('yes', Adw.ResponseAppearance.DESTRUCTIVE);
            d.connect('response', (_d, r) => { if (r === 'yes') try { app.agent.leave(chat); app.chats.save(chat, false); gone(); app.toast('Salinannya dibuang.'); } catch (e) { app.toast(e.message); } });
            d.present(app.win);
        });
        row.append(put); row.append(drop); box.append(row);
        this.on(t, () => this._add(t.join = box));
    }
    // Hasil: salinannya sudah tidak dipakai lagi.
    async merge(t) {
        const {app} = this, {chat} = t;
        try {
            const r = await app.agent.merge(chat);
            app.chats.save(chat, false);
            this.on(t, () => {
                this.toBottom();
                if (r.masuk.length) this.note(`${r.masuk.length} berkas digabungkan ke folder aslinya.${chat.salinan ? '' : ' /undo mengembalikannya.'}`);
                else if (!r.tabrak.length && !r.sisa.length) this.note('Tidak ada yang perlu digabungkan.');
                if (r.sisa.length) this.note(`Tidak bisa digabungkan otomatis, jadi dibiarkan di kedua tempat: ${r.sisa.slice(0, 5).join(', ')}. Salinannya ada di ${chat.salinan.folder}.`);
                if (r.tabrak.length) this.note(`Bertabrakan dengan perubahan di folder aslinya: ${r.tabrak.slice(0, 5).join(', ')}. Keduanya sudah ditandai di salinan.`, 'Minta Veno menyelesaikan', () => this.send({said: `Berkas ini bertabrakan dengan perubahan di folder aslinya: ${r.tabrak.join(', ')}. Di antara tanda <<<<<<< dan >>>>>>> ada kedua versinya. Gabungkan maksud keduanya, hapus semua tandanya, lalu jalankan tesnya.`}));
            });
            return !chat.salinan;
        } catch (e) { app.toast(e.message); return false; }
    }

    // Kartu persetujuan. Tidak merebut fokus supaya Enter yang sedang diketik tidak menyetujui apa pun.
    _card({title, detail = null, note = null, always = null, tetap = false}, cancel) {
        return new Promise(done => {
            const box = new Gtk.Box({orientation: V, spacing: 8, css_classes: ['izin']});
            box.append(new Gtk.Label({label: reveal(title), css_classes: ['heading'], xalign: 0, wrap: true, wrap_mode: 2}));
            if (detail) {
                const l = new Gtk.Label({label: reveal(detail), css_classes: ['monospace', 'caption'], xalign: 0, yalign: 0, selectable: true, focusable: false, wrap: true, wrap_mode: 1});
                box.append(new Gtk.ScrolledWindow({child: l, propagate_natural_height: true, max_content_height: 240, hscrollbar_policy: Gtk.PolicyType.NEVER, css_classes: ['isi']}));
            }
            if (note) box.append(new Gtk.Label({label: reveal(note), css_classes: ['caption', 'dimmed'], xalign: 0, wrap: true, wrap_mode: 2}));
            if (tetap) box.append(new Gtk.Label({label: 'Yang ini tidak bisa dibatalkan lewat /undo.', css_classes: ['caption-heading'], xalign: 0, wrap: true}));
            const row = new Gtk.Box({spacing: 8}), buttons = {};
            const t = this.now;
            let over = false, stop = 0;
            const end = said => {
                if (over) return;
                over = true;
                box.remove(row);
                box.append(new Gtk.Label({label: `${{no: 'Ditolak', yes: 'Diizinkan', always: 'Diizinkan seterusnya'}[said]}${t.oral ? ' lewat suara' : ''}`, css_classes: ['caption', 'dimmed'], xalign: 0}));
                if (stop) GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { cancel.disconnect(stop); return GLib.SOURCE_REMOVE; }); // tidak boleh dari dalam sinyalnya sendiri
                t.card = null; t.oral = false;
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

    _fill(l, text) { l.raw = text; l.set_markup(toMarkup(text)); }

    // who: 'anda' atau 'veno'. m: pesannya di riwayat, bila sudah ada. Hasil: labelnya; pembungkusnya beserta tombolnya di label.box.
    say(who, text, m = null) {
        const mine = who === 'anda';
        const l = new Gtk.Label({wrap: true, wrap_mode: 2, natural_wrap_mode: Gtk.NaturalWrapMode.WORD, selectable: true, xalign: 0, max_width_chars: 58,
            halign: mine ? Gtk.Align.END : Gtk.Align.START, css_classes: ['pesan', who]});
        if (mine) { l.margin_start = 48; l.label = l.raw = text; } else { l.margin_end = 48; this._fill(l, text); }
        const box = l.box = Object.assign(new Gtk.Box({orientation: V, spacing: 2}), {who, m}), bar = box.bar = new Gtk.Box({spacing: 2, halign: l.halign, css_classes: ['aksi']});
        const put = (icon_name, tooltip_text, run) => { const b = new Gtk.Button({icon_name, tooltip_text, css_classes: ['flat', 'circular']}); b.connect('clicked', () => run(b)); bar.append(b); return b; };
        box.act = {
            baca: put('audio-volume-high-symbolic', 'Bacakan', b => { this.heard = readOut(this.app, b, l.raw); }),
            salin: put('edit-copy-symbolic', 'Salin', () => { this.app.win.get_clipboard().set(l.raw); this.app.toast('Pesannya disalin.'); }),
            ...mine ? {ubah: put('document-edit-symbolic', 'Ubah pesan ini', () => { if (this.cancel) this.app.toast(BUSY); else if (!box.m && !box.load) this.app.toast('Yang ini perintah, jadi tidak bisa diubah.'); else this._edit(box); })}
                : {ulang: put('view-refresh-symbolic', 'Buat ulang jawaban ini', () => { let b = box; while (b && !(b.who === 'anda' && b.m)) b = b.get_prev_sibling(); if (b) this.redone = this.again(b); else this.app.toast('Pesan yang dijawabnya tidak ditemukan.'); })},
        };
        box.append(l); box.append(bar);
        this._add(box);
        return l;
    }

    // Mengubah pesan lama di kotak tulis. Yang sedang diketik disimpan dan kembali sesudahnya. null: selesai atau batal.
    _edit(box) {
        const {buffer} = this.text;
        if (!box) {
            if (!this.editing) return;
            const {text, items} = this.draft; this.editing = this.draft = null; this.fixing.visible = false;
            buffer.text = text; this.items = items; this._shelf(); return;
        }
        this.draft ??= {text: buffer.text, items: this.items}; this.editing = box; this.fixing.visible = true;
        const {m} = box, lost = !box.load && LOST.test(m?.text ?? '');
        this.items = [...box.items ?? unpack(m.text)]; buffer.text = m ? typed(m) : typed({text: box.load.text, tampil: box.load.show ?? undefined});
        this.tips.visible = false; this._shelf(); this.focus();
        if (lost) this.app.toast('Gambar di pesan ini tidak ikut disimpan. Lampirkan lagi bila perlu.');
    }
    // Mengirim hasil ubahannya. Bila tidak jadi, ubahannya tetap di kotak tulis.
    _change(text) {
        const box = this.editing, {items} = this;
        this._edit(null);
        this.redone = this.again(box, {text, items}).then(done => { if (done === null && box.get_parent() && !this.editing) { this._edit(box); this.text.buffer.text = text; this.items = items; this._shelf(); } return done; });
    }

    // Mengganti jawaban atas sebuah pesan: pesan itu dan semua sesudahnya dibuang, lalu dikirim lagi. edit: {text, items} pengganti pesannya.
    // Bila tidak ada jawaban baru, percakapan lamanya kembali. Hasil: true, false bila yang lama dikembalikan, atau null bila tidak jadi.
    async again(box, edit = null) {
        const {app} = this, t = this.shown, {chat} = t, {m} = box, at = m ? chat.messages.indexOf(m) : -1;
        const why = () => t.cancel ? BUSY : this.threads.running.length >= TASKS ? `Paling banyak ${TASKS} pekerjaan sekaligus. Tunggu salah satunya selesai, atau hentikan.` : app.demo ? 'Ini hanya contoh tampilan.' : !app.active ? 'Belum ada otak yang dipilih.' : app.brainMissing() ? `${app.active.name} belum bisa dipakai: ${app.brainMissing()}.`
            : this.mode === 'work' ? folderProblem(chat.folder) : !edit && !box.load && LOST.test(m.text) ? 'Gambar di pesan ini tidak ikut disimpan. Pakai tombol ubah, lalu lampirkan lagi.' : null;
        const no = why();
        if (no) { app.toast(no); return null; }
        const load = edit ? {...pack(edit.text, edit.items), spoken: false} : box.load ?? {text: m.text, show: m.tampil ?? null, images: [], spoken: !!m.lisan}, items = edit?.items ?? box.items ?? [], said = edit?.text || load.text;
        const go = () => this.on(t, () => { this.send({said, spoken: load.spoken, again: {load, items}}); return t.done; });
        if (at < 0) { await go(); return true; } // belum pernah terjawab, jadi tidak ada yang diganti
        const gone = chat.messages.slice(at), runs = new Set(gone.map(x => x.giliran).filter(Boolean)), steps = (chat.jejak ?? []).filter(j => runs.has(j.giliran)), later = gone.filter(x => x.role === 'user' && !x.auto).length - 1;
        if (later || steps.length) {
            const said = await this._sure(later, steps.length > 0), bad = said === 'no' ? null : why();
            if (bad) app.toast(bad);
            if (said === 'no' || bad || chat.messages[at] !== m) return null;
            if (said === 'back') try {
                const r = await app.agent.rewind(chat, steps[0], {sampai: true}), left = [...r.sisa, ...r.bentrok.map(b => b.nama)];
                app.chats.save(chat, false);
                if (left.length) { this.on(t, () => this.note(`Pesannya belum diganti, karena berkas ini sudah berubah lagi dan tidak bisa dikembalikan: ${left.slice(0, 5).join(', ')}.`)); return null; }
            } catch (e) { app.toast(e.message); return null; }
        }
        const undo = app.agent.cut(chat, at), {list} = t, before = box.get_prev_sibling(), old = [];
        const strip = () => { const all = []; for (let w; (w = before ? before.get_next_sibling() : list.get_first_child());) { all.push(w); list.remove(w); } return all; };
        old.push(...strip()); t.join = null; t.failed = null;
        await go();
        if (chat.messages.length > at || chat.gone) return true;
        undo(); strip(); for (const w of old) list.append(w);
        try { app.chats.save(chat, false); } catch (e) { logError(e, 'Veno'); }
        this.on(t, () => this.note(`${t.failed ?? 'Dihentikan.'} Jawaban sebelumnya dikembalikan.`));
        return false;
    }
    // Hasil: 'no', 'yes', atau 'back' bila berkasnya ikut dikembalikan.
    _sure(later, files) {
        return new Promise(done => {
            const d = this.ask = new Adw.AlertDialog({heading: 'Ganti mulai pesan ini?', close_response: 'no', default_response: 'no',
                body: [later ? `${later} pesan sesudahnya ikut hilang dari percakapan.` : '', files ? 'Berkas yang diubah sejak pesan ini bisa dikembalikan seperti semula atau dibiarkan.' : ''].filter(Boolean).join(' ')});
            d.add_response('no', 'Batal');
            if (files) { d.add_response('yes', 'Biarkan berkasnya'); d.add_response('back', 'Kembalikan berkasnya'); d.prefer_wide_layout = true; } else { d.add_response('yes', 'Ganti'); d.set_response_appearance('yes', Adw.ResponseAppearance.DESTRUCTIVE); }
            d.connect('response', (_d, r) => done(r));
            d.present(this.app.win);
        });
    }

    // Kabar di antara pesan: aksi yang dijalankan, ingatan baru, atau masalah.
    note(text, button = null, run = null) {
        const box = new Gtk.Box({spacing: 8, css_classes: ['kabar'], halign: Gtk.Align.START});
        box.append(new Gtk.Label({label: text, wrap: true, wrap_mode: 2, xalign: 0, css_classes: ['caption'], max_width_chars: 64, selectable: true, focusable: false}));
        if (button) {
            const b = new Gtk.Button({label: button, css_classes: ['flat', 'caption-heading'], valign: Gtk.Align.CENTER});
            b.connect('clicked', () => { if (/^(Urungkan|Buang|Lanjutkan)/.test(button)) b.sensitive = false; run(); });
            box.append(b);
        }
        this._add(box);
    }

    _add(w) { this.list.append(w); if (this.now === this.shown) this.stack.visible_child_name = 'list'; }

    // Percakapan baru. Yang sedang bekerja diteruskan dan tetap ada di daftar.
    clear() {
        const working = !!this.shown.cancel;
        this.show(this.threads.add(new Thread(this._new(), this.plain)));
        if (working) this.app.toast('Yang tadi diteruskan. Lihat di daftar atas.');
        GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => { if (this.widget.get_mapped()) this.focus(); return GLib.SOURCE_REMOVE; });
    }

    // Membuka obrolan lama dari riwayat.
    open(id) {
        const here = this.threads.find(id);
        if (here) { if (here !== this.shown) this.show(here); return; }
        const c = this.app.chats.load(id);
        if (!c) { this.app.toast('Obrolan itu tidak bisa dibuka.'); return; }
        const t = this.threads.add(new Thread(c, this.plain));
        this.show(t);
        const args = {};
        for (const m of c.messages) {
            for (const q of m.calls ?? []) args[q.id] = q.args;
            if (m.role === 'tool') this.note(`${describe(m.name, args[m.id])}${m.error ? ' (gagal)' : ''}`);
            else if (m.text && !m.auto) this.say(m.role === 'user' ? 'anda' : 'veno', m.tampil ?? m.text, m);
        }
        if (c.plan) { const card = new Gtk.Box({orientation: V, spacing: 4, css_classes: ['rencana']}); this._plan(card, c.plan); this._add(card); }
        if (['berjalan', 'terputus'].includes(c.state)) this.note('Pekerjaan ini terputus sebelum selesai.', 'Lanjutkan', () => { if (!this.cancel) { this.text.buffer.text = 'Lanjutkan pekerjaan yang terputus tadi.'; this.send(); } });
        if (c.salinan) {
            if (GLib.file_test(c.folder, GLib.FileTest.IS_DIR)) this._copied(t);
            else { this.app.agent.leave(c); this.app.chats.save(c, false); this.note('Salinan folder untuk tugas ini sudah tidak ada. Percakapan ini kembali ke folder aslinya.'); }
        }
        this.toBottom();
        this.refresh();
    }
}
