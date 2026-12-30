// Permintaan HTTP dengan jawaban mengalir (SSE). Kunci tidak pernah masuk ke pesan kesalahan.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';

Gio._promisify(Soup.Session.prototype, 'send_async', 'send_finish');
Gio._promisify(Gio.InputStream.prototype, 'read_bytes_async', 'read_bytes_finish');
Gio._promisify(Gio.OutputStream.prototype, 'write_bytes_async', 'write_bytes_finish');
Gio._promisify(Gio.DataInputStream.prototype, 'read_line_async', 'read_line_finish_utf8');
const session = new Soup.Session({timeout: 300, idle_timeout: 60, user_agent: 'Veno'});

// Riwayatnya melebihi yang sanggup dibaca modelnya.
export const tooLong = e => e instanceof HttpError && (e.status === 413 || [400, 422, 500].includes(e.status) && /context.{0,24}(length|window|size|limit)|(prompt|input|request).{0,24}too (long|large)|maximum.{0,24}tokens|too many tokens|exceed.{0,40}tokens|reduce the length/i.test(e.message));
// after: berapa detik penyedianya minta ditunggu.
export class HttpError extends Error { constructor(status, text, after = 0) { super(text); this.status = status; this.after = after; } }
export const cancelled = e => e instanceof GLib.Error && e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED);
// Gangguan yang biasanya hilang sendiri. Saldo atau kuota yang habis tidak termasuk.
export const transient = e => !cancelled(e) && (!!e.offline || !!e.again || e instanceof GLib.Error && e.domain === Gio.io_error_quark()
    || e instanceof HttpError && [408, 429, 500, 502, 503, 504, 529].includes(e.status) && !/insufficient|billing|saldo tidak/i.test(e.message));

function explain(status, body) {
    let said = body;
    try { const o = JSON.parse(body), e = (Array.isArray(o) ? o[0] : o)?.error ?? o; said = typeof e === 'string' ? e : e.message ?? e.error?.message ?? body; } catch { /* bukan JSON */ }
    said = String(said).replace(/<[^>]+>/g, ' ').replace(/\b(sk-|AIza|Bearer\s+)[\w.-]+/g, '$1…').replace(/\s+/g, ' ').trim().slice(0, 300);
    const why = {401: 'Kuncinya ditolak', 402: 'Saldonya tidak cukup', 403: 'Aksesnya ditolak', 404: 'Alamat atau modelnya tidak ditemukan', 429: 'Terlalu banyak permintaan atau kuota habis'}[status] ?? (status >= 500 ? 'Penyedianya sedang bermasalah' : 'Permintaannya ditolak');
    return `${why} (${status})${said ? `: ${said}` : ''}`;
}

// Ditutup di thread ini juga. close_async menutupnya di thread lain, dan libsoup mogok bila saat itu ada permintaan baru di sesi yang sama.
const shut = input => { try { input.close(null); } catch { /* sambungannya sudah putus */ } };

async function open(method, url, headers, body, cancel) {
    const m = Soup.Message.new(method, url);
    if (!m) throw new Error('Alamat penyedianya tidak valid.');
    m.add_flags(Soup.MessageFlags.NO_REDIRECT); // kunci tidak boleh terbawa ke alamat lain
    for (const [k, v] of Object.entries(headers)) m.request_headers.append(k, v);
    if (body) m.set_request_body_from_bytes('application/json', new GLib.Bytes(new TextEncoder().encode(JSON.stringify(body))));
    let stream;
    try { stream = await session.send_async(m, GLib.PRIORITY_DEFAULT, cancel); } catch (e) {
        if (cancelled(e)) throw e;
        const host = GLib.Uri.parse(url, GLib.UriFlags.NONE).get_host();
        const err = new Error(`Tidak bisa menghubungi ${host}: ${e.message}`);
        err.offline = true;
        throw err;
    }
    const input = new Gio.DataInputStream({base_stream: stream, newline_type: Gio.DataStreamNewlineType.ANY});
    const status = m.status_code; // bukan get_status(): 429 dan 529 tidak ada di daftar status Soup, dan GJS menolaknya
    if (status < 200 || status > 299) throw new HttpError(status, explain(status, await rest(input, cancel, 20000)), Number(m.response_headers.get_one('Retry-After')) || 0);
    return {m, input};
}

