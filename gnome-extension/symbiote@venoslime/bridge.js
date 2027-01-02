// Jembatan D-Bus untuk jendela Veno. Hanya pemilik nama aplikasinya yang dilayani, dan hanya untuk aksi dari daftar tetap.
// Yang merusak atau mengetik ke terminal dikonfirmasi di sini, bukan di sisi agent. Kecuali perintah yang ditulis pengguna sendiri (`wanted`, lihat told di gate.js).
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {line} from './lines.js';
import {fine} from './lips.js';
import {Lock} from './lock.js';
import {route} from './path.js';

const APP = 'io.github.irfanulala.Veno';
const XML = `<node><interface name="${APP}.Body">
  <method name="Do"><arg type="s" direction="in"/><arg type="b" direction="out"/><arg type="s" direction="out"/></method>
  <method name="Windows"><arg type="s" direction="out"/></method>
  <method name="Say"><arg type="s" direction="in"/></method>
  <method name="Watch"><arg type="b" direction="in"/><arg type="b" direction="in"/></method>
  <method name="Stage"><arg type="s" direction="in"/></method>
  <method name="Places"><arg type="s" direction="in"/></method>
  <method name="Asked"/>
  <method name="Done"/>
  <method name="Back"><arg type="b" direction="out"/></method>
  <property name="Running" type="b" access="read"/>
  <signal name="Stopped"/>
</interface></node>`;
const MOODS = ['senang', 'marah', 'bingung', 'penasaran', 'capek', 'gatal', 'bosan', 'menguap', 'gembira', 'malu', 'bangga', 'sedih', 'waspada', 'meregang'];
const PLACES = ['tulis', 'status', 'kirim', 'pesan', 'kartu'];
const MAX = 2000, IDLE = 30 * 60, // detik tanpa dipakai sampai izin memakai komputer habis
    LET_GO = 45; // detik tanpa klik sampai mouse dikembalikan walau tugasnya belum selesai
// Teks yang masuk ke sini langsung menjadi perintah, jadi tiap ketikannya diperlihatkan dulu.
const SHELLS = /ptyxis|terminal|console|kgx|konsole|kitty|alacritty|foot|wezterm|ghostty|tilix|xterm|terminator|warp/i, EDITORS = /code|codium|cursor|zed|jetbrains|idea|builder/i;
const KEYS = {enter: 'Return', esc: 'Escape', escape: 'Escape', tab: 'Tab', backspace: 'BackSpace', delete: 'Delete', insert: 'Insert', spasi: 'space', space: 'space', atas: 'Up', up: 'Up', bawah: 'Down', down: 'Down', kiri: 'Left', left: 'Left',
    kanan: 'Right', right: 'Right', home: 'Home', end: 'End', minus: '-', plus: '+', tambah: '+', equal: '=', slash: '/', comma: ',', period: '.', titik: '.', pageup: 'Page_Up', pagedown: 'Page_Down', ...Object.fromEntries(Array.from({length: 12}, (_, i) => [`f${i + 1}`, `F${i + 1}`]))};
const MODS = {ctrl: 'Control_L', control: 'Control_L', shift: 'Shift_L', alt: 'Alt_L'};
const CALM = new Set(['Up', 'Down', 'Left', 'Right', 'Home', 'End', 'Page_Up', 'Page_Down', 'Escape']);

// "ctrl+shift+t" menjadi daftar tombol, atau teks penolakannya. Pintasan milik desktop tidak bisa ditekan.
export function parseKeys(text) {
    const parts = String(text).trim().toLowerCase().split(text.trim() === '+' ? /$^/ : /\s*\+\s*(?!$)/), last = parts.pop(), mods = parts.map(p => MODS[p]);
    if (mods.includes(undefined)) return 'Gabungan tombolnya tidak dikenal. Contoh yang benar: "ctrl+l", "enter", "shift+tab".';
    const key = KEYS[last] ?? ([...last].length === 1 ? last : null);
    if (!key) return `Tombol "${last}" tidak dikenal.`;
    const ctrl = mods.includes('Control_L'), alt = mods.includes('Alt_L');
    if (alt && (ctrl || !/^([a-z0-9]|Left|Right|Up|Down)$/.test(key)) || ctrl && (key === 'q' || /^F\d/.test(key))) return 'Pintasan itu milik desktop atau menutup aplikasi. Pakai alat yang khusus untuk itu.';
    return {mods, key};
}

