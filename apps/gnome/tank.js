// Veno yang hidup di dalam jendela. Tubuhnya memakai modul yang sama dengan yang ada di desktop.
import Gdk from 'gi://Gdk?version=4.0';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Graphene from 'gi://Graphene';
import Gtk from 'gi://Gtk?version=4.0';
import {Symbiote} from '../../gnome-extension/preview/symbiote.js';
import {Mass} from '../../gnome-extension/preview/mass.js';
import {draw} from '../../gnome-extension/preview/mass-draw.js';
import {Reach} from '../../gnome-extension/preview/reach.js';
import {LIFT, TINT} from '../../gnome-extension/preview/tint.js';
import {Watcher} from '../../gnome-extension/preview/watcher.js';
import {line} from '../../gnome-extension/preview/lines.js';

const ZOOM = .6; // tubuh aslinya terlalu besar untuk ruang sekecil ini
const MOODS = {
    netral: 'tenang', marah: 'marah', garang: 'bekerja', lapar: 'lapar', bingung: 'bingung', gatal: 'gatal', capek: 'capek', ngantuk: 'mengantuk',
    menguap: 'menguap', tidur: 'tidur', kaget: 'kaget', senang: 'senang', usil: 'ingin usil', penasaran: 'penasaran', bosan: 'bosan',
    gembira: 'gembira', geli: 'kegelian', malu: 'malu', merajuk: 'merajuk', bangga: 'bangga', waspada: 'waspada', meregang: 'meregang', sedih: 'sedih', lesu: 'lesu',
};

function matrix(rows) {
    const m = new Graphene.Matrix();
    m.init_from_float([...rows.flatMap(r => [...r, 0]), 0, 0, 0, 1]);
    return m;
}

