#!/usr/bin/env python3
"""Membandingkan token Veno dan Claude Code pada soal, model, dan effort yang sama. Memakai kuota akun, jadi tidak ikut tes otomatis.

  python3 apps/gnome/tests/banding.py --veno lama=/letak/veno-main --veno baru=/letak/veno-pr5 --soal akar,fitur --ulang 2 --batas 3

Semua peserta memakai program claude dan login yang sama. Programnya dibungkus (lihat bungkus()), sehingga tokennya dicatat dari
sumber yang sama dan Veno tidak perlu diubah. Soal dan penilainya dari soal.js dan sulit.js; modelnya tidak melihat penilainya.
Claude Code dijalankan dengan petunjuk dan alat bawaannya, tanpa pengaturan, MCP, dan CLAUDE.md milik pengguna, di dalam bwrap.
--batas: dolar menurut harga API. Diperiksa sebelum tiap jalan, jadi bisa lewat sebesar satu jalan.
"""
import argparse, json, os, pathlib, random, re, shutil, signal, statistics, subprocess, sys, tempfile, time

SINI = pathlib.Path(__file__).resolve()
JENIS = {'masuk': 'input_tokens', 'tulis_cache': 'cache_creation_input_tokens', 'baca_cache': 'cache_read_input_tokens', 'keluar': 'output_tokens'}


def bungkus(argv):
    """Menjalankan claude yang asli, menambahkan effort bila belum ada, dan menyalin aliran JSON-nya ke UKUR_LOG."""
    if '-p' not in argv or 'stream-json' not in argv:
        os.execv(os.environ['UKUR_CLAUDE'], ['claude', *argv])
    if '--effort' not in argv:
        argv = [*argv, '--effort', os.environ['UKUR_EFFORT']]
    p = subprocess.Popen([os.environ['UKUR_CLAUDE'], *argv], stdout=subprocess.PIPE)
    for s in (signal.SIGTERM, signal.SIGINT):
        signal.signal(s, lambda n, _f: p.send_signal(n))
    fd, _ = tempfile.mkstemp(suffix='.jsonl', prefix=f'{time.time_ns()}-', dir=os.environ['UKUR_LOG'])
    with os.fdopen(fd, 'wb') as log:
        for line in p.stdout:
            log.write(line); log.flush()
            try:
                sys.stdout.buffer.write(line); sys.stdout.buffer.flush()
            except BrokenPipeError:  # Veno sudah pergi; catatannya tetap diselesaikan
                pass
    sys.exit(p.wait())


def hitung(folder):
    """Jumlah token dari semua panggilan claude di satu jalan. modelUsage ikut menghitung model pembantu dan subagen.

    Sejak Claude Code 2.1.277, hasil sesi yang dilanjutkan (--resume) sudah memuat pemakaian sebelumnya. Jadi tiap sesi dihitung dari
    hasil terakhirnya saja; menjumlahkan semuanya menghitung bagian awalnya dua kali."""
    sesi = {}
    out = {**dict.fromkeys(JENIS, 0), 'usd': 0.0, 'putaran': 0, 'panggilan': 0, 'utuh': True, 'model': set()}
    for f in sorted(pathlib.Path(folder).glob('*.jsonl')):
        hasil, pesan, versi = None, {}, None
        for line in f.read_text().splitlines():
            try:
                o = json.loads(line)
            except ValueError:
                continue
            if o.get('subtype') == 'init' and o.get('claude_code_version'):
                versi = tuple(int(x) for x in re.findall(r'\d+', o['claude_code_version'])[:3])
            if o.get('type') == 'result':
                hasil = o
            if o.get('type') == 'assistant':
                pesan[o['message'].get('id')] = o['message'].get('usage') or {}
        out['panggilan'] += 1
        out['putaran'] += len(pesan)
        if hasil and hasil.get('modelUsage'):
            sesi[f.name if versi and versi < (2, 1, 277) else hasil.get('session_id') or f.name] = hasil
        else:  # dihentikan di tengah jalan: angkanya kurang dari sebenarnya
            out['utuh'] = False
            for u in pesan.values():
                for k, v in JENIS.items():
                    out[k] += u.get(v) or 0
    for hasil in sesi.values():
        for m, u in hasil['modelUsage'].items():
            out['model'].add(m)
            out['masuk'] += u.get('inputTokens', 0); out['keluar'] += u.get('outputTokens', 0)
            out['tulis_cache'] += u.get('cacheCreationInputTokens', 0); out['baca_cache'] += u.get('cacheReadInputTokens', 0)
        out['usd'] += hasil.get('total_cost_usd') or 0
    out['utuh'] = out['utuh'] and out['panggilan'] > 0
    out['model'] = sorted(out['model'])
    return out


