// Menulis semua ukuran ikon Veno dari assets/veno.svg: gjs -m tools/render-icon.js
import Cairo from 'cairo';
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Rsvg from 'gi://Rsvg?version=2.0';

const root = GLib.path_get_dirname(GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]));
const art = Rsvg.Handle.new_from_file(`${root}/assets/veno.svg`);
function png(n) {
    const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, n, n), cr = new Cairo.Context(surface);
    art.render_document(cr, new Rsvg.Rectangle({x: 0, y: 0, width: n, height: n})); cr.$dispose(); surface.flush();
    return Gdk.pixbuf_get_from_surface(surface, 0, 0, n, n).save_to_bufferv('png', [], [])[1];
}
const put = (path, data) => Gio.File.new_for_path(path).replace_contents(data, null, false, Gio.FileCreateFlags.NONE, null);
const join = list => { const all = new Uint8Array(list.reduce((s, a) => s + a.length, 0)); let at = 0; for (const a of list) { all.set(a, at); at += a.length; } return all; };

const icons = `${root}/apps/desktop/src-tauri/icons`;
for (const path of [`${root}/assets/veno.png`, `${root}/apps/desktop/ui/veno.png`]) put(path, png(1024));
for (const [name, n] of [['32x32', 32], ['64x64', 64], ['128x128', 128], ['128x128@2x', 256], ['icon', 512], ['StoreLogo', 50], ...[30, 44, 71, 89, 107, 142, 150, 284, 310].map(n => [`Square${n}x${n}Logo`, n])]) put(`${icons}/${name}.png`, png(n));
// .ico dan .icns hanyalah wadah berisi beberapa PNG.
const ico = [32, 16, 24, 48, 64, 256].map(n => [n, png(n)]), head = new DataView(new ArrayBuffer(6 + 16 * ico.length)); let at = head.byteLength;
head.setUint16(2, 1, true); head.setUint16(4, ico.length, true);
for (const [i, [n, data]] of ico.entries()) { const o = 6 + 16 * i; head.setUint8(o, n & 255); head.setUint8(o + 1, n & 255); head.setUint16(o + 4, 1, true); head.setUint16(o + 6, 32, true); head.setUint32(o + 8, data.length, true); head.setUint32(o + 12, at, true); at += data.length; }
put(`${icons}/icon.ico`, join([new Uint8Array(head.buffer), ...ico.map(i => i[1])]));
const part = (name, data) => { const h = new DataView(new ArrayBuffer(8)); for (let i = 0; i < 4; i++) h.setUint8(i, name.charCodeAt(i)); h.setUint32(4, data.length + 8); return join([new Uint8Array(h.buffer), data]); };
put(`${icons}/icon.icns`, part('icns', join([['ic11', 32], ['ic12', 64], ['ic07', 128], ['ic13', 256], ['ic08', 256], ['ic14', 512], ['ic09', 512], ['ic10', 1024]].map(([name, n]) => part(name, png(n))))));
