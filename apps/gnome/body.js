// Halaman tubuh, interaksi, dan izin.
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import {textRow} from './row.js';
import {canSpeak} from './agent/voice.js';

const COLORS = {biru: 'Biru dingin', merah: 'Merah', hijau: 'Hijau', ungu: 'Ungu', emas: 'Emas', putih: 'Putih', toska: 'Toska', jingga: 'Jingga', mawar: 'Merah mawar', limau: 'Hijau limau', nila: 'Nila', perak: 'Perak'};
const OUT = {jarang: 'Jarang', sedang: 'Sedang', sering: 'Sering'};
const TYPING = {diam: 'Dibiarkan', intip: 'Mengintip', usil: 'Mengintip dan usil'};
const CONTROL = {mati: 'Tidak boleh', tanya: 'Tanya dulu di layar', bebas: 'Selalu boleh'};
const CHATTER = {diam: 'Diam saja', jarang: 'Seperlunya', biasa: 'Biasa'};
const VISITS = {tempel: ['Menempel', 'Melekat di tepi jendela'], ketuk: ['Mengetuk', 'Mengetuk bingkai jendela'], gantung: ['Bergelantungan', 'Menggantung dari tepi atas'], cengkeram: ['Mencengkeram', 'Memegang sudut jendela'], panjat: ['Memanjat', 'Merayapi sisi jendela']};

const group = (title, description, ...rows) => { const g = new Adw.PreferencesGroup({title, description}); for (const r of rows) g.add(r); return g; };
const pageOf = (...groups) => { const p = new Adw.PreferencesPage(); for (const g of groups) p.add(g); return p; };

function toggle(settings, key, title, subtitle = '') {
    const row = new Adw.SwitchRow({title, subtitle});
    settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
    return row;
}

function choice(settings, key, title, names, subtitle = '') {
    const ids = Object.keys(names), row = new Adw.ComboRow({title, subtitle, model: Gtk.StringList.new(Object.values(names))});
    const sync = () => { row.selected = Math.max(0, ids.indexOf(settings.get_string(key))); };
    sync();
    settings.connect(`changed::${key}`, sync);
    row.connect('notify::selected', () => { if (settings.get_string(key) !== ids[row.selected]) settings.set_string(key, ids[row.selected]); });
    return row;
}

function slider(settings, key, title, [min, max], [low, high]) {
    const s = new Gtk.Scale({adjustment: new Gtk.Adjustment({lower: min, upper: max, step_increment: .05, page_increment: .1}), hexpand: true, width_request: 210, valign: Gtk.Align.CENTER, draw_value: false});
    s.update_property([Gtk.AccessibleProperty.LABEL], [title]);
    settings.bind(key, s.adjustment, 'value', Gio.SettingsBindFlags.DEFAULT);
    const row = new Adw.ActionRow({title, subtitle: `${low} sampai ${high}`});
    row.add_suffix(s);
    return row;
}

// Daftar teks yang bisa dihapus satu per satu. show(teks) → [judul, keterangan]
function entries(settings, key, g, show, remove) {
    let rows = [];
    const fill = () => {
        for (const r of rows) g.remove(r);
        rows = settings.get_strv(key).map(v => {
            const [title, subtitle] = show(v), row = textRow(Adw.ActionRow, {title, subtitle}), del = new Gtk.Button({icon_name: 'user-trash-symbolic', tooltip_text: remove, valign: Gtk.Align.CENTER, css_classes: ['flat']});
            del.connect('clicked', () => settings.set_strv(key, settings.get_strv(key).filter(x => x !== v)));
            row.add_suffix(del);
            g.add(row);
            return row;
        });
        g.empty?.(rows.length);
    };
    settings.connect(`changed::${key}`, fill);
    fill();
}

