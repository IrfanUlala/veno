// Veno lewat Telegram: satu bot milik pengguna, satu akun yang dipasangkan. Pesan dari siapa pun selain akun itu diabaikan.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {newChat} from './chats.js';
import {cancelled, request} from './http.js';
import {sleep} from './run.js';
import {folderProblem} from './tools.js';

const KEY = 'telegram', MAX = 3900, WAIT = 15 * 60;
const HELP = 'Tulis saja seperti biasa.\n/tugas <perintah>: bekerja di folder kerja yang terakhir dipilih di Veno\n/obrolan: kembali mengobrol\n/baru: percakapan baru\n/stop: hentikan yang sedang dikerjakan\n/status: apa yang sedang berjalan';
export const parseLink = text => { try { const o = JSON.parse(text); return Number.isSafeInteger(o?.id) && o.id > 0 ? {id: o.id, name: String(o.name ?? ''), bot: String(o.bot ?? ''), on: o.on !== false} : null; } catch { return null; } };
export const parts = text => { const out = []; for (let t = text.trim(); t; ) { if (t.length <= MAX) { out.push(t); break; } const line = t.lastIndexOf('\n', MAX), at = line > MAX / 2 ? line : MAX; out.push(t.slice(0, at)); t = t.slice(at).trimStart(); } return out; };

export class Telegram {
    // app: VenoWindow
    constructor(app, base = 'https://api.telegram.org') { Object.assign(this, {app, base, loop: null, state: 'mati', pair: null, asks: new Map(), chat: null, cancel: null, watchers: new Set()}); }
    get link() { return parseLink(this.app.settings.get_string('telegram')); }
    _say(state) { this.state = state; for (const f of this.watchers) f(); }

    // Alamatnya memuat token, jadi tidak pernah masuk ke pesan kesalahan atau log.
    async call(method, body = {}, cancel = null, token = this.token) {
        const r = await request('POST', `${this.base}/bot${token}/${method}`, {}, JSON.stringify(body), cancel);
        let o;
        try { o = JSON.parse(r.text); } catch { throw new Error(`Telegram menjawab ${r.status}.`); }
        if (!o.ok) throw Object.assign(new Error(r.status === 401 || r.status === 404 ? 'Tokennya ditolak Telegram.' : `Telegram: ${String(o.description ?? r.status).slice(0, 200)}`), {status: r.status, after: o.parameters?.retry_after ?? 0});
        return o.result;
    }

    // Memasangkan akun: bot menunggu kode yang hanya tampil di layar komputer ini. Hasil: {bot, kode, siap: Promise}
    async connect(token) {
        if (!/^\d{5,}:[\w-]{30,}$/.test(token)) throw new Error('Bentuk tokennya tidak sesuai. Salin utuh dari BotFather.');
        const me = await this.call('getMe', {}, null, token);
        this.stop(); this.token = token;
        const kode = String(GLib.random_int_range(100000, 1000000)), pair = this.pair = {kode, sisa: 5, sampai: Date.now() + 10 * 60000};
        pair.siap = new Promise((ok, no) => Object.assign(pair, {ok, no}));
        pair.siap.catch(() => {});
        this._run();
        return {bot: me.username, kode, siap: pair.siap.then(async who => {
            await this.app.keyring.save(KEY, token);
            this.app.settings.set_string('telegram', JSON.stringify({...who, bot: me.username, on: true}));
            await this.send(`Tersambung. ${HELP}`);
            return who;
        })};
    }
    async start() {
        if (this.loop || !this.link?.on) return;
        try { this.token = await this.app.keyring.get(KEY); } catch (e) { logError(e, 'Veno'); }
        if (!this.token) { this._say('tokennya tidak ada di keyring'); return; }
        this._run();
    }
    stop() { this.loop?.cancel(); this.loop = null; this.cancel?.cancel(); if (this.pair) { this.pair.no(new Error('Dibatalkan.')); this.pair = null; } this._say('mati'); }
    async forget() { this.stop(); await this.app.keyring.forget(KEY); this.app.settings.reset('telegram'); this.token = null; }

