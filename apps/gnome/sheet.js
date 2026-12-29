// Dialog dengan tombol Batal dan satu tombol utama.
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';

export function sheet(title, child, action, run) {
    const d = new Adw.Dialog({title, content_width: 460}), bar = new Adw.HeaderBar({show_start_title_buttons: false, show_end_title_buttons: false}), view = new Adw.ToolbarView({content: child});
    const cancel = new Gtk.Button({label: action ? 'Batal' : 'Tutup'}), ok = action ? new Gtk.Button({label: action, css_classes: ['suggested-action']}) : null;
    cancel.connect('clicked', () => d.close());
    bar.pack_start(cancel);
    if (ok) { ok.connect('clicked', run); bar.pack_end(ok); d.default_widget = ok; }
    view.add_top_bar(bar);
    d.child = view;
    return {dialog: d, ok, close: () => d.close()};
}
export const padded = (...w) => { const b = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 10, margin_top: 12, margin_bottom: 18, margin_start: 18, margin_end: 18}); for (const x of w) b.append(x); return b; };
export const boxed = (...rows) => { const l = new Gtk.ListBox({css_classes: ['boxed-list'], selection_mode: Gtk.SelectionMode.NONE}); for (const r of rows) l.append(r); return l; };
export const small = (label, css = ['caption', 'dimmed']) => new Gtk.Label({label, wrap: true, xalign: 0, css_classes: css});
export function bin(tooltip_text, run) { const b = new Gtk.Button({icon_name: 'user-trash-symbolic', tooltip_text, valign: Gtk.Align.CENTER, css_classes: ['flat']}); b.connect('clicked', run); return b; }
export function pressed(title, run, more = {}) { const b = new Adw.ButtonRow({title, ...more}); b.connect('activated', run); return b; }
