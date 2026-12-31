// Jendela pratinjau: gjs -m gnome-extension/preview/preview.js
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Graphene from 'gi://Graphene';
import GObject from 'gi://GObject';
import Gst from 'gi://Gst?version=1.0';
import Gtk from 'gi://Gtk?version=4.0';
import {Head} from './head.js';
import {listen} from './lips.js';
import {Talk} from './talk.js';
import {Speaker} from './speaker.js';
import {voiceOf, quiet as quietVoice} from './voice.js';
import {parseCommand} from '../veno@venoslime/commands.js';
import {Symbiote, slits} from './symbiote.js';
import {Mass} from './mass.js';
import {draw, drawNest} from './mass-draw.js';
import {NEST} from './nest.js';
import {BODY} from './mood.js';
import {Reach} from './reach.js';
import {lines} from './lines.js';
import {Watcher} from './watcher.js';
import {Visit} from './visit.js';
import {next, urge} from './play.js';
import {TINT, tint} from './tint.js';

const W = 1010, HT = 590, SIDE = 290;
const veno = new Symbiote(620, 160), reach = new Reach(), mass = new Mass(veno), watcher = new Watcher(), talk = new Talk(), head = new Head(talk), speaker = new Speaker(veno, talk);
Gst.init(null);
const test = ARGV[0] === '--uji' ? ARGV[1] : null; // memencet semua tombolnya sendiri, memeriksa reaksinya, dan menyimpan potretnya ke folder ini; --uji <folder> 1/2 hanya separuh pertama kelompoknya; --uji <folder> "?Nama tombol,Nama lain" hanya memeriksa yang disebut; --uji <folder> "Nama tombol,Nama lain" hanya memencet yang disebut, masing-masing 7 detik; nama kosong berarti menunggu
const rect = (x, y, width, height) => new Graphene.Rect().init(x, y, width, height);
const point = (x, y) => new Graphene.Point().init(x, y);
const color = s => { const c = new Gdk.RGBA(); c.parse(s); return c; };
const pick = list => list[Math.floor(Math.random() * list.length)];

// Dua jendela tiruan yang saling menindih; tombolnya relatif terhadap jendela.
const make = {
    catatan: () => ({id: 1, name: 'Catatan', x: 90, y: 120, width: 430, height: 400, bg: color('#f4f4f2'), bar: color('#dcdcd8'), ink: color('#b9b9b4'), text: color('#2c2c2a'),
        buttons: [['Simpan', 24, 340], ['Kirim', 134, 340], ['Hapus', 244, 340]]}),
    terminal: () => ({id: 2, name: 'Terminal', x: 470, y: 190, width: 440, height: 370, bg: color('#24262b'), bar: color('#33363d'), ink: color('#555a64'), text: color('#e4e6ea'),
        buttons: [['Jalankan', 24, 310], ['Berhenti', 134, 310]]}),
    veno: () => ({id: 3, name: 'Veno', x: 560, y: 50, width: 390, height: 330, bg: color('#1d2030'), bar: color('#2b3047'), ink: color('#4a5476'), text: color('#e4e8f6'), buttons: [['Kirim', 24, 270]]}),
    peramban: () => ({id: 4, name: 'Peramban', x: 210, y: 90, width: 540, height: 420, bg: color('#ffffff'), bar: color('#c9d8ee'), ink: color('#b4c3d8'), text: color('#22324a'), buttons: [['Cari', 24, 360]]}),
};
// Warna yang sedang dipakai Veno di desktop, bila sudah terpasang.
const mine = () => { try { return new Gio.Settings({settings_schema: Gio.SettingsSchemaSource.new_from_directory(`${GLib.get_user_data_dir()}/veno-app/apps/gnome/schemas`, null, false).lookup('io.github.irfanulala.veno', false)}).get_string('body-color'); } catch { return 'biru'; } };
let color0 = mine(), route = null, follow = false, task = null;
let windows = [make.catatan, make.terminal, make.veno].map(f => Object.assign(f(), {ox: 0, oy: 0, vx: 0, vy: 0, size: 1, closing: false}));
const wall = color('#6d8799'), red = color('#c9544d'), idle = color('#8f9aa8'), hot = color('#e0a030'), white = color('#ffffff');
let hour = null, hearing = false; // jam tiruan, dan sedang mendengarkan
const CARD = {x: 24, y: 150, width: 342, height: 92};
// Jendela Veno dengan kartu izinnya, selama tahapnya menunggu izin.
const home = () => { const w = watcher.on && watcher.stage === 'izin' ? windows.find(w => w.id === 3 && !w.closing) : null; if (!w) return null; const r = area(w); return {id: 3, rect: r, places: {kartu: {x: r.x + CARD.x, y: r.y + CARD.y, width: CARD.width, height: CARD.height}}}; };
let texture = null, spot = null, back = null, front = null, grown = -1, pointer = [-999, -999], cost = 0, drawCost = 0;

const area = w => ({x: w.x + w.ox, y: w.y + w.oy, width: w.width, height: w.height});
const closeAt = w => [w.x + w.ox + w.width - 20, w.y + w.oy + 17];
const buttonAt = (w, b) => [w.x + w.ox + b[1] + 48, w.y + w.oy + b[2] + 17];
const find = q => windows.findLast(w => !w.closing && (!q || w.name.toLowerCase().includes(q)));
const upload = o => { const px = tint(o.px, color0, o.keep) ?? o.px; return Gdk.MemoryTexture.new(o.width, o.height, Gdk.MemoryFormat.R8G8B8A8_PREMULTIPLIED, new GLib.Bytes(new Uint8Array(px.buffer, px.byteOffset, o.width * o.height * 4)), o.width * 4); };