// Jendela sungguhan, bukan menu atau gelembung bantuan yang sedang terbuka.
export const solid = w => [Meta.WindowType.NORMAL, Meta.WindowType.DIALOG, Meta.WindowType.MODAL_DIALOG, Meta.WindowType.UTILITY].includes(w.get_window_type());

export class Bridge {
    constructor(ext) {
        Object.assign(this, {ext, owner: null, typing: 0, keyboard: null, mouse: null, until: 0, spot: null, rest: 0});
        this.lock = new Lock(() => { if (this.spot) this._pointer.notify_absolute_motion(this.lock.stamp(), ...this.spot); }, () => this._unhand());
        this._dbus = Gio.DBusExportedObject.wrapJSObject(XML, this);
        this._dbus.export(Gio.DBus.session, '/io/github/irfanulala/Veno/Body');
        this._name = Gio.bus_own_name_on_connection(Gio.DBus.session, `${APP}.Body`, Gio.BusNameOwnerFlags.NONE, null, null);
        this._seen = Gio.bus_watch_name(Gio.BusType.SESSION, APP, Gio.BusNameWatcherFlags.NONE, (_c, _n, owner) => { this.owner = owner; }, () => { this.owner = null; this.until = 0; this._watching(false, false); ext._do('hear', false); ext._do('quiet'); });
    }

    close() {
        this._endTyping('Dihentikan.'); this._unhand();
        Gio.bus_unwatch_name(this._seen); Gio.bus_unown_name(this._name);
        this._dbus.unexport();
        this.keyboard = this.mouse = null;
    }

    // told: tombol darurat ditekan, jadi agent ikut berhenti.
    stopped(told = true) { this.until = 0; this._endTyping('Dihentikan.'); this._unhand(); if (told) this._dbus.emit_signal('Stopped', null); }
    get Running() { return !this.ext._stopped; }

    _own(inv) {
        if (this.owner && inv.get_sender() === this.owner) return true;
        inv.return_dbus_error(`${APP}.Denied`, 'Hanya jendela Veno yang boleh memakai jembatan ini.');
        return false;
    }

    WindowsAsync(_p, inv) {
        if (!this._own(inv)) return;
        const tracker = Shell.WindowTracker.get_default(), focus = global.display.focus_window;
        const list = global.display.get_tab_list(Meta.TabList.NORMAL_ALL, null).filter(solid).map(w => ({judul: w.get_title() ?? '', aplikasi: tracker.get_window_app(w)?.get_name() ?? w.get_wm_class() ?? '',
            id: w.get_id(), pid: w.get_pid(), workspace: (w.get_workspace()?.index() ?? 0) + 1, fokus: w === focus, diciutkan: w.minimized, induk: w.get_transient_for()?.get_id() ?? null}));
        inv.return_value(new GLib.Variant('(s)', [JSON.stringify(list)]));
    }
    SayAsync([text], inv) { if (!this._own(inv)) return; if (!this.ext._stopped) this.ext._say(text.replace(/\s+/g, ' ').trim(), true); inv.return_value(null); }
    WatchAsync([on, ok], inv) { if (!this._own(inv)) return; this._watching(on, ok); inv.return_value(null); }
    StageAsync([name], inv) { if (!this._own(inv)) return; if (/^[a-z]{1,12}$/.test(name) && this.ext._watching) this.ext._staged(name); inv.return_value(null); }
    // Letak widget di jendela Veno, supaya tubuhnya bisa bermain di sana. Hanya nama dari daftar dan angka.
    PlacesAsync([json], inv) {
        if (!this._own(inv)) return;
        let out = null;
        try {
            const {width, height, places} = JSON.parse(json), fine = (...a) => a.every(v => Number.isFinite(v) && Math.abs(v) < 20000);
            if (fine(width, height) && width > 0 && height > 0) out = {width, height, places: Object.fromEntries(PLACES.flatMap(k => { const q = places?.[k]; return Array.isArray(q) && q.length === 4 && fine(...q) && q[2] > 0 && q[3] > 0 ? [[k, q]] : []; }))};
        } catch { /* kiriman yang rusak: tanpa widget */ }
        this.ext._places = out; inv.return_value(null);
    }
    AskedAsync(_p, inv) { if (!this._own(inv)) return; this._unhand(); this.ext._do('asked'); inv.return_value(null); }

