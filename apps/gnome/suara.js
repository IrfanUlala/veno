// Suara Veno: pengaturan dan pemasangan fish.audio, tombol suara di kotak tulis, pembacaan pesan, dan perbincangan lewat suara.
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import {KEY, canSpeak, hush, speak, talking, voiceId} from './agent/voice.js';
import * as pocket from './agent/pocket.js';
import {sleep} from './agent/run.js';
import {Ears, canHear, noisy} from './agent/telinga.js';
import {folderProblem} from './agent/tools.js';
import {either, meant, order, tongue} from './agent/ucapan.js';
import {homeOf} from './projects.js';
import {textRow} from './row.js';
import {bin, boxed, padded, sheet, small} from './sheet.js';

const HELLO = 'Kami adalah Veno. Apa yang harus kami kerjakan?';
// Membacakan dengan suara yang dipilih. Kegagalannya disebutkan sekali saja sampai berhasil lagi.
export async function say(app, text, more = {}) {
    const {settings, keyring} = app, voice = settings.get_string('voice-id');
    let key = null;
    if (voice) try { key = await keyring.get(KEY); } catch (e) { logError(e, 'Veno'); }
    const usual = settings.get_string('language'), bad = await speak(text, settings.get_boolean('follow-language') ? tongue(text, usual) : usual, key ? {key, voice, paid: settings.get_boolean('voice-paid'), ...more} : null);
    if (bad && !app.mute) app.toast(`Suara fish.audio tidak bisa dipakai: ${bad.message}`);
    app.mute = !!bad;
    return bad;
}

export function voiceGroup(app) {
    const {settings, keyring} = app, g = new Adw.PreferencesGroup({title: 'Suara Veno', description: 'Suara dari fish.audio. Bila dipasang, teks jawaban yang dibacakan dikirim ke fish.audio. Tanpa ini, dipakai suara di komputer ini.'});
    const row = textRow(Adw.ActionRow, {title: 'Pasang suara', activatable: true}), del = bin('Lepas suaranya', async () => { try { await keyring.forget(KEY); settings.reset('voice-id'); } catch (e) { logError(e, 'Veno'); app.toast('Kuncinya tidak bisa dihapus dari keyring.'); } });
    const test = new Gtk.Button({label: 'Coba', valign: Gtk.Align.CENTER}), paid = new Adw.SwitchRow({title: 'Pakai model berbayar', subtitle: 'Mati berarti model gratis fish.audio, yang bisa lebih lambat atau dibatasi'});
    settings.bind('voice-paid', paid, 'active', Gio.SettingsBindFlags.DEFAULT);
    test.connect('clicked', () => { g.done = say(app, HELLO); }); row.connect('activated', () => { g.sheet = install(app); });
    row.add_suffix(test); row.add_suffix(del); g.add(row); g.add(paid);
    const call = new Adw.SwitchRow({title: 'Panggil dengan "hi Veno"', sensitive: canHear(), subtitle: canHear() ? 'Mikrofonnya terbuka selama ini menyala. Ucapan diolah di komputer ini dan tidak disimpan' : 'Pasang dulu dengan apps/gnome/pasang-telinga.sh'});
    settings.bind('listen', call, 'active', Gio.SettingsBindFlags.DEFAULT); g.add(call);
    const show = () => { const id = settings.get_string('voice-id'); row.title = id ? 'Suara terpasang' : 'Pasang suara'; row.subtitle = id || 'Butuh alamat suara dan kunci API dari fish.audio'; del.visible = test.visible = paid.visible = !!id; };
    settings.connect('changed::voice-id', show); show();
    return Object.assign(g, {row, test, paid, call});
}

