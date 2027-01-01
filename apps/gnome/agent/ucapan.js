// Arti ucapan pendek yang tidak perlu ditanyakan ke model: jawaban izin, berhenti, dan berpindah proyek. Selain itu ucapannya dikirim sebagai pesan.
const tidy = s => s.toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const YES = new Set('ya iya yah yes yeah yep ok oke okay okey boleh silakan silahkan izinkan ijinkan setuju lanjut lanjutkan jalankan kerjakan sure allow approve approved go ahead do it'.split(' ')), CORE = new Set('ya iya yes yeah yep ok oke okay okey boleh silakan silahkan izinkan ijinkan setuju lanjut lanjutkan jalankan kerjakan sure allow approve approved ahead'.split(' '));
const SOFT = new Set('saya aku kami veno saja aja dong deh i please'.split(' ')), NO = /\b(tidak|tak|nggak|enggak|engga|gak|ga|jangan|tolak|batal|batalkan|belum|no|nope|not|dont|deny|reject|cancel)\b/;

// Jawaban atas pertanyaan izin: 'ya', 'tidak', atau null. "Ya" harus seluruh ucapannya, supaya kalimat orang lain yang kebetulan memuatnya tidak dianggap setuju. Satu kata menolak sudah cukup untuk menolak.
export function answer(text) {
    const words = tidy(text).split(' ').filter(Boolean);
    if (!words.length || words.length > 6) return null;
    if (NO.test(words.join(' '))) return 'tidak';
    return words.length <= 4 && words.every(w => YES.has(w) || SOFT.has(w)) && words.some(w => CORE.has(w)) ? 'ya' : null;
}

// Bahasa sebuah tulisan menurut kata-kata kecilnya: 'id', 'en', atau bawaannya bila tidak jelas.
const ID = new Set('yang dan di ke dari ini itu untuk dengan tidak sudah belum akan bisa ada pada saya kamu anda kami kita atau juga karena jadi lalu bila agar supaya sebagai adalah oleh lebih hanya masih apa bagaimana'.split(' ')), EN = new Set('the and of to is are in it that for with not have has was were will can this you i we or also because so then if as by be only still what how your my'.split(' '));
export function tongue(text, usual) {
    const words = tidy(text.replace(/```[\s\S]*?(```|$)|`[^`]*`|https?:\S+/g, ' ')).split(' ').slice(0, 400), count = set => words.filter(w => set.has(w)).length, id = count(ID), en = count(EN);
    return id > en * 1.5 ? 'id' : en > id * 1.5 ? 'en' : usual;
}

// Ucapan pendek ditulis dalam dua bahasa. Penolakan di salah satunya selalu menang.
export function either(text, other = '') { const all = [answer(text), answer(other)]; return all.includes('tidak') ? 'tidak' : all.includes('ya') ? 'ya' : null; }

const WORDS = [
    ['henti', /^(tolong |please )?(berhent\w{0,2}|hentikan|stop|batalkan|cancel)( (dulu|sekarang|saja|aja|veno|itu|tugasnya|pekerjaannya|it|that|now|the task))*$/],
    ['cukup', /^((sudah|udah) )?cukup( (dulu|veno|sekian|terima kasih|makasih))*$|^(oke? )?(terima kasih|makasih|thank you|thanks|thats all|goodbye|bye|sampai jumpa)( (veno|banyak|ya|very much|so much))*$/],
    ['status', /^(status(nya)?|(\w+ )?sampai (di )?mana( (sekarang|pekerjaannya|tugasnya))?|((bagaimana|gimana) )?(progres|progress|kemajuan)(nya)?|(apakah )?(sudah|udah) (selesai|beres)( (belum|atau belum))?|how far( are you)?|how is it going|hows it going|are you done( yet)?|whats the status)$/],
    ['baru', /^((mulai|buat|buka) )?(sesi|percakapan|obrolan|chat) baru$|^((start|open) )?(a )?new (session|chat|conversation)$/],
    ['umum', /^(pindah|kembali|ganti|buka) (ke )?obrolan umum$|^keluar dari proyek( ini)?$|^tanpa proyek$|^((go|switch) (back )?to )?(the )?general chat$|^leave (the|this) project$/],
];
const INTO = /^(?:tolong |coba |please )?(?:pindah|ganti|beralih|masuk|buka|kembali|switch|go|change|move|open)(?: saja| aja| back)?(?: (?:ke|to))?(?: the)? (?:proyek|projek|project) (.+)$/, ENDS = /^(?:please )?(?:switch|go|change|move)(?: back)? to (?:the )?(.+?) project$/;
const AND = /\s*[,.]?\s+(?:dan|lalu|kemudian|terus|and|then)\s+/i;

// Hasil: {apa: 'henti' | 'cukup' | 'status' | 'baru' | 'umum'}, {apa: 'proyek', nama, lanjut, longgar}, atau null bila untuk modelnya.
// nama: calon nama proyeknya, dari yang terpanjang. lanjut: sisa kalimatnya, bila nama yang pendek yang cocok.
export function order(text) {
    const said = tidy(text), known = WORDS.find(([, w]) => w.test(said));
    if (known) return {apa: known[0]};
    const whole = (INTO.exec(said) ?? ENDS.exec(said))?.[1];
    if (whole) { const i = text.search(AND), short = i > 0 ? INTO.exec(tidy(text.slice(0, i))) ?? ENDS.exec(tidy(text.slice(0, i))) : null; return {apa: 'proyek', nama: short ? [whole, short[1]] : [whole], lanjut: short ? text.slice(i).replace(AND, '').trim() : ''}; }
    // Kata "proyek" sering salah tertulis, jadi "pindah ke …" juga dicoba. longgar: bila tidak ada proyek yang cocok, ucapannya tetap pesan biasa.
    const loose = /^(?:[pb]inda\w*|switch)\b.* (\S+)$/.exec(said), words = said.split(' ');
    return loose && words.length <= 6 ? {apa: 'proyek', nama: [loose[1], words.slice(-2).join(' ')], lanjut: '', longgar: true} : null;
}

const bare = s => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
function apart(a, b) {
    let row = Array.from({length: b.length + 1}, (_v, i) => i);
    for (let i = 1; i <= a.length; i++) { const now = [i]; for (let j = 1; j <= b.length; j++) now[j] = Math.min(row[j] + 1, now[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = now; }
    return row[b.length];
}
// Proyek yang dimaksud. Pendengarnya sering menulis nama sedikit keliru, jadi yang paling mirip dipakai, asalkan hanya satu.
export function meant(name, projects) {
    const q = bare(name);
    if (!q) return null;
    const all = projects.map(p => { const n = bare(p.name); return {p, near: n === q ? 1 : 1 - apart(n, q) / Math.max(n.length, q.length)}; }).sort((a, b) => b.near - a.near);
    return all[0]?.near >= .6 && !(all[1]?.near >= all[0].near - .1 && all[0].near < 1) ? all[0].p : null;
}
