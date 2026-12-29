// Skill dan plugin yang sudah ada di komputer ini: berkas SKILL.md milik Claude Code, Codex, Gemini, dan sejenisnya.
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

const FOLDERS = ['.claude/skills', '.agents/skills', '.codex/skills', '.gemini/skills', '.config/opencode/skills', '.cursor/skills'];
const read = p => { try { return new TextDecoder().decode(GLib.file_get_contents(p)[1]); } catch { return null; } };
function dirs(path) {
    const out = [];
    try {
        const e = Gio.File.new_for_path(path).enumerate_children('standard::name,standard::type', Gio.FileQueryInfoFlags.NONE, null);
        for (let i; (i = e.next_file(null));) if (i.get_file_type() === Gio.FileType.DIRECTORY) out.push(i.get_name());
    } catch { /* foldernya tidak ada */ }
    return out.sort();
}

// Kepala YAML yang sederhana: name dan description, satu baris atau dilipat.
export function front(text) {
    const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/), out = {};
    let key = null;
    for (const l of m?.[1].split(/\r?\n/) ?? []) {
        const k = l.match(/^([\w-]+):\s*(.*)$/);
        if (k) { key = k[1]; out[key] = /^[>|][+-]?$/.test(k[2]) ? '' : k[2]; } else if (key && /^\s+\S/.test(l)) out[key] = `${out[key]} ${l.trim()}`.trim();
    }
    for (const k in out) out[k] = out[k].replace(/^(["'])([\s\S]*)\1$/, '$2').trim();
    return out;
}

function skillsIn(folder, plugin = null) {
    const out = [];
    for (const d of dirs(folder)) {
        const path = `${folder}/${d}`, text = read(`${path}/SKILL.md`);
        if (!text) continue;
        const f = front(text), name = f.name || d;
        out.push({id: plugin ? `${plugin}:${name}` : name, name, about: f.description ?? '', path, plugin});
    }
    return out;
}

// own: folder skill yang disimpan Veno sendiri; didahulukan bila namanya sama.
export function scan(home = GLib.get_home_dir(), own = null) {
    const skills = new Map(), plugins = [];
    if (own) for (const s of skillsIn(own)) skills.set(s.id, {...s, mine: true});
    for (const f of FOLDERS) for (const s of skillsIn(`${home}/${f}`)) if (!skills.has(s.id)) skills.set(s.id, s);
    let installed = {};
    try { installed = JSON.parse(read(`${home}/.claude/plugins/installed_plugins.json`) ?? '{}').plugins ?? {}; } catch { /* rusak: anggap tidak ada */ }
    for (const [id, [at]] of Object.entries(installed)) {
        if (!at?.installPath) continue;
        const name = id.split('@')[0], list = skillsIn(`${at.installPath}/skills`, name);
        let about = '';
        try { about = JSON.parse(read(`${at.installPath}/.claude-plugin/plugin.json`) ?? '{}').description ?? ''; } catch { /* tanpa keterangan */ }
        plugins.push({id, name, about, count: list.length});
        for (const s of list) skills.set(s.id, {...s, from: id});
    }
    return {skills: [...skills.values()], plugins};
}

export class Skills {
    constructor(settings, home, own = null) { Object.assign(this, {settings, home, own, data: null}); }
    get all() { return (this.data ??= scan(this.home, this.own)); }
    rescan() { this.data = null; return this.all; }
    get active() {
        const on = new Set(this.settings.get_strv('skills')), plug = new Set(this.settings.get_strv('plugins'));
        if (!on.size && !plug.size) return [];
        return this.all.skills.filter(s => on.has(s.id) || plug.has(s.from));
    }
    search(q) {
        const words = q.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1);
        return this.active.map(s => { const n = s.name.toLowerCase(), a = s.about.toLowerCase(); return [words.reduce((t, w) => t + (n.includes(w) ? 3 : 0) + (a.includes(w) ? 1 : 0), 0), s]; })
            .filter(([v]) => v).sort((a, b) => b[0] - a[0]).slice(0, 15).map(([, s]) => s);
    }
    open(id) {
        const s = this.active.find(q => q.id === id) ?? this.active.find(q => q.name === id), text = s && read(`${s.path}/SKILL.md`);
        return text ? {...s, text: text.slice(0, 60000)} : null;
    }
}
