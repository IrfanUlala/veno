// Mencari dan membaca halaman web tanpa membuka peramban. Tanpa kuki dan tanpa login; halaman yang butuh login dibaca lewat jendelanya.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';
import {cancelled} from './http.js';

Gio._promisify(Soup.Session.prototype, 'send_async', 'send_finish');
Gio._promisify(Gio.InputStream.prototype, 'read_bytes_async', 'read_bytes_finish');
Gio._promisify(Gio.Resolver.prototype, 'lookup_by_name_async', 'lookup_by_name_finish');
const session = new Soup.Session({timeout: 20, idle_timeout: 20, user_agent: 'Mozilla/5.0 (X11; Linux x86_64) Veno/1.0'});
const MOST = 4e6, SEARCH = 'https://search.brave.com';

const NAMED = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', hellip: '…', mdash: '-', ndash: '-', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', bull: '•', middot: '·', laquo: '«', raquo: '»', euro: '€', times: '×', rarr: '→'};
const code = n => n > 0 && n < 0x110000 && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : '';
export const decode = s => s.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, d, h, name) => d ? code(Number(d)) : h ? code(parseInt(h, 16)) : NAMED[name] ?? all);
const flat = html => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

// Alamat lengkap yang boleh dibuka, atau null. Tanpa skema dianggap https.
export function address(text, base = null) {
    try {
        const s = base ? GLib.Uri.resolve_relative(base, text.trim(), GLib.UriFlags.ENCODED) : /^[a-z][\w+.-]*:/i.test(text.trim()) && !/^[^/]+:\d/.test(text.trim()) ? text.trim() : `https://${text.trim()}`;
        const u = GLib.Uri.parse(s, GLib.UriFlags.ENCODED);
        return ['http', 'https'].includes(u.get_scheme()) && u.get_host() && !u.get_userinfo() && !/\s/.test(s) ? s : null;
    } catch { return null; }
}
// Situs yang disebut pengguna dengan namanya saja. Daftarnya tetap, supaya situs tiruan dengan nama mirip tidak ikut dipercaya.
const SITES = {youtube: 'youtube.com', whatsapp: 'whatsapp.com', gmail: 'mail.google.com', instagram: 'instagram.com', facebook: 'facebook.com', tiktok: 'tiktok.com', github: 'github.com', tokopedia: 'tokopedia.com', shopee: 'shopee.co.id'};
export const named = (host, said) => Object.entries(SITES).some(([name, at]) => (host === at || host.endsWith(`.${at}`)) && new RegExp(`\\b${name}\\b`, 'i').test(said));
// Situs yang alamatnya ditulis pengguna, utuh: "media.co" tidak ikut dipercaya karena pengguna menulis "multimedia.co" atau "nama@media.co".
export const mentioned = (host, said) => !!host && new RegExp(`(?<![\\w.@-])(?:www\\.)?${host.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-]|\\.\\w)`, 'i').test(said);
// Alamat yang sama walau skema, "www.", atau garis miring penutupnya berbeda.
export const bare = url => url.trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
// Yang akan dibuka peramban bila teks ini diketik di kolom alamatnya lalu Enter. Hasil: {url, host}, atau null bila itu kata pencarian.
export function typed(line) {
    const host = /^(?:view-source:)?(?:[a-z][a-z\d+-]*:\/*)?(?:[^\s\/?#]*@)?([^\s\/?#:@]+)/i.exec(line.trim())?.[1].toLowerCase();
    return host && /^([a-z\d-]+\.)+([a-z]{2,}|xn--[a-z\d-]+)\.?$|^\d+(\.\d+){3}$/.test(host) ? {url: line.trim(), host: host.replace(/^www\.|\.$/g, '')} : null;
}
// Alamat umum yang pendek dan polos boleh dibuka tanpa bertanya, selama Veno belum membaca isi dari luar. Sesudah itu jalurnya pun bisa dipakai menitipkan data.
// Alamat berisi kueri, kode panjang, atau nomor IP tetap ditanyakan. Situs berbahaya yang dikenal ditahan perambannya sendiri.
export const simple = url => { const m = /^https:\/\/([a-z\d-]+(?:\.[a-z\d-]+)*\.[a-z]{2,})((?:\/[\w.~-]*)*)$/i.exec(url); return !!m && m[1].length <= 40 && m[1].split('.').length <= 4 && !m[1].includes('xn--') && m[2].length <= 48 && !/\d{6}|[^/]{33}/.test(m[2]); };
export const hostOf = url => { try { return GLib.Uri.parse(url, GLib.UriFlags.ENCODED).get_host().toLowerCase(); } catch { return ''; } };

// Alamat di komputer ini dan di jaringan rumah tidak dibaca: isinya bukan halaman umum.
const inner = a => a.is_loopback || a.is_site_local || a.is_link_local || a.is_any || a.is_multicast || a.is_mc_link_local || /^(f[cd]|::ffff:)/i.test(a.to_string()) || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(a.to_string());
async function outside(url, cancel) {
    const host = hostOf(url), direct = Gio.InetAddress.new_from_string(host.replace(/^\[|\]$/g, ''));
    const all = direct ? [direct] : await Gio.Resolver.get_default().lookup_by_name_async(host, cancel);
    if (!all.length || all.some(inner)) throw new Error('Alamat di komputer ini atau jaringan lokal tidak bisa dibaca dengan alat ini. Untuk server dari "jalankan_latar" pakai "lihat_halaman" (tampilannya) atau "lihat_latar" (jawabannya).');
}

// Hasil pencarian lewat halaman perantara yang menuliskan situs tujuannya; langsung diteruskan ke sana.
const MIDDLE = /^https:\/\/search\.brave\.com\/go\//;
const through = (url, html) => MIDDLE.test(url) ? readable(html, url).links.find(([, to]) => !hostOf(to).endsWith('brave.com'))?.[1] ?? null : null;
export const target = async (url, cancel = null) => MIDDLE.test(url) ? (await get(url, cancel)).url : url;

// Hasil: {url, type, text}. Tiap pengalihan diperiksa lagi alamatnya.
export async function get(url, cancel = null, check = outside) {
    for (let hop = 0; hop < 8; hop++) {
        try { await check(url, cancel); } catch (e) { if (cancelled(e) || !(e instanceof GLib.Error)) throw e; throw new Error(`Alamat ${hostOf(url)} tidak ditemukan.`); }
        const m = Soup.Message.new('GET', url);
        if (!m) throw new Error('Alamatnya tidak valid.');
        m.add_flags(Soup.MessageFlags.NO_REDIRECT);
        m.request_headers.append('Accept', 'text/html,application/xhtml+xml,text/plain,application/json;q=.8'); m.request_headers.append('Accept-Language', 'id,en;q=.7');
        let s;
        try { s = await session.send_async(m, GLib.PRIORITY_DEFAULT, cancel); } catch (e) { if (cancelled(e)) throw e; throw new Error(`Tidak bisa menghubungi ${hostOf(url)}: ${e.message}`); }
        try {
            const to = m.status_code >= 300 && m.status_code < 400 && m.response_headers.get_one('Location');
            if (to) { url = address(to, url); if (!url) throw new Error('Halamannya mengalihkan ke alamat yang tidak bisa dibuka.'); continue; }
            if (m.status_code !== 200) throw new Error(`${hostOf(url)} menjawab dengan kode ${m.status_code}.`);
            const [type, params] = m.response_headers.get_content_type();
            if (type && !/^text\/|json|xml/.test(type)) throw new Error(`Isinya ${type}, bukan halaman teks. Buka dengan "buka_web".`);
            const parts = [];
            let size = 0;
            for (;;) {
                const b = (await s.read_bytes_async(65536, GLib.PRIORITY_DEFAULT, cancel)).toArray();
                if (!b.length || size > MOST) break;
                parts.push(b); size += b.length;
            }
            const all = new Uint8Array(size);
            let at = 0;
            for (const p of parts) { all.set(p, at); at += p.length; }
            let decoder;
            try { decoder = new TextDecoder(params?.charset ?? 'utf-8'); } catch { decoder = new TextDecoder(); }
            const text = decoder.decode(all), next = through(url, text);
            if (next) { url = next; continue; }
            return {url, type: type ?? 'text/html', text};
        } finally { try { s.close(null); } catch { /* sudah putus */ } } // bukan close_async, lihat http.js
    }
    throw new Error('Halamannya terus mengalihkan.');
}

