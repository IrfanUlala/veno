// Kartu berkas yang berubah: satu baris per berkas, dibuka untuk melihat bedanya. Juga dialog saat berkasnya sudah berubah lagi.
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';

const V = Gtk.Orientation.VERTICAL, KIND = {baru: 'baru', hapus: 'dihapus', ubah: ''};
const safe = s => GLib.markup_escape_text(s.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`), -1);
const paint = l => l[0] === '+' ? `<span foreground="#8fd6a3">${safe(l)}</span>` : l[0] === '-' ? `<span foreground="#f0a39d">${safe(l)}</span>` : l.startsWith('@@') ? `<span foreground="#a9c0f5">${safe(l)}</span>` : safe(l);
function body(beda, height = 360) {
    const l = new Gtk.Label({css_classes: ['monospace', 'caption'], xalign: 0, yalign: 0, selectable: true, wrap: true, wrap_mode: 1});
    l.set_markup(beda ? beda.split('\n').map(paint).join('\n') : '(isinya sama; hanya izin berkasnya yang berubah)');
    return new Gtk.ScrolledWindow({child: l, propagate_natural_height: true, max_content_height: height, hscrollbar_policy: Gtk.PolicyType.NEVER, css_classes: ['isi']});
}
const link = label => new Gtk.Button({label, css_classes: ['flat', 'caption-heading'], valign: Gtk.Align.CENTER});

// d: hasil snap.diff, dengan "tetap": yang tidak bisa dikembalikan. undo: {all(), one(nama), redo()}, masing-masing menghasilkan berhasil atau tidak; atau null.
export function card(d, undo = null) {
    const box = new Gtk.Box({orientation: V, spacing: 4, css_classes: ['rencana']}), sum = k => d.berkas.reduce((n, b) => n + b[k], 0), top = new Gtk.Box({spacing: 8});
    top.append(new Gtk.Label({label: `${d.berkas.length + d.lebih} berkas berubah, +${sum('tambah')} −${sum('kurang')}`, css_classes: ['heading'], xalign: 0, hexpand: true, wrap: true}));
    if (undo) {
        const b = link('Kembalikan semua');
        let back = false;
        b.connect('clicked', async () => {
            b.sensitive = false;
            if (await (back ? undo.redo() : undo.all())) { back = !back; b.label = back ? 'Batalkan pengembalian' : 'Kembalikan semua'; }
            b.sensitive = true;
        });
        top.append(b);
    }
    box.append(top);
    for (const b of d.berkas) {
        const e = new Gtk.Expander({label: `${b.nama.replace(/[\r\n]/g, ' ')}  ${KIND[b.jenis] ? `${KIND[b.jenis]}  ` : ''}+${b.tambah} −${b.kurang}`, css_classes: ['caption']});
        e.label_widget.ellipsize = 2;
        // Isinya baru dibuat saat dibuka, supaya perubahan besar tidak memberatkan jendelanya.
        e.connect('notify::expanded', () => {
            if (e.child) return;
            const inner = new Gtk.Box({orientation: V, spacing: 4});
            inner.append(body(b.beda));
            if (undo) {
                const one = link('Kembalikan berkas ini');
                one.halign = Gtk.Align.START;
                one.connect('clicked', async () => { one.sensitive = false; if (!await undo.one(b.nama)) one.sensitive = true; });
                inner.append(one);
            }
            e.child = inner;
        });
        box.append(e);
    }
    if (d.lebih) box.append(new Gtk.Label({label: `dan ${d.lebih} berkas lain`, css_classes: ['caption', 'dimmed'], xalign: 0}));
    if (d.tetap?.length) box.append(new Gtk.Label({label: `Tidak ikut kembali: ${d.tetap.slice(0, 5).map(t => t.replace(/\s+/g, ' ').slice(0, 80)).join('; ')}${d.tetap.length > 5 ? `; dan ${d.tetap.length - 5} lainnya` : ''}`, css_classes: ['caption', 'dimmed'], xalign: 0, wrap: true, wrap_mode: 2}));
    return box;
}

// Berkas yang sudah berubah lagi setelah pesannya. list: [{nama, beda}]. use(nama yang dipilih): dijalankan bila pengguna setuju menimpanya.
export function clash(parent, list, use) {
    const box = new Gtk.Box({orientation: V, spacing: 8}), picks = [];
    for (const {nama, beda} of list) {
        const c = new Gtk.CheckButton({label: nama.replace(/[\r\n]/g, ' ')}), e = new Gtk.Expander({label: 'Lihat bedanya', css_classes: ['caption'], margin_start: 26, expanded: list.length === 1});
        e.child = body(beda, 240);
        c.connect('toggled', () => d.set_response_enabled('yes', picks.some(p => p[0].active)));
        picks.push([c, nama]); box.append(c); box.append(e);
    }
    const d = new Adw.AlertDialog({heading: list.length === 1 ? 'Berkas ini sudah berubah lagi' : `${list.length} berkas sudah berubah lagi`, body: 'Centang yang tetap ingin dikembalikan. Perubahan sesudahnya ikut hilang: baris merah akan dibuang, baris hijau dipasang lagi.',
        extra_child: box, close_response: 'no', default_response: 'no', content_width: 560});
    d.add_response('no', 'Biarkan'); d.add_response('yes', 'Kembalikan yang dicentang');
    d.set_response_appearance('yes', Adw.ResponseAppearance.DESTRUCTIVE); d.set_response_enabled('yes', false);
    d.connect('response', (_d, r) => { if (r === 'yes') use(picks.filter(p => p[0].active).map(p => p[1])); });
    d.present(parent);
    return d;
}

// Pesan ini bukan yang terakhir mengubah berkas. use(sampai): hanya perubahan ini, atau semua sejak pesan ini.
export function reach(parent, more, use) {
    const d = new Adw.AlertDialog({heading: 'Sejauh mana?', body: `Ada ${more} pesan sesudahnya yang juga mengubah berkas.`, close_response: 'no', default_response: 'one'});
    d.add_response('no', 'Batal'); d.add_response('one', 'Hanya perubahan ini'); d.add_response('all', 'Semua sejak pesan ini');
    d.connect('response', (_d, r) => use(r === 'no' ? null : r === 'all'));
    d.present(parent);
    return d;
}