export const Tank = GObject.registerClass({
    GTypeName: 'VenoTank',
    Properties: {mood: GObject.ParamSpec.string('mood', null, null, GObject.ParamFlags.READABLE, 'tenang')},
}, class Tank extends Gtk.Widget {
    constructor(settings) {
        super({height_request: 236, overflow: Gtk.Overflow.HIDDEN, css_classes: ['tank'], accessible_role: Gtk.AccessibleRole.IMG});
        this.update_property([Gtk.AccessibleProperty.LABEL], ['Veno']);
        Object.assign(this, {_settings: settings, _tick: 0, _mood: 'tenang', _pointer: [-999, -999], _texture: null, always: false});
        this._veno = new Symbiote(230, 190);
        this._mass = new Mass(this._veno);
        this._reach = new Reach();
        this._watcher = new Watcher();
        this.said = () => {}; // ucapan saat menonton
        this._look();
        for (const k of ['body-size', 'body-color']) settings.connect(`changed::${k}`, () => { this._look(); if (this._texture) this._step(0); });

        const motion = new Gtk.EventControllerMotion();
        motion.connect('motion', (_c, x, y) => { this._pointer = [x / this._zoom, y / this._zoom]; if (this._veno.grab) [this._veno.grab.x, this._veno.grab.y] = this._pointer; });
        motion.connect('leave', () => { if (!this._veno.grab) this._pointer = [-999, -999]; });
        const drag = new Gtk.GestureDrag();
        drag.connect('drag-begin', (_g, x, y) => this._veno.grabAt(x / this._zoom, y / this._zoom));
        drag.connect('drag-end', () => this._veno.release());
        drag.connect('cancel', () => this._veno.release());
        const scroll = new Gtk.EventControllerScroll({flags: Gtk.EventControllerScrollFlags.VERTICAL});
        scroll.connect('scroll', () => { const v = this._veno, near = Math.hypot(v.x - this._pointer[0], v.y - this._pointer[1]) < 60; if (near) v.bond.tickle(v); return near; });
        this.add_controller(motion); this.add_controller(drag); this.add_controller(scroll);
        this.connect('map', () => this.run(true));
        this.connect('unmap', () => this.run(false));
    }

    get mood() { return this._mood; }
    get _view() { return {x: 0, y: 0, width: Math.max(80, this.get_width() / this._zoom), height: Math.max(80, this.get_height() / this._zoom)}; }

    _look() {
        this._zoom = ZOOM * this._settings.get_double('body-size');
        const rows = TINT[this._settings.get_string('body-color')];
        this._tint = rows ? matrix(rows) : null;
        this._lift = new Graphene.Vec4().init(...LIFT[this._settings.get_string('body-color')] ?? [0, 0, 0], 0);
    }

    feel(name, secs = 2.5) { if (!this._veno.sleeping) this._veno.mood.feel(name, secs); }
    // Menonton agent bekerja, makin lama makin bosan.
    watch(on, ok = true) {
        const w = this._watcher, lang = this._settings.get_string('language');
        w.lang = lang === 'ikut' ? 'id' : lang; w.voice = this._settings.get_string('voice');
        if (on) { w.start(); return; }
        const secs = w.t, last = w.stop(ok);
        if (!this._veno.sleeping) this._veno.mood.remember(ok, secs);
        this._speak(last);
    }
    hear(on, level = 0) { if (on && !this._watcher.hearing) this._veno.sleeping = false; this._watcher.listen(on, level); }
    forget() { this._veno.mood.forget(); this._veno.news = 'lupa'; }
    get watched() { return this._watcher.on; }
    stage(name) { this._watcher.stage = name; if (!this._watcher.on) this.feel(this._watcher.mood, 2.5); }
    _speak(text) { if (text && this._settings.get_boolean('watch-comments')) this.said(text); }
    // Ucapan pendek saat diajak bermain; mengikuti pilihan seberapa sering Veno berceletuk.
    _tell(key) {
        const s = this._settings, lang = s.get_string('language');
        if (s.get_string('chatter') !== 'biasa' || this._veno.t < (this._hush ?? 0)) return;
        const text = line(lang === 'ikut' ? 'id' : lang, key, s.get_string('voice'));
        if (text) { this._hush = this._veno.t + 5; this.said(text); }
    }
    // Pesan yang dikirim jatuh ke wadahnya dan dimakan.
    feed() { const v = this._view; this._veno.feed(v.width * (.25 + .5 * Math.random()), v.height * .72); }

    // Berhenti bila jendela tidak terlihat atau tidak dipakai, dan bila animasi sistem dimatikan.
    run(on) {
        on &&= this.get_mapped() && (this.always || (this.get_root()?.is_active ?? false));
        if (on && !this._tick && Gtk.Settings.get_default().gtk_enable_animations)
            this._tick = GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, 40, () => { this._step(.04); return GLib.SOURCE_CONTINUE; });
        else if (!on && this._tick) { GLib.source_remove(this._tick); this._tick = 0; }
    }

    // Gambar pertama menunggu ukuran wadahnya diketahui; setelah itu tetap ada walau animasi dimatikan.
    vfunc_size_allocate(width, height, baseline) {
        super.vfunc_size_allocate(width, height, baseline);
        if (this._texture || width < 40) return;
        GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { for (let i = 0; i < 30 && !this._texture; i++) this._step(.04, i < 29); return GLib.SOURCE_REMOVE; });
    }

    _step(dt, blind = false) {
        const {_veno: v} = this, bounds = this._view;
        if (dt) {
            v.left = 60; // di sini ia tidak membuat sarang
            if (this._watcher.on) { this._speak(this._watcher.step(dt)); if (!v.bond.busy) this.feel(this._watcher.mood, 1); }
            if (this._watcher.showing) this._watcher.act(v, bounds, dt);
            const t = dt * this._settings.get_double('body-speed');
            v.watching = this._watcher.on; const now = new Date(); v.mood.hour = now.getHours() + now.getMinutes() / 60;
            v.step(t, {pointer: this._pointer, rects: [], bounds, startle: this._settings.get_boolean('startle'), social: this._settings.get_boolean('social')});
            this._reach.step(t, v); this._mass.step(t, this._reach.drawn);
        }
        if (v.news) { this._tell(v.news); v.news = null; }
        const mood = this._watcher.on && this._watcher.stage === 'pikir' ? 'berpikir' : MOODS[v.mood.name] ?? 'tenang';
        if (mood !== this._mood) { this._mood = mood; this.notify('mood'); }
        if (blind) return; // digambar di setiap langkah: laju yang berganti-ganti terlihat tersendat
        const d = draw(this._mass, this._reach, bounds);
        this._texture = Gdk.MemoryTexture.new(d.width, d.height, Gdk.MemoryFormat.R8G8B8A8_PREMULTIPLIED, new GLib.Bytes(new Uint8Array(d.px.buffer, d.px.byteOffset, d.px.length)), d.width * 4); // larik yang dijepit (clamped) disalin satu per satu oleh GJS: empat puluh kali lebih lambat
        this._spot = d;
        this.queue_draw();
    }

    vfunc_snapshot(s) {
        if (!this._texture) return;
        const z = this._zoom, d = this._spot;
        if (this._tint) s.push_color_matrix(this._tint, this._lift);
        s.append_scaled_texture(this._texture, 2, new Graphene.Rect().init(d.x * z, d.y * z, d.width * z, d.height * z)); // 2: trilinear
        if (this._tint) s.pop();
    }
});