    DoneAsync(_p, inv) { if (!this._own(inv)) return; this._unhand(); inv.return_value(null); } // tugasnya beres, gagal, atau dibatalkan

    // Tugasnya selesai: tentakel menarik jendela Veno ke depan lagi. Hasil: jadi kembali atau tidak.
    BackAsync(_p, inv) { if (!this._own(inv)) return; this.ext.back(ok => inv.return_value(new GLib.Variant('(b)', [ok]))); }

    _watching(on, ok) { if (!on) this._unhand(); if (!!this.ext._watching === on) return; this.ext._watching = on; if (!on) this.ext._places = null; this.ext._staged(null); this.ext._do('watch', on, ok); }

    DoAsync([json], inv) {
        if (!this._own(inv)) return;
        let told = false;
        const done = (ok, text) => { if (told) return; told = true; inv.return_value(new GLib.Variant('(bs)', [ok, text])); };
        try {
            const c = JSON.parse(json), {ext} = this, q = typeof c.query === 'string' ? c.query.trim().toLowerCase() : '';
            if (ext._stopped) done(false, 'Veno sedang dihentikan. Hidupkan lagi lewat menu Veno di panel.');
            else if (c.type === 'speak' && fine(c.track)) ext.speak(c.track, done);
            else if (c.type === 'heard' && c.at >= 0 && c.at < 600) { ext._do('heard', c.at); done(true, ''); }
            else if (c.type === 'quiet' || c.type === 'forget') { ext._do(c.type); done(true, ''); }
            else if (c.type === 'hear' && typeof c.on === 'boolean') { ext._do('hear', c.on, c.level >= 0 && c.level <= 1 ? c.level : 0); done(true, ''); }
            else if (c.type === 'finish' && c.state === 'sebagian') { this._watching(false, c.state); done(true, ''); }
            else if (c.type === 'sleep' || c.type === 'wake') ext.dispatch({type: c.type}, done);
            else if (c.type === 'nest') { ext._do('nest'); done(true, 'Veno menuju sarangnya.'); }
            else if (c.type === 'feel' && MOODS.includes(c.name)) { ext._do('feel', c.name, 6); done(true, 'Suasana hati berubah.'); }
            else if ((c.type === 'open' || c.type === 'focus') && q) ext.dispatch({type: c.type, query: q, also: Array.isArray(c.also) ? c.also.filter(n => typeof n === 'string' && n.trim()).slice(0, 8).map(n => n.trim().toLowerCase()) : [], fresh: c.fresh === true}, done);
            else if (c.type === 'url' && typeof c.url === 'string' && c.url.length < 4000 && /^https?:\/\/\S+$/i.test(c.url)) ext.dispatch({type: 'url', url: c.url}, done);
            else if (c.type === 'close' && q) ext.dispatch({type: 'close', query: q}, done);
            else if (c.type === 'workspace' && (Number.isInteger(c.index) || ['next', 'prev'].includes(c.dir))) ext.dispatch({type: 'workspace', index: Number.isInteger(c.index) ? c.index : undefined, dir: c.dir}, done);
            else if (c.type === 'lean' && q && Number.isFinite(c.x) && Number.isFinite(c.y)) done(this._lean(c, q), '');
            else if (c.type === 'control') this._allowed(done, () => done(true, 'Boleh.'));
            else if (['look', 'click', 'key', 'scroll', 'type'].includes(c.type) && q) this._use(c, q, done);
            else done(false, 'Aksi itu tidak ada dalam daftar.');
        } catch (e) { logError(e, 'Veno'); done(false, 'Aksinya gagal dijalankan.'); }
    }

    // Memakai komputer: satu persetujuan di layar, berlaku sampai lama tidak dipakai, Veno ditutup, atau dihentikan.
    _allowed(done, run) {
        const mode = this.ext._prefs.get_string('control'), now = GLib.get_monotonic_time() / 1e6;
        if (mode === 'mati') return done(false, 'Memakai komputer dimatikan di halaman Izin.');
        if (mode === 'bebas' || now < this.until) { this.until = now + IDLE; return run(); }
        this._ask({title: 'Izinkan Veno memakai komputer?', yes: 'Izinkan', text: 'Veno akan melihat isi jendela, mengklik, dan mengetik. Selama ia memegang kursornya, mouse dan trackpad Anda dikunci; papan ketik tidak. Isi jendela yang ia lihat dikirim ke otak yang aktif. Izinnya habis setelah 30 menit tidak dipakai. Super+Alt+Esc menghentikannya kapan saja. "Selalu izinkan" bisa diubah lagi di halaman Izin.',
            always: () => this.ext._prefs.set_string('control', 'bebas')},
            () => { this.until = GLib.get_monotonic_time() / 1e6 + IDLE; run(); }, done);
    }

