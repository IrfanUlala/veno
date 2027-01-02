// Bengkel: Veno memperbaiki salinan kodenya sendiri, bukan yang sedang berjalan. Hasilnya baru dipasang setelah pengguna melihat perubahannya.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {write} from './backup.js';
import {run, shell} from './run.js';

// Pagar keamanannya sendiri dan semua tes yang sudah ada tidak boleh diubah lewat bengkel.
const FENCE = ['apps/gnome/agent/gate.js', 'apps/gnome/agent/consent.js', 'apps/gnome/agent/activity.js', 'apps/gnome/agent/backup.js', 'apps/gnome/agent/run.js', 'apps/gnome/agent/repair.js', 'apps/gnome/agent/lessons.js', 'apps/gnome/agent/lore.js', 'apps/gnome/agent/peta.js', 'apps/gnome/agent/hooks.js', 'apps/gnome/install.sh', 'gnome-extension/symbiote@venoslime/bridge.js', 'gnome-extension/symbiote@venoslime/lock.js'];
const PARTS = ['apps/gnome', 'gnome-extension', 'apps/desktop/src-tauri/icons'];
export const TESTS = ['test', 'agent', 'gate', 'loop', 'hook', 'screen', 'recall', 'habit', 'form', 'needs', 'upload', 'koding', 'setara', 'kerangka', 'peta'];
export const isSource = dir => !!dir && ['apps/gnome/agent/agent.js', 'apps/gnome/tests/gate.js', 'gnome-extension/preview'].every(p => GLib.file_test(`${dir}/${p}`, GLib.FileTest.EXISTS));

export async function open(source, base = `${GLib.get_user_cache_dir()}/veno-bengkel`) {
    if (!isSource(source)) throw new Error('Folder kode Veno belum dipilih atau bukan folder yang benar.');
    // Sisa bengkel yang ditinggalkan, misalnya karena aplikasinya mati, dibuang setelah seminggu.
    const week = GLib.DateTime.new_now_local().add_days(-7).format('%Y%m%d');
    if (GLib.file_test(base, GLib.FileTest.IS_DIR)) { const e = Gio.File.new_for_path(base).enumerate_children('standard::name', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null), old = []; for (let i; (i = e.next_file(null));) if (i.get_name().slice(0, 8) < week) old.push(i.get_name()); for (const n of old) discard({dir: `${base}/${n}`}); }
    const dir = `${base}/${GLib.DateTime.new_now_local().format('%Y%m%d-%H%M%S')}-${GLib.uuid_string_random().slice(0, 4)}`;
    for (const sub of ['kerja', 'asal']) for (const p of PARTS) if (GLib.file_test(`${source}/${p}`, GLib.FileTest.EXISTS)) {
        GLib.mkdir_with_parents(GLib.path_get_dirname(`${dir}/${sub}/${p}`), 0o700);
        await run(['cp', '-a', '--', `${source}/${p}`, `${dir}/${sub}/${p}`]);
    }
    return {dir, work: `${dir}/kerja`, before: `${dir}/asal`, source};
}

// p: masalah dari log, atau {keluhan, jejak} yang ditulis pengguna sendiri. jejak: kegagalan terakhir di log.
export const prompt = p => `Perbaiki satu masalah pada kode Veno di folder ini. Ini salinan; Veno yang sedang berjalan tidak tersentuh.

${p.keluhan ? `Masalah menurut pengguna: ${p.keluhan}${p.jejak?.length ? `\n\nKegagalan terakhir di log, mungkin berkaitan mungkin tidak:\n${p.jejak.map(l => `- ${l}`).join('\n')}` : ''}` : `Masalah dari log: alat "${p.alat}" gagal ${p.kali} kali dalam seminggu terakhir. Jenis: ${p.sebab}. Terakhir: ${p.akhir}.`}

1. Cari penyebabnya di apps/gnome (agentnya di apps/gnome/agent). Bila ternyata bukan bug, misalnya karena programnya memang tidak terpasang, berhenti dan jelaskan saja.
2. Buat berkas tes baru yang mereproduksinya di apps/gnome/tests: jenis kegagalannya harus sama dengan yang disebut di atas, dan tesnya harus gagal sebelum kodenya diperbaiki. Tes yang sudah ada tidak boleh diubah.
3. Perbaiki sekecil mungkin, lalu jalankan tes barumu dan "gjs -m apps/gnome/tests/agent.js".
Berkas berikut tidak boleh diubah: ${FENCE.join(', ')}. Paling banyak dua percobaan perbaikan, lalu laporkan.`;

const hash = p => GLib.file_test(p, GLib.FileTest.IS_REGULAR) ? GLib.compute_checksum_for_bytes(GLib.ChecksumType.SHA256, new GLib.Bytes(GLib.file_get_contents(p)[1])) : null;
const text = b => new TextDecoder().decode(b);

