// Melihat gerak sebuah video: bingkai berurutan dalam satu gambar, beserta bagian yang hampir tidak berubah.
// Gambar diam per adegan tidak memperlihatkan apakah sesuatu benar-benar bergerak.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {N, S, T} from './def.js';
import {run as program} from './run.js';
import {shrink} from './screen.js';

export const FILM = /\.(mp4|webm|mov|mkv|m4v|gif)$/i;
// Cuplikan buatan Veno untuk memeriksa pekerjaannya sendiri. Dihapus begitu selesai dilihat.
export const SAMPLE = 'cuplikan-veno';
const MOST = 24, SIDE = 32, RATE = 2, STEP = 14, SAME = .12, LONG = 3; // STEP: beda terang yang dihitung; SAME: bagian gambar yang boleh berubah; LONG: detik paling pendek yang disebut diam

const able = () => ['ffmpeg', 'ffprobe'].every(p => GLib.find_program_in_path(p));
export const tools = ({mode, settings}) => mode !== 'work' || !settings.get_boolean('allow-work') || !able() ? [] : [
    T('lihat_gerak', `Melihat gerak sebuah video atau GIF: paling banyak ${MOST} bingkai berurutan dalam satu gambar, detiknya, dan bagian yang hampir tidak berubah. Pakai ini untuk memeriksa video atau animasi; gambar diam tidak memperlihatkan geraknya. Untuk memeriksa pekerjaanmu sendiri, render dulu cuplikan kecil bernama ${SAMPLE}.mp4; berkas itu dihapus sendiri sesudah dilihat.`, {letak: S('Letak videonya'), dari: N('Mulai detik ke berapa, bawaan 0'), sampai: N('Sampai detik ke berapa, bawaan akhir videonya. Persempit untuk melihat satu adegan lebih rapat')}, ['letak']),
];
export const say = {lihat_gerak: a => `Melihat gerak ${a.letak}`};
export const aim = {lihat_gerak: a => a.letak};

// Bagian yang hampir tidak berubah. frames: gambar abu-abu kecil berurutan. Dibandingkan dengan awal bagiannya, jadi gerak yang sangat pelan pun ikut terhitung. Hasil: [[awal, akhir] dalam urutan gambar]
export function stills(frames, least) {
    const far = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > STEP) n++; return n / a.length; }, out = [];
    for (let i = 0; i < frames.length;) {
        let j = i;
        while (j + 1 < frames.length && far(frames[i], frames[j + 1]) <= SAME) j++;
        if (j - i >= least) out.push([i, j]);
        i = j > i ? j : i + 1;
    }
    return out;
}
const sec = s => String(Math.round(s * 10) / 10).replace('.', ',');

export const run = {
    async lihat_gerak({letak, dari = 0, sampai}, ctx, {no, root, at, short, inside}) {
        const path = await at(letak);
        if (!inside(path, root)) return no('Itu di luar folder kerja.');
        if (!FILM.test(path)) return no('Itu bukan berkas video. Untuk gambar pakai "baca_berkas".');
        if (!GLib.file_test(path, GLib.FileTest.IS_REGULAR)) return no('Videonya tidak ada. Render dulu.');
        if (ctx.blind?.()) return no('Otak ini tidak bisa melihat gambar. Katakan ke pengguna bahwa geraknya belum diperiksa.');
        const local = ['-v', 'error', '-protocol_whitelist', 'file,pipe']; // daftar putar yang menyamar tidak boleh membuka internet
        let info;
        try { info = JSON.parse(await program(['timeout', '20', 'ffprobe', ...local, '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', path])); } catch { return no('Videonya tidak bisa dibaca. Mungkin rendernya belum selesai.'); }
        const {width, height} = info.streams?.[0] ?? {}, whole = Number(info.format?.duration);
        if (!width || !(whole > 0)) return no('Berkas itu tidak berisi video.');
        const a = Math.max(0, Math.min(dari, whole)), b = Math.min(whole, sampai ?? whole), span = b - a;
        if (!(span > 0)) return no(`Videonya hanya ${sec(whole)} detik; "sampai" harus lebih besar dari "dari".`);
        const cols = height > width ? 8 : height === width ? 6 : 4, n = Math.min(MOST, Math.max(4, Math.ceil(span * 4))), step = span / n, rows = Math.ceil(n / cols);
        const dir = `${GLib.get_user_cache_dir()}/veno/gerak-${GLib.uuid_string_random()}`;
        if (GLib.mkdir_with_parents(dir, 0o700) !== 0) return no('Tidak ada tempat untuk gambarnya.');
        try {
            await program(['timeout', '-k', '2', '90', 'nice', '-n', '10', 'ffmpeg', ...local, '-nostdin', '-y', '-ss', String(a), '-t', String(span), '-i', path,
                '-filter_complex', `[0:v]split[x][y];[x]fps=${n / span}:start_time=0:round=down,scale=${Math.floor(1240 / cols / 2) * 2}:-2,tile=${cols}x${rows}:padding=4:color=white[p];[y]fps=${RATE}:start_time=0,scale=${SIDE}:${SIDE}:flags=area,format=gray[q]`,
                '-map', '[p]', '-frames:v', '1', `${dir}/a.png`, '-map', '[q]', '-f', 'rawvideo', `${dir}/b`]);
            ctx.cancel?.set_error_if_cancelled();
            const raw = GLib.file_get_contents(`${dir}/b`)[1], size = SIDE * SIDE, frames = Array.from({length: Math.floor(raw.length / size)}, (_, i) => raw.subarray(i * size, (i + 1) * size));
            const still = stills(frames, LONG * RATE).map(([i, j]) => `${sec(a + i / RATE)}–${sec(Math.min(b, a + j / RATE))}`), image = shrink(`${dir}/a.png`);
            const own = GLib.path_get_basename(path).startsWith(`${SAMPLE}.`);
            if (own) Gio.File.new_for_path(path).delete(null);
            return {ok: true, image, text: `Gerak ${short(path)} dari detik ${sec(a)} sampai ${sec(b)} (panjangnya ${sec(whole)} detik) terlampir: ${n} bingkai, dibaca dari kiri ke kanan lalu ke bawah, berjarak ${sec(step)} detik.${still.length ? ` Gambarnya hampir sama sepanjang detik ${still.join(', ')}; di video pendek itu bagian yang membuat penonton pergi.` : ''} Untuk tiap adegan sebutkan dulu apa yang benar-benar terlihat dan bergerak, lalu bandingkan dengan narasinya dan yang diminta. Suaranya tidak diperiksa.${own ? ' Cuplikannya sudah dihapus.' : ''}`};
        } finally { program(['rm', '-rf', '--', dir]).catch(e => logError(e, 'Veno')); }
    },
};
