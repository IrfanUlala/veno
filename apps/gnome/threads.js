// Beberapa percakapan sekaligus di satu halaman. Tiap percakapan punya tampilannya sendiri; yang masih bekerja tetap berjalan walau yang lain dibuka.
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import {Status} from './status.js';

export const MOST = 3; // tugas yang berjalan bersamaan di satu halaman
const KEPT = 6; // yang sudah berhenti tetap di daftar sampai sebanyak ini
const V = Gtk.Orientation.VERTICAL;
const SAY = {jalan: 'Berjalan', izin: 'Menunggu izin', layar: 'Menunggu layar', selesai: 'Selesai', sebagian: 'Belum tuntas', bertanya: 'Bertanya', terhenti: 'Berhenti'};
const ICON = {izin: 'dialog-question-symbolic', layar: 'input-mouse-symbolic', selesai: 'object-select-symbolic', sebagian: 'dialog-warning-symbolic', bertanya: 'user-available-symbolic', terhenti: 'media-playback-stop-symbolic'};

export class Thread {
    constructor(chat, plain) {
        Object.assign(this, {chat, cancel: null, card: null, done: null, state: '', title: chat.title, keep: false});
        this.list = new Gtk.Box({orientation: V, spacing: 10});
        this.status = new Status(plain); this.busy = this.status.widget; // halamannya menaruhnya di atas kotak tulis
        const inner = new Gtk.Box({orientation: V, spacing: 10, margin_top: 18, margin_bottom: 18, margin_start: 18, margin_end: 18, valign: Gtk.Align.END, vexpand: true});
        inner.append(this.list);
        this.scroll = new Gtk.ScrolledWindow({vexpand: true, hscrollbar_policy: Gtk.PolicyType.NEVER, child: new Adw.Clamp({maximum_size: 720, child: inner})});
        // Tetap di bawah saat pesan baru masuk, kecuali pengguna sedang membaca ke atas.
        const adj = this.scroll.vadjustment;
        let bottom = true, due = 0;
        adj.connect('value-changed', () => { bottom = adj.value + adj.page_size >= adj.upper - 40; });
        // 'changed' datang di tengah penataan letak; nilai yang diubah saat itu tercatat tetapi tidak tergambar, jadi tunggu sampai selesai.
        adj.connect('changed', () => {
            if (bottom) due ||= GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { due = 0; if (bottom) adj.value = adj.upper - adj.page_size; return GLib.SOURCE_REMOVE; });
        });
        this.toBottom = () => { bottom = true; };
    }
    get empty() { return !this.list.get_first_child(); }
}

// Semua percakapan yang masih terbuka di satu halaman, dan daftarnya di bagian atas.
export class Threads {
    // page: {open(thread), app}
    constructor(page) {
        Object.assign(this, {page, all: []});
        this.row = new Gtk.Box({spacing: 6, margin_top: 6, margin_bottom: 6, margin_start: 12, margin_end: 12});
        this.strip = new Gtk.ScrolledWindow({child: this.row, visible: false, vscrollbar_policy: Gtk.PolicyType.NEVER, css_classes: ['deretan']});
    }
    get running() { return this.all.filter(t => t.cancel); }
    find(id) { return this.all.find(t => t.chat.id === id) ?? null; }
    add(t) { this.all.push(t); return t; }
    drop(t) { this.all = this.all.filter(x => x !== t); }
    // Dipanggil saat sebuah percakapan ditinggalkan: yang bekerja dan yang pernah dibiarkan bekerja tetap ada, selebihnya cukup di riwayat.
    leave(t) {
        if (t.cancel) t.keep = true;
        if (!t.keep || t.empty) this.drop(t);
        const idle = this.all.filter(x => !x.cancel && x !== t);
        if (this.all.length > KEPT && idle.length) this.drop(idle[0]);
    }

    draw(shown) {
        for (let c; (c = this.row.get_first_child());) this.row.remove(c);
        this.strip.visible = this.all.length > 1;
        if (!this.strip.visible) return;
        for (const t of this.all) {
            const state = SAY[t.state] ?? 'Baru', name = (t.title || t.chat.title || 'Sesi baru').replace(/\s+/g, ' '), text = new Gtk.Box({orientation: V}), box = new Gtk.Box({spacing: 8});
            box.append(t.state === 'jalan' ? new Adw.Spinner() : new Gtk.Image({icon_name: ICON[t.state] ?? 'document-new-symbolic'}));
            text.append(new Gtk.Label({label: name, xalign: 0, ellipsize: 3, max_width_chars: 20}));
            text.append(new Gtk.Label({label: `${state}${t.chat.salinan ? ', di salinan' : ''}`, xalign: 0, css_classes: ['caption', 'dimmed']}));
            box.append(text);
            const b = new Gtk.Button({child: box, tooltip_text: name, css_classes: ['flat', 'tugas', ...t === shown ? ['aktif'] : [], ...t.state === 'izin' ? ['menunggu'] : []]});
            b.update_property([Gtk.AccessibleProperty.LABEL], [`${name}, ${state}${t === shown ? ', sedang dibuka' : ''}`]);
            b.connect('clicked', () => { if (t !== this.page.shown) this.page.show(t); });
            this.row.append(b);
            if (t.cancel || t === shown) continue;
            const x = new Gtk.Button({icon_name: 'window-close-symbolic', tooltip_text: `Tutup ${name}; tetap ada di riwayat`, css_classes: ['flat', 'circular'], valign: Gtk.Align.CENTER});
            x.connect('clicked', () => { this.drop(t); this.draw(this.page.shown); });
            this.row.append(x);
        }
    }
}
