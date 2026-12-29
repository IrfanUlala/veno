// Pengaturan bersama antara jendela ini dan ekstensi di desktop.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

export const HERE = GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]);
export function loadSettings(backend = null) {
    const src = Gio.SettingsSchemaSource.new_from_directory(`${HERE}/schemas`, Gio.SettingsSchemaSource.get_default(), false);
    return Gio.Settings.new_full(src.lookup('io.github.irfanulala.veno', true), backend, null);
}
