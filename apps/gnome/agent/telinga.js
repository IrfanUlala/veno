// Panggilan "hi Veno": menjalankan telinga.py selama setelannya menyala. Mikrofonnya mati selama Veno sendiri berbicara.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {run} from './run.js';
import {talking} from './voice.js';

const HOME = GLib.build_filenamev([GLib.get_user_data_dir(), 'veno', 'telinga']), HERE = GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]);
export const canHear = (dir = HOME) => GLib.file_test(`${dir}/bin/python`, GLib.FileTest.IS_EXECUTABLE) && GLib.file_test(`${dir}/siap`, GLib.FileTest.EXISTS) && !!GLib.find_program_in_path('parec');

// Ada program lain yang sedang mengeluarkan suara, misalnya video. Ucapan yang terdengar saat itu belum tentu dari pengguna. Bila tidak bisa diketahui, dianggap ada.
export async function noisy(list = () => run(['timeout', '3', 'pactl', '-f', 'json', 'list', 'sink-inputs'])) {
    try { return JSON.parse(await list() || '[]').some(s => !s.corked && !s.mute && !/speech-dispatcher/i.test(s.properties?.['application.name'] ?? '')); } catch { return true; }
}

export class Ears {
    // on: {siap(), bangun(), teks(tulisan, tulisan dalam bahasa satunya), batal(), salah(sebab), keras(0 sampai 1)}. argv: pengganti programnya, untuk tes.
    constructor(on, {argv = null, talks = talking} = {}) { Object.assign(this, {on, argv, talks, proc: null, timer: 0, mute: false}); }
    get alive() { return !!this.proc; }

    start() {
        if (this.proc) return;
        const l = new Gio.SubprocessLauncher({flags: Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE});
        l.setenv('HF_HUB_OFFLINE', '1', true);
        const p = this.proc = l.spawnv(this.argv ?? ['nice', `${HOME}/bin/python`, '-I', `${HERE}/telinga.py`]), out = new Gio.DataInputStream({base_stream: p.get_stdout_pipe()});
        let told = false;
        const next = () => out.read_line_async(GLib.PRIORITY_DEFAULT, null, (_s, r) => {
            let line = null;
            try { [line] = out.read_line_finish_utf8(r); } catch { /* ditutup */ }
            if (this.proc !== p) return;
            if (line === null) { this._clear(); if (!told) this.on.salah?.('Pendengarnya berhenti sendiri.'); return; }
            try { const m = JSON.parse(line); told ||= m.k === 'salah'; this.on[m.k]?.(m.teks ?? m.sebab ?? m.keras, m.lain); } catch (e) { logError(e, 'Veno'); }
            next();
        });
        next();
        this.mute = false;
        this.timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 200, () => { this._hush(this.talks()); return GLib.SOURCE_CONTINUE; });
    }
    _hush(on) {
        if (on === this.mute || !this.proc) return;
        this.mute = on; this._tell(on ? 'diam' : 'dengar');
    }
    _tell(line) { try { this.proc?.get_stdin_pipe().write_all(`${line}\n`, null); } catch { /* sudah berhenti; ditangani pembacanya */ } }
    // Mendengarkan satu ucapan tanpa sapaan, paling lama menunggu sekian detik; lalu kembali menunggu "hi Veno".
    open(secs) { this._hush(this.talks()); this._tell(`lanjut ${secs}`); }
    close() { this._tell('tutup'); }
    _clear() { if (this.timer) GLib.source_remove(this.timer); this.timer = 0; this.proc = null; }
    stop() { const p = this.proc; if (!p) return; this._clear(); try { p.get_stdin_pipe().close(null); } catch { /* sudah tertutup */ } p.send_signal(15); }
}