    async _run() {
        const stop = this.loop = new Gio.Cancellable();
        let next = 0, bad = 0;
        this._say('menyambung');
        while (!stop.is_cancelled()) {
            try {
                const all = await this.call('getUpdates', {offset: next, timeout: 25, allowed_updates: ['message', 'callback_query']}, stop);
                bad = 0;
                if (this.state !== 'tersambung' && this.loop === stop) this._say('tersambung');
                for (const u of all) { next = u.update_id + 1; try { this._take(u); } catch (e) { logError(e, 'Veno'); } }
            } catch (e) {
                if (stop.is_cancelled() || cancelled(e)) return;
                if (e.status === 401 || e.status === 404) { this.loop = null; this._say('tokennya ditolak Telegram'); return; }
                this._say(e.status === 409 ? 'bot ini sedang dipakai program lain' : 'terputus, mencoba lagi');
                for (let left = Math.max(e.after ?? 0, Math.min(60, 3 * 2 ** bad++)) * 10; left > 0 && !stop.is_cancelled(); left--) await sleep(100);
            }
        }
    }

    _take(u) {
        const q = u.callback_query, m = u.message, from = (q ?? m)?.from;
        if (!from || from.is_bot || (q ? q.message?.chat : m.chat)?.type !== 'private') return;
        if (this.pair) { if (m) this._match(m, from); return; }
        if (from.id !== this.link?.id) return;
        if (q) { this._answer(q); return; }
        if (typeof m.text !== 'string') { this._reply('Baru teks yang bisa kubaca lewat Telegram.'); return; }
        if (m.date && Date.now() / 1000 - m.date > 6 * 3600) return; // sudah basi, misalnya karena laptopnya lama mati
        this.done = this._hear(m.text.trim()).catch(e => { logError(e, 'Veno'); });
    }
    _match(m, from) {
        const p = this.pair;
        if (Date.now() > p.sampai || p.sisa <= 0) { p.no(new Error('Kodenya sudah tidak berlaku. Ulangi dari awal.')); this.pair = null; this.stop(); return; }
        if (String(m.text ?? '').trim() !== p.kode) { p.sisa--; return; }
        this.pair = null;
        p.ok({id: from.id, name: [from.first_name, from.last_name].filter(Boolean).join(' ').slice(0, 60)});
    }

    async send(text, more = {}) {
        const id = this.link?.id;
        if (!id || !this.token) return null;
        let last = null;
        for (const t of parts(text)) last = await this.call('sendMessage', {chat_id: id, text: t, link_preview_options: {is_disabled: true}, ...more});
        return last;
    }
    _reply(text) { return this.send(text).catch(e => console.warn(`Veno: pesan Telegram tidak terkirim: ${e.message}`)); }

    async _hear(text) {
        const {app} = this, cmd = /^\/(\w+)(?:@\w+)?(?:\s+([\s\S]+))?$/.exec(text);
        let mode = this.chat?.mode ?? 'chat', say = text;
        if (cmd) {
            const [, name, arg] = cmd, folder = app.settings.get_string('work-folder');
            if (name === 'stop') { if (this.cancel) this.cancel.cancel(); else this._reply('Tidak ada yang sedang dikerjakan.'); return; }
            if (name === 'status') { this._reply(`${this.cancel ? 'Sedang bekerja.' : 'Sedang menganggur.'} Mode ${mode === 'work' ? `tugas di ${GLib.path_get_basename(this.chat.folder)}` : 'obrolan'}.${this.asks.size ? ' Ada yang menunggu persetujuan.' : ''}`); return; }
            if (!['baru', 'obrolan', 'tugas'].includes(name)) { this._reply(HELP); return; }
            if (this.cancel) { this._reply('Masih bekerja. Kirim /stop dulu.'); return; }
            if (name === 'tugas') {
                const bad = !app.settings.get_boolean('allow-work') ? 'Mode tugas masih dimatikan. Nyalakan di halaman Izin.' : folderProblem(folder);
                if (bad) { this._reply(bad); return; }
            }
            const want = name === 'tugas' ? 'work' : name === 'obrolan' ? 'chat' : mode;
            if (name === 'baru' || want !== mode || !this.chat || want === 'work' && this.chat.folder !== folder) this.chat = newChat(want, want === 'work' ? folder : '');
            mode = want;
            if (!arg) { this._reply(mode === 'work' ? `Mode tugas di ${GLib.path_get_basename(folder)}. Apa yang harus dikerjakan?` : 'Percakapan baru.'); return; }
            say = arg;
        }
        const lack = app.brainMissing();
        if (lack) { this._reply(`Otaknya belum siap: ${lack}.`); return; }
        this.chat ??= newChat('chat');
        if (this.cancel) { const bad = app.agent.steer(this.chat, say); this._reply(bad ?? 'Disampaikan setelah langkah yang sedang berjalan.'); return; }
        await this._work(this.chat, say);
    }

