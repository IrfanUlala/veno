import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Adw from 'gi://Adw?version=1';
import {programArgs} from 'system';
import {VenoWindow, loadStyle} from './window.js';
import {loadSettings} from './settings.js';
import {Keyring} from './keys.js';
import {Store} from './store.js';
import {demoChat, demoKeys, demoPrograms, demoStore} from './demo.js';
import {Activity} from './agent/activity.js';
import {Chats} from './agent/chats.js';
import {FakeDesktop} from './agent/desktop.js';

const demo = programArgs.includes('--demo'), latar = programArgs.includes('--latar');
GLib.set_application_name('Veno');
const app = new Adw.Application({application_id: demo ? 'io.github.irfanulala.Veno.Demo' : 'io.github.irfanulala.Veno'});
let w = null;
app.connect('activate', () => {
    if (!w) {
        loadStyle();
        w = new VenoWindow(app, demo
            ? {settings: loadSettings(Gio.memory_settings_backend_new()), store: demoStore(), keyring: demoKeys(), chats: new Chats(), desktop: new FakeDesktop(), programs: demoPrograms(), demo}
            : {settings: loadSettings(), store: new Store(`${GLib.get_user_data_dir()}/veno/memory.json`), keyring: new Keyring(), chats: new Chats(`${GLib.get_user_data_dir()}/veno/chats`),
                activity: new Activity(`${GLib.get_user_data_dir()}/veno/aktivitas.jsonl`), backups: `${GLib.get_user_data_dir()}/veno/cadangan`, data: `${GLib.get_user_data_dir()}/veno`});
        if (demo) demoChat(w);
        w.win.connect('destroy', () => { w = null; });
        if (latar) return; // mulai tersembunyi; dibuka lewat menu aplikasi atau notifikasi
    }
    w.win.present();
});
app.register(null);
if (!latar || !app.is_remote) app.run([]); // sudah berjalan: --latar tidak perlu memunculkan jendelanya
