// Mengunci mouse dan trackpad fisik selama Veno memegang kursornya. Papan ketik tidak pernah disaring.
// Perisai tak terlihat di atas layar menahan semuanya sebelum sampai ke jendela, karena GNOME meneruskan peristiwa ke aplikasi lebih dulu daripada ke saringan mana pun.
// Perisainya hanya terbuka selama Veno sendiri mengklik atau menggulir. Peristiwa milik Veno dikenali dari cap waktu yang ia kirim sendiri; sisanya berasal dari tangan pengguna.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const T = Clutter.EventType, HANDS = new Set([T.MOTION, T.BUTTON_PRESS, T.BUTTON_RELEASE, T.SCROLL, T.TOUCHPAD_PINCH, T.TOUCHPAD_SWIPE, T.TOUCHPAD_HOLD]);

export class Lock {
    // moved: dipanggil saat tangan pengguna menggeser kursornya. modal: dialog desktop muncul, jadi mouse harus dikembalikan.
    constructor(moved, modal) { Object.assign(this, {moved, modal, wall: null, id: 0, last: 0, mine: new Set(), down: new Set()}); }
    get on() { return !!this.id; }

    // Cap waktu untuk satu peristiwa buatan Veno. Tidak pernah sama dengan yang sebelumnya.
    stamp() {
        this.last = Math.max(GLib.get_monotonic_time(), this.last + 1);
        this.mine.add(this.last);
        if (this.mine.size > 400) this.mine.delete(this.mine.values().next().value);
        return this.last;
    }

    hold() {
        if (this.id) return;
        this.down.clear();
        this.wall = new St.Widget({name: 'veno-perisai', reactive: true, width: global.stage.width, height: global.stage.height});
        Main.layoutManager.uiGroup.add_child(this.wall);
        this.id = Clutter.Event.add_filter(global.stage, e => {
            try { return this._eat(e) ? Clutter.EVENT_STOP : Clutter.EVENT_PROPAGATE; } catch (err) { logError(err, 'Veno'); this.free(); return Clutter.EVENT_PROPAGATE; } // ragu-ragu: jangan sampai pengguna terkunci
        });
    }
    // Dibuka sesaat untuk klik Veno, lalu ditutup lagi.
    open(yes) { if (this.wall) this.wall.reactive = !yes; }
    free() { if (this.id) Clutter.Event.remove_filter(this.id); this.id = 0; this.wall?.destroy(); this.wall = null; }

    _eat(e) {
        const type = e.type();
        if (!HANDS.has(type) || this.mine.has(e.get_time_us())) return false;
        if (Main.modalCount > 0) { this.modal(); return false; }
        // Tombol yang sudah ditekan sebelum dikunci tetap boleh dilepas, supaya tidak ada seretan yang tersangkut.
        if (type === T.BUTTON_PRESS) this.down.add(e.get_button());
        if (type === T.BUTTON_RELEASE) return this.down.delete(e.get_button());
        if (type === T.MOTION) this.moved();
        return true;
    }
}