def soal():
    kode = f"import {{SOAL}} from '{SINI.with_name('soal.js').as_uri()}'; import {{SULIT}} from '{SINI.with_name('sulit.js').as_uri()}'; print(JSON.stringify({{...SOAL, ...SULIT}}));"
    with tempfile.NamedTemporaryFile('w', suffix='.js') as f:
        f.write(kode); f.flush()
        return json.loads(subprocess.run(['gjs', '-m', f.name], capture_output=True, text=True, check=True).stdout)


def kurung(kerja, log, rumah, *, nilai=False):
    """Seluruh komputer hanya bisa dibaca. Saat menilai, internet juga ditutup."""
    boleh = [kerja] if nilai else [kerja, log, *(p for p in (f'{rumah}/.claude', f'{rumah}/.claude.json') if os.path.exists(p))]
    return ['bwrap', '--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc', '--tmpfs', '/tmp', *(x for p in boleh for x in ('--bind', str(p), str(p))),
            *(['--unshare-net'] if nilai else []), '--die-with-parent', '--chdir', str(kerja)]


def jalan_veno(letak, nama, _t, env, a, _kerja):
    r = subprocess.run(['gjs', '-m', f'{letak}/apps/gnome/tests/tugas.js', a.model, nama], env=env, capture_output=True, text=True)
    baris = next((l for l in r.stdout.splitlines() if l.startswith(('BERES', 'GAGAL'))), '')
    return baris.startswith('BERES'), (r.stdout + r.stderr).strip()[-1500:]


def jalan_claude(_letak, _nama, t, env, a, kerja):
    for k, v in t['files'].items():
        p = kerja / k
        p.parent.mkdir(parents=True, exist_ok=True); p.write_text(v)
    env = {k: v for k, v in env.items() if k not in ('CLAUDECODE', 'CLAUDE_EFFORT') and not k.startswith(('CLAUDE_CODE_', 'ANTHROPIC_'))}  # sama seperti Veno
    perintah = [*kurung(kerja, env['UKUR_LOG'], env['HOME']), 'claude', '-p', '--output-format', 'stream-json', '--verbose', '--model', a.model, '--setting-sources', '',
                '--strict-mcp-config', '--permission-mode', 'bypassPermissions', '--no-session-persistence']
    try:
        r = subprocess.run(perintah, input=t['say'], env=env, capture_output=True, text=True, timeout=420)  # batas waktunya sama dengan tugas.js
    except subprocess.TimeoutExpired:
        return False, 'terlalu lama'
    if r.returncode:
        return False, (r.stdout[-700:] + r.stderr[-700:]).strip()
    try:
        n = subprocess.run([*kurung(kerja, None, None, nilai=True), 'python3', '-B', '-c', t['nilai']], capture_output=True, text=True, timeout=60)
    except subprocess.TimeoutExpired:
        return False, 'penilaiannya terlalu lama'
    return n.returncode == 0, n.stderr.strip()[-700:]


def tabel(semua, peserta):
    print(f"\n{'':<12}{'beres':>7}{'masuk':>10}{'tulis cache':>13}{'baca cache':>12}{'keluar':>9}{'semua':>11}{'putaran':>9}{'USD':>9}   (rata-rata tiap jalan)")
    for p in peserta:
        r = [x for x in semua if x['peserta'] == p]
        if not r:
            continue
        m = lambda k: statistics.mean(x[k] for x in r)
        print(f"{p:<12}{sum(x['beres'] for x in r):>4}/{len(r):<2}{m('masuk'):>10,.0f}{m('tulis_cache'):>13,.0f}{m('baca_cache'):>12,.0f}{m('keluar'):>9,.0f}{sum(m(k) for k in JENIS):>11,.0f}{m('putaran'):>9.1f}{m('usd'):>9.4f}")
    if any(not x['utuh'] for x in semua):
        print('Ada jalan yang terhenti; token dan biayanya tercatat kurang dari sebenarnya.')


