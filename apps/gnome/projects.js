// Proyek dan sesinya. Tiap percakapan milik satu folder proyek, atau tidak punya proyek sama sekali.
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';

const FEW = 5; // sesi yang langsung terlihat di tiap proyek
const V = Gtk.Orientation.VERTICAL;
const HOME = GLib.get_home_dir();
const LIVE = {jalan: 'Berjalan', izin: 'Menunggu izin', layar: 'Menunggu layar', memakai: 'Memakai layar'};
const ENDED = {berjalan: 'Terputus', terputus: 'Terputus', terhenti: 'Berhenti', sebagian: 'Belum tuntas', bertanya: 'Bertanya'};

export const NONE = 'Tanpa proyek';
export const tilde = path => path === HOME ? '~' : path.startsWith(`${HOME}/`) ? `~${path.slice(HOME.length)}` : path;
export const exists = path => !!path && GLib.file_test(path, GLib.FileTest.IS_DIR);
// Folder tempat sebuah percakapan bekerja. Salinan dan bengkel dihitung sebagai folder aslinya.
export const homeOf = c => { const f = c.proyek || c.salinan?.asal || c.folder || c.asal?.folder || ''; return f === HOME ? '' : f; };
// Subfolder dari sebuah repo git termasuk proyek repo itu.
export function rootOf(folder) {
    for (let p = folder; p && p !== HOME && p !== '/' && p !== '.'; p = GLib.path_get_dirname(p)) if (GLib.file_test(`${p}/.git`, GLib.FileTest.EXISTS)) return p;
    return folder;
}
// Nama yang dibaca pengguna, misalnya "veno" atau "what-if/out".
export function nameOf(folder) {
    if (!folder) return NONE;
    const root = rootOf(folder);
    return `${GLib.path_get_basename(root)}${folder.slice(root.length)}`;
}
// Catatan otomatis dari pengaya Claude Code yang ikut terimpor; bukan percakapan pengguna.
export const robot = c => c.asal?.dari === 'claude-code' && /^Below is a conversation log from a Claude Code/.test(c.title);

// Hasil: [{root, name, gone, at, chats}], yang terakhir dipakai lebih dulu. extra: folder yang tetap tampil walau belum ada sesinya.
export function group(chats, extra = []) {
    const all = new Map(), roots = new Map(), root = f => { if (!roots.has(f)) roots.set(f, rootOf(f)); return roots.get(f); };
    const at = r => { if (!all.has(r)) all.set(r, {root: r, name: r ? GLib.path_get_basename(r) : NONE, gone: !!r && !exists(r), at: 0, chats: []}); return all.get(r); };
    for (const c of chats) if (!robot(c)) { const p = at(root(homeOf(c))); p.chats.push(c); p.at = Math.max(p.at, c.at); }
    for (const f of extra) if (f) at(root(f));
    const out = [...all.values()].sort((a, b) => b.at - a.at);
    for (const p of out) p.chats.sort((a, b) => b.at - a.at);
    // Dua proyek bernama sama dibedakan dengan nama folder di atasnya.
    for (const p of out) if (p.root && out.some(q => q !== p && GLib.path_get_basename(q.root) === GLib.path_get_basename(p.root))) p.name = p.root.split('/').slice(-2).join('/');
    return out;
}

const when = ms => {
    const d = GLib.DateTime.new_from_unix_local(Math.floor(ms / 1000)), day = GLib.DateTime.new_now_local().format('%F');
    return d.format(d.format('%F') === day ? '%H:%M' : '%d/%m/%Y');
};

// Daftar proyek di bilah kiri; sesinya terlipat di bawah tiap proyek.
export class ProjectList {
    // app: VenoWindow
    constructor(app) {
        Object.assign(this, {app, open: new Set(), full: new Set(), drawn: '', due: 0, last: null, rows: []});
        this.list = new Gtk.ListBox({css_classes: ['navigation-sidebar', 'proyek'], selection_mode: Gtk.SelectionMode.NONE});
        this.list.connect('row-activated', (_l, r) => this.rows[r.get_index()]?.());
        const add = new Gtk.Button({css_classes: ['flat'], margin_start: 6, margin_end: 6, margin_bottom: 6, child: new Adw.ButtonContent({icon_name: 'folder-new-symbolic', label: 'Buka folder proyek…', halign: Gtk.Align.START})});
        add.connect('clicked', () => app.work.pickFolder());
        this.widget = new Gtk.Box({orientation: V}); this.widget.append(this.list); this.widget.append(add);
    }