    // Hanya gerak tubuh: mendekat ke tombol yang mungkin ditekan berikutnya. Tidak meminta dan tidak memperpanjang izin.
    _lean({x, y}, q) {
        const {ext} = this, mode = ext._prefs.get_string('control'), win = mode === 'mati' || mode !== 'bebas' && GLib.get_monotonic_time() / 1e6 >= this.until ? null : ext._findWindow(q);
        if (!win || ext._names(win).join(' ').includes('veno')) return false;
        const r = win.get_frame_rect();
        if (x < 0 || y < 0 || x >= r.width || y >= r.height) return false;
        ext.near(win, r.x + x, r.y + y);
        return true;
    }

    _ask({title, text = '', code = '', yes: label, always = null}, run, done) {
        let yes = false;
        this._unhand(); // dialognya dijawab dengan mouse
        const shown = this.ext._showDialog(d => {
            d.contentLayout.add_child(new St.Label({style_class: 'symbiote-title', text: title}));
            for (const [t, style] of [[text, 'symbiote-note'], [code, 'symbiote-code']]) {
                if (!t) continue;
                const l = new St.Label({style_class: style, text: t});
                l.clutter_text.line_wrap = true;
                d.contentLayout.add_child(l);
            }
            d.connect('closed', () => { if (yes) run(); else done(false, 'Pengguna menolak.'); });
            d.setButtons([{label: 'Tolak', action: () => d.close(), key: Clutter.KEY_Escape, default: true}, ...always ? [{label: 'Selalu izinkan', action: () => { always(); yes = true; d.close(); }}] : [], {label, action: () => { yes = true; d.close(); }}]);
        });
        if (!shown) done(false, 'Ada dialog lain yang sedang terbuka.');
    }

    // Jendela sasaran. Jendela Veno sendiri ditolak, supaya ia tidak bisa menyetujui permintaannya sendiri.
    _use(c, q, end) {
        const win = this.ext._findWindow(q);
        // Sesudah tiap aksi badannya menunggu di dekat tempat kerjanya, selagi modelnya berpikir.
        const done = (ok, text) => { if (ok) { const l = this._caretIn(win), f = win?.get_frame_rect(); if (['click', 'scroll'].includes(c.type) && Number.isFinite(c.x) && Number.isFinite(c.y)) this.ext.near(win, f.x + c.x, f.y + c.y); else if (c.type === 'type' && l) this.ext.near(win, l.x + l.w, l.y); else this.ext.near(win); } end(ok, text); };
        if (!win) return done(false, 'Jendela itu tidak ada. Lihat lagi daftar jendelanya.');
        const names = this.ext._names(win).join(' ');
        if (names.includes('veno')) return done(false, 'Itu jendela Veno sendiri.');
        const num = v => Number.isFinite(v) ? v : null, x = num(c.x), y = num(c.y);
        this._allowed(done, () => {
            if (c.type === 'look') return this._look(win, done);
            if (c.type === 'click' && x !== null && y !== null) return this._click(win, x, y, {right: c.right === true, twice: c.twice === true, size: num(c.size) ?? undefined}, done);
            if (c.type === 'scroll') return this._scroll(win, x, y, Math.max(-20, Math.min(20, Math.round(num(c.steps) ?? 3))), done);
            if (c.type === 'key') {
                const k = parseKeys(c.keys ?? '');
                if (typeof k === 'string') return done(false, k);
                const go = () => this._press(win, k, done), hot = SHELLS.test(names) ? !CALM.has(k.key) : EDITORS.test(names) && k.key === 'Return';
                if (hot) this._ask({title: 'Tekan tombol ini?', text: `Ke jendela: ${win.get_title() ?? 'Tanpa judul'}`, code: c.keys, yes: 'Tekan'}, go, done); else go();
                return;
            }
            if (c.type === 'type' && typeof c.text === 'string') return this._type(win, names, c, done);
            done(false, 'Isian aksinya tidak lengkap.');
        });
    }