const Stage = GObject.registerClass(class Stage extends Gtk.Widget {
    _text(s, text, x, y, c) {
        s.save(); s.translate(point(x, y)); s.append_layout(this.create_pango_layout(text), c); s.restore();
    }

    vfunc_snapshot(s) {
        s.append_color(wall, rect(0, 0, this.get_width(), this.get_height()));
        for (const w of windows) {
            const {x, y, width, height} = area(w);
            s.save();
            if (w.size < 1) { // jendela yang ditutup diremas menjadi kecil
                s.translate(point(x + width / 2, y + height / 2)); s.scale(w.size, w.size); s.translate(point(-x - width / 2, -y - height / 2));
            }
            s.append_color(w.bg, rect(x, y, width, height));
            s.append_color(w.bar, rect(x, y, width, 34));
            this._text(s, w.name, x + 14, y + 8, w.text);
            s.append_color(red, rect(x + width - 28, y + 9, 16, 16));
            for (let i = 0; i < 6; i++) s.append_color(w.ink, rect(x + 24, y + 58 + i * 26, width * (.5 + .35 * Math.abs(Math.sin(i * 2.3))), 8));
            for (const b of w.buttons) {
                const on = b[3] > GLib.get_monotonic_time() ? 1 : 0;
                s.append_color(on ? hot : idle, rect(x + b[1], y + b[2] + 2 * on, 96, 34 - 2 * on));
                this._text(s, b[0], x + b[1] + 14, y + b[2] + 8 + on, white);
            }
            if (w.id === 3 && home()) {
                s.append_color(hot, rect(x + CARD.x, y + CARD.y, CARD.width, CARD.height)); s.append_color(w.bar, rect(x + CARD.x + 2, y + CARD.y + 2, CARD.width - 4, CARD.height - 4));
                this._text(s, 'Veno minta izin menjalankan perintah', x + CARD.x + 14, y + CARD.y + 12, white);
                for (const [i, t] of ['Izinkan', 'Tolak'].entries()) { s.append_color(i ? idle : hot, rect(x + CARD.x + 14 + i * 106, y + CARD.y + 46, 96, 32)); this._text(s, t, x + CARD.x + 30 + i * 106, y + CARD.y + 53, white); }
            }
            s.restore();
        }
    }
});

// Lapisan Veno berada di atas semuanya dan tembus klik.
const Skin = GObject.registerClass(class Skin extends Gtk.Widget {
    vfunc_snapshot(s) {
        const t0 = GLib.get_monotonic_time();
        const at = (veno.ruin ?? veno.nest)?.place({x: 0, y: 0, width: this.get_width(), height: this.get_height()});
        if (back) s.append_texture(back, rect(at.left, at.top, NEST, NEST));
        if (texture) s.append_texture(texture, rect(spot.x, spot.y, spot.width, spot.height)); // badan dan tentakel satu gambar
        if (front) s.append_texture(front, rect(at.left, at.top, NEST, NEST));
        drawCost += ((GLib.get_monotonic_time() - t0) / 1000 - drawCost) * .1;
    }
});

