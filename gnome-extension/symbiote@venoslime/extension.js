import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import Gio from 'gi://Gio';
import GioUnix from 'gi://GioUnix';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as ModalDialog from 'resource:///org/gnome/shell/ui/modalDialog.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import {Host} from './host.js';
import {Bridge, solid} from './bridge.js';
import {parseCommand} from './commands.js';
import {signAt} from './path.js';
import {LINES, line} from './lines.js';

const CORE = 56, NEST = 340;
const WAIT = 500; // ms paling lama sebuah aksi menunggu tentakelnya menyentuh (lihat dash di reach.js)
const GONE = 600, LONG = 50 * 60; // detik tanpa sentuhan sebelum dianggap pergi, dan lama bekerja sebelum diingatkan beristirahat
const HELP = 'buka browser · fokus terminal · workspace 2 · tutup jendela · tidur';
const APP = 'io.github.irfanulala.Veno';
const QUIET = new Set(['usil', 'tambal', 'colek', 'kena', 'geli', 'main']); // ucapan yang dihemat saat Veno disuruh jarang bicara

export default class SymbioteExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._prefs = this.getSettings('io.github.irfanulala.veno'); // diatur dari jendela Veno
        this._prefs.connectObject('changed', () => this._config(), this);
        Object.assign(this, {_stopped: false, _state: null, _queue: [], _sent: {}, _tasks: new Map(), _next: 1, _crashes: [], _tick: 0, _due: 0, _last: 0, _hush: 0, _held: false, _line: null, _hand: null, _signed: null, _gone: true, _since: 0, _look: 0, _part: null, _mute: 0, _stage: null, _staging: 0, _places: null, _typed: -9e9, _at: null, _led: new Set()});

        // Semua gambar tembus klik; hanya inti tubuh yang menerima klik, dan perisai saat sarang dirobek.
        this._layer = new St.Widget({reactive: false});
        const image = () => { const a = new St.Widget({reactive: false, visible: false}); this._layer.add_child(a); return a; };
        this._back = image(); this._skin = image(); this._front = image();
        this._bubble = new St.Label({style_class: 'symbiote-bubble', visible: false});
        this._bubble.clutter_text.line_wrap = true;
        this._bubble.clutter_text.ellipsize = Pango.EllipsizeMode.NONE; // tanpa ini hanya baris pertamanya yang tampil
        this._layer.add_child(this._bubble);
        this._shield = new St.Widget({width: NEST, height: NEST, reactive: true, visible: false});
        for (const s of ['button-press-event', 'button-release-event', 'motion-event']) this._shield.connect(s, () => Clutter.EVENT_STOP);
        this._core = new St.Widget({width: CORE, height: CORE, reactive: true, visible: false});
        this._core.connect('button-press-event', (_a, e) => this._press(e));
        this._core.connect('motion-event', (_a, e) => this._motion(e));
        this._core.connect('button-release-event', () => this._release());
        this._core.connect('scroll-event', () => { this._do('tickle'); return Clutter.EVENT_STOP; }); // gulir di atas badannya: menggelitik
        for (const a of [this._layer, this._shield, this._core]) Main.layoutManager.addChrome(a);

        this._indicator = new PanelMenu.Button(0.5, 'Veno');
        this._indicator.add_child(new St.Label({text: 'Veno', y_align: Clutter.ActorAlign.CENTER}));
        const menu = this._indicator.menu;
        menu.addAction('Buka Veno', () => this._openApp());
        menu.addAction('Perintah cepat…', () => this._openCommand());
        menu.addAction('Beri makan', () => { const b = this._bounds(); this._do('feed', b.x + b.width * (.15 + .7 * Math.random()), b.y + b.height * (.15 + .7 * Math.random())); });
        menu.addAction('Buat sarang / telan sarang', () => this._do('nest'));
        menu.addAction('Tidur / bangun', () => this._do('sleep', !this._state?.sleeping));
        menu.addAction('Hentikan / hidupkan', () => this._stopped ? this._start() : this._stop());
        Main.panel.addToStatusArea(this.uuid, this._indicator);

        Main.wm.addKeybinding('symbiote-command', this._settings, Meta.KeyBindingFlags.NONE, Shell.ActionMode.NORMAL, () => this._openApp());
        Main.wm.addKeybinding('symbiote-stop', this._settings, Meta.KeyBindingFlags.NONE, Shell.ActionMode.ALL, () => this._stop());

        this._power = Gio.PowerProfileMonitor.dup_default();
        this._power.connectObject('notify::power-saver-enabled', () => this._do('sleep', this._power.power_saver_enabled), this);
        this._config();
        this._bridge = new Bridge(this);
        // Hanya letak kursor teks; isi ketikan tidak dibaca.
        Main.inputMethod.connectObject('cursor-location-changed', (_o, r) => this._caret(r.get_x(), r.get_y(), r.get_height()), this);
        // Begitu pengguna sendiri pindah ke jendela lain, Veno tidak lagi berhak menarik fokusnya kembali.
        global.display.connectObject('notify::focus-window', () => { const f = global.display.focus_window; if (f && !this._led.has(f.get_pid())) this._led.clear(); }, this);
        this._start();
    }

    // Layar yang dikunci juga mematikan ekstensi. Itu bukan perintah berhenti, jadi tugasnya dibiarkan berjalan.
    disable() {
        this._stop(false);
        this._bridge.close(); this._bridge = null;
        this._prefs.disconnectObject(this); this._prefs = null;
        this._power.disconnectObject(this);
        Main.inputMethod.disconnectObject(this);
        global.display.disconnectObject(this);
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
        if (this._watching) this._do('watch', true);
        if (this._power.power_saver_enabled) this._do('sleep', true);
        try {
            this._host = new Host(`${this.path}/body/main.js`, o => this._show(o), () => this._crashed());
        } catch (e) { logError(e, 'Veno'); this._stop(false); this._notify('Tubuh Veno tidak bisa dijalankan.'); return; }
        this._schedule(40);
    }

    // Tombol darurat: hentikan prosesnya, batalkan aksi tertunda, tutup dialog, tolak perintah. told: pengguna yang menghentikan, jadi agent ikut berhenti.
    _stop(told = true) {
        this._stopped = true;
        this._grab?.dismiss(); this._grab = null;
        for (const k of ['_tick', '_revive']) { if (this[k]) GLib.source_remove(this[k]); this[k] = 0; }
        const lost = [...this._tasks.values()];
        this._tasks.clear();
        for (const t of lost) { GLib.source_remove(t.timer); t.fail?.(told ? 'Dihentikan.' : 'Terputus karena layar terkunci atau tubuh Veno dihidupkan ulang. Coba lagi.'); }
        this._bridge?.stopped(told);
        this._dialog?.close();
        this._host?.close(); this._host = null;
        for (const a of [this._back, this._skin, this._front, this._bubble, this._shield, this._core]) { a.hide(); if (a !== this._bubble) a.set_content(null); }
        this._skin.destroy_all_children();
    }

    // Prosesnya mati atau macet: hidupkan lagi, tetapi jangan terus-menerus.
    _crashed() {
        const now = GLib.get_monotonic_time() / 1e6;
        this._crashes = [...this._crashes.filter(t => now - t < 60), now];
        const again = this._crashes.length < 4;
        this._stop(false);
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

    // Ukuran: seluruh layar dihitung dalam satuan tubuh, jadi tentakel tetap mengenai sasarannya.
    _config() {
        const p = this._prefs, lang = p.get_string('language');
        this._lang = LINES[lang] ? lang : 'id'; // "ikut" hanya berarti bagi jawaban AI
        this._voice = p.get_string('voice');
        this._size = p.get_double('body-size');
        this._chatter = p.get_string('chatter');
        this._avoid = p.get_strv('avoid-apps').map(a => a.trim().toLowerCase()).filter(Boolean);
        this._cfg = {speed: p.get_double('body-speed'), color: p.get_string('body-color'), outings: p.get_string('outings'), kinds: p.get_strv('visits'),
            typing: p.get_string('typing'), startle: p.get_boolean('startle'), social: p.get_boolean('social'), lang: this._lang, voice: this._voice};
        this._strikes = p.get_boolean('ctrl-strike'); this._draggable = p.get_boolean('draggable'); this._comments = p.get_boolean('watch-comments');
    }

    // Aplikasi yang dipakai termasuk yang tidak boleh didekati?
    get _shy() {
        const w = this._avoid.length ? global.display.focus_window : null;
        return !!w && this._names(w).some(n => this._avoid.some(a => n.includes(a)));
    }
    _names(w) { return [w.get_wm_class(), Shell.WindowTracker.get_default().get_window_app(w)?.get_name()].filter(Boolean).map(s => s.toLowerCase()); }

    _bounds() { const {x, y, width, height} = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex); return {x, y, width, height}; }
    _do(...a) { if (!this._stopped) this._queue.push(a); }
    // Letak di layar menjadi letak dalam satuan tubuh.
    _in(r) { const k = this._size, o = {...r}; for (const n of ['x', 'y', 'width', 'height', 'w', 'h']) if (n in o) o[n] /= k; return o; }

    get _hidden() { return global.display.get_monitor_in_fullscreen(Main.layoutManager.primaryIndex) || Main.overview.visible; }

    // Pergi dan kembalinya pengguna. GNOME hanya memberi tahu sudah berapa lama tidak ada sentuhan, bukan apa yang disentuh.
    _presence(now, hidden) {
        if (now < this._look) return;
        this._look = now + 1000;
        const idle = global.backend.get_core_idle_monitor().get_idletime() / 1000;
        if (idle > GONE) { this._gone = true; return; }
        if (hidden || idle > 3) return;
        if (this._gone) {
            const hour = GLib.DateTime.new_now_local().get_hour(), part = hour >= 4 && hour < 10 ? 'pagi' : hour >= 22 || hour < 4 ? 'malam' : 'kembali';
            this._gone = false; this._since = now;
            this._do('greet', part === this._part ? 'kembali' : part); // ucapan pagi dan malam cukup sekali
            this._part = part;
        } else if (now - this._since > LONG * 1000) { this._since = now; this._do('greet', 'istirahat'); }
    }

    // Hasil: jeda sampai pemeriksaan berikutnya (ms).
    _poll() {
        const i = Main.layoutManager.primaryIndex, hidden = this._hidden, s = this._state;
        this._layer.visible = !hidden;
        this._presence(GLib.get_monotonic_time() / 1000, hidden || !s);
        this._core.visible = !hidden && !!s;
        if (hidden) { this._shield.hide(); this._last = 0; return 400; } // layar penuh: berhenti total
        const [x, y, mods] = global.get_pointer();
        if (!this._grab) this._ctrl(x, y, mods);
        const now = GLib.get_monotonic_time() / 1000;
        if (this._bubble.visible && !this._signed && now > this._mute) this._bubble.hide();
        // Lajunya tetap selama ia terjaga: berganti-ganti laju terlihat seperti tersendat. Hanya saat tidur ia digambar lebih jarang.
        const slow = !!s?.calm && s.sleeping && !this._queue.length, gap = slow ? (s.battery ? 200 : 80) : s?.battery ? 60 : 40, rest = slow ? 80 : 40;
        if (!this._host.ready) return 8; // gambarnya hampir selesai: ditengok lagi sebentar, bukan dilewati satu putaran penuh
        if (now < this._due - 4) return Math.max(4, Math.min(rest, this._due - now));
        this._due = now + gap;
        const q = {dt: this._last ? Math.min(.2, (now - this._last) / 1000) : .04, p: [x / this._size, y / this._size]};
        if (this._hand) q.h = this._hand().map(v => v / this._size); // letak kursor sesaat lagi, supaya ujung tentakelnya tidak tertinggal
        this._last = now;
        const send = (k, v) => { const j = JSON.stringify(v); if (j !== this._sent[k]) { this._sent[k] = j; q[k] = v; } };
        const shy = this._shy;
        send('c', shy ? {...this._cfg, kinds: [], typing: 'diam'} : this._cfg);
        send('b', this._in(this._bounds()));
        send('r', this._windows().filter(w => w.get_monitor() === i && !w.minimized).map(w => {
            const r = w.get_frame_rect();
            return this._in({id: w.get_id(), x: r.x, y: r.y, width: r.width, height: r.height});
        }));
        send('v', this._home(i));
        if (this._queue.length) { q.a = this._queue; this._queue = []; }
        this._host.ask(q);
        return Math.min(rest, gap);
    }

    // Jendela Veno selama agent bekerja, beserta letak widgetnya; null bila tertutup jendela lain, supaya permainannya tidak menimpa aplikasi yang sedang dipakai.
    _home(monitor) {
        if (!this._watching) return null;
        const w = Shell.AppSystem.get_default().lookup_app(`${APP}.desktop`)?.get_windows().find(solid);
        if (!w || w.minimized || w.get_monitor() !== monitor || !w.showing_on_its_workspace()) return null;
        const r = w.get_frame_rect(), all = this._windows();
        if (global.display.focus_window !== w) {
            const order = global.display.sort_windows_by_stacking(all);
            if (order.slice(order.indexOf(w) + 1).some(o => !o.minimized && o.get_frame_rect().overlap(r))) return null;
        }
        const p = this._places, kx = p ? r.width / p.width : 1, ky = p ? r.height / p.height : 1;
        const places = Object.fromEntries(Object.entries(p?.places ?? {}).map(([k, [x, y, width, height]]) => [k, this._in({x: Math.round(r.x + x * kx), y: Math.round(r.y + y * ky), width: Math.round(width * kx), height: Math.round(height * ky)})]));
        return {id: w.get_id(), rect: this._in({x: r.x, y: r.y, width: r.width, height: r.height}), places};
    }

    // Ctrl+klik di mana pun hanya diamati, kliknya tetap sampai ke aplikasi. Di atas sarang, perisai menahannya.
    _ctrl(x, y, mods) {
        if (!this._strikes && !this._held) { this._shield.hide(); return; }
        const ctrl = !!(mods & Clutter.ModifierType.CONTROL_MASK), down = !!(mods & Clutter.ModifierType.BUTTON1_MASK);
        if (this._held) {
            if (!down) { this._held = false; this._do('up'); }
        } else if (ctrl && down && !this._was && !this._dialog) { this._held = true; this._do('down', x / this._size, y / this._size); }
        this._was = down;
        this._shield.visible = this._back.visible && (this._held || ctrl && !!this._state?.near);
    }

    _paint(actor, name, x, y, w, h, at = 0) {
        const bytes = this._host.pixels(name, w * h * 4, at);
        if (!bytes) return;
        if (!actor.content || actor.content.preferred_width !== w || actor.content.preferred_height !== h)
            actor.set_content(St.ImageContent.new_with_preferred_size(w, h));
        this._cogl ??= global.stage.context.get_backend().get_cogl_context();
        actor.content.set_bytes(this._cogl, bytes, Cogl.PixelFormat.RGBA_8888_PRE, w, h, w * 4);
        const k = this._size;
        actor.set_position(x * k, y * k); actor.set_size(w * k, h * k);
        actor.show();
    }

    _show(o) {
        this._state = o;
        const s = this._size, at = [o.at[0] * s, o.at[1] * s];
        const [slot, x, y, w, h] = o.img;
        // Tentakel yang jauh datang sebagai pita-pita; selebihnya satu gambar.
        const parts = o.parts ?? [[x, y, w, h, 0]], pool = this._skin.get_children();
        while (pool.length < parts.length) { const a = new St.Widget({reactive: false, visible: false}); this._skin.add_child(a); pool.push(a); }
        pool.forEach((a, i) => { if (i < parts.length) this._paint(a, `body${slot}`, ...parts[i]); else if (a.visible) { a.hide(); a.set_content(null); } });
        this._skin.show();
        if (o.nest) {
            const [k, left, top] = o.nest;
            this._paint(this._back, `back${k}`, left, top, NEST, NEST); this._paint(this._front, `front${k}`, left, top, NEST, NEST);
            this._shield.set_position(left * s, top * s); this._shield.set_size(NEST * s, NEST * s);
        } else if (o.nest === null) { this._back.hide(); this._front.hide(); }
        this._core.set_position(Math.round(at[0] - CORE / 2), Math.round(at[1] - CORE / 2));
        for (const id of o.hits ?? []) this._finish(id);
        const now = GLib.get_monotonic_time() / 1000;
        if (o.say && this._comments) this._say(o.say, true);
        else if (o.news && now > this._hush) { this._hush = now + (this._chatter === 'jarang' ? 30000 : 2500); if (this._chatter !== 'jarang' || !QUIET.has(o.news)) this._tell(o.news); }
        if (this._bubble.visible) {
            const b = this._bounds(), bw = this._bubble.get_preferred_width(-1)[1];
            this._bubble.set_position(...signAt(at, bw, this._bubble.height, b, o.prop));
        }
    }

    // must: jawaban untuk pengguna, tetap tampil walau Veno disuruh diam.
    _say(text, must = false) {
        if (this._signed || this._chatter === 'diam' && !must) return; // tanda "mouse dipakai" tidak boleh tertutup celetukan
        this._bubble.text = text.length > 160 ? `${text.slice(0, 157)}…` : text;
        this._bubble.show();
        this._mute = GLib.get_monotonic_time() / 1000 + 2400 + 45 * Math.min(160, text.length);
    }
    _staged(name) { if (name === null) this._at = null; this._stage = name; this._do('stage', name ?? ''); }
    // Tulisan yang menetap di tubuh Veno sampai diganti null.
    _sign(text) {
        this._signed = text;
        if (!this._bubble) return;
        if (!text) { this._bubble.hide(); return; }
        this._bubble.clutter_text.set_markup(`${GLib.markup_escape_text(text, -1)}\n<span size="x-small" weight="normal">Super+Alt+Esc = stop</span>`);
        this._bubble.show();
    }
    _tell(key) { const text = line(this._lang, key, this._voice); if (text) this._say(text); } // gaya singkat mendiamkan celetukan
    _notify(text) { Main.notify('Veno', text); }

    _windows() { return global.display.get_tab_list(Meta.TabList.NORMAL_ALL, global.workspace_manager.get_active_workspace()).filter(solid); }

    // Kursor teks bergeser sedikit di baris yang sama berarti sedang mengetik.
    _caret(x, y, h) {
        const l = this._line, p = Main.inputMethod.content_purpose;
        if (this._stopped || p === Clutter.InputContentPurpose.PASSWORD || p === Clutter.InputContentPurpose.PIN) { this._line = null; return; }
        const same = l && Math.abs(l.y - y) < 4 && Math.abs(l.at - x) < 90;
        if (same && l.at === x) return;
        this._line = {x: same ? Math.min(l.x, x) : x, y, h, at: x, win: global.display.focus_window?.get_id()};
        if (same && !this._bridge?.typing) this._typed = GLib.get_monotonic_time() / 1000;
        if (same && h > 4) this._do('typed', this._in({x: this._line.x, y, w: x - this._line.x, h}));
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
        if (this._draggable && !this._moved && Math.hypot(x - this._from[0], y - this._from[1]) > 6) { this._moved = true; this._do('sleep', false); this._do('grab', ...this._from.map(v => v / this._size)); }
        return Clutter.EVENT_STOP;
    }

    _release() {
        if (!this._grab) return Clutter.EVENT_PROPAGATE;
        this._grab.dismiss(); this._grab = null;
        this._was = false;
        if (this._moved) this._do('release'); else this._openApp();
        return Clutter.EVENT_STOP;
    }

    // Jendela Veno: obrolan, tugas, dan pengaturan. Bila belum terpasang, kotak perintah lama yang muncul.
    _openApp() {
        const app = Shell.AppSystem.get_default().lookup_app(`${APP}.desktop`);
        if (app) app.activate(); else this._openCommand();
    }

    // Hasil: dialognya terbuka atau tidak.
    _showDialog(build) {
        if (this._stopped || this._dialog) return false;
        const d = new ModalDialog.ModalDialog({destroyOnClose: true});
        this._dialog = d;
        d.connect('closed', () => { if (this._dialog === d) this._dialog = null; });
        build(d);
        if (d.open()) return true;
        d.destroy(); this._dialog = null;
        return false;
    }

    _openCommand() {
        this._showDialog(d => {
            const box = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL});
            const entry = new St.Entry({style_class: 'symbiote-entry', hint_text: this._voice === 'kita' ? 'Apa yang harus kita lakukan?' : 'Apa yang harus dikerjakan?', can_focus: true});
            const hint = new St.Label({style_class: 'symbiote-hint', text: HELP});
            hint.clutter_text.line_wrap = true;
            box.add_child(new St.Label({style_class: 'symbiote-title', text: 'Veno'}));
            box.add_child(entry); box.add_child(hint);
            d.contentLayout.add_child(box);
            const run = () => {
                const c = parseCommand(entry.get_text());
                if (!c) { hint.text = `${line(this._lang, 'bingung', this._voice)} Contoh: ${HELP}`; this._do('feel', 'bingung', 2.5); return; }
                d.close();
                this.dispatch(c);
            };
            entry.clutter_text.connect('activate', run);
            d.setButtons([{label: 'Batal', action: () => d.close(), key: Clutter.KEY_Escape}, {label: 'Jalankan', action: run}]);
            d.setInitialKeyFocus(entry.clutter_text);
        });
    }

    // Tentakel dulu, aksinya saat menyentuh. Tubuhnya terlambat: aksinya menunggu sebentar, lalu tetap dijalankan.
    _task(name, target, run, fail = null) {
        if (this._hidden) { run(); return; } // tak terlihat: langsung kerjakan
        const id = this._next++;
        const timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, WAIT, () => { this._finish(id, true); return GLib.SOURCE_REMOVE; });
        this._tasks.set(id, {run, timer, fail});
        this._do(name, id, ...target.map(v => typeof v === 'number' ? v / this._size : this._in(v)));
    }

    _finish(id, late = false) {
        const t = this._tasks.get(id);
        if (!t) return;
        this._tasks.delete(id);
        if (!late) GLib.source_remove(t.timer);
        try { t.run(); } catch (e) { logError(e, 'Veno'); t.fail?.('Aksinya gagal dijalankan.'); this._notify('Aksi gagal dijalankan.'); }
    }

    // Satu potong suara: done(true) saat kepalanya sudah keluar dan suaranya boleh dibunyikan. Tidak terlihat atau terlalu lama: suaranya tetap dibunyikan, tanpa kepala.
    speak(track, done) {
        if (this._stopped || this._hidden || !this._state) return done(false, 'Tubuhnya tidak terlihat.');
        const id = this._next++, late = () => { this._tasks.delete(id); this._do('quiet', true); done(false, 'Kepalanya terlambat keluar.'); return GLib.SOURCE_REMOVE; };
        this._tasks.set(id, {run: () => done(true, ''), fail: text => done(false, text), timer: GLib.timeout_add(GLib.PRIORITY_DEFAULT, 14000, late)});
        this._do('speak', id, track);
    }

    // done(berhasil, keterangan) dipanggil sekali, saat aksinya benar-benar selesai atau batal.
    dispatch(c, done = () => {}) {
        if (this._stopped) return done(false, 'Veno sedang dihentikan.');
        const no = text => done(false, text);
        const b = this._bounds(), lost = text => { this._do('feel', 'bingung', 2.5); this._say(text, true); done(false, text); };
        if (c.type === 'sleep') { this._do('sleep', true); this._tell('tidur'); done(true, 'Veno tidur.'); }
        else if (c.type === 'wake') { this._do('sleep', false); this._tell('bangun'); done(true, 'Veno bangun.'); }
        else if (c.type === 'open') {
            const names = [c.query, ...c.also ?? []], first = find => { for (const n of names) { const a = find(n); if (a) return a; } return null; }; // nama lain aplikasinya, lihat peta.js
            const app = first(n => this._findApp(n)), spare = app ? null : first(n => this._spareApp(n));
            if (!app && !spare) return lost(`Aplikasi "${c.query}" tidak ada.`);
            this._tell('buka');
            this._fetch(c.fresh ? null : app, () => this._launch(app, spare, !!c.fresh, done), no);
        } else if (c.type === 'url') {
            const app = this._findApp('browser');
            this._tell('buka');
            this._fetch(app, () => this._launch(app, null, false, done, c.url), no);
        } else if (c.type === 'workspace') {
            const wm = global.workspace_manager, now = wm.get_active_workspace_index(), i = c.index ?? now + (c.dir === 'next' ? 1 : -1);
            const ws = i >= 0 && i < wm.n_workspaces ? wm.get_workspace_by_index(i) : null;
            if (!ws) return lost('Workspace itu tidak ada.');
            this._task('strike', [i < now ? b.x + 8 : b.x + b.width - 8, b.y + b.height / 2], () => { for (const w of ws.list_windows()) this._lead(w); ws.activate(global.get_current_time()); done(true, `Sekarang di workspace ${i + 1}.`); }, no);
        } else {
            const w = this._findWindow(c.query);
            if (!w) return lost('Jendela itu tidak ada.');
            if (c.type === 'close') return this._confirmClose(w, done);
            this._tell('tarik');
            this._watch(w, 'seize', b => [b], () => { this._lead(w); Main.activateWindow(w); done(true, `Jendela "${w.get_title()}" sekarang di depan.`); }, no);
        }
    }

    // Jendela yang dibawa ke depan oleh Veno, menurut nomor prosesnya.
    _lead(w) { const pid = w.get_pid(); if (pid > 0) this._led.add(pid); }
    // Kedua tentakel mencengkeram tepi atas jendelanya, lalu jendelanya maju.
    pull(win, then) { this._watch(win, 'seize', b => [b], () => { this._lead(win); Main.activateWindow(win); then(); }); }
    // Meraih aplikasi yang akan dibuka: jendelanya bila sudah ada, atau tengah layar tempat ia akan muncul.
    _fetch(app, run, fail) {
        const w = app?.get_windows().find(solid), b = this._bounds();
        if (w) this._watch(w, 'seize', r => [r], run, fail); else { const at = [b.x + b.width / 2, b.y + b.height / 2]; this._near(...at); this._task('hover', at, run, fail); }
    }
    // Kembali ke jendela Veno. Hanya bila yang di depan masih jendela yang dibuka Veno, dan pengguna tidak sedang mengetik atau menonton layar penuh.
    back(done) {
        const w = Shell.AppSystem.get_default().lookup_app(`${APP}.desktop`)?.get_windows().find(solid), f = global.display.focus_window;
        if (this._stopped || this._hidden || !w || !f || f.get_pid() === w.get_pid() || !this._led.has(f.get_pid()) || GLib.get_monotonic_time() / 1000 - this._typed < 3000) return done(false);
        this._tell('tarik');
        this._watch(w, 'seize', b => [b], () => { this._led.clear(); Main.activateWindow(w); done(true); }, () => done(false));
    }

    // Badannya mendekat ke tempat Veno bekerja, supaya tentakelnya tidak datang dari jauh. Tanpa x dan y: ke jendela itu, kecuali ia memang sudah di sana.
    _near(x, y) { if (!this._hidden) this._do('near', x / this._size, y / this._size); }
    near(win, x = null, y = null) {
        if (!win.get_compositor_private()) return; // sudah tertutup
        const r = win.get_frame_rect(), id = win.get_id();
        if (x === null && this._at === id) return;
        this._at = id;
        this._near(x ?? r.x + r.width * .75, y ?? r.y + r.height * .8);
    }

    // Tugas pada sebuah jendela; batal bila jendelanya keburu hilang.
    _watch(win, name, target, run, fail = null) {
        let gone = false;
        const id = win.connect('unmanaged', () => { gone = true; });
        const r = win.get_frame_rect(), box = {x: r.x, y: r.y, width: r.width, height: r.height};
        this._task(name, target(box), () => { if (gone) { fail?.('Jendelanya keburu tertutup.'); return; } win.disconnect(id); run(); }, fail);
    }

    _confirmClose(win, done) {
        let gone = false, yes = false;
        const id = win.connect('unmanaged', () => { gone = true; });
        const shown = this._showDialog(d => {
            d.contentLayout.add_child(new St.Label({style_class: 'symbiote-title', text: 'Tutup jendela ini?'}));
            d.contentLayout.add_child(new St.Label({text: win.get_title() ?? 'Tanpa judul'}));
            d.connect('closed', () => { if (!gone) win.disconnect(id); if (!yes) done(false, 'Pengguna membatalkan penutupan jendela.'); });
            d.setButtons([
                {label: 'Batal', action: () => d.close(), key: Clutter.KEY_Escape, default: true},
                {label: 'Tutup', action: () => {
                    yes = true;
                    d.close();
                    if (gone) return done(false, 'Jendelanya sudah tertutup.');
                    this._tell('remuk');
                    const no = text => done(false, text);
                    this._watch(win, 'seize', b => [b], () => this._watch(win, 'strike', b => [b.x + b.width - 20, b.y + 18], () => { win.delete(global.get_current_time()); done(true, 'Permintaan tutup sudah dikirim ke jendelanya.'); }, no), no);
                }},
            ]);
        });
        if (!shown) { if (!gone) win.disconnect(id); done(false, 'Ada dialog lain yang sedang terbuka.'); }
    }

    // Laporannya baru dikirim setelah jendelanya sungguh muncul, dan menyebut apa adanya bila yang muncul jendela lama.
    // url: halaman yang dibuka di peramban itu.
    _launch(app, spare, fresh, done, url = null) {
        const name = app?.get_name() ?? spare?.get_name() ?? 'Peramban', old = app?.get_windows() ?? [], front = global.display.focus_window;
        let wait = 0, made = 0;
        const end = (ok, text) => { if (!wait) return; this._do('unhover'); GLib.source_remove(wait); wait = 0; global.display.disconnect(made); done(ok, text); };
        const say = (w, how) => `${how}: "${w.get_title() || name}" (nomor ${w.get_id()}).`;
        const mine = w => !!w.get_compositor_private() && !w.is_override_redirect() && (!app || !app.get_windows().length || app.get_windows().includes(w));
        made = global.display.connect_after('window-created', (_d, w) => {
            // Dicengkeram begitu terlihat. Ukuran dan pemiliknya baru pasti sesaat setelah jendelanya dibuat, jadi ditengok tiap gambar.
            let held = false, looks = 0;
            const grip = () => { if (held) return; held = true; this._lead(w); if (this._hidden) return; const r = w.get_frame_rect(); this._do('seize', 0, this._in({x: r.x, y: r.y, width: r.width, height: r.height})); this.near(w); };
            GLib.timeout_add(GLib.PRIORITY_DEFAULT, 16, () => {
                if (!wait || held || ++looks > 42) return GLib.SOURCE_REMOVE;
                const r = w.get_frame_rect();
                if (!mine(w) || !w.get_compositor_private().visible || r.width < 20 || r.height < 20) return GLib.SOURCE_CONTINUE;
                grip();
                return GLib.SOURCE_REMOVE;
            });
            // Judul dan pemiliknya baru diketahui sesaat setelah jendelanya dibuat.
            GLib.timeout_add(GLib.PRIORITY_DEFAULT, 700, () => { if (wait && mine(w)) { grip(); end(true, say(w, `Jendela baru ${name} terbuka`)); } return GLib.SOURCE_REMOVE; });
        });
        wait = GLib.timeout_add(GLib.PRIORITY_DEFAULT, old.length && !fresh ? url ? 500 : 1500 : 15000, () => {
            const now = global.display.focus_window;
            end(true, old.length ? now && now !== front && old.includes(now) ? say(now, `${name} sudah terbuka sebelumnya; jendela lamanya sekarang di depan`) : `${name} sudah terbuka sebelumnya dan tidak ada jendela baru yang muncul.` : `${name} sudah dijalankan, tetapi jendelanya belum muncul.`);
            return GLib.SOURCE_REMOVE;
        });
        try {
            if (!fresh) for (const w of old) this._lead(w);
            if (url) {
                const w = old.find(solid);
                if (w) Main.activateWindow(w);
                Gio.AppInfo.launch_default_for_uri_async(url, global.create_app_launch_context(0, -1), null, (_o, r) => { try { Gio.AppInfo.launch_default_for_uri_finish(r); } catch (e) { logError(e, 'Veno'); end(false, `${name} gagal dijalankan: ${e.message}`); } });
            } else if (spare) spare.launch([], global.create_app_launch_context(0, -1));
            else if (fresh && old.length && app.can_open_new_window()) app.open_new_window(-1);
            else if (!fresh && old.some(solid)) Main.activateWindow(old.find(solid));
            else app.activate();
        } catch (e) { logError(e, 'Veno'); end(false, `${name} gagal dijalankan: ${e.message}`); }
    }

    // Pintasan lama di folder pribadi bisa menutupi aplikasi yang sebenarnya terpasang; cari yang programnya masih ada.
    _spareApp(q) {
        for (const dir of GLib.get_system_data_dirs()) {
            let list;
            try { list = Gio.File.new_for_path(`${dir}/applications`).enumerate_children('standard::name', 0, null); } catch { continue; }
            for (let i; (i = list.next_file(null));) {
                if (!i.get_name().endsWith('.desktop')) continue;
                let app = null;
                try { app = GioUnix.DesktopAppInfo.new_from_filename(`${dir}/applications/${i.get_name()}`); } catch { /* programnya tidak ada */ }
                if (app?.should_show() && [app.get_name(), app.get_id() ?? i.get_name()].some(n => n?.toLowerCase().includes(q))) return app;
            }
        }
        return null;
    }

    // Judul, nama aplikasi, atau nomor jendela dari daftarnya.
    _findWindow(q) {
        const all = global.display.get_tab_list(Meta.TabList.NORMAL_ALL, null).filter(solid), id = /^#(\d+)$|^(\d{3,})$/.exec(q ?? '')?.slice(1).find(Boolean);
        const exact = id && all.find(w => String(w.get_id()) === id);
        if (exact) return exact;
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
