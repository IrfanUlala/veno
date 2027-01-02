// Penghubung ke tubuh Veno di desktop. Semua panggilan aman walau ekstensinya tidak hidup.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {sleep} from './run.js';
import * as screen from './screen.js';

const NAME = 'io.github.irfanulala.Veno.Body', PATH = '/io/github/irfanulala/Veno/Body';
Gio._promisify(Gio.DBusConnection.prototype, 'call', 'call_finish');
Gio._promisify(Gio.AppInfo, 'launch_default_for_uri_async', 'launch_default_for_uri_finish');

export class Desktop {
    constructor(onStop, onChange = () => {}) {
        this.alive = false;
        this._bus = Gio.DBus.session;
        this._watch = Gio.bus_watch_name(Gio.BusType.SESSION, NAME, Gio.BusNameWatcherFlags.NONE, () => { this.alive = true; onChange(); }, () => { this.alive = false; onChange(); });
        this._stop = this._bus.signal_subscribe(NAME, NAME, 'Stopped', PATH, null, Gio.DBusSignalFlags.NONE, onStop);
    }
    async _call(method, args = null, cancel = null) {
        if (!this.alive) await this._unlock(cancel);
        if (!this.alive) throw new Error('Tubuh Veno di desktop tidak aktif. Nyalakan ekstensinya, lalu keluar dan masuk lagi ke sesi.');
        return (await this._bus.call(NAME, PATH, NAME, method, args, null, Gio.DBusCallFlags.NONE, 180000, cancel)).deepUnpack();
    }
    // Selama layar terkunci ekstensinya mati. Yang butuh layar menunggu sampai dibuka; pekerjaan berkas tidak lewat sini.
    async locked() {
        try { return (await this._bus.call('org.gnome.ScreenSaver', '/org/gnome/ScreenSaver', 'org.gnome.ScreenSaver', 'GetActive', null, null, Gio.DBusCallFlags.NO_AUTO_START, 3000, null)).deepUnpack()[0]; } catch { return false; }
    }
    async _unlock(cancel, nap = 2000) {
        while (!this.alive && await this.locked()) { cancel?.set_error_if_cancelled(); await sleep(nap); }
        for (let i = 0; i < 5 && !this.alive; i++) { cancel?.set_error_if_cancelled(); await sleep(nap / 4); } // ekstensinya sedang hidup lagi
    }
    async act(action, cancel) { const [ok, text] = await this._call('Do', new GLib.Variant('(s)', [JSON.stringify(action)]), cancel); return {ok, text}; }
    async windows() { return JSON.parse((await this._call('Windows'))[0]); }
    // Lewat tentakelnya bila tubuhnya ada. Bila tidak ada, dihentikan, atau versinya lama, peramban bawaan tetap dibuka langsung.
    async openUrl(url) {
        if (this.alive) try { if ((await this.act({type: 'url', url})).ok) return; } catch (e) { logError(e, 'Veno'); }
        await Gio.AppInfo.launch_default_for_uri_async(url, this.context?.() ?? null, null);
    }

