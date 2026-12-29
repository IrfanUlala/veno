"""Potret isi folder kerja sebelum dan sesudah sebuah pesan, supaya perubahannya bisa dilihat dan dikembalikan.
Disimpan di repo git milik Veno sendiri, di luar folder kerja. Git milik proyeknya tidak disentuh.
Masukan JSON: {aksi: foto|beda|balik|salin|gabung, folder, gudang, dari?, ke?, hanya?, paksa?, salinan?}. Yang diabaikan .gitignore, berkas rahasia, dan berkas besar tidak ikut."""
import fcntl, json, os, shutil, subprocess, sys, tempfile, time

BIG, TOTAL, MANY, DAYS = 5_000_000, 300_000_000, 30_000, 30
SKIP = ['.env', '.env.*', '*.pem', '*.key', '*.p12', '*.kdbx', 'id_rsa*', 'id_ed25519*', 'id_ecdsa*', '*credentials*', '.netrc', '.npmrc', 'secret.*', 'secrets.*', 'node_modules/', '.venv/', 'venv/', '__pycache__/', 'target/', '.next/', '.gradle/']

ask = json.load(sys.stdin)
folder, store = os.path.realpath(ask['folder']), ask['gudang']
env = {k: v for k, v in os.environ.items() if not k.startswith('GIT_')}
env.update(GIT_CONFIG_GLOBAL='/dev/null', GIT_CONFIG_NOSYSTEM='1', GIT_TERMINAL_PROMPT='0', LC_ALL='C')

def git(*args, data=None, ok=(0,)):
    p = subprocess.run(['git', f'--git-dir={store}', f'--work-tree={folder}', *args], cwd=folder, env=env, input=data, capture_output=True)
    if p.returncode not in ok: raise RuntimeError(p.stderr.decode(errors='replace').strip()[-300:] or 'git gagal')
    return p.stdout

def tidy():
    """Repo milik folder yang sudah sebulan tidak dikerjakan dibuang."""
    base = os.path.dirname(store)
    for name in os.listdir(base) if os.path.isdir(base) else []:
        at = os.path.join(base, name)
        if len(name) == 24 and at != store and not os.path.islink(at) and os.path.isfile(f'{at}/HEAD') and os.path.getmtime(at) < time.time() - DAYS * 86400: shutil.rmtree(at, ignore_errors=True)

def photo():
    if not os.path.isfile(f'{store}/HEAD'):
        os.makedirs(os.path.dirname(store), mode=0o700, exist_ok=True)
        tidy()
        git('init', '-q', '--template=')
        for k, v in {'core.bare': 'false', 'gc.auto': '0', 'core.autocrlf': 'false', 'core.untrackedCache': 'true'}.items(): git('config', k, v)
    os.makedirs(f'{store}/info', exist_ok=True)
    os.utime(store)
    exclude = f'{store}/info/exclude'
    with open(exclude, 'w') as f: f.write('\n'.join(SKIP) + '\n')
    names = [n for n in git('ls-files', '-co', '--exclude-standard', '-z').split(b'\0') if n]
    if len(names) > MANY: raise RuntimeError('foldernya terlalu besar')
    total, big = 0, []
    for n in names:
        try: size = os.lstat(os.path.join(os.fsencode(folder), n)).st_size
        except OSError: continue
        if size > BIG: big.append(n)
        else: total += size
    if total > TOTAL: raise RuntimeError('foldernya terlalu besar')
    if big:
        git('rm', '-q', '--cached', '--ignore-unmatch', '--pathspec-from-file=-', '--pathspec-file-nul', data=b'\0'.join(b':(literal)' + n for n in big))
        with open(exclude, 'ab') as f:
            for n in big: f.write(b'/' + b''.join(b'\\' + bytes([c]) if c in b'\\*?[ !#' else bytes([c]) for c in n) + b'\n')
    git('add', '-A', '--ignore-errors', '.', ok=(0, 1, 128))
    return git('write-tree').decode().strip()

