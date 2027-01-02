// Membetulkan kekeliruan bentuk yang sering dibuat model kecil: JSON yang nyaris benar, nama isian yang keliru, dan potongan teks yang spasinya bergeser.
// Yang dibetulkan hanya bentuknya. Izin tetap diperiksa di tools.js, atas isi yang sudah dibetulkan.

const parse = s => { try { return JSON.parse(s); } catch { return undefined; } };
// Baris baru dan tab mentah di dalam teks JSON, dan koma di ujung daftar.
function tidy(s) {
    let out = '', quoted = false;
    for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (quoted && c === '\\') { out += c + (s[++i] ?? ''); continue; }
        if (c === '"') quoted = !quoted;
        if (!quoted && c === ',' && /^\s*[}\]]/.test(s.slice(i + 1))) continue;
        out += quoted && c < ' ' ? {'\n': '\\n', '\r': '\\r', '\t': '\\t'}[c] ?? '' : c;
    }
    return out;
}
// Hasil: objek, atau null. JSON yang terpotong tidak pernah dilengkapi: isinya bisa berkas yang baru setengah.
export function loose(raw) {
    const s = String(raw ?? '').trim() || '{}', bare = s.replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '');
    let o = parse(s) ?? parse(bare) ?? parse(tidy(bare));
    if (typeof o === 'string') o = parse(o) ?? parse(tidy(o));
    return o && typeof o === 'object' && !Array.isArray(o) ? o : null;
}

// Panggilan alat yang ditulis model sebagai teks biasa. Hanya nama alat yang memang ditawarkan, dan tidak di dalam blok kode.
export function spoken(text, names) {
    const calls = [], take = (name, args) => { const a = typeof args === 'string' ? loose(args) : args; if (!names.has(name) || !a || typeof a !== 'object') return false; calls.push({name, args: a}); return true; };
    const parts = text.split(/(```[\s\S]*?(?:```|$))/), rest = parts.map(p => p.startsWith('```') ? p
        : p.replace(/<tool_call>\s*([\s\S]*?)\s*<\/tool_call>/g, (all, body) => { const o = loose(body); return o && take(o.name, o.arguments ?? o.parameters ?? {}) ? '' : all; })
            .replace(/<function=([\w.-]+)>\s*(\{[\s\S]*?\})\s*<\/function>/g, (all, name, body) => take(name, body) ? '' : all)).join('');
    return {calls, text: rest.trim()};
}

