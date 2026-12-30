// Perintah garis miring di kotak tulis, seperti di Claude Code. Dijalankan jendelanya sendiri, bukan oleh model, jadi tidak memakai kuota kecuali /compact.
import GLib from 'gi://GLib';
import {nameOf, homeOf, rootOf} from './projects.js';
import {EFFORTS, effortOf, modelOf} from './providers.js';
import {report, repeats} from './agent/health.js';
import {claudeUsage} from './agent/claude.js';
import {useText} from './agent/loop.js';

const levels = () => [['bawaan', 'Mengikuti bawaan modelnya'], ...Object.entries(EFFORTS)];
const level = e => e ? `${e} (${EFFORTS[e].toLowerCase()})` : 'bawaan model';
const go = id => ({app}) => { app.go(id); };
const need = app => { if (!app.active) throw new Error('Belum ada otak yang dipilih. Pakai /brain dulu.'); return app.active; };

// Pemakaian hari ini menurut log Veno, per model.
export function today(entries, now = GLib.DateTime.new_now_local()) {
    const day = now.format('%Y-%m-%d'), all = new Map();
    for (const e of entries) {
        if (e.tahap !== 'tugas' || GLib.DateTime.new_from_iso8601(e.waktu, null)?.to_local().format('%Y-%m-%d') !== day) continue;
        const a = all.get(e.model) ?? {kali: 0, masuk: 0, cache: 0, keluar: 0};
        for (const k of ['masuk', 'cache', 'keluar']) a[k] += e[k] ?? 0;
        a.kali++; all.set(e.model, a);
    }
    return [...all].map(([model, u]) => `${model}: ${u.kali} pesan${useText(u) ? `, ${useText(u)}` : ''}`);
}

export const markdown = chat => [`# ${chat.title || 'Obrolan dengan Veno'}`, ...chat.messages.filter(m => m.text && !m.auto && m.role !== 'tool').map(m => `**${m.role === 'user' ? 'Anda' : 'Veno'}:**\n\n${m.text}`)].join('\n\n') + '\n';

// Pesan yang mengubah berkas, yang terakhir lebih dulu.
const steps = app => [...app._talk?.chat.jejak ?? []].reverse().map((j, i) => [String(i + 1), `${j.at ? `${GLib.DateTime.new_from_unix_local(Math.floor(j.at / 1000)).format('%H:%M')} ` : ''}sebelum "${j.teks || 'pesan ini'}"`]);

