// Halaman kemampuan: skill dan plugin mana yang boleh dipakai otaknya.
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import {textRow} from './row.js';

const MAX = 60;
export class AbilityPage {
    // app: {settings, skills}
    constructor(app) {
        Object.assign(this, {app, groups: [], widget: new Adw.PreferencesPage()});
        this.search = new Gtk.SearchEntry({placeholder_text: 'Cari skill, termasuk yang ada di dalam plugin', hexpand: true});
        this.search.connect('search-changed', () => this.refresh());
        const again = new Gtk.Button({label: 'Pindai ulang'}), bar = new Gtk.Box({spacing: 8}), g = new Adw.PreferencesGroup({description: 'Skill adalah petunjuk kerja yang dibaca otak sebelum mengerjakan sesuatu. Daftar ini diambil dari Claude Code, Codex, Gemini, OpenCode, dan Cursor di komputer ini.'});
        again.connect('clicked', () => { app.skills.rescan(); this.refresh(); });
        bar.append(this.search); bar.append(again); g.add(bar);
        this.widget.add(g);
        this.widget.connect('map', () => { if (!this.groups.length) this.refresh(); });
    }

    _switch(key, id, title, about) {
        const {settings} = this.app, row = textRow(Adw.SwitchRow, {title, subtitle: about, subtitle_lines: 2, active: settings.get_strv(key).includes(id)});
        row.connect('notify::active', () => { const rest = settings.get_strv(key).filter(v => v !== id); settings.set_strv(key, row.active ? [...rest, id] : rest); });
        return row;
    }

    refresh() {
        for (const g of this.groups) this.widget.remove(g);
        this.groups = [];
        const put = (title, description, rows) => { const g = new Adw.PreferencesGroup({title, description}); for (const r of rows) g.add(r); this.groups.push(g); this.widget.add(g); };
        const {skills, plugins} = this.app.skills.all, q = this.search.text.trim().toLowerCase(), hit = s => !q || `${s.id} ${s.about}`.toLowerCase().includes(q);
        const plug = plugins.filter(hit), own = skills.filter(s => hit(s) && (!s.plugin || q)), shown = own.slice(0, MAX);
        if (plug.length) put('Plugin', 'Menyalakan plugin berarti semua skill di dalamnya boleh dipakai. Server MCP, hook, dan perintah milik plugin belum didukung.', plug.map(p => this._switch('plugins', p.id, p.name, `${p.count} skill. ${p.about}`)));
        if (shown.length) put('Skill', own.length > MAX ? `Menampilkan ${MAX} dari ${own.length}. Persempit pencariannya.` : '', shown.map(s => this._switch('skills', s.id, s.id, s.about)));
        if (!plug.length && !shown.length) put(q ? 'Tidak ada yang cocok' : 'Belum ada skill di komputer ini', q ? 'Coba kata lain.' : 'Skill yang dipasang untuk Claude Code atau Codex akan muncul di sini.', []);
    }
}
