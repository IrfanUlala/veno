// Halaman kebutuhan: apakah komputer ini punya semua yang diperlukan Veno.
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import {assess, gather, verdict} from './agent/needs.js';
import {textRow} from './row.js';
import {pressed} from './sheet.js';

const ICON = {baik: ['object-select-symbolic', 'success', 'Terpenuhi'], kurang: ['dialog-warning-symbolic', 'warning', 'Belum terpenuhi'], saran: ['dialog-information-symbolic', 'dimmed', 'Boleh dilengkapi']};

export class NeedsPage {
    // app: VenoWindow
    constructor(app) {
        Object.assign(this, {app, groups: [], widget: new Adw.PreferencesPage()});
        const top = new Adw.PreferencesGroup();
        this.sum = textRow(Adw.ActionRow, {title: 'Memeriksa komputer ini…'});
        this.mark = new Gtk.Image({icon_name: 'content-loading-symbolic'}); this.sum.add_prefix(this.mark);
        top.add(this.sum);
        top.add(pressed('Periksa lagi', () => this.refresh(), {start_icon_name: 'view-refresh-symbolic'}));
        top.add(pressed('Bantuan', () => app.help(), {start_icon_name: 'help-browser-symbolic'}));
        this.widget.add(top);
        this.widget.connect('map', () => this.refresh());
    }

    refresh() {
        return (this.ready = gather(this.app).then(f => this.show(assess(f))).catch(e => { logError(e, 'Veno'); this.sum.title = 'Pemeriksaannya gagal'; this.sum.subtitle = e.message; }));
    }

    show(list) {
        const v = verdict(list);
        this.sum.title = v.title; this.sum.subtitle = v.text;
        this.mark.icon_name = ICON[v.ok ? 'baik' : 'kurang'][0]; this.mark.css_classes = [ICON[v.ok ? 'baik' : 'kurang'][1]];
        const open = new Set(this.rows?.filter(r => r.expanded).map(r => r.title));
        for (const g of this.groups) this.widget.remove(g);
        this.rows = [];
        this.groups = list.map(({title, items}) => {
            const g = new Adw.PreferencesGroup({title});
            for (const i of items) { const r = this._row(i); r.expanded = open.has(i.name); this.rows.push(r); g.add(r); }
            this.widget.add(g);
            return g;
        });
    }

    _row(i) {
        const {app} = this, [icon, css, label] = ICON[i.state], row = textRow(Adw.ExpanderRow, {title: i.name, subtitle: i.now}), img = new Gtk.Image({icon_name: icon, css_classes: [css], tooltip_text: label});
        img.update_property([Gtk.AccessibleProperty.LABEL], [label]);
        row.add_prefix(img);
        const text = (title, subtitle) => { const r = textRow(Adw.ActionRow, {title, subtitle, subtitle_selectable: true}); row.add_row(r); return r; };
        text('Gunanya', i.why);
        if (i.fix) {
            const r = text('Cara melengkapi', `${i.fix}${i.command ? `\n${i.command}` : ''}`), b = i.command ? new Gtk.Button({label: 'Salin perintah', valign: Gtk.Align.CENTER}) : i.page ? new Gtk.Button({label: 'Buka', valign: Gtk.Align.CENTER}) : null;
            if (b) { b.connect('clicked', () => { if (i.command) { app.win.get_clipboard().set(i.command); app.toast('Perintahnya disalin. Tempel di terminal.'); } else app.go(i.page); }); r.add_suffix(b); }
        }
        return row;
    }
}