    // Isi sebuah jendela. Hasil: {ok, text} bila gagal, atau {ok, id, title, isi, sisa, muat, image?, shot?}
    // image: potret yang memang perlu dikirim ke otak. shot: potret yang tersedia bila ternyata diperlukan. part: bagian yang diperbesar.
    async look(query, picture, cancel, part = null) {
        const windows = await this.windows();
        if (windows[0]?.id === undefined) return {ok: false, text: 'Ekstensi Veno di desktop masih versi lama. Minta pengguna keluar lalu masuk lagi ke sesinya.'};
        const r = await this.act({type: 'look', query}, cancel);
        if (!r.ok) return r;
        const w = JSON.parse(r.text);
        let image = null, view = {ada: false, isi: [], sisa: false}, fresh = false;
        try { if (w.path) image = screen.shrink(w.path, part); } catch (e) { logError(e, 'Veno'); }
        try { fresh = await screen.wake(); view = await screen.read(w, cancel); } catch (e) { logError(e, 'Veno'); }
        const parts = view.isi.filter(i => i.kotak), few = parts.length < 4 || parts.filter(i => !i.nama && i.jenis !== 'kolom').length > 2 || view.dok && !view.muat && view.web < 3; // daftarnya saja tidak cukup
        return {ok: true, id: w.id, app: windows.find(q => q.id === w.id)?.aplikasi ?? '', title: w.title, width: w.width, height: w.height, ...view, fresh, few, scale: image?.scale ?? 1, left: w.left ?? 0, top: w.top ?? 0, image: picture || few ? image : null, shot: image};
    }
    // Jendela untuk dibaca formulirnya. Lewat ekstensi, jadi izin di layar dan berhenti darurat tetap berlaku. Potretnya langsung dibuang.
    async page(query, cancel) {
        const r = await this.act({type: 'look', query}, cancel);
        if (!r.ok) return r;
        const w = JSON.parse(r.text);
        if (w.path) GLib.unlink(w.path);
        await screen.wake();
        return {ok: true, id: w.id, pid: w.pid, title: w.title};
    }
    form(w, ask, cancel) { return screen.form(w, ask, cancel); }
    // Hanya gerak tubuh: mendekat ke titik di jendela itu. Ekstensi versi lama mengabaikannya.
    lean(query, x, y) { this._ask({type: 'lean', query, x, y}); }
    _tell(method, args) { if (this.alive) this._call(method, args).catch(e => logError(e, 'Veno')); }
    say(text) { this._tell('Say', new GLib.Variant('(s)', [text])); }
    // ok: true, false, atau 'sebagian'.
    watch(on, ok = true) { if (!on && ok === 'sebagian') { this._ask({type: 'finish', state: ok}).then(done => { if (!done) this.watch(false, false); }); return; } this._tell('Watch', new GLib.Variant('(bb)', [on, ok])); }
    // Ekstensi versi lama belum mengenalnya sampai pengguna masuk lagi ke sesi; itu bukan kesalahan.
    stage(name) { if (this.alive) this._call('Stage', new GLib.Variant('(s)', [name])).catch(() => {}); }
    // Letak widget di jendela Veno, supaya tubuhnya bisa bermain di sana. Tidak ada isi yang dikirim.
    places(p) { if (this.alive) this._call('Places', new GLib.Variant('(s)', [JSON.stringify(p)])).catch(() => {}); }
    asked() { this._tell('Asked', null); }
    // Yang belum dikenal ekstensi versi lama dijawab false, bukan kesalahan.
    async _ask(action) { if (!this.alive) return false; try { return (await this._call('Do', new GLib.Variant('(s)', [JSON.stringify(action)])))[0]; } catch { return false; } }
    // Kepalanya mengucapkan satu potong suara; track dari pack() di lips.js. Hasil: kepalanya sudah keluar, jadi suaranya boleh dibunyikan bersamanya.
    speak(track) { return this._ask({type: 'speak', track}); }
    heard(at) { this._ask({type: 'heard', at}); } // detik yang sedang terdengar
    quiet() { this._ask({type: 'quiet'}); }
    hear(on, level = 0) { this._ask({type: 'hear', on, level}); } // mikrofonnya sedang mendengarkan; level: kerasnya suara, 0 sampai 1
    forget() { this._ask({type: 'forget'}); }
    done() { this._tell('Done', null); } // mouse pengguna dikembalikan
    // Tentakel membawa jendela Veno ke depan lagi, bila Veno sendiri yang tadi pindah ke aplikasi lain. Hasil: jadi kembali atau tidak.
    async back() { if (!this.alive) return false; try { return (await this._call('Back'))[0]; } catch { return false; } }
}

// Untuk contoh tampilan dan tes.
export class FakeDesktop {
    constructor() { this.alive = true; this.log = []; }
    async act(a) { this.log.push(a); return {ok: true, text: 'Beres.'}; }
    async windows() { return [{judul: 'Terminal', aplikasi: 'Terminal', workspace: 1, fokus: true, diciutkan: false}]; }
    async openUrl(url) { this.log.push({url}); }
    async look(query, picture, _cancel, part = null) {
        this.log.push({look: query, picture, ...part ? {part} : {}});
        const shot = {type: 'image/jpeg', data: 'QUJD', width: 400, height: 300, scale: .5};
        return {ok: true, id: 7, app: this.app ?? 'Contoh', title: 'Contoh', width: 800, height: 600, ada: true, sisa: false, fresh: false, few: false, scale: .5, muat: false, shot, image: picture ? shot : null,
            isi: this.isi ?? [{jenis: 'judul', nama: 'Formulir'}, {jenis: 'kolom', nama: 'Cari', nilai: 'lama', tanda: ['fokus'], kotak: [10, 20, 100, 30]}, {jenis: 'tombol', nama: 'Kirim', nilai: '', tanda: [], kotak: [120, 20, 60, 30]}, {jenis: 'kolom sandi', nama: 'Sandi', nilai: '', tanda: [], kotak: [10, 60, 100, 30]}]};
    }
    async page() { return {ok: true, id: 7, pid: 1, title: 'Contoh'}; }
    async form(_w, ask) { this.log.push({form: ask}); return {ada: true, situs: 'contoh.id', kolom: [], tombol: [], sisa: false, hasil: [], ...this.onForm?.(ask)}; }
    say(t) { this.log.push({say: t}); }
    watch(on, ok = true) { this.log.push({watch: on, ...ok === 'sebagian' ? {ok} : {}}); }
    async speak(track) { this.log.push({speak: track.seconds}); return this.visible ?? true; }
    heard(at) { this.log.push({heard: at}); }
    quiet() { this.log.push({quiet: true}); }
    hear(on, level = 0) { this.log.push({hear: on, level}); }
    forget() { this.log.push({forget: true}); }
    stage(name) { this.log.push({stage: name}); }
    places(p) { this.log.push({places: p}); }
    asked() {}
    done() { this.log.push({done: true}); }
    async back() { return this.returns ?? false; }
}