    // Banyak kabar bisa datang bersamaan; digambar sekali saja sesudahnya.
    refresh() { this.due ||= GLib.idle_add(GLib.PRIORITY_HIGH_IDLE, () => { this.due = 0; this.draw(); return GLib.SOURCE_REMOVE; }); }

    draw() {
        const {app} = this, here = app.talk.shown.chat, mine = rootOf(homeOf(here)), all = group(app.chats.heads(), [homeOf(here)]);
        const threads = new Map([...app.chat.threads.all, ...app.work.threads.all].map(t => [t.chat.id, t]));
        if (!all.some(p => !p.root)) all.push({root: '', name: NONE, gone: false, at: 0, chats: []});
        if (this.last !== here.id) { this.last = here.id; this.open.add(mine); } // yang dibuka selalu terlihat
        const rows = [], seen = app.stack.visible_child_name === 'detail' ? app.detail.root : null; // halaman proyek yang sedang dibuka
        for (const p of all) {
            const open = this.open.has(p.root), live = p.chats.filter(c => threads.get(c.id)?.cancel).length;
            rows.push({kind: 'proyek', p, open, live, on: p.root === (seen ?? mine), seen: !!seen && p.root === seen});
            if (!open) continue;
            const at = p.chats.findIndex(c => c.id === here.id), n = this.full.has(p.root) ? p.chats.length : Math.max(FEW, at + 1);
            if (p.root === mine && at < 0) rows.push({kind: 'sesi', c: {id: here.id, title: here.title || 'Sesi baru'}, on: !seen, sub: LIVE[threads.get(here.id)?.state] ?? 'Belum ada pesan'});
            for (const c of p.chats.slice(0, n)) {
                const t = threads.get(c.id), state = t?.cancel ? LIVE[t.state] ?? LIVE.jalan : ENDED[t?.state || c.state], home = homeOf(c), deep = p.root && home !== p.root ? home.slice(p.root.length + 1) : '';
                rows.push({kind: 'sesi', c, on: !seen && c.id === here.id, live: !!t?.cancel, isi: p.root ? c.isi : 0, ask: t?.state === 'izin', sub: [state, deep, when(c.at)].filter(Boolean).join(' · ')});
            }
            if (p.chats.length > n) rows.push({kind: 'lagi', p, n: p.chats.length - n});
        }
        const sign = JSON.stringify(rows.map(r => [r.kind, r.p?.root, r.p?.name, r.p?.gone, r.open, r.live, r.on, r.seen, r.ask, r.sub, r.isi, r.n, r.c?.id, r.c?.title]));
        if (sign === this.drawn) return;
        this.drawn = sign; this.rows = [];
        for (let c; (c = this.list.get_first_child());) this.list.remove(c);
        for (const r of rows) {
            const [child, run, css, label] = this[`_${r.kind}`](r), row = new Gtk.ListBoxRow({child, css_classes: css});
            row.update_property([Gtk.AccessibleProperty.LABEL], [label]); this.list.append(row); this.rows.push(run);
        }
    }

    _proyek({p, open, live, on, seen}) {
        const box = new Gtk.Box({spacing: 8, tooltip_text: p.gone ? `${tilde(p.root)} sudah tidak ada` : p.root ? tilde(p.root) : 'Obrolan umum, tanpa akses ke berkas'});
        box.append(new Gtk.Image({icon_name: open ? 'pan-down-symbolic' : 'pan-end-symbolic', css_classes: ['dimmed']}));
        box.append(new Gtk.Label({label: p.name, xalign: 0, hexpand: true, ellipsize: 2, css_classes: p.gone ? ['dimmed'] : []}));
        if (live) box.append(new Adw.Spinner());
        if (!p.gone) {
            const add = new Gtk.Button({icon_name: 'list-add-symbolic', tooltip_text: p.root ? `Sesi baru di ${p.name}` : 'Obrolan baru tanpa proyek', css_classes: ['flat', 'circular'], valign: Gtk.Align.CENTER});
            add.connect('clicked', () => this.app.toProject(p.root, true));
            box.append(add);
        }
        // Klik pertama membuka sesinya dan halaman proyeknya; klik lagi di halaman itu melipatnya.
        const press = () => {
            if (p.root && !p.gone && !seen) { this.app.showProject(p.root); return; }
            if (!this.open.delete(p.root)) this.open.add(p.root);
            this.draw();
        };
        return [box, press, ['induk', ...on ? ['aktif'] : [], ...seen ? ['dibuka'] : []], `Proyek ${p.name}, ${p.chats.length} sesi${open ? ', terbuka' : ''}`];
    }