    async _work(chat, text) {
        const {app} = this, cancel = this.cancel = new Gio.Cancellable(), ask = app.settings.get_boolean('telegram-approve'), waiting = [];
        const typing = () => this.call('sendChatAction', {chat_id: this.link.id, action: 'typing'}).catch(() => {}), timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 5, () => { typing(); return GLib.SOURCE_CONTINUE; });
        typing();
        const save = () => { try { if (chat.messages.length) app.chats.save(chat); } catch (e) { logError(e, 'Veno'); } };
        const ui = {
            text() {}, note() {}, round() {}, saved: save, left: all => this._reply(`Belum sempat terbaca, kirim lagi: ${all.join('\n')}`),
            changes: d => this._reply(`Berkas yang berubah:\n${d.berkas.slice(0, 30).map(b => `${b.nama} +${b.tambah} −${b.kurang}`).join('\n')}`),
            approve: req => { if (ask) return this._ask(req, cancel); waiting.push(req.title); return Promise.resolve('no'); },
        };
        try {
            if (chat.mode === 'work' && app.agent.busy(chat)) throw new Error('Tugas lain sedang bekerja di folder itu. Coba lagi setelah selesai.');
            const said = await app.agent.send(chat, text, ui, cancel, {quiet: !ask});
            await this._reply(`${said || 'Selesai, tanpa keterangan.'}${waiting.length ? `\n\nTidak dijalankan karena butuh persetujuan di komputer: ${[...new Set(waiting)].join(' ')}` : ''}`);
        } catch (e) { await this._reply(cancel.is_cancelled() || cancelled(e) ? 'Dihentikan.' : e.message); }
        finally { GLib.source_remove(timer); if (this.cancel === cancel) this.cancel = null; if (!app.agent.hand) app.desktop.done?.(); save(); }
    }

    // Satu kartu persetujuan. Nomornya acak dan hanya berlaku sekali, jadi tombol lama tidak menyetujui hal baru.
    _ask({title, detail, note}, cancel) {
        return new Promise(done => {
            const id = GLib.uuid_string_random().slice(0, 12);
            let over = false, stop = 0, timer = 0;
            const end = said => {
                if (over) return;
                over = true; this.asks.delete(id);
                if (timer) GLib.source_remove(timer);
                if (stop) GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { cancel.disconnect(stop); return GLib.SOURCE_REMOVE; });
                done(said);
            };
            this.asks.set(id, end);
            timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, WAIT, () => { timer = 0; this._reply('Tidak ada jawaban, jadi dianggap ditolak.'); end('no'); return GLib.SOURCE_REMOVE; });
            stop = cancel.connect(() => end('no'));
            // Yang tidak muat diperlihatkan sebagai terpotong, supaya tidak ada yang disetujui tanpa terlihat.
            const long = (detail ?? '').length > 2800, body = [title, long ? `${detail.slice(0, 2800)}\n… MASIH ADA ${detail.length - 2800} HURUF. Lihat lengkapnya di komputer.` : detail, note?.slice(0, 600)].filter(Boolean).join('\n\n');
            this.send(body, {reply_markup: {inline_keyboard: [[{text: 'Izinkan', callback_data: `y:${id}`}, {text: 'Tolak', callback_data: `n:${id}`}]]}}).catch(e => { console.warn(`Veno: ${e.message}`); end('no'); });
        });
    }
    _answer(q) {
        const [, yes, id] = /^([yn]):([\w-]+)$/.exec(q.data ?? '') ?? [], end = this.asks.get(id);
        this.call('answerCallbackQuery', {callback_query_id: q.id, text: !end ? 'Sudah tidak berlaku.' : yes === 'y' ? 'Diizinkan' : 'Ditolak'}).catch(() => {});
        if (q.message) this.call('editMessageReplyMarkup', {chat_id: q.message.chat.id, message_id: q.message.message_id, reply_markup: {inline_keyboard: []}}).catch(() => {});
        end?.(yes === 'y' ? 'yes' : 'no');
    }
}
