// Pratinjau langsung: halaman dari server lokal yang hidup di dalam obrolan, misalnya Remotion Studio atau situs yang sedang dibuat.
// Memakai WebKitGTK bila terpasang. Tanpa itu hasilnya null, dan halamannya dibuka di peramban seperti biasa.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import {hear} from './agent/jobs.js';

const V = Gtk.Orientation.VERTICAL, HIGH = 380, DESK = 1180; // DESK: lebar halaman yang ditirukan di kolom obrolan yang sempit
let kit, session, current = null; // hanya satu halaman yang hidup sekaligus, supaya laptopnya tetap ringan
const load = () => kit ??= import('gi://WebKit?version=6.0').then(m => m.default, () => null);

const host = url => { try { const u = GLib.Uri.parse(url, GLib.UriFlags.NONE); return `${u.get_scheme()}://${u.get_host()}:${u.get_port()}`; } catch { return ''; } };
const outside = url => { if (/^https?:/.test(url)) Gio.AppInfo.launch_default_for_uri(url, null); };

function browser(WebKit, url, trouble) {
    session ??= WebKit.NetworkSession.new_ephemeral(); // tanpa kuki dan riwayat yang tersimpan
    const view = new WebKit.WebView({network_session: session, vexpand: true, hexpand: true}), home = host(url);
    view.connect('context-menu', () => true);
    view.connect('permission-request', (_v, r) => { r.deny(); return true; }); // kamera, mikrofon, lokasi, pemberitahuan
    view.connect('create', (_v, a) => { outside(a.get_request().uri); return null; });
    view.connect('decide-policy', (_v, d, type) => {
        if (type !== WebKit.PolicyDecisionType.NAVIGATION_ACTION) return false;
        const a = d.get_navigation_action(), to = a.get_request().uri;
        if (a.get_navigation_type() !== WebKit.NavigationType.LINK_CLICKED || host(to) === home) return false;
        d.ignore(); outside(to); // tautan ke luar tidak menggantikan pratinjaunya
        return true;
    });
    view.connect('load-failed', (_v, _e, _uri, e) => { if (!e.matches(WebKit.NetworkError, WebKit.NetworkError.CANCELLED)) trouble('Halamannya tidak bisa dimuat.'); return false; });
    view.connect('web-process-terminated', () => trouble('Pratinjaunya berhenti mendadak.'));
    view.load_uri(url);
    return view;
}

// page: {url, alive()}. Hasil: widget, atau null bila tidak bisa.
export async function preview(app, {url, alive}) {
    const WebKit = await load();
    if (!WebKit) return null;
    const box = new Gtk.Box({orientation: V, spacing: 6, css_classes: ['terminal', 'pratinjau']}), head = new Gtk.Box({spacing: 4}), spot = new Adw.Bin({height_request: HIGH, overflow: Gtk.Overflow.HIDDEN, css_classes: ['layar']});
    const title = url.replace(/^https?:\/\//, ''), note = new Gtk.Label({wrap: true, css_classes: ['dimmed'], margin_start: 18, margin_end: 18});
    const again = new Gtk.Button({label: 'Tampilkan lagi', halign: Gtk.Align.CENTER}), rest = new Gtk.Box({orientation: V, spacing: 10, valign: Gtk.Align.CENTER});
    rest.append(note); rest.append(again);
    let view = null, dialog = null;
    const button = (icon_name, tooltip_text, run) => { const b = new Gtk.Button({icon_name, tooltip_text, css_classes: ['flat', 'circular']}); b.connect('clicked', run); return b; };
    const fit = () => { if (view) view.zoom_level = dialog ? 1 : Math.min(1, Math.max(.4, (spot.get_width() || 680) / DESK)); };
    // Halamannya dilepas supaya tidak memakai memori; kartunya tetap ada.
    const rested = why => {
        const old = view; view = null;
        dialog?.force_close();
        spot.child = rest; note.label = why; again.visible = alive();
        for (const b of [reload, large]) b.sensitive = false;
        if (current === me) current = null;
        old?.terminate_web_process();
    };
    const wake = () => {
        if (!alive()) { rested('Servernya sudah berhenti. Minta Veno menyalakannya lagi.'); return; }
        if (current !== me) current?.rest('Pratinjau lain sedang tampil.');
        current = me;
        const mine = view = browser(WebKit, url, why => { if (view === mine) rested(why); }); // yang dilepas sendiri bukan masalah
        spot.child = mine; fit();
        for (const b of [reload, large]) b.sensitive = true;
    };
    const reload = button('view-refresh-symbolic', 'Muat ulang', () => view?.reload());
    const large = button('view-fullscreen-symbolic', 'Perbesar', () => {
        if (!view || dialog) return;
        const bar = new Adw.ToolbarView(), d = dialog = new Adw.Dialog({title, content_width: 1180, content_height: 800, child: bar});
        bar.add_top_bar(new Adw.HeaderBar()); spot.child = null; bar.content = view; fit();
        d.connect('closed', () => { bar.content = null; dialog = null; if (view) { spot.child = view; fit(); } });
        d.present(app.win);
    });
    const me = {rest: rested, get view() { return view; }, get dialog() { return dialog; }};
    head.append(new Gtk.Label({label: `Pratinjau ${title}`, tooltip_text: url, xalign: 0, hexpand: true, ellipsize: 3, css_classes: ['caption-heading']}));
    for (const b of [reload, large, button('web-browser-symbolic', 'Buka di peramban', () => outside(url))]) head.append(b);
    box.append(head); box.append(spot);
    again.connect('clicked', wake);
    // Servernya berhenti: jangan meninggalkan halaman yang tampak hidup padahal mati.
    const watch = () => { if (!alive()) { hear.delete(watch); rested('Servernya sudah berhenti. Minta Veno menyalakannya lagi.'); } };
    hear.add(watch);
    spot.connect('map', () => GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { fit(); return GLib.SOURCE_REMOVE; }));
    wake();
    return Object.assign(box, {page: me});
}
