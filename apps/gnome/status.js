// Baris status di atas kotak tulis: tahap pekerjaannya, lamanya, dan token yang terpakai. Kata-katanya dari sini, bukan dari model.
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import {short} from './agent/loop.js';
import {SCREEN} from './agent/tools.js';

// Semua tahap yang dikenal. Kata pertama yang lugas; selebihnya selingan, dan tidak dipakai bila gaya bicaranya singkat.
export const STAGES = {
    pikir: ['Berpikir', 'Mengunyah ide', 'Berdenyut', 'Merayapi kemungkinan', 'Mencerna', 'Menggeliat', 'Meraba-raba', 'Mengaduk lendir'],
    jawab: ['Menulis jawaban', 'Merangkai kata'],
    baca: ['Membaca', 'Menelusuri baris'],
    cari: ['Mencari', 'Menjulurkan tentakel'],
    tulis: ['Menulis', 'Mengetuk-ngetuk'],
    perintah: ['Menjalankan perintah', 'Mencengkeram terminal'],
    layar: ['Memakai layar', 'Meraih jendela'],
    ringkas: ['Meringkas percakapan', 'Menelan percakapan', 'Memadatkan ingatan'],
    izin: ['Menunggu jawaban Anda'],
    antre: ['Menunggu giliran'],
    tunggu: ['Menunggu penyedianya'],
    salin: ['Menyiapkan salinan folder'],
};
const KIND = [
    ['baca', /^(baca_(berkas|database|paket_video)|daftar_berkas|lihat_(latar|github|halaman)|pakai_skill|buka_dokumen)$/],
    ['cari', /^(cari_\w+|selidiki|baca_web)$/],
    ['tulis', /^((tulis|ubah|pindah|buang)_berkas|ingat|lupakan|simpan_skill)$/],
    ['perintah', /^(jalankan(_latar)?|hentikan_latar|kirim_git|buat_pr|panggil_api|pakai_alat)$/],
];
// Tahap untuk sebuah alat.
export const stageOf = name => KIND.find(k => k[1].test(name))?.[0] ?? (SCREEN.has(name) ? 'layar' : 'pikir');

export const clock = secs => secs < 60 ? `${secs} dtk` : `${Math.floor(secs / 60)} mnt ${secs % 60} dtk`;
// Keterangan di belakang tahapnya. use: {masuk, keluar}
export const detail = (secs, use = {}, effort = '') => [clock(secs), use.masuk || use.keluar ? `${use.masuk ? `↑ ${short(use.masuk)} ` : ''}↓ ${short(use.keluar ?? 0)} token` : '', effort ? `effort ${effort}` : '', 'Esc untuk berhenti'].filter(Boolean).join(' · ');

const BEAT = ['·', '•', '●', '•'], TICK = 300, CHANGE = 9; // detik sampai katanya berganti

export class Status {
    // plain(): hanya kata yang lugas.
    constructor(plain = () => false) {
        Object.assign(this, {plain, stage: '', text: null, use: {}, live: 0, effort: '', from: 0, turn: 0, timer: 0, beat: 0});
        this.widget = new Gtk.Box({spacing: 6, visible: false, css_classes: ['status']});
        this.mark = new Gtk.Label({label: BEAT[2], width_chars: 2, css_classes: ['denyut']});
        this.doing = new Gtk.Label({xalign: 0, ellipsize: 3, css_classes: ['tahap']});
        this.side = new Gtk.Label({xalign: 0, ellipsize: 3, hexpand: true, css_classes: ['caption', 'dimmed', 'numeric']});
        for (const w of [this.mark, this.doing, this.side]) this.widget.append(w);
        // Hanya berdetak selama terlihat.
        this.widget.connect('map', () => { this._draw(); this.timer ||= GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, TICK, () => { this._draw(); return GLib.SOURCE_CONTINUE; }); });
        this.widget.connect('unmap', () => { if (this.timer) GLib.source_remove(this.timer); this.timer = 0; });
    }
    start(effort = '') { Object.assign(this, {use: {}, live: 0, effort, from: GLib.get_monotonic_time(), stage: '', text: null}); this.widget.visible = true; }
    stop() { this.widget.visible = false; }
    // text: keterangan yang lebih tepat daripada kata umumnya, misalnya nama berkasnya.
    set(stage, text = null) {
        if (stage === this.stage && text === this.text) return;
        Object.assign(this, {stage, text: text?.replace(/\s+/g, ' ').trim() || null, turn: GLib.get_monotonic_time(), pick: Math.floor(Math.random() * 100)});
        this._draw();
    }
    // Pemakaian yang sudah pasti. Selama jawabannya mengalir, yang keluar ditambah perkiraan dari panjang teksnya.
    count(use) { this.use = {...use}; this.live = 0; }
    get label() {
        const all = STAGES[this.stage] ?? STAGES.pikir, i = this.plain() ? 0 : (this.pick ?? 0) + Math.floor((GLib.get_monotonic_time() - this.turn) / 1e6 / CHANGE);
        return `${this.text ?? all[i % all.length]}…`;
    }
    _draw() {
        this.doing.label = this.label;
        this.side.label = `(${detail(Math.floor((GLib.get_monotonic_time() - this.from) / 1e6), {masuk: this.use.masuk, keluar: (this.use.keluar ?? 0) + this.live}, this.stage === 'pikir' ? this.effort : '')})`;
        if (Gtk.Settings.get_default().gtk_enable_animations) this.mark.label = BEAT[this.beat++ % BEAT.length];
    }
}