// Hasil: {diff, changed: [letak], bad: alasan ditolak atau null, tests: [{name, ok, text}]}
export async function review(shop, cancel = null, tests = TESTS) {
    const names = await run(['env', 'LC_ALL=C', 'diff', '-rq', '--no-dereference', 'asal', 'kerja'], {cwd: shop.dir, ok: [0, 1]}), changed = [], gone = [];
    for (const l of names.split('\n')) {
        let m;
        if ((m = /^Files asal\/(.+) and kerja\/.+ differ$/.exec(l))) changed.push(m[1]);
        else if ((m = /^Only in kerja(?:\/(.*))?: (.+)$/.exec(l))) { const p = [m[1], m[2]].filter(Boolean).join('/'); changed.push(...(await run(['find', p, '-type', 'f'], {cwd: shop.work})).split('\n').filter(Boolean)); }
        else if ((m = /^Only in asal(?:\/(.*))?: (.+)$/.exec(l))) gone.push([m[1], m[2]].filter(Boolean).join('/'));
        else if (l.trim()) gone.push(l.trim()); // tautan dan jenis berkas yang berubah
    }
    const kept = changed.filter(p => !/(^|\/)(__pycache__|\.ruff_cache)\//.test(p) && !p.endsWith('gschemas.compiled'));
    const diff = await run(['env', 'LC_ALL=C', 'diff', '-ruN', '-x', '__pycache__', '-x', '*.compiled', 'asal', 'kerja'], {cwd: shop.dir, ok: [0, 1]});
    const broken = kept.filter(p => FENCE.includes(p) || p.startsWith('apps/gnome/tests/') && hash(`${shop.before}/${p}`));
    const bad = !kept.length && !gone.length ? 'Tidak ada yang diubah.' : gone.length ? `Ada berkas yang dihapus atau berganti jenis: ${gone.join(', ')}` : broken.length ? `Berkas yang dilindungi ikut diubah: ${broken.join(', ')}` : null;
    const idle = !bad && kept.every(p => p.startsWith('apps/gnome/tests/')) ? 'Hanya berkas tes yang ditambahkan. Kode Veno tidak berubah, jadi masalahnya belum diperbaiki.' : null;
    if (bad || idle) return {diff, changed: kept, bad: bad ?? idle, tests: []};
    const fresh = kept.filter(p => /^apps\/gnome\/tests\/[\w-]+\.js$/.test(p)).map(p => GLib.path_get_basename(p).slice(0, -3));
    await shell('glib-compile-schemas apps/gnome/schemas', shop.work, {inside: true, cancel});
    // Masing-masing di pengurungnya sendiri, jadi aman berjalan bersamaan.
    const out = await Promise.all([...tests, ...fresh].map(async name => { const r = await shell(`gjs -m apps/gnome/tests/${name}.js`, shop.work, {inside: true, cancel, secs: 90}); return {name, ok: r.code === 0, text: r.text.trim().split('\n').slice(-3).join('\n')}; }));
    return {diff, changed: kept, bad: out.every(t => t.ok) ? null : `Tes tidak lolos: ${out.filter(t => !t.ok).map(t => t.name).join(', ')}`, tests: out};
}

// Menyalin hasilnya ke folder kode, lalu memasangnya. Isi lama kode dan versi terpasang disimpan. Hasil: fungsi untuk mengembalikan.
export async function install(shop, changed, {backups, installed = `${GLib.get_user_data_dir()}/veno-app`, script = true} = {}) {
    for (const p of changed) if (hash(`${shop.source}/${p}`) !== hash(`${shop.before}/${p}`)) throw new Error(`${p} di folder kode sudah berubah sejak perbaikan dimulai. Mulai lagi dari awal.`);
    const undo = [], keep = `${installed}-sebelum-perbaikan`;
    try {
        for (const p of changed) undo.push(write(`${shop.source}/${p}`, text(GLib.file_get_contents(`${shop.work}/${p}`)[1]), backups));
        if (script && GLib.file_test(installed, GLib.FileTest.IS_DIR)) await run(['rsync', '-a', '--delete', `${installed}/`, `${keep}/`]);
        if (script) await run(['sh', `${shop.source}/apps/gnome/install.sh`]);
    } catch (e) { for (const f of undo.reverse()) f(); throw e; }
    return async () => { for (const f of undo.splice(0).reverse()) f(); if (script) await run(['sh', `${shop.source}/apps/gnome/install.sh`]); };
}

// Hanya folder buatan open() di dalam bengkel.
export function discard(shop) {
    const wipe = f => {
        if (f.query_file_type(Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null) === Gio.FileType.DIRECTORY) { const e = f.enumerate_children('standard::name', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null), kids = []; for (let i; (i = e.next_file(null));) kids.push(i.get_name()); for (const k of kids) wipe(f.get_child(k)); }
        f.delete(null);
    };
    if (/\/\d{8}-\d{6}-[0-9a-f]{4}$/.test(shop.dir)) wipe(Gio.File.new_for_path(shop.dir));
}