async function rest(input, cancel, max = 2e7) {
    let all = '';
    for (;;) {
        const [l] = await input.read_line_async(GLib.PRIORITY_DEFAULT, cancel);
        if (l === null || all.length > max) return all;
        all += `${l}\n`;
    }
}

// Mengalirkan jawaban mentah, misalnya suara, langsung ke sink. Hasil: banyaknya bita.
export async function pour(url, headers, body, open_, cancel = null) {
    const {input} = await open('POST', url, headers, body, cancel);
    let n = 0, sink = null;
    try {
        for (;;) {
            const b = await input.read_bytes_async(16384, GLib.PRIORITY_DEFAULT, cancel);
            if (!b.get_size()) return n;
            sink ??= open_(); n += b.get_size();
            const all = b.toArray();
            for (let at = 0; at < all.length;) at += await sink.write_bytes_async(new GLib.Bytes(all.subarray(at)), GLib.PRIORITY_DEFAULT, cancel);
        }
    } finally { shut(input); try { sink?.close(null); } catch { /* pemutarnya sudah berhenti */ } }
}

// Satu permintaan ke layanan yang didaftarkan pengguna. Kode kesalahannya dikembalikan apa adanya, dan pengalihan tidak diikuti.
export async function request(method, url, headers, body, cancel = null) {
    const m = Soup.Message.new(method, url);
    if (!m) throw new Error('Alamatnya tidak valid.');
    m.add_flags(Soup.MessageFlags.NO_REDIRECT);
    for (const [k, v] of Object.entries(headers)) m.request_headers.append(k, v);
    if (body) m.set_request_body_from_bytes('application/json', new GLib.Bytes(new TextEncoder().encode(body)));
    let s;
    try { s = await session.send_async(m, GLib.PRIORITY_DEFAULT, cancel); } catch (e) { if (cancelled(e)) throw e; throw new Error(`Tidak bisa menghubungi ${GLib.Uri.parse(url, GLib.UriFlags.ENCODED).get_host()}: ${e.message}`); }
    const input = new Gio.DataInputStream({base_stream: s, newline_type: Gio.DataStreamNewlineType.ANY});
    try { return {status: m.status_code, text: (await rest(input, cancel, 200000)).trimEnd()}; } finally { shut(input); }
}

export async function getJson(url, headers, cancel = null) {
    const {input} = await open('GET', url, headers, null, cancel);
    try { return JSON.parse(await rest(input, cancel)); } finally { shut(input); }
}

// Mengalirkan tiap potongan JSON. Penyedia yang menjawab sekaligus tetap menghasilkan satu potongan.
// onHead: menerima kepala jawabannya, misalnya untuk nomor sesi.
export async function* stream(url, headers, body, cancel, onHead = null) {
    const {m, input} = await open('POST', url, headers, body, cancel);
    onHead?.(m.response_headers);
    try {
        if ((m.response_headers.get_content_type()?.[0] ?? '').includes('json')) { yield JSON.parse(await rest(input, cancel)); return; }
        let data = [];
        for (;;) {
            const [l] = await input.read_line_async(GLib.PRIORITY_DEFAULT, cancel);
            if (l?.startsWith('data:')) { data.push(l.slice(5).trimStart()); continue; }
            if (l && !data.length) continue;
            if (data.length && !l) {
                const text = data.join('\n');
                data = [];
                if (text === '[DONE]') return;
                if (text) yield JSON.parse(text);
            }
            if (l === null) return;
        }
    } finally { shut(input); }
}