// Deretan panjang tautan pendek adalah menu, bukan isi.
function dropMenus(text, links) {
    const names = new Set(links.map(l => l[0].toLowerCase())), out = [];
    let run = [];
    const flush = () => { if (run.filter(l => l.trim()).length < 4) out.push(...run); run = []; };
    for (const line of text.split('\n')) {
        const bare = line.replace(/^[-#| ]+/, '').trim();
        if (!bare || bare.length < 40 && names.has(bare.toLowerCase())) run.push(line); else { flush(); out.push(line); }
    }
    flush();
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// Isi halaman sebagai teks biasa. Hasil: {title, text, links: [[teks, alamat]]}
export function readable(html, url) {
    const title = flat(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '');
    let body = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|noscript|svg|template|iframe|head)\b[\s\S]*?<\/\1\s*>/gi, ' ');
    const main = /<(main|article)\b[\s\S]*<\/\1\s*>/i.exec(body)?.[0];
    if (main && flat(main).length > 500) body = main;
    body = body.replace(/<(nav|footer|aside|form|button|select)\b[\s\S]*?<\/\1\s*>/gi, ' ');
    const links = [], seen = new Set();
    for (const [, href, inside] of body.matchAll(/<a\b[^>]*?href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
        const to = address(decode(href), url), name = flat(inside).slice(0, 90);
        if (to && name.length > 2 && !href.startsWith('#') && !seen.has(to)) { seen.add(to); links.push([name, to]); }
    }
    const text = decode(body.replace(/\s+/g, ' ').replace(/<li\b[^>]*>/gi, '\n- ').replace(/<\/t[dh]\s*>/gi, ' | ').replace(/<h[1-6]\b[^>]*>/gi, '\n\n# ')
        .replace(/<(br|\/?(p|div|section|tr|table|ul|ol|h[1-6]|blockquote|pre|header|dt|dd))\b[^>]*>/gi, '\n').replace(/<[^>]*>/g, ''))
        .replace(/[^\S\n]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n(?:[-#|] *\n)+/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    return {title, text: dropMenus(text, links), links};
}

// Hasil pencarian dari halaman Brave Search: [{title, url, site, about}]
export function parseResults(html) {
    return html.split('data-type="web"').slice(1).map(part => {
        const href = /<a href="([^"]+)"/.exec(part)?.[1], title = /class="title[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(part)?.[1], site = /<cite[^>]*>([\s\S]*?)<\/cite>/.exec(part)?.[1];
        const about = /class="content[^"]*t-primary[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(part)?.[1] ?? '';
        const url = href && address(decode(href), SEARCH);
        return url && title ? {title: flat(title), url, site: flat(site ?? '').replace(/:\/\/ /, '://'), about: flat(about).slice(0, 320)} : null;
    }).filter(Boolean);
}
export const searchPage = words => `https://www.google.com/search?q=${encodeURIComponent(words)}`;
export async function search(words, cancel = null) { return parseResults((await get(`${SEARCH}/search?q=${encodeURIComponent(words)}`, cancel)).text).slice(0, 8); }
