// Markdown sederhana menjadi markup Pango. Teks apa pun dari model selalu di-escape lebih dulu.
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function inline(s) {
    // Kode dipisahkan lebih dulu supaya isinya tidak ikut diformat.
    return s.split(/(`[^`\n]+`)/).map((part, i) => i % 2 ? `<tt>${esc(part.slice(1, -1))}</tt>`
        : esc(part).replace(/\*\*(?=\S)([^*]+?)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])\*(?=\S)([^*\n]+?)\*(?=[\s).,!?:;]|$)/g, '$1<i>$2</i>')
            .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_m, t, u) => t === u ? u : `${t} (${u})`)).join('');
}

export function toMarkup(text) {
    const out = [];
    let code = null;
    for (const l of text.replace(/\r/g, '').split('\n')) {
        if (/^\s*```/.test(l)) { if (code) { out.push(`<tt>${esc(code.join('\n'))}</tt>`); code = null; } else code = []; continue; }
        if (code) { code.push(l); continue; }
        const h = l.match(/^#{1,6}\s+(.*)$/), b = l.match(/^(\s*)[-*+]\s+(.*)$/);
        out.push(h ? `<b>${inline(h[1].replace(/\*\*/g, ''))}</b>` : b ? `${b[1]}• ${inline(b[2])}` : inline(l));
    }
    if (code) out.push(`<tt>${esc(code.join('\n'))}</tt>`); // masih ditulis
    return out.join('\n');
}
export const plain = text => text.replace(/```[\s\S]*?(```|$)/g, ' ').replace(/[*`#]/g, '').replace(/\s+/g, ' ').trim();