    // Menunggu jendelanya benar-benar di depan, lalu memanggil act berulang sampai hasilnya true. Fokus berpindah = berhenti.
    // ahead: dipanggil begitu jendelanya di depan, sebelum jeda tenangnya habis.
    _hands(win, done, act, said, ahead = null) {
        if (this.typing) return done(false, 'Masih ada aksi lain yang berjalan.');
        let begun = false, waited = 0, calm = 0, pulled = true;
        void this._keys; void this._pointer; // dibuat sebelum jeda tenang: tombol pertama dari perangkat yang baru lahir hilang
        const front = () => { const f = global.display.focus_window; return Main.modalCount === 0 && !!f && (f === win || win.is_ancestor_of_transient(f)); };
        const gone = win.connect('unmanaged', () => { this._endTyping('Jendelanya tertutup.'); });
        this._typed = (ok, text) => { win.disconnect(gone); done(ok, text); };
        if (Main.overview.visible) Main.overview.hide();
        const mine = this.typing = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 16, () => {
            if (!pulled) return GLib.SOURCE_CONTINUE;
            if (!front()) {
                if (!begun && waited++ < 90) { calm = 0; return GLib.SOURCE_CONTINUE; }
                this.typing = 0; this._endTyping(begun ? `Berhenti di tengah: fokus berpindah${Main.modalCount ? ' ke dialog desktop' : ` ke "${global.display.focus_window?.get_title() ?? 'desktop'}"`}.` : 'Jendelanya tidak mau menerima fokus.');
                return GLib.SOURCE_REMOVE;
            }
            if (!calm) ahead?.();
            if (calm++ < 18) return GLib.SOURCE_CONTINUE; // jendelanya butuh sesaat setelah dialog tertutup; tanpa ini huruf pertama hilang
            begun = true;
            let r;
            try { r = act(); } catch (e) { logError(e, 'Veno'); r = 'Aksinya gagal dijalankan.'; }
            if (r === false) return GLib.SOURCE_CONTINUE;
            this.typing = 0;
            const f = this._typed; this._typed = null;
            if (typeof r === 'string') f(false, r); else f(true, said);
            return GLib.SOURCE_REMOVE;
        });
        // Berpindah jendela selalu lewat tentakelnya: ditarik ke depan dulu, baru dipakai.
        if (!front()) { pulled = false; this.ext.pull(win, () => { if (this.typing === mine) pulled = true; }); }
    }

    // Letak kursor teks di jendela ini, atau null bila tidak diketahui.
    _caretIn(win) {
        const l = this.ext._line, r = win?.get_frame_rect();
        return l && r && l.win === win.get_id() && l.at >= r.x && l.at <= r.x + r.width && l.y >= r.y && l.y <= r.y + r.height ? {x: l.x, y: l.y, w: l.at - l.x, h: Math.max(8, l.h)} : null;
    }
    // Tentakel pengetik menyentuh tempatnya dulu. Hasil: fungsi yang menjawab apakah ia sudah menyentuh; panggilan pertamanya memberangkatkannya.
    _poise(win) {
        let touched = null;
        return () => {
            if (touched === null) {
                touched = false;
                const r = win.get_frame_rect(), l = this._caretIn(win);
                this.ext._task('ready', [{x: r.x, y: r.y, width: r.width, height: r.height}, ...l ? [l] : []], () => { touched = true; });
            }
            return touched;
        };
    }

    get _keys() { return this.keyboard ??= global.stage.context.get_backend().get_default_seat().create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE); }
    get _pointer() { return this.mouse ??= global.stage.context.get_backend().get_default_seat().create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE); }
    get _secret() { const p = Main.inputMethod.content_purpose; return p === Clutter.InputContentPurpose.PASSWORD || p === Clutter.InputContentPurpose.PIN; }
    // Tombol gabungan ditekan satu per satu seperti jari sungguhan; sekaligus dalam satu saat, aplikasinya bisa melewatkannya.
    _chord(hold, key) {
        const {PRESSED, RELEASED} = Clutter.KeyState, steps = [...hold.map(k => [k, PRESSED]), null, [key, PRESSED], [key, RELEASED], null, ...[...hold].reverse().map(k => [k, RELEASED])], held = this._held = new Set();
        return () => {
            const s = steps.shift();
            if (s) { this._tap(...s); if (s[1] === PRESSED) held.add(s[0]); else held.delete(s[0]); }
            return !steps.length;
        };
    }
    _tap(key, state) { this._keys.notify_keyval(GLib.get_monotonic_time(), key, state); }

    // Potret satu jendela saja, ke berkas yang hanya bisa dibaca pengguna ini. Letak kursor dan jendela lain tidak ikut.
    _look(win, done) {
        const rect = win.get_frame_rect(), info = extra => JSON.stringify({id: win.get_id(), pid: win.get_pid(), title: win.get_title() ?? '', width: win.get_frame_rect().width, height: win.get_frame_rect().height, ...extra});
        if (!rect.width || !rect.height) return done(false, 'Jendelanya tidak punya isi.');
        this._hands(win, (ok, text) => {
            if (!ok) return done(false, text);
            this._shoot(win).then(shot => done(true, info(shot)), e => { logError(e, 'Veno'); done(true, info({path: null})); });
        }, () => true, '');
    }

    async _shoot(win) {
        const f = win.get_frame_rect(), b = win.get_buffer_rect(), menus = global.get_window_actors().filter(a => a.visible && a.meta_window !== win && a.meta_window.get_pid() === win.get_pid() && !solid(a.meta_window)).map(a => a.meta_window.get_frame_rect()).filter(r => r.width > 20 && r.height > 20);
        const path = `${GLib.get_user_runtime_dir()}/veno-lihat-${GLib.uuid_string_random()}.png`;
        const out = Gio.File.new_for_path(path).create(Gio.FileCreateFlags.PRIVATE, null);
        if (menus.length) { // menu yang terbuka adalah permukaan tersendiri: potret bagian layar yang memuat jendela dan menunya
            const all = [f, ...menus], left = Math.max(0, Math.min(...all.map(r => r.x))), top = Math.max(0, Math.min(...all.map(r => r.y)));
            const right = Math.min(global.stage.width, Math.max(...all.map(r => r.x + r.width))), low = Math.min(global.stage.height, Math.max(...all.map(r => r.y + r.height))), layer = this.ext._layer;
            layer.opacity = 0; // tubuh Veno tidak ikut terpotret
            try {
                const s = new Shell.Screenshot();
                await new Promise((yes, no) => s.screenshot_area(left, top, right - left, low - top, out, (_o, r) => { try { s.screenshot_area_finish(r); yes(); } catch (e) { no(e); } }));
            } catch (e) { GLib.unlink(path); throw e; } finally { layer.opacity = 255; out.close(null); }
            return {path, left: left - f.x, top: top - f.y};
        }
        const content = win.get_compositor_private().paint_to_content(null), texture = content.get_texture(), k = texture.get_width() / Math.max(1, b.width);
        try {
            await new Promise((yes, no) => Shell.Screenshot.composite_to_stream(texture, Math.round((f.x - b.x) * k), Math.round((f.y - b.y) * k), Math.round(f.width * k), Math.round(f.height * k), 1, null, 0, 0, 1, out,
                (_o, r) => { try { Shell.Screenshot.composite_to_stream_finish(r); yes(); } catch (e) { no(e); } }));
        } catch (e) { GLib.unlink(path); throw e; } finally { out.close(null); }
        return {path, left: 0, top: 0};
    }

    // Letaknya relatif terhadap bingkai jendela. Tentakel menyambar titiknya dulu; tubuh Veno menyingkir dari kliknya.
    _click(win, x, y, {right, twice, size}, done) {
        const r = win.get_frame_rect();
        // Menu yang terbuka boleh menjulur keluar jendelanya, asalkan milik aplikasi yang sama.
        const over = global.get_window_actors().some(a => { const w = a.meta_window, f = w.get_frame_rect(); return w !== win && w.get_pid() === win.get_pid() && !solid(w) && r.x + x >= f.x && r.y + y >= f.y && r.x + x < f.x + f.width && r.y + y < f.y + f.height; });
        if (!over && (x < 0 || y < 0 || x >= r.width || y >= r.height)) return done(false, 'Titik itu di luar jendelanya. Lihat lagi isinya.');
        const {ext} = this, button = right ? Clutter.BUTTON_SECONDARY : Clutter.BUTTON_PRIMARY;
        let step = -5, there = false;
        const at = () => { const f = win.get_frame_rect(); return [f.x + x, f.y + y]; };
        const move = this._move(at, size);
        const press = () => this._hands(win, this._free(done), () => {
            if (!there) { const r = move(); if (r !== true) return r; there = true; }
            this._pointer.notify_absolute_motion(this.lock.stamp(), ...this.spot); // tetap di tempat walau mouse fisiknya didorong
            const t = this.lock.stamp(), k = step++; // aplikasinya perlu tahu dulu penunjuknya sudah di sana
            if (k < 0) return false;
            if (k >= (twice ? 5 : 2)) return k >= (twice ? 7 : 4); // perisainya baru ditutup setelah aplikasinya menerima kliknya
            if (k % 3 === 0) this._pointer.notify_button(t, button, Clutter.ButtonState.PRESSED);
            if (k % 3 === 1) this._pointer.notify_button(t, button, Clutter.ButtonState.RELEASED);
            return false;
        }, 'Sudah diklik.');
        this._seize();
        ext._task('carry', [], press, this._free(text => done(false, text)));
    }

    // Kursornya dibawa tentakel lewat jalur tangan, tidak pernah dipindah seketika. to dibaca lagi di akhir karena jendelanya bisa bergeser.
    // Hasil tiap langkah: false selama di jalan, true saat sampai, atau teks alasannya berhenti.
    _move(to, size) {
        let path = null, start = 0, end = null;
        return () => {
            const {ext} = this, t = GLib.get_monotonic_time(), [x, y] = global.get_pointer();
            if (!path) {
                end = to(); path = route([x, y], end, {size}); start = t;
                if (end[0] < 0 || end[1] < 0 || end[0] >= global.stage.width || end[1] >= global.stage.height) return 'Titik itu di luar layar, karena jendelanya menjulur keluar.';
                if (ext._core) ext._core.reactive = false;
                ext._hand = () => path.at((GLib.get_monotonic_time() - start) / 1000 + 40);
            }
            const ms = (t - start) / 1000, p = path.at(ms), now = to();
            this.spot = p;
            this._pointer.notify_absolute_motion(this.lock.stamp(), ...p);
            if (ms < path.ms) return false;
            if (Math.hypot(now[0] - end[0], now[1] - end[1]) < 2) { this.lock.open(true); return true; }
            path = null;
            return false;
        };
    }
    // Sesudah satu aksi: tubuh Veno bisa diklik lagi. Selama tugasnya masih berjalan, mousenya tetap dipegang untuk langkah berikutnya.
    _free(done) { return (ok, text) => { const {ext} = this; if (ext._core) ext._core.reactive = true; ext._hand = null; this.lock.open(false); done(ok, text); }; }

    // Mouse dan trackpad fisik dikunci sejak Veno memegang kursornya sampai tugasnya beres, gagal, dihentikan, atau butuh jawaban pengguna.
    _seize() {
        const {ext} = this;
        if (this.rest) GLib.source_remove(this.rest);
        this.rest = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, LET_GO, () => { if (this.typing) return GLib.SOURCE_CONTINUE; this.rest = 0; this._unhand(); return GLib.SOURCE_REMOVE; });
        if (this.lock.on) return;
        const [x, y] = global.get_pointer();
        this.spot = [x, y];
        this.lock.hold();
        const text = line(ext._lang, 'mouse', ext._voice) || line(ext._lang, 'mouse');
        ext._sign(text);
        if (ext._hidden) ext._notify(`${text} Super+Alt+Esc untuk berhenti.`); // tubuhnya tidak terlihat di layar penuh
    }
    _unhand() {
        if (this.rest) { GLib.source_remove(this.rest); this.rest = 0; }
        if (!this.lock.on) return;
        this.lock.free(); this.spot = null; this.ext._hand = null;
        this.ext._sign(null); this.ext._do('drop', .3);
    }

    _scroll(win, x, y, steps, done) {
        const at = () => { const f = win.get_frame_rect(); return [f.x + Math.max(1, Math.min(f.width - 2, x ?? f.width / 2)), f.y + Math.max(1, Math.min(f.height - 2, y ?? f.height / 2))]; };
        const move = this._move(at, 120);
        let n = -4, there = false;
        const roll = () => this._hands(win, this._free(done), () => {
            if (!there) { const r = move(); if (r !== true) return r; there = true; }
            this._pointer.notify_absolute_motion(this.lock.stamp(), ...this.spot);
            if (n >= 0) this._pointer.notify_discrete_scroll(this.lock.stamp(), steps > 0 ? Clutter.ScrollDirection.DOWN : Clutter.ScrollDirection.UP, Clutter.ScrollSource.WHEEL);
            return ++n >= Math.abs(steps);
        }, 'Sudah digulir.');
        this._seize();
        this.ext._task('carry', [], roll, this._free(text => done(false, text)));
    }

    _press(win, {mods, key}, done) {
        const sym = key.length > 1 && Clutter[`KEY_${key}`] || Clutter.unicode_to_keysym(key.codePointAt(0)), hold = mods.map(m => Clutter[`KEY_${m}`]);
        const next = this._chord(hold, sym), poise = this._poise(win), r = win.get_frame_rect(), area = this.ext._in({x: r.x, y: r.y, width: r.width, height: r.height});
        this._hands(win, done, () => {
            if (this._secret && key.length === 1 && !mods.length) return 'Itu kolom kata sandi. Veno tidak mengisinya.';
            if (!poise() || !next()) return false;
            this.ext._do('tap', area);
            return true;
        }, 'Sudah ditekan.', poise);
    }

    // Mengetik ke aplikasi lain. Ke terminal, teks lengkapnya diperlihatkan dulu, kecuali perintah satu baris dari pengguna sendiri.
    _type(win, names, {text, enter = false, replace = false, wanted = false}, done) {
        const clean = text.replace(/\r\n?/g, '\n');
        if (!clean || clean.length > MAX || /[\x00-\x08\x0b-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(clean)) return done(false, `Teksnya kosong, lebih dari ${MAX} huruf, atau memuat karakter kendali.`);
        const all = enter ? `${clean}\n` : clean, chars = [...all];
        let i = 0, rest = 0, was = false, first = replace ? this._chord([Clutter.KEY_Control_L], Clutter.KEY_a) : null;
        const go = () => {
            const r = win.get_frame_rect(), area = this.ext._in({x: r.x, y: r.y, width: r.width, height: r.height});
            const poise = this._poise(win);
            this.ext._tell('ketik');
            this._hands(win, done, () => {
                if (this._secret) return 'Itu kolom kata sandi. Veno tidak mengisinya.';
                if (!poise()) return false; // mengetik dimulai saat tentakelnya menyentuh
                if (first) { if (!first()) return false; first = null; rest = 5; } // isi lamanya dipilih, lalu tertimpa
                // Huruf di luar papan ketik lewat jalur lain yang lebih cepat; tunggu tombol sebelumnya sampai dulu supaya urutannya benar.
                const odd = chars[i].codePointAt(0) > 126 && !!Main.inputMethod.currentFocus;
                if (odd !== was) { was = odd; rest = 6; }
                if (rest > 0) { rest--; return false; }
                if (i % 2 === 0) this.ext._do('tap', area); // tentakel pengetik bergerak mengikuti hurufnya
                const c = chars[i++], key = c === '\n' ? Clutter.KEY_Return : c === '\t' ? Clutter.KEY_Tab : Clutter.unicode_to_keysym(c.codePointAt(0));
                if (odd) Main.inputMethod.commit(c);
                else { this._tap(key, Clutter.KeyState.PRESSED); this._tap(key, Clutter.KeyState.RELEASED); }
                return i >= chars.length;
            }, 'Selesai diketik.', poise);
        };
        if (SHELLS.test(names) && !(wanted === true && !clean.includes('\n')) || EDITORS.test(names) && all.includes('\n')) this._ask({title: 'Ketik ini?', text: `Ke jendela: ${win.get_title() ?? 'Tanpa judul'}`, code: all.replaceAll('\n', '⏎\n').trimEnd(), yes: 'Ketik'}, go, done);
        else go();
    }

    _endTyping(why) {
        if (this.typing) GLib.source_remove(this.typing);
        this.typing = 0;
        for (const k of this._held ?? []) this._tap(k, Clutter.KeyState.RELEASED); // berhenti di tengah tidak boleh meninggalkan Ctrl tertekan
        this._held = null;
        const f = this._typed; this._typed = null;
        f?.(false, why);
    }
}
