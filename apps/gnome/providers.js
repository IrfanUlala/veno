// Pilihan otak Veno. Murni data dan pemeriksaan; tidak ada yang menghubungi jaringan di sini.
export const PROVIDERS = [
    {id: '9router', name: '9router', about: 'Satu pintu ke banyak model, berjalan di komputer ini', key: 'optional', url: 'router-url', program: '9router', api: 'openai'},
    {id: 'anthropic', name: 'Anthropic', about: 'Model Claude lewat API, dibayar per pemakaian', key: 'required', base: 'https://api.anthropic.com/v1', api: 'anthropic', model: 'claude-opus-5-6'},
    {id: 'claude', name: 'Claude', about: 'Memakai login Claude Code di komputer ini, tanpa kunci', key: 'none', program: 'claude', model: 'sonnet', models: ['opus', 'sonnet', 'haiku']},
    {id: 'gemini', name: 'Gemini', about: 'Model Google lewat API', key: 'required', base: 'https://generativelanguage.googleapis.com/v1beta/openai', api: 'openai'},
    {id: 'gpt', name: 'GPT', about: 'Model OpenAI lewat API', key: 'required', base: 'https://api.openai.com/v1', api: 'openai'},
    {id: 'ollama', name: 'Ollama', about: 'Model lokal: tidak keluar dari komputer ini, tetapi membebani laptop', key: 'none', url: 'ollama-url', api: 'openai'},
];
export const APIS = {openai: 'OpenAI', anthropic: 'Anthropic'};
export const validUrl = s => /^https?:\/\/[^\s/?#@]+(\/[^\s?#]*)?$/.test(s);
export const cleanUrl = s => s.trim().replace(/\/+$/, '').replace(/\/(chat\/completions|messages|models)$/, '');

// Penyedia buatan pengguna, dari pengaturan "customs". Isi yang rusak diabaikan.
export function parseCustoms(json) {
    let list;
    try { list = JSON.parse(json); } catch { return []; }
    if (!Array.isArray(list)) return [];
    return list.filter(c => /^kustom-[\w-]+$/.test(c?.id) && typeof c.name === 'string' && c.name && validUrl(c.url) && Object.hasOwn(APIS, c.api))
        .map(({id, name, url, api}) => ({id, name, about: url, key: 'optional', base: url, api, custom: true}));
}
// Seberapa dalam modelnya berpikir. Nama tingkatnya sama dengan di Claude Code.
export const EFFORTS = {low: 'Rendah', medium: 'Sedang', high: 'Tinggi', xhigh: 'Sangat tinggi', max: 'Maksimal'};
// Hasil: nama tingkatnya, '' untuk bawaan model, atau null bila tidak dikenal.
export function effortOf(text) {
    const t = text.trim().toLowerCase();
    if (/^(bawaan|auto|default)$/.test(t)) return '';
    return Object.entries(EFFORTS).find(([k, v]) => k === t || v.toLowerCase() === t)?.[0] ?? null;
}
export const modelOf = (p, models) => models[p.id] || p.model || '';

// Yang masih kurang sebelum otak ini bisa dipakai, atau null bila lengkap.
// have: {key: bool, program: bool, url: string, models: {id: nama}}
export function missing(p, have) {
    if (!p) return 'belum dipilih';
    if (p.program && !have.program && p.id === 'claude') return `${p.program} belum terpasang`;
    if (p.key === 'required' && !have.key) return 'kunci API belum diisi';
    if (p.url && !validUrl(have.url)) return 'alamatnya tidak valid';
    if (!modelOf(p, have.models)) return 'model belum dipilih';
    return null;
}