export function bodyPage(settings) {
    const color = new Adw.ActionRow({title: 'Warna'}), box = new Gtk.Grid({column_spacing: 8, row_spacing: 8, margin_top: 10, margin_bottom: 10, valign: Gtk.Align.CENTER});
    let first = null;
    const dots = Object.entries(COLORS).map(([id, name], i) => {
        const b = new Gtk.ToggleButton({css_classes: ['warna', id], tooltip_text: name, valign: Gtk.Align.CENTER});
        b.update_property([Gtk.AccessibleProperty.LABEL], [name]);
        if (first) b.group = first; else first = b;
        b.connect('toggled', () => { if (b.active) settings.set_string('body-color', id); });
        box.attach(b, i % 6, Math.floor(i / 6), 1, 1); // enam sebaris, supaya muat di jendela sempit
        return [id, b];
    });
    const sync = () => { const now = settings.get_string('body-color'); for (const [id, b] of dots) if (id === now) b.active = true; color.subtitle = COLORS[now]; };
    settings.connect('changed::body-color', sync); sync();
    color.add_suffix(box);
    return pageOf(
        group('Tubuh', 'Berlaku untuk Veno di jendela ini dan di desktop.', slider(settings, 'body-size', 'Ukuran', [.7, 1.3], ['kecil', 'besar']), slider(settings, 'body-speed', 'Kelincahan', [.5, 1.5], ['malas', 'gesit']), color),
        group('Kebiasaan', '', choice(settings, 'outings', 'Keluar dari sarang', OUT)));
}

// voice: kelompok suara dari suara.js
export function interactPage(settings, voice = null) {
    const visits = group('Mendatangi jendela yang dipakai', 'Matikan semuanya supaya Veno tidak pernah mendatangi jendela.');
    for (const [id, [title, subtitle]] of Object.entries(VISITS)) {
        const row = new Adw.SwitchRow({title, subtitle, active: settings.get_strv('visits').includes(id)});
        row.connect('notify::active', () => { const rest = settings.get_strv('visits').filter(v => v !== id); settings.set_strv('visits', row.active ? [...rest, id] : rest); });
        visits.add(row);
    }
    const avoid = group('Aplikasi yang tidak diganggu', 'Selama aplikasi ini dipakai, Veno menjauh dan tidak usil.'), add = new Adw.EntryRow({title: 'Tambah nama aplikasi', show_apply_button: true});
    add.connect('apply', () => {
        const name = add.text.trim(), now = settings.get_strv('avoid-apps');
        if (name && !now.some(a => a.toLowerCase() === name.toLowerCase())) settings.set_strv('avoid-apps', [...now, name]);
        add.text = '';
    });
    avoid.add(add);
    entries(settings, 'avoid-apps', avoid, v => [v, ''], 'Hapus dari daftar');
    return pageOf(
        group('Bahasa dan ucapan', '', toggle(settings, 'follow-language', 'Ikuti bahasa pesan saya', 'Ditanya dalam bahasa Indonesia, dijawab dalam bahasa Indonesia'),
            choice(settings, 'language', 'Bahasa utama', {en: 'English', id: 'Indonesia'}, 'Dipakai saat berceletuk, dan untuk semua jawaban bila pilihan di atas dimatikan. Tulisan di jendela ini tetap bahasa Indonesia.'),
            choice(settings, 'chatter', 'Celetukan di desktop', CHATTER), toggle(settings, 'watch-comments', 'Berkomentar saat menonton tugas', 'Makin lama tugasnya, makin bosan ia'),
            toggle(settings, 'speak', 'Membacakan jawaban', canSpeak() ? 'Dengan suara di komputer ini, atau suara fish.audio bila dipasang di bawah' : 'Pasang espeak-ng atau speech-dispatcher dulu')),
        ...voice ? [voice] : [],
        group('Saat Anda mengetik', 'Veno hanya tahu letak kursor teks. Isi ketikan tidak pernah dibaca.', choice(settings, 'typing', 'Reaksinya', TYPING, 'Tulisan Anda tidak pernah ditutupi. Usil berarti ia mendatangi kursor teks, mencolek, dan menghadang di depannya')),
        group('Kursor dan kedekatan', 'Veno hanya tahu letak kursor dan lamanya komputer tidak disentuh.', toggle(settings, 'social', 'Bermain dan menyapa', 'Mengejar kursor yang mengitarinya, dan menyapa saat Anda kembali'), toggle(settings, 'startle', 'Kaget oleh gerakan cepat', 'Mengerut saat kursor melesat di dekatnya. Kalau terlalu sering, ia merajuk'), toggle(settings, 'draggable', 'Bisa ditarik', 'Tubuhnya melar saat diseret'), toggle(settings, 'ctrl-strike', 'Ctrl dan klik memancing serangan', 'Tentakelnya menyambar, dan sarangnya bisa dirobek')),
        visits, avoid);
}

