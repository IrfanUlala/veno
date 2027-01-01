// Penghubung ke proses tubuh Veno. Satu permintaan berjalan pada satu waktu, jadi desktop tidak pernah menumpuk kerja.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.DataInputStream.prototype, 'read_line_async', 'read_line_finish_utf8');
const HANG = 4e6; // mikrodetik tanpa jawaban sebelum dianggap macet

export class Host {
    constructor(script, onReply, onDead) {
        Object.assign(this, {onReply, onDead, dir: null, waiting: 0, closed: false, stop: new Gio.Cancellable()});
        this.proc = Gio.Subprocess.new(['nice', '-n', '5', 'gjs', '-m', script], Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_PIPE);
        this.input = this.proc.get_stdin_pipe();
        this.waiting = GLib.get_monotonic_time() + 6e6; // waktu tambahan untuk menyala
        this._listen().catch(e => { if (!this.closed) { logError(e, 'Veno'); this._dead(); } });
    }

    async _listen() {
        const lines = new Gio.DataInputStream({base_stream: this.proc.get_stdout_pipe()});
        for (;;) {
            const [line] = await lines.read_line_async(GLib.PRIORITY_DEFAULT, this.stop);
            if (this.closed) return;
            if (line === null) return this._dead();
            const o = JSON.parse(line);
            this.waiting = 0;
            if (o.dir) this.dir = o.dir; else this.onReply(o);
        }
    }

    get ready() {
        if (this.closed) return false;
        if (this.waiting && GLib.get_monotonic_time() - this.waiting > HANG) this._dead();
        return !this.closed && !this.waiting && !!this.dir;
    }

    ask(o) {
        this.waiting = GLib.get_monotonic_time();
        try { this.input.write_all(new TextEncoder().encode(`${JSON.stringify(o)}\n`), null); } catch (e) { logError(e, 'Veno'); this._dead(); }
    }

    // Piksel yang baru ditulis. Ukurannya diperiksa dulu: membaca melewati ujung berkas akan menjatuhkan desktop.
    pixels(name, size, at = 0) {
        const bytes = GLib.MappedFile.new(`${this.dir}/${name}`, false).get_bytes();
        if (!(at >= 0 && size > 0) || bytes.get_size() < at + size) return null;
        return at || bytes.get_size() > size ? GLib.Bytes.new_from_bytes(bytes, at, size) : bytes;
    }

    _dead() { if (!this.closed) { this.close(true); this.onDead(); } }

    close(force = false) {
        if (this.closed) return;
        this.closed = true;
        force ||= this.waiting > 0 && GLib.get_monotonic_time() - this.waiting > 1e6; // sedang macet: tidak akan menutup diri
        this.stop.cancel();
        try { this.input.close(null); } catch { /* sudah tertutup */ } // tubuhnya membersihkan berkasnya lalu keluar
        if (!force) return;
        this.proc.force_exit();
        if (!this.dir) return;
        for (const n of ['body', 'back', 'front']) for (const i of [0, 1]) GLib.unlink(`${this.dir}/${n}${i}`);
        GLib.rmdir(this.dir);
    }
}
