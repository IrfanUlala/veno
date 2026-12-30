// Terminal langsung: keluaran perintah yang sedang berjalan, di dalam obrolan dan di bilah latar.
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import * as jobs from './agent/jobs.js';

const V = Gtk.Orientation.VERTICAL, SHOW = 6000, QUIET = 20; // QUIET: detik tanpa keluaran baru sampai itu disebut
export const span = s => s < 60 ? `${s} dtk` : s < 3600 ? `${Math.floor(s / 60)} mnt ${s % 60} dtk` : `${Math.floor(s / 3600)} jam ${Math.floor(s % 3600 / 60)} mnt`;

// source: {text, url?, stop()}. Hasil: {widget, end()}; end() wajib dipanggil saat perintahnya selesai.
export function terminal(title, source, height = 200) {
    const box = new Gtk.Box({orientation: V, spacing: 6, css_classes: ['terminal']}), head = new Gtk.Box({spacing: 8}), t0 = GLib.get_monotonic_time();
    const name = new Gtk.Label({label: title, tooltip_text: title, xalign: 0, hexpand: true, ellipsize: 3, css_classes: ['caption-heading']}), time = new Gtk.Label({css_classes: ['caption', 'dimmed', 'numeric']});
    const open = new Gtk.Button({label: 'Buka', visible: false, css_classes: ['flat', 'caption']}), stop = new Gtk.Button({label: 'Hentikan', tooltip_text: 'Hentikan perintah ini saja', css_classes: ['flat', 'caption']});
    const text = new Gtk.Label({xalign: 0, yalign: 0, selectable: true, focusable: false, wrap: true, wrap_mode: 1, css_classes: ['monospace', 'caption']});
    const scroll = new Gtk.ScrolledWindow({child: text, propagate_natural_height: true, max_content_height: height, hscrollbar_policy: Gtk.PolicyType.NEVER, css_classes: ['isi']}), adj = scroll.vadjustment;
    const fold = new Gtk.ToggleButton({icon_name: 'pan-down-symbolic', active: true, tooltip_text: 'Perlihatkan keluarannya', css_classes: ['flat', 'circular']});
    fold.bind_property('active', scroll, 'visible', 2);
    for (const w of [new Adw.Spinner(), name, time, open, stop, fold]) head.append(w);
    box.append(head); box.append(scroll);
    open.connect('clicked', () => Gio.AppInfo.launch_default_for_uri(source.url, null));
    stop.connect('clicked', () => { stop.sensitive = false; stop.label = 'Menghentikan…'; source.stop(); });
    // Mengikuti baris terbaru, kecuali pengguna sedang membaca ke atas.
    let bottom = true, last = null, fresh = t0;
    adj.connect('value-changed', () => { bottom = adj.value + adj.page_size >= adj.upper - 24; });
    adj.connect('changed', () => { if (bottom) adj.value = adj.upper - adj.page_size; });
    const tick = () => {
        const now = GLib.get_monotonic_time(), said = source.text, still = Math.floor((now - fresh) / 1e6);
        if (said !== last) { last = said; fresh = now; text.label = said.slice(-SHOW).trim() || 'Belum ada keluaran.'; }
        time.label = `${span(Math.floor((now - t0) / 1e6))}${!source.url && still >= QUIET && said === last ? `, diam ${span(still)}` : ''}`;
        open.visible = !!source.url;
        return GLib.SOURCE_CONTINUE;
    };
    tick();
    let timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 500, tick);
    return {widget: box, end() { if (timer) GLib.source_remove(timer); timer = 0; }};
}

// Perintah latar yang masih hidup, di atas kotak tulis. Tetap terlihat walau percakapannya sudah selesai.
export class Background {
    constructor() {
        this.widget = new Gtk.Box({orientation: V, spacing: 6, visible: false, margin_start: 18, margin_end: 18, margin_bottom: 8});
        this.rows = new Map();
        jobs.hear.add(this.draw = () => this._draw());
        this._draw();
    }
    _draw() {
        const alive = jobs.list();
        for (const [id, r] of this.rows) if (!alive.some(j => j.id === id)) { r.end(); this.widget.remove(r.widget); this.rows.delete(id); }
        for (const j of alive) if (!this.rows.has(j.id)) { const r = terminal(`Latar: ${j.command}`, j, 110); r.widget.tooltip_text = j.root; this.rows.set(j.id, r); this.widget.append(r.widget); }
        this.widget.visible = alive.length > 0;
    }
    close() { jobs.hear.delete(this.draw); for (const r of this.rows.values()) r.end(); this.rows.clear(); }
}
