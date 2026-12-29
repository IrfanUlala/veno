"""Potret isi folder kerja sebelum dan sesudah sebuah pesan, supaya perubahannya bisa dilihat dan dikembalikan.
Disimpan di repo git milik Veno sendiri, di luar folder kerja. Git milik proyeknya tidak disentuh.
Masukan JSON: {aksi: foto|beda|balik, folder, gudang, dari?, ke?}. Yang diabaikan .gitignore, berkas rahasia, dan berkas besar tidak ikut."""
import json, os, shutil, subprocess, sys, time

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

def safe(name):
    """Letaknya harus tetap di dalam folder kerja, juga bila ada tautan di tengah jalan."""
    path = os.path.join(folder, name)
    parent = os.path.realpath(os.path.dirname(path))
    if parent != folder and not parent.startswith(folder + os.sep): raise RuntimeError(f'{name} ada di luar folder kerja')
    return path

def back(a, b):
    now = photo()
    moved = {c['nama'] for c in changes(b, now)}
    did, left = [], []
    for c in changes(a, b):
        name = c['nama']
        if name in moved: left.append(name); continue
        try:
            path = safe(name)
            if c['jenis'] == 'baru':
                if subprocess.run(['gio', 'trash', '--', path], capture_output=True).returncode: left.append(name); continue
            else:
                if c['mode'] == '160000': left.append(name); continue
                body = git('cat-file', 'blob', c['isi'])
                os.makedirs(os.path.dirname(path), exist_ok=True)
                if os.path.lexists(path): os.unlink(path)
                if c['mode'] == '120000': os.symlink(os.fsdecode(body), path)
                else:
                    with open(path, 'wb') as f: f.write(body)
                    os.chmod(path, 0o755 if c['mode'] == '100755' else 0o644)
            did.append(name)
        except (OSError, RuntimeError): left.append(name)
    return {'balik': did, 'sisa': left}

try:
    if ask['aksi'] == 'foto': out = {'id': photo()}
    elif ask['aksi'] == 'beda':
        now = ask.get('ke') or photo()
        all = changes(ask['dari'], now)
        files = []
        for c in all[:80]:
            plus, minus, body = text(ask['dari'], now, c['nama'])
            files.append({'nama': c['nama'].encode(errors='replace').decode(), 'jenis': c['jenis'], 'tambah': plus, 'kurang': minus, 'beda': body})
        out = {'ke': now, 'berkas': files, 'lebih': max(0, len(all) - 80)}
    else: out = back(ask['dari'], ask['ke'])
except Exception as e: out = {'salah': str(e)}
print(json.dumps(out))
