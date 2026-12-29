import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as ModalDialog from 'resource:///org/gnome/shell/ui/modalDialog.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import {Host} from './host.js';
import {parseCommand} from './commands.js';

const CORE = 56, NEST = 340;
const HELP = 'buka browser · fokus terminal · workspace 2 · tutup jendela · tidur';
const pick = a => a[Math.floor(Math.random() * a.length)];
const NEWS = {
    robek: ['Lepaskan sarang kita!', 'Jangan sentuh itu!'], runtuh: ['Rumah kita!', 'Kita akan ingat ini.'], tambal: ['Utuh lagi.'],
    hilang: ['Siapa yang merusak rumah kita?', 'Sarang kita... hilang?'], rusak: ['Ada yang menyentuh sarang kita.'],
    usil: ['Kita bosan.', 'Tulis tentang kita.', 'Ini milik kita sekarang.'],
};

export default class SymbioteExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        Object.assign(this, {_stopped: false, _state: null, _queue: [], _sent: {}, _tasks: new Map(), _next: 1, _crashes: [], _tick: 0, _due: 0, _last: 0, _hush: 0, _held: false, _line: null});

        // Semua gambar tembus klik; hanya inti tubuh yang menerima klik, dan perisai saat sarang dirobek.
        this._layer = new St.Widget({reactive: false});
        const image = () => { const a = new St.Widget({reactive: false, visible: false}); this._layer.add_child(a); return a; };
        this._back = image(); this._skin = image(); this._front = image();
        this._bubble = new St.Label({style_class: 'symbiote-bubble', visible: false});
        this._layer.add_child(this._bubble);
        this._shield = new St.Widget({width: NEST, height: NEST, reactive: true, visible: false});
        for (const s of ['button-press-event', 'button-release-event', 'motion-event']) this._shield.connect(s, () => Clutter.EVENT_STOP);
        this._core = new St.Widget({width: CORE, height: CORE, reactive: true, visible: false});
        this._core.connect('button-press-event', (_a, e) => this._press(e));
        this._core.connect('motion-event', (_a, e) => this._motion(e));
        this._core.connect('button-release-event', () => this._release());
        for (const a of [this._layer, this._shield, this._core]) Main.layoutManager.addChrome(a);

        this._indicator = new PanelMenu.Button(0.5, 'Veno');
        this._indicator.add_child(new St.Label({text: 'Veno', y_align: Clutter.ActorAlign.CENTER}));
        const menu = this._indicator.menu;
        menu.addAction('Beri perintah…', () => this._openCommand());
        menu.addAction('Beri makan', () => { const b = this._bounds(); this._do('feed', b.x + b.width * (.15 + .7 * Math.random()), b.y + b.height * (.15 + .7 * Math.random())); });
        menu.addAction('Buat sarang / telan sarang', () => this._do('nest'));
        menu.addAction('Tidur / bangun', () => this._do('sleep', !this._state?.sleeping));
        menu.addAction('Hentikan / hidupkan', () => this._stopped ? this._start() : this._stop());
        Main.panel.addToStatusArea(this.uuid, this._indicator);

        Main.wm.addKeybinding('symbiote-command', this._settings, Meta.KeyBindingFlags.NONE, Shell.ActionMode.NORMAL, () => this._openCommand());
        Main.wm.addKeybinding('symbiote-stop', this._settings, Meta.KeyBindingFlags.NONE, Shell.ActionMode.ALL, () => this._stop());

        this._power = Gio.PowerProfileMonitor.dup_default();
        this._power.connectObject('notify::power-saver-enabled', () => this._do('sleep', this._power.power_saver_enabled), this);
        // Hanya letak kursor teks; isi ketikan tidak dibaca.
        Main.inputMethod.connectObject('cursor-location-changed', (_o, r) => this._caret(r.get_x(), r.get_y(), r.get_height()), this);
        this._start();
    }

    disable() {
        this._stop();
        this._power.disconnectObject(this);
        Main.inputMethod.disconnectObject(this);
        Main.wm.removeKeybinding('symbiote-command');
        Main.wm.removeKeybinding('symbiote-stop');
        this._indicator.destroy();
        for (const a of [this._layer, this._shield, this._core]) { Main.layoutManager.removeChrome(a); a.destroy(); }
        this._layer = this._back = this._skin = this._front = this._bubble = this._shield = this._core = null;
        this._indicator = this._settings = this._power = this._state = null;
    }

    _start() {
        this._stopped = false;
        this._sent = {}; this._queue = []; this._state = null; this._last = 0;
        if (this._power.power_saver_enabled) this._do('sleep', true);
        try {
            this._host = new Host(`${this.path}/body/main.js`, o => this._show(o), () => this._crashed());
        } catch (e) { logError(e, 'Veno'); this._stop(); this._notify('Tubuh Veno tidak bisa dijalankan.'); return; }
        this._schedule(40);
    }

    // Tombol darurat: hentikan prosesnya, batalkan aksi tertunda, tutup dialog, tolak perintah.
    _stop() {
        this._stopped = true;
        this._grab?.dismiss(); this._grab = null;
        for (const k of ['_tick', '_revive']) { if (this[k]) GLib.source_remove(this[k]); this[k] = 0; }
        for (const t of this._tasks.values()) GLib.source_remove(t.timer);
        this._tasks.clear();
        this._dialog?.close();
        this._host?.close(); this._host = null;
        for (const a of [this._back, this._skin, this._front, this._bubble, this._shield, this._core]) { a.hide(); if (a !== this._bubble) a.set_content(null); }
    }

    // Prosesnya mati atau macet: hidupkan lagi, tetapi jangan terus-menerus.
    _crashed() {
        const now = GLib.get_monotonic_time() / 1e6;
        this._crashes = [...this._crashes.filter(t => now - t < 60), now];
        const again = this._crashes.length < 4;
        this._stop();
        if (!again) { this._notify('Veno berhenti karena terus bermasalah. Hidupkan lagi lewat menunya.'); return; }
        this._revive = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1000, () => { this._revive = 0; this._start(); return GLib.SOURCE_REMOVE; });
    }

    _schedule(ms) {
        this._tick = GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, ms, () => {
            this._tick = 0;
            let next = 40;
            try { next = this._poll(); } catch (e) { logError(e, 'Veno'); next = 1000; }
            if (!this._stopped) this._schedule(next);
            return GLib.SOURCE_REMOVE;
        });
    }

    _bounds() { const {x, y, width, height} = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex); return {x, y, width, height}; }
    _do(...a) { if (!this._stopped) this._queue.push(a); }

    get _hidden() { return global.display.get_monitor_in_fullscreen(Main.layoutManager.primaryIndex) || Main.overview.visible; }

    // Hasil: jeda sampai pemeriksaan berikutnya (ms).
    _poll() {
        const i = Main.layoutManager.primaryIndex, hidden = this._hidden, s = this._state;
        this._layer.visible = !hidden;
        this._core.visible = !hidden && !!s;
        if (hidden) { this._shield.hide(); this._last = 0; return 400; } // layar penuh: berhenti total
        const [x, y, mods] = global.get_pointer();
        if (!this._grab) this._ctrl(x, y, mods);
        const now = GLib.get_monotonic_time() / 1000;
        if (this._bubble.visible && now > this._mute) this._bubble.hide();
        const rest = s?.sleeping ? 200 : 40, gap = this._queue.length || !s?.calm ? (s?.battery ? 60 : 40) : s.sleeping ? 200 : 120;
        if (now < this._due - 4 || !this._host.ready) return rest;
        this._due = now + gap;
        const q = {dt: this._last ? Math.min(.2, (now - this._last) / 1000) : .04, p: [x, y]};
        this._last = now;
        const send = (k, v) => { const j = JSON.stringify(v); if (j !== this._sent[k]) { this._sent[k] = j; q[k] = v; } };
        send('b', this._bounds());
        send('r', this._windows().filter(w => w.get_monitor() === i && !w.minimized).map(w => {
            const r = w.get_frame_rect();
            return {id: w.get_id(), x: r.x, y: r.y, width: r.width, height: r.height};
        }));
        if (this._queue.length) { q.a = this._queue; this._queue = []; }
        this._host.ask(q);
        return Math.min(rest, gap);
    }

    // Ctrl+klik di mana pun hanya diamati, kliknya tetap sampai ke aplikasi. Di atas sarang, perisai menahannya.
    _ctrl(x, y, mods) {
        const ctrl = !!(mods & Clutter.ModifierType.CONTROL_MASK), down = !!(mods & Clutter.ModifierType.BUTTON1_MASK);
        if (this._held) {
            if (!down) { this._held = false; this._do('up'); }
        } else if (ctrl && down && !this._was && !this._dialog) { this._held = true; this._do('down', x, y); }
        this._was = down;
        this._shield.visible = this._back.visible && (this._held || ctrl && !!this._state?.near);
    }

    _paint(actor, name, x, y, w, h) {
        const bytes = this._host.pixels(name, w * h * 4);
        if (!bytes) return;
        if (!actor.content || actor.content.preferred_width !== w || actor.content.preferred_height !== h)
            actor.set_content(St.ImageContent.new_with_preferred_size(w, h));
        this._cogl ??= global.stage.context.get_backend().get_cogl_context();
        actor.content.set_bytes(this._cogl, bytes, Cogl.PixelFormat.RGBA_8888_PRE, w, h, w * 4);
        actor.set_position(x, y); actor.set_size(w, h);
        actor.show();
    }

    _show(o) {
        this._state = o;
        const [slot, x, y, w, h] = o.img;
        this._paint(this._skin, `body${slot}`, x, y, w, h);
        if (o.nest) {
            const [k, left, top] = o.nest;
            this._paint(this._back, `back${k}`, left, top, NEST, NEST); this._paint(this._front, `front${k}`, left, top, NEST, NEST);
            this._shield.set_position(left, top);
        } else if (o.nest === null) { this._back.hide(); this._front.hide(); }
        this._core.set_position(Math.round(o.at[0] - CORE / 2), Math.round(o.at[1] - CORE / 2));
        for (const id of o.hits ?? []) this._finish(id);
        const now = GLib.get_monotonic_time() / 1000;
        if (o.news && now > this._hush) { this._hush = now + 2500; this._say(pick(NEWS[o.news])); }
        if (this._bubble.visible) {
            const b = this._bounds(), bw = this._bubble.get_preferred_width(-1)[1];
            this._bubble.set_position(Math.round(Math.max(b.x + 6, Math.min(b.x + b.width - bw - 6, o.at[0] - bw / 2))), Math.round(o.at[1] > b.y + 110 ? o.at[1] - 100 : o.at[1] + 75));
        }
    }

    _say(text) { this._bubble.text = text; this._bubble.show(); this._mute = GLib.get_monotonic_time() / 1000 + 3000; }
    _notify(text) { Main.notify('Veno', text); }

    _windows() { return global.display.get_tab_list(Meta.TabList.NORMAL_ALL, global.workspace_manager.get_active_workspace()); }

    // Kursor teks bergeser sedikit di baris yang sama berarti sedang mengetik.
    _caret(x, y, h) {
        const l = this._line, p = Main.inputMethod.content_purpose;
        if (this._stopped || p === Clutter.InputContentPurpose.PASSWORD || p === Clutter.InputContentPurpose.PIN) { this._line = null; return; }
        const same = l && Math.abs(l.y - y) < 4 && Math.abs(l.at - x) < 90;
        if (same && l.at === x) return;
        this._line = same ? {x: Math.min(l.x, x), y, at: x} : {x, y, at: x};
        if (same && h > 4) this._do('typed', {x: this._line.x, y, w: x - this._line.x, h});
    }

    _press(e) {
        if (e.get_button() !== 1) { this._do('sleep', !this._state?.sleeping); return Clutter.EVENT_STOP; }
        this._from = e.get_coords();
        this._moved = false;
        this._grab = global.stage.grab(this._core);
        return Clutter.EVENT_STOP;
    }

    _motion(e) {
        if (!this._grab) return Clutter.EVENT_PROPAGATE;
        const [x, y] = e.get_coords();
        if (!this._moved && Math.hypot(x - this._from[0], y - this._from[1]) > 6) { this._moved = true; this._do('sleep', false); this._do('grab', ...this._from); }
        return Clutter.EVENT_STOP;
    }

    _release() {
        if (!this._grab) return Clutter.EVENT_PROPAGATE;
        this._grab.dismiss(); this._grab = null;
        this._was = false;
        if (this._moved) this._do('release'); else this._openCommand();
        return Clutter.EVENT_STOP;
    }

    _showDialog(build) {
        if (this._stopped || this._dialog) return;
        const d = new ModalDialog.ModalDialog({destroyOnClose: true});
        this._dialog = d;
        d.connect('closed', () => { if (this._dialog === d) this._dialog = null; });
        build(d);
        if (!d.open()) { d.destroy(); this._dialog = null; }
    }

    _openCommand() {
        this._showDialog(d => {
            const box = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL});
            const entry = new St.Entry({style_class: 'symbiote-entry', hint_text: 'Apa yang harus kita lakukan?', can_focus: true});
            const hint = new St.Label({style_class: 'symbiote-hint', text: HELP});
            hint.clutter_text.line_wrap = true;
            box.add_child(new St.Label({style_class: 'symbiote-title', text: 'Veno'}));
            box.add_child(entry); box.add_child(hint);
            d.contentLayout.add_child(box);
            const run = () => {
                const c = parseCommand(entry.get_text());
                if (!c) { hint.text = `Hah? Kita tidak paham. Contoh: ${HELP}`; this._do('feel', 'bingung', 2.5); return; }
                d.close();
                this.dispatch(c);
            };
            entry.clutter_text.connect('activate', run);
            d.setButtons([{label: 'Batal', action: () => d.close(), key: Clutter.KEY_Escape}, {label: 'Jalankan', action: run}]);
            d.setInitialKeyFocus(entry.clutter_text);
        });
    }

    // Tentakel dulu, aksinya saat menyentuh. Kalau tubuhnya tidak menjawab, aksi tetap dijalankan.
    _task(name, target, run) {
        if (this._hidden) { run(); return; } // tak terlihat: langsung kerjakan
        const id = this._next++;
        const timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 3000, () => { this._finish(id, true); return GLib.SOURCE_REMOVE; });
        this._tasks.set(id, {run, timer});
        this._do(name, id, ...target);
    }

    _finish(id, late = false) {
        const t = this._tasks.get(id);
        if (!t) return;
        this._tasks.delete(id);
        if (!late) GLib.source_remove(t.timer);
        try { t.run(); } catch (e) { logError(e, 'Veno'); this._notify('Aksi gagal dijalankan.'); }
    }

    dispatch(c) {
        if (this._stopped) return;
        const b = this._bounds(), lost = text => { this._do('feel', 'bingung', 2.5); this._say(text); };
        if (c.type === 'sleep') { this._do('sleep', true); this._say('Jangan ganggu kita.'); }
        else if (c.type === 'wake') { this._do('sleep', false); this._say('Kita bangun.'); }
        else if (c.type === 'open') {
            const app = this._findApp(c.query);
            if (!app) return lost(`Aplikasi "${c.query}" tidak ada.`);
            this._say('Kita muntahkan.');
            this._task('strike', [b.x + b.width / 2, b.y + b.height / 2], () => app.activate());
        } else if (c.type === 'workspace') {
            const wm = global.workspace_manager, now = wm.get_active_workspace_index(), i = c.index ?? now + (c.dir === 'next' ? 1 : -1);
            const ws = i >= 0 && i < wm.n_workspaces ? wm.get_workspace_by_index(i) : null;
            if (!ws) return lost('Workspace itu tidak ada.');
            this._task('strike', [i < now ? b.x + 8 : b.x + b.width - 8, b.y + b.height / 2], () => ws.activate(global.get_current_time()));
        } else {
            const w = this._findWindow(c.query);
            if (!w) return lost('Jendela itu tidak ada.');
            if (c.type === 'close') return this._confirmClose(w);
            this._say(pick(['Kemari.', 'Kita tarik ke depan.']));
            this._watch(w, 'seize', b => [b], () => Main.activateWindow(w));
        }
    }

    // Tugas pada sebuah jendela; batal bila jendelanya keburu hilang.
    _watch(win, name, target, run) {
        let gone = false;
        const id = win.connect('unmanaged', () => { gone = true; });
        const r = win.get_frame_rect(), box = {x: r.x, y: r.y, width: r.width, height: r.height};
        this._task(name, target(box), () => { if (gone) return; win.disconnect(id); run(); });
    }

    _confirmClose(win) {
        let gone = false;
        const id = win.connect('unmanaged', () => { gone = true; });
        this._showDialog(d => {
            d.contentLayout.add_child(new St.Label({style_class: 'symbiote-title', text: 'Tutup jendela ini?'}));
            d.contentLayout.add_child(new St.Label({text: win.get_title() ?? 'Tanpa judul'}));
            d.connect('closed', () => { if (!gone) win.disconnect(id); });
            d.setButtons([
                {label: 'Batal', action: () => d.close(), key: Clutter.KEY_Escape, default: true},
                {label: 'Tutup', action: () => {
                    d.close();
                    if (gone) return;
                    this._say(pick(['Kita remukkan.', 'Kita lapar. Jendela ini milik kita.']));
                    this._watch(win, 'seize', b => [b], () => this._watch(win, 'strike', b => [b.x + b.width - 20, b.y + 18], () => win.delete(global.get_current_time())));
                }},
            ]);
        });
    }

    _findWindow(q) {
        const all = global.display.get_tab_list(Meta.TabList.NORMAL_ALL, null);
        if (!q) return global.display.focus_window ?? this._windows()[0] ?? null;
        const tracker = Shell.WindowTracker.get_default();
        return all.find(w => [w.get_title(), w.get_wm_class(), tracker.get_window_app(w)?.get_name()]
            .some(s => s?.toLowerCase().includes(q))) ?? null;
    }

    _findApp(q) {
        const sys = Shell.AppSystem.get_default();
        const scheme = {browser: 'x-scheme-handler/https', peramban: 'x-scheme-handler/https', file: 'inode/directory', files: 'inode/directory', berkas: 'inode/directory'}[q];
        if (scheme) {
            const info = Gio.AppInfo.get_default_for_type(scheme, false);
            const app = info && sys.lookup_app(info.get_id());
            if (app) return app;
        }
        for (const group of Shell.AppSystem.search(q)) {
            for (const id of group) {
                const app = sys.lookup_app(id);
                if (app?.get_app_info()?.should_show()) return app;
            }
        }
        return null;
    }
}