// run(page, isian) mengembalikan teks untuk ditampilkan, atau tidak mengembalikan apa-apa. page: ChatPage. free: isiannya boleh ditulis bebas.
export const COMMANDS = [
    {name: 'help', alias: ['bantuan'], about: 'Semua perintah', run: ({app}) => `${COMMANDS.map(c => `/${c.name}  ${c.about}`).join('\n')}${app.skills.active.length ? '\n\nSkill yang aktif juga bisa dipanggil: /nama-skill lalu tugasnya.' : ''}`},
    {name: 'usage', alias: ['cost', 'pemakaian'], about: 'Sisa langganan Claude dan pemakaian token', run: async ({app, chat}) => {
        const out = [], max = app.settings.get_int('daily-limit'), [day, n] = app.settings.get_string('used').split(' '), used = day === GLib.DateTime.new_now_local().format('%Y-%m-%d') ? Number(n) || 0 : 0;
        if (app.programs.claude) try { out.push('Langganan Claude', ...await claudeUsage(app.programs.claude), ''); } catch (e) { out.push(`Langganan Claude tidak terbaca: ${e.message}`, ''); }
        const all = today(app.activity?.list() ?? []);
        out.push('Veno hari ini', ...all.length ? all : ['Belum ada pemakaian'], `Pesan terkirim: ${used}${max ? ` dari batas ${max}` : ', tanpa batas'}`, '', 'Obrolan ini', useText(chat.use) || 'Belum ada pemakaian');
        return out.join('\n');
    }},
    {name: 'context', alias: ['konteks'], about: 'Seberapa penuh percakapan ini, dan apa saja isinya', run: page => page.mode === 'work' ? page.showContext() : page.app.agent.context(page.chat)},
    {name: 'model', about: 'Ganti model; di dalam proyek hanya untuk proyek', free: true, options: app => (app.active?.models ?? []).map(m => [m, (app._talk?.mode === 'work' && app.heavy?.(app.active.id) || modelOf(app.active, app.models)) === m ? 'Sedang dipakai' : '']).concat(app.active?.models ? [['', 'Pilih atau tulis model lain']] : []),
        run: ({app, mode}, name) => { const p = need(app), work = mode === 'work'; if (!name) { app.brain.pickModel(p, work ? 'heavy' : ''); return null; } if (work) app.setHeavy(p.id, name); else app.setModel(p.id, name); return `Model ${p.name}${work ? ' untuk proyek' : ''}: ${name}`; }},
    {name: 'effort', alias: ['upaya'], about: 'Seberapa dalam modelnya berpikir', options: levels, run: ({app}, text) => {
        const p = need(app), e = effortOf(text);
        if (!text) return `Effort ${p.name}: ${level(app.effort(p.id))}. Pilihannya: ${levels().map(l => l[0]).join(', ')}.`;
        if (e === null) throw new Error(`Effort "${text}" tidak ada. Pilihannya: ${levels().map(l => l[0]).join(', ')}.`);
        app.setEffort(p.id, e);
        return `Effort ${p.name}: ${level(e)}. Berlaku mulai pesan berikutnya.`;
    }},
    {name: 'brain', alias: ['otak'], about: 'Ganti penyedia otak', options: app => app.providers.map(p => [p.id, app.lack(p) ? `${p.name}, ${app.lack(p)}` : p.name]), run: ({app}, text) => {
        if (!text) { app.go('brain'); return null; }
        const q = text.toLowerCase(), p = app.providers.find(x => x.id.toLowerCase() === q || x.name.toLowerCase() === q);
        if (!p) throw new Error(`Penyedia "${text}" tidak ada.`);
        app.settings.set_string('brain', p.id);
        return `Otak sekarang ${p.name}${app.lack(p) ? `, tetapi ${app.lack(p)}` : ''}.`;
    }},
    {name: 'clear', alias: ['new', 'reset', 'baru'], about: 'Mulai percakapan baru; yang lama tetap ada di riwayat', run: page => { page.clear(); }},
    {name: 'compact', alias: ['ringkas'], about: 'Ringkas percakapan supaya lebih hemat', free: true, run: (page, note) => page.compact(note)},
    {name: 'resume', alias: ['riwayat', 'history'], about: 'Buka percakapan lama', run: ({app}) => { app.past.popup(); }},
    {name: 'project', alias: ['proyek'], about: 'Pindah ke proyek lain', options: app => app.projects().map(p => [p.name, p.root]), run: ({app, folder}, text) => {
        if (!text) { folder.popup(); return; }
        const q = text.toLowerCase(), all = app.projects(), p = all.find(x => x.name.toLowerCase() === q || x.root === text);
        if (!p) throw new Error(`Proyek "${text}" tidak ada. Buka foldernya lewat daftar proyek di kiri.`);
        app.toProject(p.root);
    }},
    {name: 'rangkuman', alias: ['detail'], about: 'Buka rangkuman, catatan, dan ingatan proyek ini', run: ({app, chat}) => { const f = homeOf(chat); if (!f) throw new Error('Percakapan ini tidak punya proyek.'); app.showProject(rootOf(f)); }},
    {name: 'import', alias: ['impor'], about: 'Bawa percakapan Claude Code ke Veno', run: ({app}) => { app.bringIn(); }},
    {name: 'perbaiki', alias: ['fix', 'lapor'], about: 'Laporkan masalah Veno; Veno memperbaiki salinan kodenya', free: true, run: ({app}, keluhan) => {
        if (!keluhan) throw new Error('Tulis masalahnya, misalnya /perbaiki tombol salin tidak bekerja.');
        const jejak = (app.activity?.list() ?? []).filter(e => e.hasil === 'gagal').slice(-8).map(e => `${e.waktu.slice(0, 16)} ${e.alat ?? 'satu pesan'}: ${e.sebab ?? 'tanpa keterangan'}`);
        app.care.fixing = app.care.fix({keluhan, jejak});
    }},
    {name: 'diff', alias: ['perubahan'], about: 'Semua berkas yang berubah di percakapan ini', run: page => page.showChanges()},
    {name: 'undo', alias: ['rewind', 'urungkan'], about: 'Kembalikan berkas ke keadaan sebelum sebuah pesan', options: steps, run: async (page, text) => {
        const all = [...page.chat.jejak ?? []].reverse(), n = Number(text || 1);
        if (!all.length) throw new Error('Tidak ada perubahan berkas yang bisa dikembalikan.');
        if (!all[n - 1]) throw new Error(`Pilih angka 1 sampai ${all.length}. 1 berarti pesan terakhir.`);
        await page.rewind(all[n - 1], {sampai: n > 1});
    }},
    {name: 'redo', alias: ['ulangi'], about: 'Batalkan pengembalian terakhir', run: async page => { await page.redo(); }},
    {name: 'telegram', about: 'Sambungkan Veno ke Telegram', run: go('link')},
    {name: 'rename', alias: ['judul'], about: 'Ganti judul percakapan ini', free: true, run: ({app, chat}, title) => {
        if (!title) throw new Error('Tulis judulnya, misalnya /rename Formulir kantor.');
        chat.title = title.slice(0, 60);
        if (chat.messages.length) app.chats.save(chat, false);
        return `Judulnya sekarang "${chat.title}".`;
    }},
    {name: 'copy', alias: ['salin'], about: 'Salin jawaban terakhir', run: ({app, chat}) => {
        const m = chat.messages.findLast(q => q.role === 'assistant' && q.text);
        if (!m) throw new Error('Belum ada jawaban untuk disalin.');
        app.win.get_clipboard().set(m.text); app.toast('Jawaban terakhir disalin.');
    }},
    {name: 'export', alias: ['simpan'], about: 'Simpan percakapan ini ke berkas', run: page => { if (!page.chat.messages.length) throw new Error('Percakapannya masih kosong.'); page.export(markdown(page.chat)); }},
    {name: 'status', about: 'Otak, model, dan izin yang sedang berlaku', run: ({app, chat}) => {
        const p = app.active, s = app.settings;
        return [`Otak: ${p ? `${p.name}${app.lack(p) ? `, ${app.lack(p)}` : ''}` : 'belum dipilih'}`, ...p ? [`Model: ${modelOf(p, app.models) || 'belum dipilih'}${app.heavy?.(p.id) ? `, untuk proyek ${app.heavy(p.id)}` : ''}`, `Effort: ${level(app.effort(p.id))}`] : [], `Tubuh di desktop: ${app.desktop.alive ? 'aktif' : 'tidak aktif'}`,
            `Memakai komputer: ${{mati: 'dimatikan', tanya: 'ditanyakan dulu', bebas: 'selalu boleh'}[s.get_string('control')]}`, `Mode tugas: ${s.get_boolean('allow-work') ? 'menyala' : 'mati'}`, `Proyek: ${nameOf(homeOf(chat))}${chat.folder ? `, ${chat.folder}` : ''}`, `Skill aktif: ${app.skills.active.length}`].join('\n');
    }},
    {name: 'doctor', alias: ['periksa'], about: 'Periksa apa yang bermasalah', run: async ({app}) => report(await app.checkup(), repeats(app.activity?.list() ?? []))},
    {name: 'needs', alias: ['kebutuhan'], about: 'Periksa apakah kebutuhan Veno di komputer ini terpenuhi', run: go('needs')},
    {name: 'stop', alias: ['berhenti'], about: 'Hentikan yang sedang dikerjakan', run: page => { if (!page.cancel) throw new Error('Tidak ada yang sedang dikerjakan.'); page.cancel.cancel(); }},
    {name: 'memory', alias: ['ingatan'], about: 'Buka halaman Ingatan', run: go('memory')},
    {name: 'skills', alias: ['plugin', 'kemampuan'], about: 'Buka halaman Kemampuan', run: go('ability')},
    {name: 'mcp', alias: ['sambungan'], about: 'Buka halaman Sambungan', run: go('link')},
    {name: 'permissions', alias: ['izin'], about: 'Buka halaman Izin', run: go('access')},
    {name: 'config', alias: ['pengaturan'], about: 'Buka pengaturan otak', run: go('brain')},
];