    _sesi({c, on, live, ask, sub, isi}) {
        const name = (c.title || 'Tanpa judul').replace(/\s+/g, ' '), box = new Gtk.Box({spacing: 8, tooltip_text: name}), text = new Gtk.Box({orientation: V, hexpand: true});
        text.append(new Gtk.Label({label: name, xalign: 0, ellipsize: 3}));
        text.append(new Gtk.Label({label: sub, xalign: 0, ellipsize: 3, css_classes: ['caption', 'dimmed']}));
        box.append(text);
        if (isi) {
            const b = new Gtk.Button({label: `${isi}%`, tooltip_text: 'Lihat konteks sesi ini', css_classes: ['flat', 'caption', 'konteks'], valign: Gtk.Align.CENTER});
            b.update_property([Gtk.AccessibleProperty.LABEL], [`Konteks ${name}, ${isi} persen penuh`]);
            b.connect('clicked', () => { this.app.openChat(c.id); if (this.app.talk.shown.chat.id === c.id) this.app.talk.showContext(); });
            box.append(b);
        }
        if (ask) box.append(new Gtk.Image({icon_name: 'dialog-question-symbolic'})); else if (live) box.append(new Adw.Spinner());
        return [box, () => this.app.openChat(c.id), ['sesi', ...on ? ['aktif'] : [], ...ask ? ['menunggu'] : []], `Sesi ${name}, ${sub}${on ? ', sedang dibuka' : ''}`];
    }

    _lagi({p, n}) { return [new Gtk.Label({label: `${n} sesi lainnya`, xalign: 0, css_classes: ['caption', 'dimmed']}), () => { this.full.add(p.root); this.draw(); }, ['sesi'], `Tampilkan ${n} sesi lainnya`]; }
}

// Pemilih proyek di kotak tulis.
export function chooser(app) {
    const pop = new Gtk.Popover();
    pop.connect('show', () => {
        const box = new Gtk.Box({orientation: V, spacing: 6}), list = new Gtk.ListBox({css_classes: ['navigation-sidebar'], selection_mode: Gtk.SelectionMode.NONE}), all = [...app.projects(), {root: '', name: NONE}], now = rootOf(homeOf(app.talk.shown.chat));
        for (const p of all) {
            const row = new Gtk.Box({spacing: 10}), text = new Gtk.Box({orientation: V, hexpand: true});
            text.append(new Gtk.Label({label: p.name, xalign: 0}));
            text.append(new Gtk.Label({label: p.root ? tilde(p.root) : 'Obrolan umum, tanpa akses ke berkas', xalign: 0, ellipsize: 1, max_width_chars: 36, css_classes: ['caption', 'dimmed']}));
            row.append(text);
            if (p.root === now) row.append(new Gtk.Image({icon_name: 'object-select-symbolic'}));
            list.append(row);
        }
        list.connect('row-activated', (_l, r) => { pop.popdown(); app.toProject(all[r.get_index()].root); });
        const more = new Gtk.Button({label: 'Folder lain…', css_classes: ['flat']});
        more.connect('clicked', () => { pop.popdown(); app.work.pickFolder(); });
        box.append(new Gtk.ScrolledWindow({child: list, propagate_natural_height: true, max_content_height: 360, min_content_width: 300, hscrollbar_policy: Gtk.PolicyType.NEVER})); box.append(more);
        pop.child = box;
    });
    return pop;
}