function install(app) {
    const voice = new Adw.EntryRow({title: 'Alamat halaman suaranya', text: app.settings.get_string('voice-id')}), key = new Adw.PasswordEntryRow({title: 'Kunci API', activates_default: true}), why = small('', ['error', 'caption']);
    why.visible = false;
    const s = sheet('Suara dari fish.audio', padded(boxed(voice, key), small('1. Buka halaman suara yang diinginkan di fish.audio, lalu salin alamatnya.\n2. Buat kunci di halaman API Keys di fish.audio. Kuncinya disimpan di keyring.\n\nPakai suara yang memang boleh Anda pakai.'), why), 'Pasang', () => { s.done = go(); });
    const go = async () => {
        const id = voiceId(voice.text), secret = key.text.trim(), bad = t => { why.label = t; why.visible = true; s.ok.sensitive = true; };
        why.visible = false;
        if (!id) { bad('Alamatnya tidak dikenal. Contohnya: https://fish.audio/m/ diikuti 32 huruf dan angka.'); return; }
        s.ok.sensitive = false;
        try {
            if (secret) await app.keyring.save(KEY, secret); else if (!await app.keyring.has(KEY)) { bad('Kunci API-nya belum diisi.'); return; }
        } catch (e) { logError(e, 'Veno'); bad('Kuncinya tidak bisa disimpan di keyring.'); return; }
        app.settings.set_string('voice-id', id); app.settings.set_boolean('speak', true); s.close();
        await say(app, HELLO);
    };
    s.dialog.present(app.win);
    return Object.assign(s, {voice, key, why});
}

// Menunggu sampai yang sedang dibacakan selesai atau dihentikan.
const still = async (on = () => true) => { while (talking() && on()) await sleep(100); };
const canRead = app => canSpeak() || !!app.settings.get_string('voice-id') || pocket.ready(app.settings.get_string('language'));

// Tombol speaker di bawah sebuah pesan: membacakan, atau berhenti bila pesan itu sedang dibacakan.
export async function readOut(app, button, text) {
    if (app.reading === button) { app.reading = null; hush(); return; }
    if (!canRead(app)) { app.toast('Belum ada suara di komputer ini. Pasang espeak-ng atau speech-dispatcher dulu.'); return; }
    app.calls?.drop(); app.reading = button;
    button.icon_name = 'media-playback-stop-symbolic'; button.tooltip_text = 'Berhenti membacakan';
    try { await say(app, text); await still(() => app.reading === button); } catch (e) { logError(e, 'Veno'); } finally {
        button.icon_name = 'audio-volume-high-symbolic'; button.tooltip_text = 'Bacakan';
        if (app.reading === button) app.reading = null;
    }
}

// Tombol suara di kotak tulis: dua sakelar, dan bila keduanya menyala Veno dan pengguna berbincang.
export function voiceButton(app) {
    const {settings} = app, face = new Gtk.Box({spacing: 2}), hint = small(''); hint.max_width_chars = 38;
    face.append(new Gtk.Image({icon_name: 'audio-input-microphone-symbolic'})); face.append(new Gtk.Image({icon_name: 'audio-volume-high-symbolic'}));
    const speaks = new Adw.SwitchRow({title: 'Veno berbicara', subtitle: canRead(app) ? 'Jawabannya dibacakan' : 'Pasang dulu espeak-ng atau speech-dispatcher', sensitive: canRead(app)});
    const hears = new Adw.SwitchRow({title: 'Berbicara dengan Veno', subtitle: canHear() ? 'Mikrofon terbuka, menunggu "hi Veno"' : 'Pasang dulu dengan apps/gnome/pasang-telinga.sh', sensitive: canHear()});
    settings.bind('speak', speaks, 'active', Gio.SettingsBindFlags.DEFAULT | Gio.SettingsBindFlags.NO_SENSITIVITY); settings.bind('listen', hears, 'active', Gio.SettingsBindFlags.DEFAULT | Gio.SettingsBindFlags.NO_SENSITIVITY);
    const box = padded(boxed(speaks, hears), hint); box.width_request = 300; box.margin_bottom = 12;
    const b = new Gtk.MenuButton({child: face, css_classes: ['flat', 'suara'], direction: Gtk.ArrowType.UP, valign: Gtk.Align.CENTER, popover: new Gtk.Popover({child: box})});
    const show = () => {
        const s = settings.get_boolean('speak'), l = settings.get_boolean('listen');
        hint.label = s && l ? 'Berbincang: ucapkan "hi Veno", lalu lanjutkan tanpa menyapa lagi. Izin biasa bisa dijawab "ya" atau "tidak". Menghapus, mengirim, dan yang menyangkut rahasia tetap lewat tombol.'
            : l ? 'Ucapkan "hi Veno", lalu perintahnya. Jawabannya hanya berupa tulisan.' : s ? 'Veno membacakan jawabannya. Anda tetap mengetik.' : 'Nyalakan keduanya untuk berbincang lewat suara.';
        b.tooltip_text = s && l ? 'Suara: berbincang' : l ? 'Suara: Veno mendengarkan' : s ? 'Suara: Veno berbicara' : 'Suara';
        b.update_property([Gtk.AccessibleProperty.LABEL], [b.tooltip_text]); b[s || l ? 'add_css_class' : 'remove_css_class']('nyala');
    };
    for (const k of ['speak', 'listen']) settings.connect(`changed::${k}`, show);
    show();
    return Object.assign(b, {speaks, hears, hint});
}