def changes(a, b):
    raw = git('diff', '--no-ext-diff', '--no-textconv', '--no-renames', '--raw', '--abbrev=64', '-z', a, b).split(b'\0')
    out = []
    for head, name in zip(raw[0::2], raw[1::2]):
        old, new, was, now, kind = head.decode().lstrip(':').split(' ')
        out.append({'nama': name.decode(errors='surrogateescape'), 'jenis': {'A': 'baru', 'D': 'hapus'}.get(kind[0], 'ubah'), 'mode': old, 'isi': was, 'kini': now})
    return out

def text(a, b, name):
    d = git('diff', '--no-ext-diff', '--no-textconv', '--no-renames', '--no-color', a, b, '--', f':(literal){name}').decode(errors='replace')
    lines = d.split('\n')
    at = next((i for i, l in enumerate(lines) if l.startswith('@@')), None)
    if at is None: return 0, 0, '(bukan teks)' if 'Binary files' in d else ''
    body = lines[at:]
    return sum(l.startswith('+') for l in body), sum(l.startswith('-') for l in body), '\n'.join(body).rstrip('\n')[:30000]

def put(name, mode, body):
    path = safe(name)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if os.path.lexists(path): os.unlink(path)
    if mode == '120000': os.symlink(os.fsdecode(body), path)
    else:
        with open(path, 'wb') as f: f.write(body)
        os.chmod(path, 0o755 if mode == '100755' else 0o644)

def trash(name):
    return subprocess.run(['gio', 'trash', '--', safe(name)], capture_output=True).returncode == 0

def safe(name):
    """Letaknya harus tetap di dalam folder kerja, juga bila ada tautan di tengah jalan."""
    path = os.path.join(folder, name)
    parent = os.path.realpath(os.path.dirname(path))
    if parent != folder and not parent.startswith(folder + os.sep): raise RuntimeError(f'{name} ada di luar folder kerja')
    return path

def back(a, b, only=None, force=()):
    """Mengembalikan perubahan a ke b. Yang sudah berubah lagi sesudah b tidak disentuh (bentrok), kecuali disebut di force."""
    now = photo()
    moved = {c['nama'] for c in changes(b, now)}
    did, left, clash = [], [], []
    for c in changes(a, b):
        name = c['nama']
        if only is not None and name not in only: continue
        if name in moved and name not in force:
            # Mungkin isinya sudah kembali seperti semula; itu bukan bentrokan.
            if any(x['nama'] == name for x in changes(a, now)): clash.append({'nama': name, 'beda': text(now, a, name)[2]})
            continue
        try:
            if c['jenis'] == 'baru':
                if os.path.lexists(safe(name)) and not trash(name): left.append(name); continue
            elif c['mode'] == '160000': left.append(name); continue
            else: put(name, c['mode'], git('cat-file', 'blob', c['isi']))
            did.append(name)
        except (OSError, RuntimeError): left.append(name)
    return {'balik': did, 'sisa': left, 'bentrok': clash, 'sebelum': now, 'sesudah': photo() if did else now}

class at:
    """Bekerja di folder lain dengan gudang yang sama dan catatan berkasnya sendiri, supaya keduanya bisa dibandingkan."""
    def __init__(self, other): self.other = os.path.realpath(other)
    def __enter__(self):
        global folder
        self.mine, folder = folder, self.other
        env['GIT_INDEX_FILE'] = f"{store}/salinan-{os.path.basename(os.path.dirname(folder))}"
    def __exit__(self, *_):
        global folder
        folder = self.mine
        del env['GIT_INDEX_FILE']

def copy(to):
    """Salinan utuh folder kerja, termasuk yang diabaikan git, supaya tesnya bisa berjalan di sana."""
    base = photo()
    os.makedirs(os.path.dirname(to), mode=0o700, exist_ok=True)
    subprocess.run(['cp', '-a', '--reflink=auto', '--', folder, to], check=True, capture_output=True)
    return base