// "/nama isian". Letak berkas seperti /home/saya bukan perintah. Hasil: {name, arg} atau null.
export function parse(text) {
    const m = text.match(/^\/([a-z][\w:.-]*)(?:\s+([\s\S]*))?$/i);
    return m && {name: m[1].toLowerCase(), arg: (m[2] ?? '').trim()};
}
export const find = name => COMMANDS.find(c => c.name === name || c.alias?.includes(name)) ?? null;
export const skillOf = (name, app) => app.skills.active.find(s => s.id.toLowerCase() === name) ?? app.skills.active.find(s => s.name.toLowerCase() === name) ?? null;

// Saran selama mengetik. put: isi kotak bila dipilih; more: masih menunggu isian, jadi belum dijalankan.
export function suggest(text, app) {
    const m = text.match(/^\/([\w:.-]*)$/), a = text.match(/^\/([\w:.-]+)[ ]([^\n]*)$/);
    if (m) {
        const q = m[1].toLowerCase(), rank = names => { const i = names.map(n => n.toLowerCase()); return i[0].startsWith(q) ? 0 : i.some(n => n.startsWith(q)) ? 1 : i.some(n => n.includes(q)) ? 2 : 9; };
        const mine = COMMANDS.map(c => ({put: `/${c.name}`, name: `/${c.name}`, about: c.about, more: !!c.options?.(app).length || ['rename', 'perbaiki'].includes(c.name), rank: rank([c.name, ...c.alias ?? []])}));
        const skills = app.skills.active.map(s => ({put: `/${s.id}`, name: `/${s.id}`, about: s.about.replace(/\s+/g, ' ').slice(0, 120), more: true, rank: rank([s.id, s.name]) + .5}));
        return [...mine, ...skills].filter(s => s.rank < 9).sort((x, y) => x.rank - y.rank).slice(0, 40);
    }
    const c = a && find(a[1].toLowerCase()), q = a?.[2].trim().toLowerCase();
    if (!c?.options) return [];
    return c.options(app).filter(([v, about]) => v.toLowerCase().includes(q) || about.toLowerCase().includes(q)).map(([v, about]) => ({put: `/${c.name} ${v}`.trim(), name: v || 'lainnya…', about, more: false, rank: v.toLowerCase().startsWith(q) ? 0 : 1})).sort((x, y) => x.rank - y.rank);
}
