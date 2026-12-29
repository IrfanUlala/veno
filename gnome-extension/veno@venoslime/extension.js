import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as ModalDialog from 'resource:///org/gnome/shell/ui/modalDialog.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import {Slime} from './sim.js';
import {drawSlime, SIZE} from './draw.js';
import {parseCommand} from './commands.js';

const CORE = 64;
const HELP = 'buka browser · fokus terminal · workspace 2 · tutup jendela · tidur';

export default class VenoExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        const m = Main.layoutManager.primaryMonitor;
        this._slime = new Slime(m.x + m.width / 2, m.y + m.height / 2);
        this._stopped = false;

        this._canvas = new St.DrawingArea({width: SIZE, height: SIZE, reactive: false});
        this._canvas.connect('repaint', a => {
            const cr = a.get_context();
            try { drawSlime(cr, this._slime); } finally { cr.$dispose(); }
        });
        // Hanya inti tubuh yang menerima klik; urat dan jejak tembus klik.
        this._core = new St.Widget({width: CORE, height: CORE, reactive: true});
        this._core.connect('button-press-event', (_a, e) => this._press(e));
        this._core.connect('motion-event', (_a, e) => this._motion(e));
        this._core.connect('button-release-event', () => this._release());
        for (const a of [this._canvas, this._core])
            Main.layoutManager.addChrome(a, {trackFullscreen: true}); // di atas jendela, di bawah dialog
        this._canvas.connect('destroy', () => {
            if (this._tick) GLib.source_remove(this._tick);
            this._tick = 0;
        });

        this._indicator = new PanelMenu.Button(0.5, 'Veno');
        this._indicator.add_child(new St.Label({text: 'Veno', y_align: Clutter.ActorAlign.CENTER}));
        this._indicator.menu.addAction('Beri perintah…', () => this._openCommand());
        this._indicator.menu.addAction('Tidur / bangun', () => { this._slime.sleeping = !this._slime.sleeping; });
        this._indicator.menu.addAction('Hentikan / hidupkan', () => this._stopped ? this._start() : this._stop());
        Main.panel.addToStatusArea(this.uuid, this._indicator);

        Main.wm.addKeybinding('open-command', this._settings, Meta.KeyBindingFlags.NONE,
            Shell.ActionMode.NORMAL, () => this._openCommand());
        Main.wm.addKeybinding('emergency-stop', this._settings, Meta.KeyBindingFlags.NONE,
            Shell.ActionMode.ALL, () => this._stop());

        this._power = Gio.PowerProfileMonitor.dup_default();
        this._powerId = this._power.connect('notify::power-saver-enabled', () => {
            this._slime.sleeping = this._power.power_saver_enabled;
        });
        this._start();
    }

    disable() {
        this._stop();
        this._power.disconnect(this._powerId);
        Main.wm.removeKeybinding('open-command');
        Main.wm.removeKeybinding('emergency-stop');
        this._indicator.destroy();
        for (const a of [this._canvas, this._core]) {
            Main.layoutManager.removeChrome(a);
            a.destroy();
        }
        this._canvas = this._core = this._indicator = this._slime = this._settings = this._power = null;
    }

    _start() {
        this._stopped = false;
        this._canvas.opacity = 255;
        this._core.reactive = true;
        this._schedule();
    }

    // Tombol darurat: hentikan gerak, batalkan aksi tertunda, tutup dialog, tolak perintah.
    _stop() {
        this._stopped = true;
        this._release();
        if (this._tick) GLib.source_remove(this._tick);
        if (this._pending) GLib.source_remove(this._pending);
        this._tick = this._pending = 0;
        this._dialog?.close();
        this._canvas.opacity = 0;
        this._core.reactive = false;
    }

    _schedule() {
        const ms = this._slime.sleeping && !this._slime.dragging ? 200 : 40;
        this._tick = GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, ms, () => {
            this._tick = 0;
            this._update(ms / 1000);
            this._schedule();
            return GLib.SOURCE_REMOVE;
        });
    }

    _update(dt) {
        const i = Main.layoutManager.primaryIndex;
        if (global.display.get_monitor_in_fullscreen(i)) return;
        const bounds = Main.layoutManager.getWorkAreaForMonitor(i);
        const [px, py] = global.get_pointer();
        const rects = this._windows().filter(w => w.get_monitor() === i && !w.minimized).map(w => {
            const r = w.get_frame_rect();
            return {id: w.get_id(), x: r.x, y: r.y, width: r.width, height: r.height};
        });
        this._slime.step(dt, {pointer: [px, py], rects, bounds});
        const {x, y} = this._slime;
        this._canvas.set_position(Math.round(x - SIZE / 2), Math.round(y - SIZE / 2));
        this._core.set_position(Math.round(x - CORE / 2), Math.round(y - CORE / 2));
        this._canvas.queue_repaint();
    }

    _windows() {
        const ws = global.workspace_manager.get_active_workspace();
        return global.display.get_tab_list(Meta.TabList.NORMAL_ALL, ws);
    }

    _press(e) {
        if (e.get_button() !== 1) {
            this._slime.sleeping = !this._slime.sleeping;
            return Clutter.EVENT_STOP;
        }
        this._from = e.get_coords();
        this._moved = false;
        this._slime.dragging = true;
        this._grab = global.stage.grab(this._core);
        return Clutter.EVENT_STOP;
    }

    _motion(e) {
        if (!this._grab) return Clutter.EVENT_PROPAGATE;
        const [x, y] = e.get_coords();
        if (Math.hypot(x - this._from[0], y - this._from[1]) > 6) this._moved = true;
        if (this._moved) { this._slime.x = x; this._slime.y = y; this._slime.rectId = null; }
        return Clutter.EVENT_STOP;
    }

    _release() {
        if (!this._grab) return Clutter.EVENT_PROPAGATE;
        this._grab.dismiss();
        this._grab = null;
        this._slime.dragging = false;
        if (!this._moved && !this._stopped) this._openCommand();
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
            const entry = new St.Entry({style_class: 'veno-entry', hint_text: 'Beri makan Veno sebuah perintah', can_focus: true});
            const hint = new St.Label({style_class: 'veno-hint', text: HELP});
            hint.clutter_text.line_wrap = true;
            box.add_child(new St.Label({style_class: 'veno-title', text: 'Veno'}));
            box.add_child(entry); box.add_child(hint);
            d.contentLayout.add_child(box);
            const run = () => {
                const c = parseCommand(entry.get_text());
                if (!c) { hint.text = `Belum paham. Contoh: ${HELP}`; return; }
                d.close();
                this.dispatch(c);
            };
            entry.clutter_text.connect('activate', run);
            d.setButtons([{label: 'Batal', action: () => d.close(), key: Clutter.KEY_Escape}, {label: 'Jalankan', action: run}]);
            d.setInitialKeyFocus(entry.clutter_text);
        });
    }

    dispatch(c) {
        if (this._stopped || this._pending) return;
        if (c.type === 'sleep' || c.type === 'wake') { this._slime.sleeping = c.type === 'sleep'; return; }
        const b = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
        const w = c.type === 'focus' || c.type === 'close' ? this._findWindow(c.query) : null;
        const r = w?.get_frame_rect() ?? b;
        this._slime.feed(r.x + r.width / 2, r.y + r.height / 2);
        this._pending = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 450, () => {
            this._pending = 0;
            try { this._run(c, w); } catch (e) { logError(e, 'Veno'); this._say('Aksi gagal dijalankan.'); }
            return GLib.SOURCE_REMOVE;
        });
    }

    _run(c, win) {
        const now = global.get_current_time();
        if (c.type === 'open') {
            const app = this._findApp(c.query);
            if (app) app.activate(); else this._say(`Aplikasi "${c.query}" tidak ditemukan.`);
        } else if (c.type === 'workspace') {
            const wm = global.workspace_manager;
            const i = c.index ?? wm.get_active_workspace_index() + (c.dir === 'next' ? 1 : -1);
            const ws = i >= 0 && i < wm.n_workspaces ? wm.get_workspace_by_index(i) : null;
            if (ws) ws.activate(now); else this._say('Workspace itu tidak ada.');
        } else if (!win) {
            this._say('Jendela tidak ditemukan.');
        } else if (c.type === 'focus') {
            Main.activateWindow(win);
        } else if (c.type === 'close') {
            this._confirmClose(win);
        }
    }

    _confirmClose(win) {
        let gone = false;
        const id = win.connect('unmanaged', () => { gone = true; });
        this._showDialog(d => {
            d.contentLayout.add_child(new St.Label({style_class: 'veno-title', text: 'Tutup jendela ini?'}));
            d.contentLayout.add_child(new St.Label({text: win.get_title() ?? 'Tanpa judul'}));
            d.connect('closed', () => { if (!gone) win.disconnect(id); });
            d.setButtons([
                {label: 'Batal', action: () => d.close(), key: Clutter.KEY_Escape, default: true},
                {label: 'Tutup', action: () => { if (!gone) win.delete(global.get_current_time()); d.close(); }},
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

    _say(text) { Main.notify('Veno', text); }
}
