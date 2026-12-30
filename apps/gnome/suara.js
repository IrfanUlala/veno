// Suara Veno dari fish.audio: kelompok pengaturan di halaman Interaksi, dan dialog memasangnya.
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import {KEY, hush, speak, voiceId} from './agent/voice.js';
import {Ears, canHear} from './agent/telinga.js';
import {textRow} from './row.js';
import {bin, boxed, padded, sheet, small} from './sheet.js';

const HELLO = 'Kami adalah Veno. Apa yang harus kami kerjakan?';
// Membacakan dengan suara yang dipilih. Kegagalannya disebutkan sekali saja sampai berhasil lagi.
export async function say(app, text, more = {}) {
    const {settings, keyring} = app, voice = settings.get_string('voice-id');
    let key = null;
    if (voice) try { key = await keyring.get(KEY); } catch (e) { logError(e, 'Veno'); }
    const bad = await speak(text, settings.get_string('language'), key ? {key, voice, paid: settings.get_boolean('voice-paid'), ...more} : null);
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

// Panggilan lewat suara. Tandanya terlihat di bilah atas selama mikrofonnya terbuka, dan berubah selagi mendengarkan perintah.
export class Calls {
    // app: VenoWindow. waiting: pertanyaan terakhir diucapkan, jadi jawabannya dibacakan.
    constructor(app, ears = null) {
        Object.assign(this, {app, waiting: false, state: 'mati'});
        this.mark = new Gtk.Button({icon_name: 'audio-input-microphone-symbolic', visible: false}); this.mark.connect('clicked', () => app.settings.set_boolean('listen', false));
        this.ears = ears ?? new Ears({
            siap: () => this._set('siap'), batal: () => this._set('siap'), salah: why => { this._set('mati'); app.settings.set_boolean('listen', false); app.toast(`Panggilan suara berhenti: ${why}`); },
            bangun: () => { hush(); this._set('dengar'); app.tank.feel('penasaran', 6); if (app.desktop.alive) app.desktop.say(app.settings.get_string('language') === 'id' ? 'Ya?' : 'Yes?'); },
            teks: t => { this._set('siap'); this.said(t); },
        });
    }
    _set(state) {
        this.state = state; const hot = state === 'dengar';
        this.mark.visible = state !== 'mati'; this.mark[hot ? 'add_css_class' : 'remove_css_class']('error');
        this.mark.tooltip_text = hot ? 'Veno sedang mendengarkan Anda' : 'Mikrofon terbuka, menunggu "hi Veno". Klik untuk mematikan';
    }
    start() { const s = this.app.settings, sync = () => { if (s.get_boolean('listen') && canHear()) this.ears.start(); else this.stop(); }; s.connect('changed::listen', sync); sync(); }
    stop() { this.ears.stop(); this._set('mati'); }
    said(text) {
        const {app} = this, page = app.chat;
        if (page.cancel) { app.toast('Veno masih menjawab. Panggil lagi setelah selesai.'); return; }
        this.waiting = true; page.send({said: text, spoken: true});
        if (!page.cancel) this.waiting = false; // tidak jadi terkirim
    }
}