const SAY = {
    id: {hai: 'Ya?', baik: 'Baik.', henti: 'Berhenti.', kosong: 'Tidak ada yang sedang berjalan.', kerja: 'Masih dikerjakan.', lagi: 'Maaf, ya atau tidak?', layar: 'Yang ini harus Anda jawab lewat tombol di layar.', bising: 'Ada suara lain yang sedang diputar, jadi jawab lewat tombol di layar.', pilih: 'Ya atau tidak?', jalan: 'Baik, dikerjakan.', tolak: 'Baik, tidak jadi.', baru: 'Sesi baru. Apa yang dikerjakan?', umum: 'Sekarang di obrolan umum.', gagal: 'Belum terkirim. Lihat di layar.', izin: 'Ada yang perlu izin Anda.',
        proyek: n => `Sekarang di proyek ${n}.`, tanpa: l => `Proyek itu tidak ada. ${l ? `Yang ada: ${l}.` : ''}`, tetap: 'Belum bisa pindah. Lihat di layar.', langkah: (a, b, s) => `${a} dari ${b} langkah selesai.${s ? ` Sekarang: ${s}` : ''}`, usai: {selesai: 'Selesai.', sebagian: 'Belum tuntas.', bertanya: 'Ada pertanyaan.', terhenti: 'Berhenti.'},
        minta: {buka: x => `Buka ${x}?`, ubah: x => `Ubah berkas ${x}?`, buat: x => `Buat berkas ${x}?`, pindah: x => `Pindahkan ${x}?`, jalankan: x => `Jalankan perintah ${x}?`, proyek: x => `Lanjutkan di proyek ${x}?`}},
    en: {hai: 'Yes?', baik: 'Okay.', henti: 'Stopped.', kosong: 'Nothing is running.', kerja: 'Still working on it.', lagi: 'Sorry, yes or no?', layar: 'Please answer this one with the buttons on screen.', bising: 'Something else is playing sound, so please use the buttons on screen.', pilih: 'Yes or no?', jalan: 'Okay, doing it.', tolak: 'Okay, I will not.', baru: 'New session. What should we do?', umum: 'Now in general chat.', gagal: 'Not sent. Please check the screen.', izin: 'I need your permission.',
        proyek: n => `Now in project ${n}.`, tanpa: l => `There is no such project. ${l ? `There is: ${l}.` : ''}`, tetap: 'I cannot switch yet. Please check the screen.', langkah: (a, b) => `${a} of ${b} steps done.`, usai: {selesai: 'Done.', sebagian: 'Not finished yet.', bertanya: 'I have a question.', terhenti: 'Stopped.'},
        minta: {buka: x => `Open ${x}?`, ubah: x => `Change the file ${x}?`, buat: x => `Create the file ${x}?`, pindah: x => `Move ${x}?`, jalankan: x => `Run the command ${x}?`, proyek: x => `Continue in project ${x}?`}},
};
const NEXT = 12, ASK = 15, FAR = 10; // detik menunggu lanjutan dan jawaban izin; paling banyak giliran tanpa "hi Veno"
const cut = (s, n = 90) => { const x = s.replace(/\s+/g, ' ').trim(); return x.length > n ? `${x.slice(0, n)}…` : x; };

