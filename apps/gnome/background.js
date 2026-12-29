// Pekerjaan tanpa ditonton: jadwal yang tiba waktunya, laporan masalah harian, dan mulai otomatis saat masuk ke sesi.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {newChat} from './agent/chats.js';
import {known, repeats} from './agent/health.js';
import {plain} from './markup.js';

export function autostart(on, dir = `${GLib.get_user_config_dir()}/autostart`, program = `${GLib.get_home_dir()}/.local/bin/veno`) {
    const path = `${dir}/io.github.irfanulala.Veno.desktop`;
    if (!on) { if (GLib.file_test(path, GLib.FileTest.EXISTS)) GLib.unlink(path); return; }
    GLib.mkdir_with_parents(dir, 0o755);
    GLib.file_set_contents(path, `[Desktop Entry]\nType=Application\nName=Veno\nExec="${program}" --latar\nIcon=io.github.irfanulala.Veno\nX-GNOME-Autostart-enabled=true\n`);
}

export class Background {
    // app: VenoWindow
    constructor(app) { Object.assign(this, {app, busy: Promise.resolve(), timer: 0}); }
    start() { this.timer ||= GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 20, () => { this.tick(); return GLib.SOURCE_CONTINUE; }); }
    stop() { if (this.timer) GLib.source_remove(this.timer); this.timer = 0; }

    // Satu per satu, supaya dua jadwal di jam yang sama tidak saling mengganggu.
    tick(now = Date.now() / 1000) {
        try { for (const i of this.app.schedule?.due(now) ?? []) this.busy = this.busy.then(() => this.run(i)).catch(e => logError(e, 'Veno')); this._report(now); } catch (e) { logError(e, 'Veno'); }
        return this.busy;
    }

    async run(item) {
        const {app} = this, lack = app.brainMissing(), tell = (title, body) => app._notify(title, body, `jadwal-${item.id}`);
        if (lack) { tell('Jadwal tidak dijalankan', `${item.isi}: otaknya ${lack}.`); return; }
        const chat = newChat('chat'), asked = [], cancel = new Gio.Cancellable();
        chat.title = `Terjadwal: ${item.isi}`.slice(0, 60);
        let text = '';
        try { text = await app.agent.send(chat, item.isi, {text() {}, note() {}, round() {}, approve: async r => { asked.push(r.title); return 'no'; }}, cancel, {quiet: true}); }
        catch (e) { tell('Jadwal terhenti', `${item.isi}: ${cancel.is_cancelled() ? 'dihentikan' : e.message}`.slice(0, 200)); return; }
        app.chats.save(chat);
        app.telegram?.send(`Jadwal: ${item.isi}\n\n${text}${asked.length ? `\n\nMenunggu persetujuan di komputer: ${asked.join(' ')}` : ''}`).catch(e => console.warn(`Veno: ${e.message}`));
        tell(asked.length ? 'Jadwal selesai, ada yang menunggu persetujuan' : 'Jadwal selesai', (asked.length ? `Belum dijalankan: ${asked.join(' ')} ` : '') + plain(text).slice(0, 200));
    }

    _report(now) {
        const {settings, activity} = this.app, day = GLib.DateTime.new_from_unix_local(now).format('%Y-%m-%d');
        if (!settings.get_boolean('self-watch') || settings.get_string('reported') === day) return;
        settings.set_string('reported', day);
        const found = known(repeats(activity?.list() ?? [], {now: now * 1000}), settings);
        if (found.length) this.app._notify('Veno menemukan masalah yang berulang', `${found[0].alat} gagal ${found[0].kali} kali${found.length > 1 ? `, dan ${found.length - 1} lainnya` : ''}. Lihat di halaman Aktivitas.`, 'masalah');
    }
}