const ALIAS = {
    letak: ['path', 'file', 'file_path', 'filepath', 'filename', 'berkas', 'nama_berkas'], folder: ['path', 'dir', 'directory', 'letak'], isi: ['content', 'contents', 'text', 'teks'],
    lama: ['old', 'old_string', 'old_text', 'old_str', 'dari'], baru: ['new', 'new_string', 'new_text', 'new_str', 'ke'], potongan: ['edits', 'changes', 'replacements'], perintah: ['command', 'cmd', 'script'], pola: ['pattern', 'query', 'regex', 'kata'], kata: ['query', 'q', 'pola'], alamat: ['url', 'link'],
};
function distance(a, b) {
    let row = Array.from({length: b.length + 1}, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
    return row[b.length];
}
const plain = s => String(s).toLowerCase().replace(/^.*(functions|veno)[._:]+/, '').replace(/[^a-z0-9]+/g, '_');
const sign = t => `${t.name}(${Object.keys(t.parameters.properties).map(k => t.parameters.required.includes(k) ? k : `${k}?`).join(', ')})`;

// Isian "ubah_berkas" yang boleh salah satu saja, jadi tidak tercatat wajib walau namanya tetap perlu dibetulkan.
const EITHER = ['lama', 'baru', 'potongan'];
function rename(args, keys, props) {
    const out = {...args};
    for (const k of new Set(keys)) {
        if (out[k] !== undefined && out[k] !== null) continue;
        const from = (ALIAS[k] ?? []).filter(a => out[a] !== undefined && !Object.hasOwn(props, a));
        if (from.length === 1) { out[k] = out[from[0]]; delete out[from[0]]; }
    }
    return out;
}

// defs: alat yang boleh dipakai. Hasil: {name, args} yang sudah dibetulkan, atau {name, args, why} bila alatnya tidak dikenal.
export function fix(name, args, defs) {
    let def = defs.find(t => t.name === name);
    if (!def) {
        const want = plain(name), near = defs.map(t => [distance(want, t.name), t]).sort((a, b) => a[0] - b[0]);
        if (near.length && near[0][0] <= (want.length > 8 ? 2 : 0) && near[0][0] < (near[1]?.[0] ?? 99)) def = near[0][1];
        else return {name, args, why: `Alat "${name}" tidak ada atau sedang dimatikan pengguna. Yang mirip: ${near.slice(0, 3).map(n => sign(n[1])).join('; ')}.`};
    }
    if (!args) return {name: def.name, args};
    const props = def.parameters.properties, out = rename(args, [...def.parameters.required, ...EITHER.filter(k => Object.hasOwn(props, k))], props);
    for (const [k, p] of Object.entries(props)) if (['array', 'object'].includes(p.type) && typeof out[k] === 'string') { const v = parse(out[k]) ?? parse(tidy(out[k])); if (v && typeof v === 'object') out[k] = v; }
    if (Array.isArray(out.potongan) && props.potongan) out.potongan = out.potongan.map(p => p && typeof p === 'object' ? rename(p, ['lama', 'baru'], props.potongan.items.properties) : p);
    return {name: def.name, args: out};
}

const lineOf = (text, at) => text.slice(0, at).split('\n').length;
const indent = l => /^[ \t]*/.exec(l)[0];
// Mengganti satu potongan teks. all: semua kemunculannya. Hasil: {body, old, fresh, count, cuts} (potongan yang benar-benar diganti; cuts: [dari, sampai, gantinya] di teks asalnya), atau {why}.
export function splice(text, old, fresh, all = false) {
    if (!old) return {why: 'Isi "lama" dengan teks yang akan diganti.'};
    const spots = s => { const out = []; for (let i = text.indexOf(s); i >= 0; i = text.indexOf(s, i + s.length)) out.push(i); return out; };
    const swap = (a, b) => {
        const at = spots(a);
        if (!at.length) return null;
        if (at.length > 1 && !all) return {why: `Teks lamanya muncul lebih dari sekali, di baris ${at.slice(0, 8).map(i => lineOf(text, i)).join(', ')}. Sertakan lebih banyak konteks, atau isi "semua": true untuk mengganti semuanya.`};
        return {body: text.split(a).join(b), old: a, fresh: b, count: at.length, cuts: at.map(i => [i, i + a.length, b])};
    };
    const crlf = s => text.includes('\r\n') ? s.replace(/\r?\n/g, '\r\n') : s.replace(/\r\n/g, '\n');
    const numbered = s => s.split('\n').every(l => !l || /^\s*\d+\t/.test(l)), bare = s => s.replace(/^\s*\d+\t/gm, ''); // nomor baris dari baca_berkas ikut tersalin
    const tries = [[old, fresh], [crlf(old), crlf(fresh)], ...numbered(old) ? [[crlf(bare(old)), crlf(numbered(fresh) ? bare(fresh) : fresh)]] : []];
    for (const [a, b] of tries) { const r = swap(a, b); if (r) return r; }
    // Baris demi baris: spasi di ujung boleh berbeda, dan seluruh potongannya boleh bergeser menjorok.
    const [a, b] = tries.at(-1).map(s => s.replace(/^(?:[ \t]*\r?\n)+|\r?\n[ \t]*$/g, '').split(/\r?\n/)), lines = text.split(/\r?\n/), first = a.findIndex(l => l.trim()), found = [];
    if (first >= 0) for (let i = 0; i + a.length <= lines.length; i++) {
        const part = lines.slice(i, i + a.length), was = indent(a[first]), now = indent(part[first]);
        if (part.every((l, j) => l.trim() === a[j].trim() && (!l.trim() || indent(l) === now + indent(a[j]).slice(was.length) && indent(a[j]).startsWith(was)))) found.push([i, part, was, now]);
    }
    if (found.length === 1) {
        const [i, part, was, now] = found[0], put = b.map(l => l.trim() && l.startsWith(was) ? now + l.slice(was.length) : l), end = text.includes('\r\n') ? '\r\n' : '\n';
        const starts = [0, ...[...text.matchAll(/\r?\n/g)].map(m => m.index + m[0].length)], last = i + part.length - 1;
        return {body: [...lines.slice(0, i), ...put, ...lines.slice(i + a.length)].join(end), old: part.join('\n'), fresh: put.join('\n'), count: 1, cuts: [[starts[i], starts[last] + lines[last].length, put.join(end)]]};
    }
    if (found.length) return {why: `Teks lamanya muncul lebih dari sekali, di baris ${found.slice(0, 8).map(f => f[0] + 1).join(', ')}. Sertakan lebih banyak konteks.`};
    // Dibandingkan sepotong penuh, bukan baris pertamanya saja, supaya fungsi yang mirip tidak tertukar.
    const bits = l => l.match(/\w+|[^\w\s]/g) ?? [], keys = a.map(l => new Set(bits(l))), like = (l, k) => { const b = bits(l); return b.length && k.size ? 2 * b.filter(w => k.has(w)).length / (b.length + k.size) : 0; };
    const best = lines.map((_, i) => [keys.slice(0, 40).reduce((t, k, n) => t + (i + n < lines.length ? like(lines[i + n], k) : 0) * (n === first ? 1.5 : 1), 0), i]).sort((x, y) => y[0] - x[0] || x[1] - y[1])[0];
    const near = best?.[0] > .5 ? ` Yang paling mirip ada di sekitar baris ${best[1] + 1}; salin persis dari sini tanpa nomor barisnya:\n${lines.slice(Math.max(0, best[1] - 2), best[1] + a.length + 2).slice(0, 40).map((l, i) => `${Math.max(0, best[1] - 2) + i + 1}\t${l}`).join('\n')}` : '';
    return {why: `Teks lamanya tidak ditemukan. Baca dulu berkasnya.${near}`};
}

// Beberapa potongan sekaligus, [{lama, baru, semua}]. Semuanya dicocokkan dengan teks asalnya, jadi urutannya tidak berpengaruh dan hasil satu potongan tidak pernah tertimpa potongan lain.
// Semua atau tidak sama sekali. Hasil: {body, parts: [{old, fresh, count}]}, atau {why}.
export function splices(text, list) {
    const parts = [], cuts = [];
    for (const [n, p] of list.entries()) {
        const r = splice(text, p.lama, p.baru, p.semua);
        if (r.why) return {why: list.length > 1 ? `Potongan ${n + 1} dari ${list.length} gagal, jadi tidak ada yang diubah. ${r.why}` : r.why};
        if (list.length === 1) return {body: r.body, parts: [r]};
        parts.push(r); cuts.push(...r.cuts.map(c => [...c, n + 1]));
    }
    cuts.sort((a, b) => a[0] - b[0]);
    let body = '', at = 0;
    for (const [i, [from, to, fresh, n]] of cuts.entries()) {
        if (from < at) return {why: `Potongan ${cuts[i - 1][3]} dan ${n} menyentuh teks yang sama, jadi tidak ada yang diubah. Gabungkan keduanya menjadi satu potongan.`};
        body += text.slice(at, from) + fresh; at = to;
    }
    return {body: body + text.slice(at), parts};
}

// Perintah untuk memeriksa sintaks sebuah berkas tanpa menjalankannya, atau null.
export function linter(path, quote, has) {
    const q = quote(path);
    if (/\.py$/.test(path) && has('python3')) return `python3 -I -c 'import ast, sys; ast.parse(open(sys.argv[1], "rb").read(), sys.argv[1])' ${q}`;
    if (/\.(mjs|cjs|js)$/.test(path) && has('node')) return `node --check ${q}`;
    if (/\.sh$/.test(path) && has('bash')) return `bash -n ${q}`;
    if (/\.json$/.test(path) && !/(tsconfig|jsconfig)[^/]*$|\/\.vscode\//.test(path) && has('python3')) return `python3 -I -c 'import json, sys; json.load(open(sys.argv[1], encoding="utf-8"))' ${q}`;
    return null;
}