// Panggilan lewat suara, dan perbincangan bila "Membacakan jawaban" juga menyala. Tandanya terlihat di bilah atas selama mikrofonnya terbuka, dan berubah selagi mendengarkan perintah.
export class Calls {
    // app: VenoWindow. asks: izin yang menunggu, yang terdepan sedang ditanyakan. turn: naik setiap kali ada yang baru, supaya yang lama tidak membuka mikrofon lagi.
    constructor(app, ears = null) {
        Object.assign(this, {app, state: 'mati', asks: [], turn: 0, far: 0, noisy, voice: text => say(app, text)});
        this.mark = new Gtk.Button({icon_name: 'audio-input-microphone-symbolic', visible: false}); this.mark.connect('clicked', () => app.settings.set_boolean('listen', false));
        this.ears = ears ?? new Ears({
            siap: () => this._set('siap'), keras: level => { if (this.state === 'dengar') this.app.hearing(true, level); }, batal: () => this._set('siap'), salah: why => { this._set('mati'); app.settings.set_boolean('listen', false); app.toast(`Panggilan suara berhenti: ${why}`); },
            bangun: () => { this.drop(); this.far = 0; app.reading = null; hush(); this._set('dengar'); app.tank.feel('penasaran', 6); if (app.desktop.alive) app.desktop.say(this.lang.hai); },
            teks: (t, other) => { this._set('siap'); this.done = this.said(t, other).catch(e => logError(e, 'Veno')); },
        });
    }
    get lang() { return SAY[this.app.settings.get_string('language')] ?? SAY.en; }
    // Keduanya menyala: Veno dan pengguna berbincang.
    get talks() { const s = this.app.settings; return s.get_boolean('speak') && s.get_boolean('listen') && this.ears.alive; }
    _set(state) {
        const hot = state === 'dengar'; if (hot !== (this.state === 'dengar')) this.app.hearing(hot);
        this.state = state;
        this.mark.visible = state !== 'mati'; this.mark[hot ? 'add_css_class' : 'remove_css_class']('error');
        this.mark.tooltip_text = hot ? 'Veno sedang mendengarkan Anda' : 'Mikrofon terbuka, menunggu "hi Veno". Klik untuk mematikan';
        for (const p of [this.app.chat, this.app.work]) p?.voice[hot ? 'add_css_class' : 'remove_css_class']('error');
    }
    start() { const s = this.app.settings, sync = () => { if (s.get_boolean('listen') && canHear()) this.ears.start(); else this.stop(); }; s.connect('changed::listen', sync); sync(); }
    stop() { this.drop(); this.asks = []; this.ears.stop(); this._set('mati'); }
    // Pengguna beralih ke hal lain: yang sedang diucapkan tidak lagi membuka mikrofon sesudahnya.
    drop() { this.turn++; if (this.state === 'dengar' && this.ears.alive) { this.ears.close(); this._set('siap'); } }

    // Yang sedang berbicara didengarkan sampai selesai dulu.
    async _wait() { for (let i = 0; i < 200 && this.state === 'dengar' && this.ears.alive; i++) await sleep(100); }

    // Mengucapkan sesuatu, lalu mendengarkan selama open detik tanpa perlu disapa. Hasil: mikrofonnya jadi terbuka.
    async tell(text, open = 0) {
        this.drop(); const mine = this.turn;
        this.app.reading = null;
        try { await this.voice(text); await still(() => mine === this.turn); } catch (e) { logError(e, 'Veno'); }
        if (mine !== this.turn || !open || !this.talks || await this.noisy() || mine !== this.turn) return false; // video yang diputar bukan lawan bicara
        this.ears.open(open); this._set('dengar');
        return true;
    }

    // Percakapan yang dituju ucapan: yang sedang atau terakhir dibuka.
    get page() { const {app} = this, p = app.talk; return p === app.work && (!app.settings.get_boolean('allow-work') || folderProblem(p.shown.chat.folder)) ? app.chat : p; }

