// Pengurai perintah murni: teks -> aksi dari daftar tetap. Tidak pernah menjalankan shell.
const DIRS = {
    kanan: 'next', berikutnya: 'next', next: 'next', right: 'next',
    kiri: 'prev', sebelumnya: 'prev', prev: 'prev', previous: 'prev', left: 'prev',
};

export function parseCommand(text) {
    const t = text.trim().toLowerCase().replace(/\s+/g, ' ');
    let m;
    if (/^(tidur|sleep)$/.test(t))
        return {type: 'sleep'};
    if (/^(bangun|wake)$/.test(t))
        return {type: 'wake'};
    if ((m = t.match(/^(?:(?:pindah|ganti|go|switch)(?: ke| to)? )?(?:workspace|desktop)(?: ke)? (\S+)$/))) {
        if (/^\d{1,2}$/.test(m[1]) && Number(m[1]) > 0)
            return {type: 'workspace', index: Number(m[1]) - 1};
        if (Object.hasOwn(DIRS, m[1]))
            return {type: 'workspace', dir: DIRS[m[1]]};
        return null;
    }
    if ((m = t.match(/^(?:buka|open|jalankan|launch) (.+)$/)))
        return {type: 'open', query: m[1]};
    if ((m = t.match(/^(?:fokus|focus)(?: ke| to)? (.+)$/)))
        return {type: 'focus', query: m[1]};
    if ((m = t.match(/^(?:tutup|close)(?: (.+))?$/))) {
        const q = m[1]?.replace(/^(jendela|window)( ini)?$|^(ini|this)$/, '') ?? '';
        return {type: 'close', query: q};
    }
    return null;
}