def mode_of(tree, name): return git('ls-tree', tree, '--', f':(literal){name}').decode().split(' ')[0]

def merge(base, other, skip=()):
    """Membawa perubahan dari salinan ke folder aslinya, digabung baris demi baris bila keduanya berubah.
    Yang bertabrakan ditandai <<<<<<< di salinannya saja (tabrak). Yang tidak bisa digabung seperti teks dibiarkan di kedua tempat (sisa).
    Sesudahnya salinan disamakan dengan aslinya, jadi penggabungan berikutnya cukup dari "ke"."""
    with at(other): theirs = photo()
    now = photo()
    mine = {c['nama']: c for c in changes(base, now)}
    did, left, clash = [], list(skip), {}
    for c in changes(base, theirs):
        name, here = c['nama'], mine.get(c['nama'])
        if name in left: continue
        try:
            mode = mode_of(theirs, name) if c['jenis'] != 'hapus' else ''
            if here and here['kini'] == c['kini']: continue
            if mode == '160000': left.append(name); continue
            if not here:
                if c['jenis'] == 'hapus':
                    if os.path.lexists(safe(name)) and not trash(name): left.append(name); continue
                else: put(name, mode, git('cat-file', 'blob', c['kini']))
            elif 'hapus' in (c['jenis'], here['jenis']) or mode == '120000' or mode_of(now, name) == '120000': left.append(name); continue
            else:
                with tempfile.TemporaryDirectory() as d:
                    for n, blob in (('sini', here['kini']), ('asal', c['isi']), ('sana', c['kini'])):
                        with open(f'{d}/{n}', 'wb') as f: f.write(git('cat-file', 'blob', blob) if blob.strip('0') else b'')
                    r = subprocess.run(['git', 'merge-file', '-p', '-L', 'folder asli', '-L', 'sebelumnya', '-L', 'tugas ini', f'{d}/sini', f'{d}/asal', f'{d}/sana'], env=env, capture_output=True)
                if r.returncode > 127 or r.returncode < 0: left.append(name); continue
                if r.returncode: clash[name] = (mode, r.stdout); continue
                put(name, mode, r.stdout)
            did.append(name)
        except (OSError, RuntimeError): left.append(name)
    after = photo()
    with at(other):
        for name, (mode, body) in clash.items(): put(name, mode, body)
        for c in changes(theirs, after):
            name = c['nama']
            if name in clash or name in left: continue
            if c['jenis'] == 'hapus':
                if os.path.lexists(safe(name)): os.unlink(safe(name))
            elif mode_of(after, name) != '160000': put(name, mode_of(after, name), git('cat-file', 'blob', c['kini']))
    return {'masuk': did, 'sisa': left, 'tabrak': list(clash), 'dari': now, 'ke': after}

try:
    os.makedirs(os.path.dirname(store), mode=0o700, exist_ok=True)
    lock = open(f'{store}.kunci', 'w')
    fcntl.flock(lock, fcntl.LOCK_EX) # dua tugas bisa memotret folder yang sama pada saat bersamaan
    if ask['aksi'] == 'foto': out = {'id': photo()}
    elif ask['aksi'] == 'beda':
        now = ask.get('ke') or photo()
        all = changes(ask['dari'], now)
        files = []
        for c in all[:80]:
            plus, minus, body = text(ask['dari'], now, c['nama'])
            files.append({'nama': c['nama'].encode(errors='replace').decode(), 'jenis': c['jenis'], 'tambah': plus, 'kurang': minus, 'beda': body})
        out = {'ke': now, 'berkas': files, 'lebih': max(0, len(all) - 80)}
    elif ask['aksi'] == 'salin': out = {'id': copy(ask['salinan'])}
    elif ask['aksi'] == 'gabung': out = merge(ask['dari'], ask['salinan'], ask.get('lewati') or ())
    else: out = back(ask['dari'], ask['ke'], ask.get('hanya'), ask.get('paksa') or ())
except Exception as e: out = {'salah': str(e)}
print(json.dumps(out))