    // other: ucapan yang sama ditulis dalam bahasa satunya; hanya untuk mengenali jawaban dan perintah pendek.
    async said(text, other = '') {
        const {app, lang} = this, ask = this.asks[0], mine = ask && either(text, other);
        if (mine) { await this._answer(ask, mine); return; }
        const o = order(text) ?? order(other), page = this.page, t = ask?.t ?? page.shown, talk = (s, open = 0) => this.talks ? this.tell(s, open) : null;
        if (o?.apa === 'henti') { const on = !!t.cancel; t.cancel?.cancel(); if (on || this.talks) await talk(on ? lang.henti : lang.baik); return; }
        if (ask?.open && !o) { if (++ask.tries < 2) ask.open = await this.tell(lang.lagi, ASK); else await this.tell(lang.layar); return; }
        if (o?.apa === 'cukup') { await talk(lang.baik); return; }
        if (o?.apa === 'status') { await this._status(t, talk); return; }
        if (o?.apa === 'baru') { app.go(page.mode); page.clear(); await talk(lang.baru, NEXT); return; }
        if (o?.apa === 'umum') { app.toProject('', true); await talk(lang.umum, NEXT); return; }
        if (o?.apa === 'proyek' && (!o.longgar || o.nama.some(n => meant(n, app.projects())))) { await this._into(o, talk); return; }
        this._send(page, text);
    }
    _send(page, text) {
        const busy = !!page.shown.cancel;
        page.send({said: text, spoken: true});
        if (!this.talks) return;
        if (busy) this.tell(this.lang.baik); else if (!page.shown.cancel) this.tell(this.lang.gagal);
    }
    async _status(t, talk) {
        const {lang, app} = this, plan = t.chat.plan ?? [], now = plan.find(s => s.status === 'jalan');
        const text = !t.cancel ? lang.kosong : plan.length ? lang.langkah(plan.filter(s => s.status === 'selesai').length, plan.length, now && cut(now.isi)) : lang.kerja;
        if (!this.talks) app.toast(text);
        await talk(text, NEXT);
    }
    async _into({nama, lanjut}, talk) {
        const {app, lang} = this, all = app.projects(), at = nama.findIndex(n => meant(n, all)), p = at < 0 ? null : meant(nama[at], all);
        if (!p) { const text = lang.tanpa(all.slice(0, 5).map(x => x.name).join(', ')); app.toast(text); await talk(text, NEXT); return; }
        app.toProject(p.root, !!app.talk.shown.cancel);
        if (app.talk !== app.work || homeOf(app.work.shown.chat) !== p.root) { await talk(lang.tetap); return; }
        if (at > 0 && lanjut) { this._send(app.work, lanjut); return; }
        await talk(lang.proyek(p.name), NEXT);
    }

    // Izin sebuah percakapan. Dipanggil sesudah kartunya tampil; tombolnya selalu tetap bisa dipakai.
    ask(t, req, name = '') {
        if (!this.talks) return;
        this.asks.push({t, req, name, card: t.card, open: false, tries: 0});
        if (this.asks.length === 1) this._ask();
    }
    // Sudah dijawab lewat tombol, atau tugasnya dihentikan.
    settled(t) { const i = this.asks.findIndex(q => q.t === t); if (i < 0) return; this.asks.splice(i, 1); if (!i) { this.drop(); hush(); this._ask(); } }
    async _ask() {
        const q = this.asks[0], {lang} = this;
        if (!q) return;
        await this._wait();
        const {lisan, tetap, title} = q.req, may = !!lisan && !tetap, loud = may && await this.noisy();
        if (q !== this.asks[0]) return;
        const what = lisan ? lang.minta[lisan[0]](cut(lisan[1])) : lang === SAY.id ? title : lang.izin;
        q.open = false; q.open = await this.tell(`${q.name ? `${q.name}. ` : ''}${what} ${!may ? lang.layar : loud ? lang.bising : lang.pilih}`, may && !loud ? ASK : 0);
    }
    // Menolak selalu boleh. Menyetujui hanya untuk izin yang ditandai `lisan`, sesudah pertanyaannya selesai dibacakan, dan selama tidak ada suara lain dari komputer ini.
    async _answer(q, said) {
        const {lang} = this;
        if (said === 'ya') {
            if (!q.req.lisan || q.req.tetap) { await this.tell(lang.layar); return; }
            if (await this.noisy()) { q.open = false; await this.tell(lang.bising); return; }
            if (!q.open) { await this._ask(); return; } // belum sempat terdengar seluruhnya, jadi ditanyakan lagi
        }
        if (q !== this.asks[0] || !q.card || q.t.card !== q.card) return; // sudah dijawab lewat tombol
        this.asks.shift(); q.t.oral = true;
        q.card[said === 'ya' ? 'yes' : 'no'].emit('clicked');
        await this.tell(said === 'ya' ? lang.jalan : lang.tolak);
        if (this.asks[0] && !this.asks[0].open) await this._ask();
    }

    // Kabar akhir sebuah pekerjaan. of: {away, title, spoken, failed}
    async report(state, text, of = {}) {
        if (!this.app.settings.get_boolean('speak')) return;
        const {lang, talks} = this, short = lang.usai[state] ?? '';
        const said = of.away ? talks ? `${cut(of.title, 60)}. ${short}` : '' : text || (talks && of.spoken ? of.failed ? cut(of.failed, 200) : short : '');
        if (!said) return;
        await this._wait();
        const on = talks && of.spoken && !of.away && !this.asks.length && this.far++ < FAR;
        await this.tell(said, on ? NEXT : 0);
        if (this.asks[0] && !this.asks[0].open) await this._ask();
    }
}
