// Terminal langsung: keluaran perintah yang sedang berjalan, di dalam obrolan dan di bilah latar.
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import * as jobs from './agent/jobs.js';
import {boxed, padded, pressed, sheet, small} from './sheet.js';

const V = Gtk.Orientation.VERTICAL, SHOW = 6000, QUIET = 20; // QUIET: detik tanpa keluaran baru sampai itu disebut
export const span = s => s < 60 ? `${s} dtk` : s < 3600 ? `${Math.floor(s / 60)} mnt ${s % 60} dtk` : `${Math.floor(s / 3600)} jam ${Math.floor(s % 3600 / 60)} mnt`;

// Tetap di baris terbaru, kecuali pengguna sedang membaca ke atas. Hasil: fungsi untuk kembali ke bawah pada perubahan berikutnya.
export function follow(adj, slack) {
    let bottom = true, due = 0;
    adj.connect('value-changed', () => { bottom = adj.value + adj.page_size >= adj.upper - slack; });
    // 'changed' datang di tengah penataan letak; nilai yang diubah saat itu tercatat tetapi tidak tergambar, jadi tunggu sampai selesai.
    adj.connect('changed', () => {
        if (bottom) due ||= GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { due = 0; if (bottom) adj.value = adj.upper - adj.page_size; return GLib.SOURCE_REMOVE; });
    });
    return () => { bottom = true; };
}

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
    follow(adj, 24);
    let last = null, fresh = t0;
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

const WHY = {anda: 'Dihentikan oleh Anda', veno: 'Dihentikan oleh Veno', tutup: 'Berhenti karena Veno ditutup', terputus: 'Terputus, akhirnya tidak tercatat'};
export const ending = e => !e.sebab ? 'Masih berjalan' : WHY[e.sebab] ?? (e.kode === 0 ? 'Selesai sendiri' : `Berhenti sendiri dengan kode ${e.kode}`);

// Riwayat perintah latar: apa, di mana, kapan, siapa yang menghentikan, dan keluaran terakhirnya.
export function pastSheet(parent) {
    const rows = jobs.history().map(e => {
        const when = GLib.DateTime.new_from_unix_local(Math.floor(e.mulai / 1000)).format('%d/%m %H:%M'), long = e.selesai ? `, ${span(Math.max(0, Math.round((e.selesai - e.mulai) / 1000)))}` : '';
        const row = new Adw.ExpanderRow({use_markup: false, title: e.perintah, subtitle: `${ending(e)}\n${when}${long}, ${GLib.path_get_basename(e.folder)}`, title_lines: 2});
        const text = new Gtk.Label({label: e.sebab ? e.keluaran || 'Tidak ada keluaran yang tersimpan.' : 'Keluarannya ada di bilah latar selama masih berjalan.', xalign: 0, selectable: true, focusable: false, wrap: true, wrap_mode: 1, margin_top: 10, margin_bottom: 10, margin_start: 12, margin_end: 12, css_classes: ['monospace', 'caption']});
        row.add_row(new Gtk.ListBoxRow({child: text, activatable: false}));
        return row;
    });
    const s = sheet('Riwayat latar', new Gtk.ScrolledWindow({hscrollbar_policy: Gtk.PolicyType.NEVER, min_content_height: 420, child: padded(
        small('Perintah yang dijalankan di latar, yang terbaru di atas. Hanya tersimpan di komputer ini.'), boxed(...rows), boxed(pressed('Kosongkan riwayat', () => { jobs.forget(); s.close(); })))}));
    s.dialog.present(parent);
    return s;
}

// Perintah latar yang masih hidup, di atas kotak tulis. Tetap terlihat walau percakapannya sudah selesai, begitu juga tombol riwayatnya.
export class Background {
    // stopped(job): pengguna baru saja menghentikannya.
    constructor(stopped = () => {}) {
        this.stopped = stopped;
        this.widget = new Gtk.Box({orientation: V, spacing: 6, visible: false, margin_start: 18, margin_end: 18, margin_bottom: 8});
        this.rows = new Map();
        this.past = new Gtk.Button({label: 'Riwayat latar', tooltip_text: 'Perintah latar yang pernah dijalankan dan bagaimana berhentinya', halign: Gtk.Align.END, css_classes: ['flat', 'caption']});
        this.past.connect('clicked', () => this.showPast());
        this.widget.append(this.past);
        jobs.hear.add(this.draw = () => this._draw());
        this._draw();
    }
    _draw() {
        const alive = jobs.list();
        for (const [id, r] of this.rows) if (!alive.some(j => j.id === id)) { r.end(); this.widget.remove(r.widget); this.rows.delete(id); }
        for (const j of alive) if (!this.rows.has(j.id)) { const r = terminal(`Latar: ${j.command}`, {get text() { return j.text; }, get url() { return j.url; }, stop: () => { j.stop(); this.stopped(j); }}, 110); r.widget.tooltip_text = j.root; this.rows.set(j.id, r); this.widget.insert_child_after(r.widget, this.past.get_prev_sibling()); }
        this.past.visible = jobs.history().length > 0;
        this.widget.visible = alive.length > 0 || this.past.visible;
    }
    showPast() { return this.sheet = pastSheet(this.widget); }
    close() { jobs.hear.delete(this.draw); for (const r of this.rows.values()) r.end(); this.rows.clear(); }
}