const app = new Gtk.Application({application_id: 'local.veno.preview'});
app.connect('activate', () => {
    const css = new Gtk.CssProvider();
    css.load_from_string('.ucapan { background: #0b0c12; color: #eef1f8; border: 1px solid #4a5f92; border-radius: 9px; padding: 6px 11px; font-weight: 600; }');
    Gtk.StyleContext.add_provider_for_display(Gdk.Display.get_default(), css, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
    const win = new Gtk.ApplicationWindow({application: app, title: 'Pratinjau Veno', default_width: W + SIDE, default_height: HT + 90});
    const stage = new Stage({hexpand: true, vexpand: true, focusable: true});
    const field = new Gtk.Fixed(), air = new Gtk.Fixed({can_target: false});
    const entry = new Gtk.Entry({placeholder_text: 'Ketik di sini…', width_request: 320});
    const bubble = new Gtk.Label({css_classes: ['ucapan'], visible: false});
    field.put(entry, 0, 0); air.put(bubble, 0, 0);
    const layers = new Gtk.Overlay({child: stage, overflow: Gtk.Overflow.HIDDEN});
    for (const w of [field, new Skin({can_target: false}), air]) layers.add_overlay(w);
    const order = new Gtk.Entry({placeholder_text: 'Beri perintah: tekan simpan · fokus terminal · tutup catatan · buka catatan · katakan halo · tidur', margin_start: 10, margin_end: 10, margin_top: 8});
    const info = new Gtk.Label({margin_top: 6, margin_bottom: 8, wrap: true});
    const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL});
    for (const w of [layers, order, info]) box.append(w);
    const side = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 4, margin_top: 10, margin_bottom: 10, margin_start: 10, margin_end: 10});
    const all = new Gtk.Box(); box.hexpand = true; all.append(box); all.append(new Gtk.ScrolledWindow({child: side, width_request: SIDE, hscrollbar_policy: Gtk.PolicyType.NEVER}));
    win.set_child(all);

    // Kabar tentang sarangnya.
    const NEWS = {
        robek: ['Lepaskan sarang kita!', 'Jangan sentuh itu!'], runtuh: ['Rumah kita!', 'Kita akan ingat ini.'], tambal: ['Utuh lagi.'],
        hilang: ['Siapa yang merusak rumah kita?', 'Sarang kita... hilang?'], rusak: ['Ada yang menyentuh sarang kita.']};
    let hush = 0, stirred = false, tearing = null, swipe = 0;
    const room = () => ({x: 0, y: 0, width: stage.get_width() || W, height: stage.get_height() || HT});
    const tear = (x, y) => { // Ctrl + gesek di sarang
        const n = veno.tear(tearing.x, tearing.y, x, y, room());
        tearing.moved += Math.hypot(x - tearing.x, y - tearing.y); tearing.x = x; tearing.y = y;
        if (n && veno.rage > 0 && veno.t > swipe && reach.arms.length < 2) { // menggertak: sambarannya berhenti sebelum kursor
            swipe = veno.t + .8;
            reach.strike(veno.x + (x - veno.x) * .72, veno.y + (y - veno.y) * .72);
        }
    };
    let mute = 0, shown = 0, was = veno.mode;
    const say = text => { bubble.label = text; bubble.visible = true; mute = veno.t + 3; };
    const work = () => { veno.sleeping = false; veno.work = veno.t + 1.4; };
    const hit = (x, y) => { // apa yang ada di titik ini?
        for (const w of windows.toReversed()) {
            const r = area(w);
            if (w.closing || x < r.x || y < r.y || x > r.x + r.width || y > r.y + r.height) continue;
            const [cx, cy] = closeAt(w);
            if (Math.abs(x - cx) < 11 && Math.abs(y - cy) < 11) return {w, close: true};
            const b = w.buttons.find(q => { const [bx, by] = buttonAt(w, q); return Math.abs(x - bx) < 48 && Math.abs(y - by) < 17; });
            return {w, b};
        }
        return {};
    };
    const press = b => { b[3] = GLib.get_monotonic_time() + 350000; };
    const yank = (w, f) => { const r = area(w), dx = veno.x - r.x - r.width / 2, dy = veno.y - r.y - r.height / 2, d = Math.hypot(dx, dy) || 1; w.vx += dx / d * f; w.vy += dy / d * f; };
    const raise = w => { windows = [...windows.filter(q => q !== w), w]; };
    const confirmClose = w => {
        const d = new Gtk.AlertDialog({message: `Tutup jendela ${w.name}?`, detail: 'Kita akan meremasnya.', buttons: ['Batal', 'Tutup'], cancel_button: 0, default_button: 0});
        d.choose(win, null, (_d, res) => {
            let yes = false;
            try { yes = d.choose_finish(res) === 1; } catch { /* dialog ditutup: anggap batal */ }
            if (!yes) return veno.mood.feel('capek', 2.5), say('Hmm. Kita masih lapar.');
            close(w);
        });
    };
    const close = w => {
        if (w.closing) return;
        work(); say(pick(['Kita remukkan.', 'Kita lapar. Jendela ini milik kita.']));
        const r = area(w);
        const live = {get x() { return w.x + w.ox; }, get y() { return w.y + w.oy; }, width: r.width, height: r.height};
        reach.seize(live, () => { yank(w, 260); reach.strike(...closeAt(w), () => { w.closing = true; }); }, 1);
    };
    const run = text => {
        const words = text.trim().match(/^(?:katakan|ucapkan) (.+)$/is); if (words) { speech(words[1], 'id'); return true; }
        const m = text.trim().toLowerCase().match(/^(?:tekan|klik|pencet) (.+)$/);
        if (m) {
            for (const w of windows.toReversed()) {
                const b = w.buttons.find(q => q[0].toLowerCase() === m[1]);
                if (!b || w.closing) continue;
                work(); say(pick(['Kita tekan.', 'Mudah.']));
                raise(w);
                reach.strike(...buttonAt(w, b), () => press(b));
                return true;
            }
            veno.mood.feel('bingung', 2.5); say('Tombol itu tidak ada.'); return false;
        }
        const c = parseCommand(text);
        if (!c) { veno.mood.feel('bingung', 2.5); say('Hah? Kita tidak paham.'); return false; }
        if (c.type === 'sleep') { veno.sleeping = true; say('Jangan ganggu kita.'); return true; }
        if (c.type === 'wake') { veno.sleeping = false; say('Kita bangun.'); return true; }
        if (c.type === 'open') {
            if (!make[c.query]) { say('Di pratinjau ini cuma ada catatan, terminal, veno, dan peramban.'); return false; }
            const old = find(c.query);
            if (old) return run(`fokus ${c.query}`);
            const w = Object.assign(make[c.query](), {ox: 0, oy: 0, vx: 0, vy: 0, size: .05, closing: false});
            work(); say('Kita muntahkan kembali.');
            reach.strike(w.x + w.width / 2, w.y + w.height / 2, () => { windows.push(w); });
            return true;
        }
        if (c.type === 'workspace') { say('Workspace hanya ada di desktop asli.'); return false; }
        const w = find(c.query);
        if (!w) { veno.mood.feel('bingung', 2.5); say('Jendela itu tidak ada.'); return false; }
        if (c.type === 'close') { confirmClose(w); return true; }
        work(); say(pick(['Kemari.', 'Kita tarik ke depan.']));
        reach.seize({get x() { return w.x + w.ox; }, get y() { return w.y + w.oy; }, width: w.width, height: w.height}, () => { raise(w); yank(w, 420); });
        return true;
    };
    // Panel: semua yang bisa dilakukan Veno, satu tombol satu reaksi. Tiap tombol: [nama, yang dikerjakan, tanda reaksinya terlihat, paling lama berapa detik menurut waktu Veno].
    const buttons = [], fresh = o => Object.assign(o, {ox: 0, oy: 0, vx: 0, vy: 0, size: .05, closing: false});
    const button = (kind, [name, f, sees, most = 14], keep = false) => { const b = new Gtk.Button({label: name}), press = () => { if (!keep) quietly(); hush = 0; f(); }; b.connect('clicked', press); buttons.push({kind, name, sees, most, press: () => b.emit('clicked')}); return b; };
    const group = (title, list, keep = false) => {
        side.append(new Gtk.Label({label: title, xalign: 0, margin_top: 8, css_classes: ['heading']}));
        const flow = new Gtk.FlowBox({selection_mode: Gtk.SelectionMode.NONE, max_children_per_line: 3, min_children_per_line: 2, column_spacing: 4, row_spacing: 4});
        for (const one of list) flow.append(button(title, one, keep));
        side.append(flow);
    };
    let script = null; // yang sedang diketikkan sendiri
    const free = () => { task = null; script = null; veno.typing = -9; veno.dodge = null; /* perintah didahulukan daripada menunggui tulisan */ if (watcher.on) watcher.stop(); watcher.result = null; hearing = false; watcher.listen(false); route = null; follow = false; veno.rage = 0; veno.sleeping = false; veno.food = null; veno._leave(9); veno.mode = 'roam'; veno.left = 30; veno.rect = null; };
    // Tanda akhirnya tetap diperagakan walau tidak ada tugas yang sedang berjalan.
    const halt = (ok = true) => { task = null; if (!watcher.on) phase('jawab'); const secs = watcher.t, last = watcher.stop(ok); veno.watching = false; veno.mood.remember(ok, secs); say(last ?? (ok === 'sebagian' ? 'Belum tuntas.' : pick(lines('id', ok ? 'selesai' : 'gagal')))); };
    const phase = name => { route = null; hearing = false; watcher.listen(false); follow = false; veno.sleeping = false; if (!watcher.on) watcher.start(); watcher.stage = name; bubble.visible = false; mute = 0; };
    const bring = name => { // ditarik ke depan, atau dibuka dari tengah layar
        const w = find(name);
        work(); say(pick(lines('id', w ? 'tarik' : 'buka')));
        if (w) reach.seize({get x() { return w.x + w.ox; }, get y() { return w.y + w.oy; }, width: w.width, height: w.height}, () => { raise(w); yank(w, 260); });
        else reach.strike(480, 300, () => { const o = fresh(make[name]()); windows.push(o); reach.seize(o, null); });
    };
    const walk = (...points) => { free(); const {width: w, height: h} = room(); route = points.map(([x, y]) => [x * w, y * h]); };
    const visit = (kind, wall = false) => { free(); if (!wall && !windows.some(w => !w.closing)) windows.push(fresh(make.catatan())); veno.act = new Visit({...veno.world, rects: windows.filter(w => !w.closing).toReversed().map(w => ({id: w.id, ...area(w)})), kinds: [kind]}, veno.spine[2], null, Math.random, null, wall); };
    const FULL = [[0, () => { const w = find('veno'); if (w) raise(w); phase('pikir'); }], [6, () => { phase('cari'); bring('peramban'); }], [10, () => phase('baca')], [15, () => phase('pikir')], [19, () => phase('perintah')], [23, () => phase('tulis')], [26, () => phase('layar')], [30, () => phase('jawab')], [34, () => bring('veno')], [36.5, () => halt()]];
    // Berbicara: suaranya disiapkan dulu, kepalanya keluar, lalu suara dan mulutnya jalan bersama. Letak yang terdengar ditanyakan ke pemutarnya.
    let player = null, making = null;
    const silence = () => { making?.cancel(); making = null; player?.set_state(Gst.State.NULL); player = null; };
    // Hasil: tadi memang sedang berbicara atau menyiapkan suaranya.
    const quietly = () => { const was = !!making || speaker.busy; if (making) { bubble.visible = false; mute = 0; } silence(); speaker.stop(); return was; };
    const speech = async (text, lang) => {
        silence(); if (speaker.busy) speaker.hush(60); task = null; // kepalanya yang masih di luar menunggu, lalu langsung menyambung
        const cancel = making = new Gio.Cancellable();
        say('Menyiapkan suara…'); mute = Infinity; GLib.idle_add(GLib.PRIORITY_LOW, () => { head.ready(); return GLib.SOURCE_REMOVE; });
        let voice = null;
        try { voice = await voiceOf(text, lang, cancel); } catch (e) { if (cancel.is_cancelled()) return; making = null; speaker.stop(); say(`Suaranya gagal: ${e.message}`); return; }
        if (making !== cancel) return;
        making = null; bubble.visible = false; mute = 0;
        const play = player = Gst.ElementFactory.make('playbin', null); let over = false;
        play.uri = Gio.File.new_for_path(voice.path).get_uri(); if (test) { play.audio_sink = Gst.ElementFactory.make('fakesink', null); play.audio_sink.sync = true; } // pengujian tidak bersuara
        play.set_state(Gst.State.PAUSED); free();
        speaker.say(listen(voice.pcm, voice.rate), {
            begin: () => play.set_state(Gst.State.PLAYING),
            clock: () => {
                if (over || player !== play) return null;
                const bus = play.get_bus(); if (bus.pop_filtered(Gst.MessageType.EOS | Gst.MessageType.ERROR)) { over = true; return null; }
                const [ok, at] = play.query_position(Gst.Format.TIME); return ok ? at / 1e9 : 0;
            },
            end: () => { if (player === play) silence(); }});
    };
    const spoken = () => talk.phase === 'bicara' && talk.jaw > .15, shows = name => () => watcher.prop?.name === name && watcher.prop.ready, feels = (...names) => () => names.includes(veno.mood.name), moved = far => s => Math.hypot(veno.x - s.x, veno.y - s.y) > far, ahead = id => () => windows.at(-1).id === id && windows.at(-1).size >= 1;
    group('Berbicara', [['🗣 Berbicara', () => speech('Kita adalah Veno. Dengarkan baik-baik. Semua pekerjaanmu sudah kita periksa, dan ada satu kesalahan besar di sana. Tenang saja. Kita bisa memperbaikinya sekarang juga. Mau kita mulai?', 'id'), spoken, 60],
        ['Bahasa Inggris', () => speech('We are Veno. Listen closely. We have checked all of your work, and there is one big mistake in there. Relax. We can fix it right now. Shall we begin?', 'en'), spoken, 60],
        ['Berhenti bicara', () => { if (!quietly()) { veno.sleeping = false; veno.mood.feel('bingung', 2.5); say('Kita sudah diam.'); } }, s => s.head ? !talk.on : veno.mood.name === 'bingung' && bubble.visible]], true);
    const stage1 = (n, k) => [n, () => { task = null; phase(k); }, shows(k)];
    group('Bekerja', [['▶ Tugas lengkap', () => { task = {from: veno.t, left: [...FULL]}; }, s => { if (watcher.prop?.ready) s.seen.add(watcher.prop.name); return s.seen.has('selesai') && ['pikir', 'cari', 'baca', 'perintah', 'tulis', 'layar', 'jawab'].every(k => s.seen.has(k)); }, 60],
        stage1('Berpikir', 'pikir'), stage1('Membaca', 'baca'), stage1('Mencari', 'cari'), stage1('Menulis', 'tulis'), stage1('Perintah', 'perintah'), stage1('Menjawab', 'jawab'), stage1('Meringkas', 'ringkas'), stage1('Kendalikan layar', 'layar'),
        ['Minta izin', () => { task = null; phase('izin'); say(watcher.ask()); }, s => (s.said ||= bubble.visible) && (shows('izin')() || !!veno.act?.home)],
        ['Buka peramban', () => bring('peramban'), ahead(4)], ['Kembali ke Veno', () => bring('veno'), ahead(3)],
        ['Selesai', () => halt(), shows('selesai')], ['Selesai sebagian', () => halt('sebagian'), shows('sebagian')], ['Gagal', () => halt(false), shows('gagal')]]);
    group('Mendengarkan dan izin', [['👂 Mendengarkan', () => { const on = !hearing; free(); veno.pause = 1; hearing = on; watcher.listen(on); if (!on) say('Kita berhenti mendengarkan.'); }, s => s.hearing ? !hearing && !watcher.prop : shows('dengar')()],
        ['Tunjuk kartu izin', () => { task = null; const w = find('veno'); if (w) raise(w); else windows.push(fresh(make.veno())); phase('izin'); watcher.card = true; }, () => veno.act?.home && veno.act.attached, 25]]);
    group('Ingatan dan waktu', [['Gagal 3 kali', () => { free(); for (let i = 0; i < 3; i++) veno.mood.remember(false); }, feels('sedih')], ['Tugas besar beres', () => { free(); veno.mood.remember(true, 300); }, feels('bangga')],
        ['Lupakan semuanya', () => { free(); veno.mood.forget(); veno.news = 'lupa'; }, s => (s.said ||= bubble.visible) && feels('bingung')()],
        ['Larut malam', () => { free(); hour = 1; veno.mood.night = false; veno.mood.left = 0; say('Pukul 01.00'); }, feels('menguap')], ['Siang', () => { free(); hour = 12; veno.mood.night = true; veno.mood.left = 0; say('Pukul 12.00'); }, feels('meregang')],
        ['Kembali ke laptop', () => { free(); veno.bond.greet(veno, 'kembali'); }, s => (s.said ||= bubble.visible) && feels('meregang')()]]);
    const slip = () => { // dua jendela berdampingan dengan celah sempit di antaranya
        for (const [id, f] of [[1, make.catatan], [2, make.terminal]]) if (!windows.some(w => w.id === id && !w.closing)) windows.push(fresh(f()));
        windows = windows.filter(w => w.id < 3 && !w.closing); for (const w of windows) { const x = w.id === 1 ? 70 : 548, y = 110; w.ox += w.x - x; w.oy += w.y - y; w.x = x; w.y = y; }
        free(); veno.slip(slits(windows, room())[0]); // cara yang sama dengan di desktop
    };
    group('Berjalan', [['Selip di celah', slip, () => { const c = veno.spine[2]; return !!veno.slit && Math.abs(c.x - 524) < 34 && c.y > 170 && c.y < 420; }, 30], ['Lewati jendela', () => walk([.1, .92], [.3, .5], [.6, .55], [.8, .4], [.9, .85]), moved(250), 25], ['Susuri tepi layar', () => walk([.5, .97], [.97, .9], [.97, .1], [.5, .03], [.03, .1], [.03, .9]), moved(250), 25],
        ['Ikuti mouse', () => { free(); follow = true; say('Gerakkan mouse. Kita ikuti.'); if (test) pointer = veno.x > 500 ? [120, 420] : [860, 420]; }, () => Math.hypot(veno.x - pointer[0], veno.y - pointer[1]) < 90, 25],
        ['Bebas', () => { free(); veno.next = .3; }, moved(40), 25], ['Ke sarang', () => { free(); veno.goHome(); say(veno.nest ? 'Kita pulang.' : 'Kita buat sarang dulu.'); }, () => veno.mode === 'nest' && veno.nest?.grow >= 1, 60],
        ['Telan sarang', () => { if (veno.nest?.grow >= 1) { route = null; follow = false; veno.eat(); } else { free(); veno.goHome(); say('Sarangnya belum jadi. Kita buat dulu.'); } }, s => s.nest ? veno.mode === 'eat' : bubble.visible]]);
    // Mengetik sungguhan di kolom catatan, huruf demi huruf, supaya reaksinya bisa dilihat tanpa mengetik sendiri. kind: keusilan yang diminta.
    const write = kind => {
        const w = find('catatan'); if (w) raise(w); else windows.push(fresh(make.catatan()));
        free(); entry.text = ''; script = {left: [...'Hari ini kita menulis bersama Veno, huruf demi huruf.'], kind, next: veno.t + (w ? .1 : .8)};
    };
    const prank = kind => () => reach.trick === kind && reach.arms.some(q => (q.tag === 'usil' || q.tag === 'cover') && q.phase === 'hold');
    group('Saat mengetik', [['⌨ Mengetik bersama', () => write(null), () => reach.pranks > 0 && reach.arms.some(q => q.tag === 'under' && q.phase === 'hold'), 20], ...[['Mencolek', 'colek'], ['Menghadang', 'hadang'], ['Menelusuri', 'telusur'], ['Mengerumuni', 'kerumun']].map(([n, k]) => [n, () => write(k), prank(k), 20])]);
    const attached = () => veno.act?.attached;
    group('Di jendela terdepan', [['Menempel', 'tempel'], ['Mengetuk', 'ketuk'], ['Bergantung', 'gantung'], ['Mencengkeram', 'cengkeram'], ['Memanjat', 'panjat']].map(([n, k]) => [n, () => visit(k), () => veno.act?.kind === k && attached(), 30]));
    group('Di batas layar', [['Bersandar', 'tempel'], ['Bergantung', 'gantung'], ['Mencengkeram', 'cengkeram']].map(([n, k]) => [n, () => visit(k, true), () => veno.act?.kind === k && attached(), 30]));
    group('Lainnya', [['Makan', () => { const {width: w, height: h} = room(); free(); veno.feed(w * (.15 + .7 * Math.random()), h * (.15 + .7 * Math.random())); }, s => { s.food ||= !!veno.food; return s.food && !veno.food && veno.mood.name === 'senang'; }, 20],
        ['Tidur / bangun', () => { const on = !veno.sleeping; free(); veno.sleeping = on; say(pick(lines('id', on ? 'tidur' : 'bangun'))); }, s => s.sleeping ? veno.mood.name === 'meregang' : veno.mood.name === 'tidur' && veno.curl > .8],
        ['Mengamuk', () => { free(); veno.lash(); reach.thrash(veno, 2, 230); }, () => veno.mood.name === 'marah' && reach.arms.length > 0], ['Kaget', () => { free(); veno.flinch = .22; veno.fear = 1.6; veno.away = [Math.random() < .5 ? -.7 : .7, .7]; }, feels('kaget')],
        ['Menyapa', () => { free(); veno.bond.greet(veno, 'kembali'); }, s => (s.said ||= bubble.visible) && feels('meregang')()], ['Kegelian', () => { free(); veno.bond.tickle(veno); }, feels('geli')]]);
    group('Suasana hati', Object.keys(BODY).map(n => [n[0].toUpperCase() + n.slice(1), () => { free(); veno.mood.feel(n, 6); }, feels(n)]));
    const shade = () => { let n = 0; const c = [0, 0, 0]; for (let i = 0; i < spot.px.length; i += 4) if (spot.px[i + 3] > 250) { n++; for (const k of [0, 1, 2]) c[k] += spot.px[i + k]; } return c.map(v => v / n); }; // warna rata-rata badannya
    group('Warna', [color0, ...['biru', ...Object.keys(TINT)].filter((n, i, all) => n !== color0 && all.indexOf(n) === i)].map(n => [n[0].toUpperCase() + n.slice(1), () => { color0 = n; grown = -1; veno.sleeping = false; veno.mood.feel('bangga', 2); }, s => color0 === n && (s.color === n || Math.max(...shade().map((v, i) => Math.abs(v - s.shade[i]))) > 2)]), true);
    side.append(new Gtk.Label({label: 'Dengan mouse', xalign: 0, margin_top: 8, css_classes: ['heading']}));
    side.append(new Gtk.Label({xalign: 0, wrap: true, css_classes: ['caption'], label: ['Seret badannya: ia meronta dan berpegangan. Lepas sambil mengayun: terlempar.', 'Putar mouse mengelilinginya: ia mengajak main dan mengejar.', 'Gerakkan mouse cepat ke arahnya: kaget. Terlalu sering: merajuk.', 'Diamkan mouse di atasnya: malu. Diamkan di dekatnya: dicolek.', 'Gulir di atas badannya: kegelian.', 'Klik kanan: beri makan.', 'Klik jendela: jendelanya maju, dan ia menyusul.', 'Ctrl+klik: tentakelnya menyambar titik itu.', 'Ctrl+seret di sarangnya: merobek.', 'Ketik di jendela Catatan: tentakelnya ikut mengetik, lalu menutupi.'].map(t => `• ${t}`).join('\n')}));
    const goal = veno._goal.bind(veno);
    veno._goal = world => {
        if (follow && pointer[0] > -900 && !veno.food) return pointer;
        if (route?.length && !veno.food) { const h = veno.trail?.[0] ?? veno.spine[0]; if (Math.hypot(route[0][0] - h.x, route[0][1] - h.y) < 48) route.shift(); if (route.length) return route[0]; route = null; }
        return goal(world);
    };
    order.connect('activate', () => { if (run(order.text)) order.text = ''; });

    // Hanya letak tulisan yang diteruskan ke Veno, bukan isinya.
    const noticed = () => {
        const inner = entry.get_delegate(), length = entry.text_length;
        if (!length || veno.sleeping) return;
        const [a] = inner.compute_cursor_extents(0), [b] = inner.compute_cursor_extents(inner.get_position());
        const [, p] = inner.compute_point(stage, point(a.get_x(), a.get_y())), [, q] = inner.compute_point(stage, point(b.get_x(), b.get_y()));
        const left = windows.find(w => w.id === 1).x + 30;
        veno.type(q.x, q.y, Math.max(left, p.x));
        veno.curious = true; const before = reach.pranks;
        reach.typed({x: Math.max(left, p.x), y: q.y, w: Math.max(0, q.x - Math.max(left, p.x)), h: b.get_height()}, veno.spine[3]);
        if (reach.pranks > before) { veno.mood.feel('usil', 2.6); if (Math.random() < .5) say(pick(['Kita bosan.', 'Tulis tentang kita.', 'Lama sekali mengetiknya.'])); }
    };
    entry.connect('changed', noticed);

    const motion = new Gtk.EventControllerMotion({propagation_phase: Gtk.PropagationPhase.CAPTURE});
    motion.connect('motion', (_c, x, y) => { pointer = [x, y]; if (tearing) tear(x, y); if (veno.grab) { veno.grab.x = x; veno.grab.y = y; } });
    layers.add_controller(motion);
    const wheel = new Gtk.EventControllerScroll({flags: Gtk.EventControllerScrollFlags.VERTICAL});
    wheel.connect('scroll', () => { const near = Math.hypot(veno.x - pointer[0], veno.y - pointer[1]) < 60; if (near) veno.bond.tickle(veno); return near; });
    layers.add_controller(wheel);
    const click = new Gtk.GestureClick({button: 0});
    click.connect('pressed', (c, _n, x, y) => {
        stage.grab_focus();
        if (c.get_current_button() !== 1) { veno.feed(x, y); return; }
        const act = () => { const {w, b, close: shut} = hit(x, y); if (shut) confirmClose(w); else if (b) press(b); };
        if (c.get_current_event_state() & Gdk.ModifierType.CONTROL_MASK) { // perintah: kerjakan di sini; digesek di sarang: merobek
            const order = () => { work(); reach.strike(x, y, act); };
            if (veno.nest && veno.nest.near(x, y, room()) < 14) tearing = {x, y, moved: 0, order}; else order();
            return;
        }
        if (veno.grabAt(x, y)) return;
        act();
        const {w} = hit(x, y);
        if (w) raise(w);
        if (!veno.sleeping && !reach.busy && Math.random() < .2) reach.strike(x, y); // sesekali iseng
    });
    const drop = () => { if (veno.grab) veno.release(); tearing = null; };
    click.connect('released', () => { if (tearing && tearing.moved < 6) tearing.order(); drop(); }); click.connect('cancel', drop);
    layers.add_controller(click);
    const keys = new Gtk.EventControllerKey();
    keys.connect('key-pressed', (_c, k) => {
        if (k === Gdk.KEY_space) veno.sleeping = !veno.sleeping;
        else if (k === Gdk.KEY_b) { veno.lash(); reach.thrash(veno, 2, 230); }
        else if (k === Gdk.KEY_n) { if (veno.mode === 'nest') veno.eat(); else veno.goHome(); }
        else if (k === Gdk.KEY_e) { const all = Object.keys(BODY); veno.mood.feel(all[shown = (shown + 1) % all.length], 4); }
        else if (k === Gdk.KEY_h) veno.bond.greet(veno, 'kembali');
        else if (k === Gdk.KEY_Escape) win.close();
        else return false;
        return true;
    });
    stage.add_controller(keys); // hanya saat tidak sedang mengetik

    let frame = 0;
    const skin = field.get_next_sibling();
    let since = GLib.get_monotonic_time(), owed = 0;
    // Mengalah kepada GTK, supaya tiap gambar sempat tampil. Bila sebuah gambar lebih lama dari 40 ms, geraknya mengejar waktu sebenarnya, jadi tidak pernah menjadi gerak lambat.
    const tick = GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, 40, () => {
        const t0 = GLib.get_monotonic_time(); owed = Math.min(120, owed + (t0 - since) / 1000); since = t0;
        for (let first = true; first || owed >= 40; first = false, owed = Math.max(0, owed - 40)) move();
        paint(t0);
        return GLib.SOURCE_CONTINUE;
    });
    const move = () => {
        for (const w of windows) {
            w.vx += (-w.ox * 90 - w.vx * 11) * .04; w.vy += (-w.oy * 90 - w.vy * 11) * .04;
            w.ox += w.vx * .04; w.oy += w.vy * .04;
            w.size = w.closing ? w.size - .12 : Math.min(1, w.size + .12);
        }
        windows = windows.filter(w => w.size > 0);
        const note = windows.find(w => w.id === 1);
        entry.visible = !!note && note.size >= 1;
        if (entry.visible) field.move(entry, note.x + note.ox + 24, note.y + note.oy + 230);
        if (script && veno.t >= script.next && entry.visible) { // satu huruf, dengan jeda yang tidak sama seperti orang mengetik
            const ch = script.left.shift(); if (!ch) script = null; else { entry.insert_text(ch, -1, entry.text_length); entry.set_position(-1); noticed(); script.next = veno.t + (ch === ' ' ? .3 : .12 + .14 * Math.random()); }
            if (script?.kind) { reach.tease = 9; const arm = reach.arms.find(q => q.tag === 'under' && q.phase === 'hold'); if (arm && !reach.arms.some(q => q.tag === 'usil' || q.tag === 'cover')) { reach.prank(arm.side, script.kind); script.kind = null; } }
        }
        while (task?.left.length && veno.t - task.from >= task.left[0][0]) { const now = task; now.left.shift()[1](); if (task === null && now.left.length) task = now; }
        speaker.before(room(), !!watcher.result && !talk.on); watcher.still = !!speaker.spot;
        if (follow || route || veno.slit) { veno.pause = 0; veno.walk = 9; veno.next = 9; veno.left = Math.max(veno.left, 9); }
        const now = new Date(); veno.mood.hour = hour ?? now.getHours() + now.getMinutes() / 60;
        if (hearing) { const s = veno.t, on = Math.sin(s * .9) > -.45; watcher.listen(true, on ? .25 + .6 * Math.abs(Math.sin(s * 7.3) * Math.sin(s * 2.9)) : .02); } // suara orang tiruan: beberapa kata, lalu jeda
        watcher.card = watcher.stage === 'izin' && watcher.on && urge(home(), veno); veno.plan = watcher.card ? world => next(home, 'izin', veno, world, Math.random) : null; watcher.roams = watcher.card;
        veno.watching = watcher.on;
        if (watcher.on) { const text = watcher.step(.04); if (text) say(text); if (!watcher.still && !veno.sleeping && !veno.grab && !veno.food && !veno.bond.busy) { veno.attend(); veno.mood.feel(watcher.mood, .3); } }
        if (watcher.showing) watcher.act(veno, room(), .04);
        veno.step(.04, {pointer: follow ? [-999, -999] : pointer, rects: windows.toReversed().map(w => ({id: w.id, ...area(w)})), bounds: {x: 0, y: 0, width: stage.get_width() || W, height: stage.get_height() || HT}});
        reach.step(.04, veno);
        mass.step(.04, reach.drawn);
        speaker.after(.04, mass, room());
    };
    const paint = t0 => {
        const calm = !talk.on && (veno.sleeping || veno.mode === 'nest' && !veno.nest?.stirring && !veno.food && veno.rage <= 0) && !veno.grab && !reach.arms.length && !veno.lively;
        const core = veno.spine[2], still = !talk.on && !veno.grab && !veno.food && veno.rage <= 0 && !reach.arms.length && !veno.lively && Math.hypot(core.vx, core.vy) < 6;
        if (frame % (calm ? 3 : still ? 2 : 1) === 0) { // mendekam atau tidur: digambar sepertiga waktu; berhenti sejenak: separuh
        head.color = color0; spot = draw(mass, reach, {x: 0, y: 0, width: stage.get_width() || W, height: stage.get_height() || HT}, head);
        texture = upload(spot);
        }
        const nest = veno.ruin ?? veno.nest, stage70 = nest ? nest.grow + nest.eaten : -1, stir = !!nest?.stirring;
        if (!nest) { back = front = null; grown = -1; }
        else if (grown !== stage70 || stir || stirred) { // stirred: satu gambar terakhir setelah tenang
            grown = stage70;
            back = upload(drawNest(nest, false)); front = upload(drawNest(nest, true));
        }
        stirred = stir;
        if (veno.news) { const said = NEWS[veno.news] ?? lines('id', veno.news); veno.news = null; if (said.length && veno.t > hush) { hush = veno.t + 2.5; say(pick(said)); } }
        if (veno.mode !== was) { if (veno.mode === 'eat') say('Kita telan sarang ini.'); else if (was === 'eat' && !veno.nest) say('Kita pindah.'); was = veno.mode; }
        if (bubble.visible) {
            const bw = bubble.get_preferred_size()[1].width; // lebar teks yang baru, bukan sisa ucapan sebelumnya
            air.move(bubble, Math.max(6, Math.min(stage.get_width() - bw - 6, veno.x - bw / 2)), veno.y + 115 > (stage.get_height() || HT) || watcher.prop?.up > 0 ? Math.max(6, veno.y - 100) : veno.y + 75); // tidak menutupi benda yang sedang diperagakannya
            if (veno.t > mute) bubble.visible = false;
        }
        cost += ((GLib.get_monotonic_time() - t0) / 1000 - cost) * .1;
        if (frame++ % 12 === 0)
            info.label = `Suasana: ${veno.mood.name}  ·  tahap: ${watcher.on ? watcher.stage || 'mulai' : 'tidak bekerja'}  ·  ${cost.toFixed(1)} ms per gambar`;
        stage.queue_draw(); skin.queue_draw();
    };
    win.connect('close-request', () => { GLib.source_remove(tick); silence(); quietVoice(); return false; });
    win.present();
    if (test) {
        const live = new Gtk.WidgetPaintable({widget: win}), [, part, of] = /^(\d)\/(\d)$/.exec(ARGV[2] ?? '') ?? [], few = ARGV[2]?.startsWith('?') && ARGV[2].slice(1).split(','), only = !part && !few && ARGV[2]?.split(','); let k = 0;
        const photo = name => {
            const shot = Gtk.Snapshot.new(); live.get_current_image().snapshot(shot, win.get_width(), win.get_height()); // gambar terakhir yang sempat tampil, jadi tidak pernah kosong
            const node = shot.to_node(); if (node) win.get_renderer().render_texture(node, null).save_to_png(`${test}/p${String(k++).padStart(3, '0')}${name}.png`);
        };
        if (only) { // satu tombol tiap 7 detik, dipotret tiap detik
            const list = only.map(n => buttons.find(b => b.name === n) ?? null); let i = 0;
            GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1000, () => {
                photo('');
                if (k % 7 !== 1) return GLib.SOURCE_CONTINUE;
                if (i >= list.length) { win.close(); return GLib.SOURCE_REMOVE; }
                const b = list[i++]; if (b) { print(b.name); b.press(); }
                return GLib.SOURCE_CONTINUE;
            });
        } else { // semuanya: tiap tombol harus menimbulkan reaksinya sendiri, lalu sekali lagi dari keadaan diam dan dari keadaan tidur
            const kinds = [...new Set(buttons.map(b => b.kind))], mine = kinds.filter((_, i) => !part || i % of === part - 1), at = n => buttons.find(b => b.name === n), list = buttons.filter(b => few ? few.includes(b.name) : mine.includes(b.kind)).map(b => [b, '']);
            if (few) mine.length = 0;
            if (mine.includes('Berbicara')) list.push([at('Berhenti bicara'), 'saat diam']);
            if (mine.includes('Bekerja')) for (const n of ['Selesai', 'Selesai sebagian', 'Gagal']) list.push([at(n), 'saat diam']);
            if (mine.includes('Mendengarkan dan izin')) list.push([at('👂 Mendengarkan'), ''], [at('👂 Mendengarkan'), 'dimatikan']);
            if (mine.includes('Lainnya')) { list.push([at('Tidur / bangun'), 'membangunkan']); for (const n of ['Makan', 'Mengamuk', 'Kaget', 'Menyapa', 'Kegelian', 'Bebas']) list.push([at('Tidur / bangun'), ''], [at(n), 'saat tidur']); }
            let now = null, from = 0, rest = 0, beat = [0, 0]; const bad = [], state = () => ({x: veno.x, y: veno.y, head: talk.on, hearing, sleeping: veno.sleeping, nest: veno.nest?.grow >= 1, color: color0, shade: shade(), seen: new Set()});
            let was0 = null; const total = list.length;
            GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, 60, () => {
                const t = GLib.get_monotonic_time() / 1e6;
                if (veno.t !== beat[0]) beat = [veno.t, t]; else if (t - beat[1] > 5) { print('GAGAL: animasinya berhenti'); win.close(); return GLib.SOURCE_REMOVE; }
                if (!spot || t < rest) return GLib.SOURCE_CONTINUE;
                if (!now) {
                    if (!list.length) { print(bad.length ? `GAGAL: ${bad.length} dari ${total} tombol tidak bereaksi` : `Semua ${total} tombol bereaksi`); win.close(); return GLib.SOURCE_REMOVE; }
                    now = list.shift(); was0 = state(); bubble.visible = false; now[0].press(); from = veno.t; rest = t + .12; return GLib.SOURCE_CONTINUE;
                }
                const [b, how] = now, ok = !!b.sees(was0);
                if (!ok && veno.t - from < b.most) return GLib.SOURCE_CONTINUE;
                const name = `${b.kind} · ${b.name}${how ? ` (${how})` : ''}`; if (!ok) bad.push(name);
                print(`${ok ? 'LULUS' : 'GAGAL'}  ${name}  ${(veno.t - from).toFixed(1)} detik${ok ? '' : `  suasana ${veno.mood.name}, tubuh ${veno.mode}, benda ${watcher.prop?.name}, sikap ${veno.act?.kind}`}`);
                photo(ok ? '' : '-gagal'); now = null; rest = t + .3;
                return GLib.SOURCE_CONTINUE;
            });
        }
    }
});
app.run([]);