def utama():
    q = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    q.add_argument('--veno', action='append', default=[], metavar='NAMA=LETAK'); q.add_argument('--tanpa-claude', action='store_true')
    q.add_argument('--soal', required=True); q.add_argument('--ulang', type=int, default=1); q.add_argument('--batas', type=float, required=True)
    q.add_argument('--model', default='sonnet'); q.add_argument('--effort', default='medium'); q.add_argument('--hasil', default='banding.json')
    a = q.parse_args()
    asli = os.environ.get('UKUR_CLAUDE') or shutil.which('claude')
    kurang = [x for x in ('gjs', 'bwrap', 'python3') if not shutil.which(x)] + ([] if asli else ['claude'])
    if kurang:
        sys.exit(f"Belum terpasang: {', '.join(kurang)}")
    daftar, pilih = soal(), a.soal.split(',')
    if asing := [x for x in pilih if x not in daftar]:
        sys.exit(f"Soal tidak dikenal: {', '.join(asing)}. Yang ada: {', '.join(daftar)}")
    peserta = {n: (jalan_veno, str(pathlib.Path(l).resolve())) for n, l in (v.split('=', 1) for v in a.veno)}
    if not a.tanpa_claude:
        peserta['claude-code'] = (jalan_claude, None)
    semua, habis, dasar = [], 0.0, pathlib.Path(os.environ.get('XDG_CACHE_HOME') or pathlib.Path.home() / '.cache')
    dasar.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='veno-banding-', dir=dasar) as d:
        d = pathlib.Path(d)
        (d / 'bin').mkdir(); b = d / 'bin/claude'
        b.write_text(f'#!/bin/sh\nexec python3 {str(SINI)!r} --bungkus "$@"\n'); b.chmod(0o755)
        for i in range(a.ulang):
            for s in pilih:
                urut = list(peserta); random.Random(f'{i}{s}').shuffle(urut)  # supaya tidak ada yang selalu mendapat giliran pertama
                for p in urut:
                    if habis >= a.batas:
                        print(f'Batas ${a.batas} tercapai; sisanya tidak dijalankan.'); tabel(semua, peserta); return
                    log, kerja = d / f'log-{len(semua)}', d / f'kerja-{len(semua)}'
                    log.mkdir(); kerja.mkdir()
                    env = {**os.environ, 'PATH': f"{d / 'bin'}:{os.environ['PATH']}", 'UKUR_LOG': str(log), 'UKUR_CLAUDE': os.path.realpath(asli), 'UKUR_EFFORT': a.effort}
                    t0 = time.monotonic(); f, letak = peserta[p]
                    beres, catatan = f(letak, s, daftar[s], env, a, kerja)
                    r = {'peserta': p, 'soal': s, 'ulangan': i, 'beres': beres, 'detik': round(time.monotonic() - t0), **hitung(log), 'catatan': catatan}
                    semua.append(r); habis += r['usd']
                    pathlib.Path(a.hasil).write_text(json.dumps(semua, ensure_ascii=False, indent=1))  # tiap jalan, supaya tidak hilang bila dihentikan
                    print(f"{'BERES' if beres else 'GAGAL'} {p:<12}{s:<9}{sum(r[k] for k in JENIS):>9,} token, {r['putaran']} putaran, {r['detik']} dtk, ${r['usd']:.4f} (jumlah ${habis:.3f})", flush=True)
                    if not r['panggilan'] or not r['utuh'] and catatan != 'terlalu lama' and 'terlalu lama' not in catatan:
                        print(f'Dihentikan: pemakaiannya tidak tercatat utuh, jadi batasnya tidak bisa dijaga.\n{catatan}'); tabel(semua, peserta); sys.exit(1)
    tabel(semua, peserta)


if __name__ == '__main__':
    bungkus(sys.argv[2:]) if sys.argv[1:2] == ['--bungkus'] else utama()
