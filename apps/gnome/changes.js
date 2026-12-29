// Kartu berkas yang berubah: satu baris per berkas, dibuka untuk melihat bedanya.
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';

const KIND = {baru: 'baru', hapus: 'dihapus', ubah: ''};
const safe = s => GLib.markup_escape_text(s.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`), -1);
const paint = l => l[0] === '+' ? `<span foreground="#8fd6a3">${safe(l)}</span>` : l[0] === '-' ? `<span foreground="#f0a39d">${safe(l)}</span>` : l.startsWith('@@') ? `<span foreground="#a9c0f5">${safe(l)}</span>` : safe(l);

// d: hasil snap.diff. undo: dijalankan tombolnya, atau null.
export function card(d, undo = null) {
    const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 4, css_classes: ['rencana']}), sum = k => d.berkas.reduce((n, b) => n + b[k], 0), top = new Gtk.Box({spacing: 8});
    top.append(new Gtk.Label({label: `${d.berkas.length + d.lebih} berkas berubah, +${sum('tambah')} −${sum('kurang')}`, css_classes: ['heading'], xalign: 0, hexpand: true, wrap: true}));
    if (undo) {
        const b = new Gtk.Button({label: 'Kembalikan semua', css_classes: ['flat', 'caption-heading'], valign: Gtk.Align.CENTER});
        b.connect('clicked', async () => { b.sensitive = false; if (!await undo()) b.sensitive = true; });
        top.append(b);
    }
    box.append(top);
    for (const b of d.berkas) {
        const e = new Gtk.Expander({label: `${b.nama.replace(/[\r\n]/g, ' ')}  ${KIND[b.jenis] ? `${KIND[b.jenis]}  ` : ''}+${b.tambah} −${b.kurang}`, css_classes: ['caption']});
        e.label_widget.ellipsize = 2;
        // Isinya baru dibuat saat dibuka, supaya perubahan besar tidak memberatkan jendelanya.
        e.connect('notify::expanded', () => {
            if (e.child) return;
            const l = new Gtk.Label({css_classes: ['monospace', 'caption'], xalign: 0, yalign: 0, selectable: true, wrap: true, wrap_mode: 1});
            l.set_markup(b.beda ? b.beda.split('\n').map(paint).join('\n') : '(isinya sama; hanya izin berkasnya yang berubah)');
            e.child = new Gtk.ScrolledWindow({child: l, propagate_natural_height: true, max_content_height: 360, hscrollbar_policy: Gtk.PolicyType.NEVER, css_classes: ['isi']});
        });
        box.append(e);
    }
    if (d.lebih) box.append(new Gtk.Label({label: `dan ${d.lebih} berkas lain`, css_classes: ['caption', 'dimmed'], xalign: 0}));
    return box;
}
