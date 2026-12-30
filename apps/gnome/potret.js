// Gambar di dalam obrolan: potret layar, halaman, atau berkas gambar. Diklik untuk melihatnya besar dan menyimpannya.
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import {cancelled} from './agent/http.js';

Gio._promisify(Gtk.FileDialog.prototype, 'save', 'save_finish');
const WIDE = 520, HIGH = 360;
// Potret rutin saat memakai aplikasi: dilipat, supaya percakapannya tidak penuh gambar.
export const ROUTINE = /^(lihat_jendela|klik|ketik|tekan|gulir|beruntun)$/;

// image: {type, data} dengan data base64. Hasil: widget, atau null bila gambarnya tidak terbaca.
export function photo(app, image, title, folded = false) {
    let texture;
    try { texture = Gdk.Texture.new_from_bytes(new GLib.Bytes(GLib.base64_decode(image.data))); } catch (e) { console.warn(`Veno: gambar tidak bisa ditampilkan: ${e.message}`); return null; }
    const scale = Math.min(1, WIDE / texture.width, HIGH / texture.height), w = Math.max(24, Math.round(texture.width * scale)), h = Math.max(24, Math.round(texture.height * scale));
    const button = new Gtk.Button({halign: Gtk.Align.START, css_classes: ['flat', 'potret'], tooltip_text: 'Lihat besar', overflow: Gtk.Overflow.HIDDEN,
        child: new Adw.Clamp({maximum_size: w, tightening_threshold: w, child: new Gtk.Picture({paintable: texture, can_shrink: true, content_fit: Gtk.ContentFit.CONTAIN, height_request: h, alternative_text: title})})}); // ukuran aslinya tidak boleh melebarkan kolomnya
    button.connect('clicked', () => enlarge(app, texture, title));
    return folded ? new Gtk.Expander({label: 'Tangkapan layarnya', css_classes: ['kabar', 'caption'], child: button}) : button;
}

function enlarge(app, texture, title) {
    const d = new Adw.Dialog({title, content_width: Math.min(1100, texture.width + 24), content_height: Math.min(800, texture.height + 80)}), bar = new Adw.HeaderBar(), save = new Gtk.Button({icon_name: 'document-save-symbolic', tooltip_text: 'Simpan gambar'});
    save.connect('clicked', async () => {
        try {
            const name = `veno-${GLib.DateTime.new_now_local().format('%Y%m%d-%H%M%S')}.png`, f = await new Gtk.FileDialog({title: 'Simpan gambar', initial_name: name}).save(app.win, null);
            f.replace_contents(texture.save_to_png_bytes().toArray(), null, false, Gio.FileCreateFlags.REPLACE_DESTINATION, null);
            app.toast('Gambarnya disimpan.');
        } catch (e) { if (!cancelled(e) && !e.matches?.(Gtk.DialogError, Gtk.DialogError.DISMISSED)) { logError(e, 'Veno'); app.toast('Gambarnya tidak bisa disimpan.'); } }
    });
    bar.pack_start(save);
    const view = new Adw.ToolbarView({content: new Gtk.ScrolledWindow({child: new Gtk.Picture({paintable: texture, can_shrink: false, alternative_text: title}), hexpand: true, vexpand: true})});
    view.add_top_bar(bar); d.child = view; d.present(app.win);
}
