// Jendela pratinjau: gjs -m gnome-extension/preview/preview.js
import Gdk from 'gi://Gdk?version=4.0';
import GLib from 'gi://GLib';
import Graphene from 'gi://Graphene';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk?version=4.0';
import {parseCommand} from '../veno@venoslime/commands.js';
import {Symbiote} from './symbiote.js';
import {Mass} from './mass.js';
import {draw, drawNest} from './mass-draw.js';
import {NEST} from './nest.js';
import {BODY} from './mood.js';
import {Reach} from './reach.js';
import {lines} from './lines.js';

const W = 1100, HT = 660;
const veno = new Symbiote(620, 160), reach = new Reach(), mass = new Mass(veno);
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
};
let windows = Object.values(make).map(f => Object.assign(f(), {ox: 0, oy: 0, vx: 0, vy: 0, size: 1, closing: false}));
const wall = color('#6d8799'), red = color('#c9544d'), idle = color('#8f9aa8'), hot = color('#e0a030'), white = color('#ffffff');
let texture = null, spot = null, back = null, front = null, grown = -1, pointer = [-999, -999], cost = 0, drawCost = 0;

const area = w => ({x: w.x + w.ox, y: w.y + w.oy, width: w.width, height: w.height});
const closeAt = w => [w.x + w.ox + w.width - 20, w.y + w.oy + 17];
const buttonAt = (w, b) => [w.x + w.ox + b[1] + 48, w.y + w.oy + b[2] + 17];
const find = q => windows.findLast(w => !w.closing && (!q || w.name.toLowerCase().includes(q)));
const upload = o => Gdk.MemoryTexture.new(o.width, o.height, Gdk.MemoryFormat.R8G8B8A8_PREMULTIPLIED, new GLib.Bytes(new Uint8Array(o.px.buffer, 0, o.width * o.height * 4)), o.width * 4);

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
    const win = new Gtk.ApplicationWindow({application: app, title: 'Pratinjau Veno', default_width: W, default_height: HT + 110});
    const stage = new Stage({hexpand: true, vexpand: true, focusable: true});
    const field = new Gtk.Fixed(), air = new Gtk.Fixed({can_target: false});
    const entry = new Gtk.Entry({placeholder_text: 'Ketik di sini…', width_request: 320});
    const bubble = new Gtk.Label({css_classes: ['ucapan'], visible: false});
    field.put(entry, 0, 0); air.put(bubble, 0, 0);
    const layers = new Gtk.Overlay({child: stage, overflow: Gtk.Overflow.HIDDEN});
    for (const w of [field, new Skin({can_target: false}), air]) layers.add_overlay(w);
    const order = new Gtk.Entry({placeholder_text: 'Beri perintah: tekan simpan · fokus terminal · tutup catatan · buka catatan · tidur', margin_start: 10, margin_end: 10, margin_top: 8});
    const info = new Gtk.Label({margin_top: 6, margin_bottom: 8, wrap: true});
    const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL});
    for (const w of [layers, order, info]) box.append(w);
    win.set_child(box);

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
            if (!make[c.query]) { say('Di pratinjau ini cuma ada catatan dan terminal.'); return false; }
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
    order.connect('activate', () => { if (run(order.text)) order.text = ''; });

    // Hanya letak tulisan yang diteruskan ke Veno, bukan isinya.
    entry.connect('changed', () => {
        const inner = entry.get_delegate(), length = entry.text_length;
        if (!length || veno.sleeping) return;
        const [a] = inner.compute_cursor_extents(0), [b] = inner.compute_cursor_extents(inner.get_position());
        const [, p] = inner.compute_point(stage, point(a.get_x(), a.get_y())), [, q] = inner.compute_point(stage, point(b.get_x(), b.get_y()));
        const left = windows.find(w => w.id === 1).x + 30, before = reach.covers;
        veno.type(q.x, q.y);
        reach.typed({x: Math.max(left, p.x), y: q.y, w: Math.max(0, q.x - Math.max(left, p.x)), h: b.get_height()});
        if (reach.covers > before) veno.mood.feel('usil', 2.6), say(pick(['Kita bosan.', 'Tulis tentang kita.', 'Ini milik kita sekarang.']));
    });

    const motion = new Gtk.EventControllerMotion({propagation_phase: Gtk.PropagationPhase.CAPTURE});
    motion.connect('motion', (_c, x, y) => { pointer = [x, y]; if (tearing) tear(x, y); if (veno.grab) { veno.grab.x = x; veno.grab.y = y; } });
    layers.add_controller(motion);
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
    const tick = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => {
        const t0 = GLib.get_monotonic_time();
        for (const w of windows) {
            w.vx += (-w.ox * 90 - w.vx * 11) * .04; w.vy += (-w.oy * 90 - w.vy * 11) * .04;
            w.ox += w.vx * .04; w.oy += w.vy * .04;
            w.size = w.closing ? w.size - .12 : Math.min(1, w.size + .12);
        }
        windows = windows.filter(w => w.size > 0);
        const note = windows.find(w => w.id === 1);
        entry.visible = !!note && note.size >= 1;
        if (entry.visible) field.move(entry, note.x + note.ox + 24, note.y + note.oy + 230);
        veno.step(.04, {pointer, rects: windows.toReversed().map(w => ({id: w.id, ...area(w)})), bounds: {x: 0, y: 0, width: stage.get_width() || W, height: stage.get_height() || HT}});
        reach.step(.04, veno);
        mass.step(.04, reach.drawn);
        const calm = (veno.sleeping || veno.mode === 'nest' && !veno.nest?.busy && !veno.food && veno.rage <= 0) && !veno.grab && !reach.arms.length && !veno.lively;
        const core = veno.spine[2], still = !veno.grab && !veno.food && veno.rage <= 0 && !reach.arms.length && !veno.lively && Math.hypot(core.vx, core.vy) < 6;
        if (frame % (calm ? 3 : still ? 2 : 1) === 0) { // mendekam atau tidur: digambar sepertiga waktu; berhenti sejenak: separuh
        spot = draw(mass, reach, {x: 0, y: 0, width: stage.get_width() || W, height: stage.get_height() || HT});
        texture = upload(spot);
        }
        const nest = veno.ruin ?? veno.nest, stage70 = nest ? Math.floor(nest.grow * 70 + nest.eaten * 90) : -1, stir = !!nest?.busy;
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
            air.move(bubble, Math.max(6, Math.min(stage.get_width() - bw - 6, veno.x - bw / 2)), veno.y > 110 ? veno.y - 100 : veno.y + 75);
            if (veno.t > mute) bubble.visible = false;
        }
        cost += ((GLib.get_monotonic_time() - t0) / 1000 - cost) * .1;
        if (frame++ % 12 === 0)
            info.label = `Ctrl+klik: suruh kerjakan di sini  ·  Ctrl+gesek di sarang: robek  ·  klik kanan: beri makan  ·  seret: tarik Veno  ·  klik latar lalu B: mengamuk, N: ke sarang / telan sarang, E: ganti suasana hati, spasi: tidur  ·  sekarang: ${veno.mood.name}  ·  ${(cost + drawCost).toFixed(1)} ms/frame`;
        stage.queue_draw(); skin.queue_draw();
        return GLib.SOURCE_CONTINUE;
    });
    win.connect('close-request', () => { GLib.source_remove(tick); return false; });
    win.present();
});
app.run([]);
