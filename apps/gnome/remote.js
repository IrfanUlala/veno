// Dialog memasangkan bot Telegram, dan kelompok pengaturannya di halaman Sambungan.
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import {textRow} from './row.js';
import {bin, boxed, padded, sheet, small} from './sheet.js';

export function telegramGroup(app) {
    const g = new Adw.PreferencesGroup({title: 'Telegram', description: 'Memberi perintah dan menerima hasil jadwal dari ponsel, lewat bot milik Anda sendiri. Isi percakapannya melewati server Telegram. Hanya berjalan selama Veno terbuka atau berjalan di latar.'});
    const row = textRow(Adw.ActionRow, {title: 'Belum tersambung', activatable: true}), on = new Gtk.Switch({valign: Gtk.Align.CENTER, tooltip_text: 'Nyalakan Telegram'}), del = bin('Putuskan Telegram', async () => { try { await app.telegram.forget(); } catch (e) { logError(e, 'Veno'); app.toast('Tokennya tidak bisa dihapus dari keyring.'); } });
    row.add_suffix(on); row.add_suffix(del);
    row.connect('activated', () => pair(app));
    const may = new Adw.SwitchRow({title: 'Boleh menyetujui dari Telegram', subtitle: 'Bila mati, yang butuh persetujuan ditolak dan disebutkan di jawabannya. Bila menyala, siapa pun yang memegang akun Telegram Anda bisa menyetujui perintah di komputer ini.', subtitle_lines: 0});
    app.settings.bind('telegram-approve', may, 'active', Gio.SettingsBindFlags.DEFAULT);
    g.add(row); g.add(may);
    let filling = false;
    const show = () => {
        const l = app.telegram.link;
        filling = true;
        row.title = l ? `@${l.bot} dengan ${l.name || l.id}` : 'Sambungkan bot Telegram'; row.subtitle = l ? app.telegram.state : 'Butuh token dari @BotFather';
        on.visible = del.visible = may.visible = !!l; on.active = !!l?.on; filling = false;
    };
    on.connect('notify::active', () => { const l = app.telegram.link; if (filling || !l) return; app.settings.set_string('telegram', JSON.stringify({...l, on: on.active})); if (on.active) app.telegram.start(); else app.telegram.stop(); });
    app.telegram.watchers.add(show); app.settings.connect('changed::telegram', show); show();
    return Object.assign(g, {row, on, may});
}

export function pair(app) {
    const token = new Adw.PasswordEntryRow({title: 'Token bot dari @BotFather', activates_default: true}), code = new Gtk.Label({css_classes: ['title-1'], selectable: true, visible: false}), why = small('', ['error', 'caption']);
    const how = small('1. Di Telegram, buka @BotFather dan kirim /newbot.\n2. Ikuti petunjuknya, lalu salin tokennya ke sini. Tokennya disimpan di keyring.');
    why.visible = false;
    const s = sheet('Sambungkan Telegram', padded(boxed(token), how, code, why), 'Lanjut', () => { s.done = go(); });
    const bad = t => { why.label = t; why.visible = true; s.ok.sensitive = true; };
    let waiting = false;
    const go = async () => {
        why.visible = false; s.ok.sensitive = false;
        try {
            const r = await app.telegram.connect(token.text.trim());
            waiting = true; token.sensitive = false; s.ok.visible = false;
            how.label = `Buka @${r.bot} di Telegram, tekan Start, lalu kirim kode ini:`; code.label = r.kode; code.visible = true;
            await r.siap;
            waiting = false; s.close(); app.toast('Telegram tersambung.');
        } catch (e) { waiting = false; token.sensitive = true; s.ok.visible = true; code.visible = false; bad(e.message); }
    };
    s.dialog.connect('closed', () => { if (waiting) { waiting = false; app.telegram.stop(); app.telegram.start(); } });
    s.dialog.focus_widget = token; s.dialog.present(app.win);
    return Object.assign(s, {token, code, why});
}
