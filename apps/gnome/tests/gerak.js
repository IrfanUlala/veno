// Tes melihat gerak video: bingkai berurutan, bagian yang diam, cuplikan yang dihapus, dan letak yang ditolak.
// gjs -m apps/gnome/tests/gerak.js
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {exit} from 'system';
import {loadSettings} from '../settings.js';
import {Store} from '../store.js';
import {Activity} from '../agent/activity.js';
import {FakeDesktop} from '../agent/desktop.js';
import {stills} from '../agent/gerak.js';
import {run} from '../agent/run.js';
import {Skills} from '../agent/skills.js';
import {shown, use} from '../agent/tools.js';

let n = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)}`); };
const ok = (v, m) => { n++; if (!v) throw new Error(m); };
const root = GLib.dir_make_tmp('veno-gerak-XXXXXX'), work = `${root}/proyek`, there = p => GLib.file_test(p, GLib.FileTest.EXISTS);

async function main() {
    const flat = v => new Uint8Array(100).fill(v), part = k => { const f = flat(0); f.fill(200, 0, k); return f; };
    eq(stills([flat(0), flat(0), flat(0), flat(90), flat(180)], 2), [[0, 2]], 'diam lalu bergerak'); eq(stills([part(0), part(12), part(0)], 2), [[0, 2]], 'perubahan kecil, misalnya teksnya saja'); eq(stills([part(0), part(13), part(26)], 1), [], 'perubahan besar');
    eq(stills([part(0), part(5), part(10), part(15), part(20)], 2), [[0, 2], [2, 4]], 'gerak yang pelan dihitung dari awalnya'); eq([stills([], 2), stills([flat(0)], 2)], [[], []], 'kosong');

    const settings = loadSettings(Gio.memory_settings_backend_new()); settings.set_boolean('allow-work', true); GLib.mkdir_with_parents(work, 0o755);
    const ctx = {mode: 'work', folder: work, settings, store: new Store(), skills: new Skills(settings, '/tidak/ada'), desktop: new FakeDesktop(), activity: new Activity(), session: {}, cancel: null, approve: async () => 'no'}, see = args => use('lihat_gerak', args, ctx);
    ok(shown(ctx).some(t => t.name === 'lihat_gerak') && !shown({...ctx, mode: 'chat', folder: null}).some(t => t.name === 'lihat_gerak'), 'ada di proyek, tidak di obrolan umum');
    const film = (name, ...graph) => run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', graph.join(','), '-pix_fmt', 'yuv420p', `${work}/${name}`]);
    await film('cuplikan-veno.mp4', "color=black:s=108x192:r=10:d=8,format=gray,geq=lum='if(gt(T,4)*lt(mod(X+T*60,108),54),255,0)'"); await film('lebar.mp4', 'testsrc2=s=320x180:r=10:d=2'); await film('luar.mp4', 'color=red:s=64x64:d=1'); GLib.rename(`${work}/luar.mp4`, `${root}/luar.mp4`);
    let r = await see({letak: 'cuplikan-veno.mp4'}); ok(r.ok && r.image.width > 900 && r.image.height > 300, `terlampir: ${r.text}`); ok(/hampir sama sepanjang detik 0–(3,5|4);/.test(r.text) && r.text.includes('24 bingkai') && r.text.includes('8 detik'), `bagian diam disebut: ${r.text}`); ok(!there(`${work}/cuplikan-veno.mp4`) && r.text.includes('sudah dihapus'), 'cuplikannya dibersihkan');
    r = await see({letak: 'lebar.mp4', dari: 1}); ok(r.ok && r.text.includes('dari detik 1 sampai 2') && there(`${work}/lebar.mp4`), `sebagian, dan video biasa tidak dihapus: ${r.text}`);
    for (const [args, why] of [[{letak: '../luar.mp4'}, 'di luar'], [{letak: 'tidak.mp4'}, 'tidak ada'], [{letak: 'a.png'}, 'bukan berkas video'], [{letak: 'lebar.mp4', dari: 9}, 'hanya 2 detik']]) { r = await see(args); ok(!r.ok && r.text.includes(why), `${JSON.stringify(args)}: ${r.text}`); }
    GLib.file_set_contents(`${work}/rusak.mp4`, '#EXTM3U\nhttp://contoh.id/a.ts'); r = await see({letak: 'rusak.mp4'}); ok(!r.ok && r.text.includes('tidak bisa dibaca'), `bukan video sungguhan: ${r.text}`);
    ctx.blind = () => true; ok(!(await see({letak: 'lebar.mp4'})).ok, 'otak tanpa mata');
}

const loop = new GLib.MainLoop(null, false); let code = 1;
main().then(() => { print(`${n} pemeriksaan gerak lolos`); code = 0; }, e => printerr(`${e}\n${e.stack}`)).finally(() => { Gio.Subprocess.new(['rm', '-rf', '--', root], 0).wait(null); loop.quit(); });
loop.run(); exit(code);