export function accessPage(settings) {
    const always = group('Perintah yang selalu diizinkan', '');
    always.empty = n => { always.description = n ? 'Berjalan tanpa bertanya, hanya di folder yang tertulis dan hanya bila perintahnya persis sama.' : 'Belum ada. Pilih "Selalu izinkan" pada kartu persetujuan untuk menambahkannya.'; };
    entries(settings, 'always-run', always, v => { const i = v.indexOf('\t'); return [v.slice(i + 1), v.slice(0, i)]; }, 'Cabut izinnya');
    const fixed = (title, rows) => group(title, '', ...rows.map(([t, s]) => new Adw.ActionRow({title: t, subtitle: s})));
    return pageOf(
        group('Boleh langsung dilakukan', 'Yang dimatikan akan bertanya dulu di obrolan.', toggle(settings, 'allow-open', 'Membuka aplikasi'), toggle(settings, 'allow-focus', 'Berpindah ke jendela lain'), toggle(settings, 'allow-workspace', 'Berpindah workspace'),
            toggle(settings, 'allow-web', 'Mencari dan membaca web', 'Kata pencariannya dikirim ke Brave Search dan ke Google di peramban Anda'),
            toggle(settings, 'allow-clipboard', 'Membaca teks yang disorot dan papan klip', 'Hanya saat diperlukan untuk permintaan Anda. Yang tampak seperti kata sandi tetap ditanyakan'),
            toggle(settings, 'allow-settings', 'Mengubah pengaturan tubuh dan interaksi', 'Kunci, otak, dan izin hanya bisa Anda ubah sendiri')),
        group('Memakai aplikasi lain', 'Melihat isi jendela, mengklik, mengetik, dan menekan tombol. Isi jendela yang dilihat dikirim ke otak yang aktif. Super+Alt+Esc menghentikannya kapan saja.',
            choice(settings, 'control', 'Memakai komputer', CONTROL, 'Izin di layar berlaku sampai 30 menit tidak dipakai')),
        group('Mode tugas', 'Mati sejak awal. Menghapus, memakai internet, commit, dan berkas rahasia selalu ditanyakan.',
            toggle(settings, 'allow-work', 'Mode tugas', 'Berkas dan perintah terminal, di proyek yang Anda buka atau folder yang Anda setujui di obrolan'),
            toggle(settings, 'auto-work', 'Kerjakan tanpa bertanya di proyek', 'Mengubah berkas dan menjalankan perintah terkurung yang tidak berisiko, selama perubahannya bisa dikembalikan dengan /undo'),
            toggle(settings, 'live-preview', 'Pratinjau di percakapan', 'Halaman dari server lokal tampil hidup di obrolan. Bila dimatikan, dibuka di peramban'),
            toggle(settings, 'sandbox', 'Kurung perintah terminal', 'Perintah hanya bisa mengubah folder kerja, tidak melihat kunci dan profil peramban, dan tanpa internet kecuali Anda setujui')),
        always,
        fixed('Selalu bertanya dulu', [['Mengetik dan menekan Enter di terminal', 'Teks lengkapnya diperlihatkan dulu'], ['Menekan tombol seperti Kirim, Hapus, atau Bayar', 'Juga tombol tanpa nama dan titik yang tidak dikenali'], ['Menekan Enter di aplikasi lain', 'Kecuali di kolom pencarian, kolom alamat, penyunting teks, dan File Manager'], ['Menutup jendela', 'Anda yang menekan tombol Tutup'], ['Perintah yang menghapus, memasang, atau mengirim sesuatu', 'Tidak bisa diizinkan seterusnya'], ['Membaca berkas rahasia', 'Misalnya .env dan kunci SSH']]),
        fixed('Tidak pernah', [['Perintah administrator', 'sudo dan sejenisnya Anda jalankan sendiri'], ['Mengisi kolom kata sandi', ''], ['Merekam layar atau ketikan Anda', 'Veno hanya melihat jendela yang sedang ia kerjakan, saat ia mengerjakannya']]));
}
