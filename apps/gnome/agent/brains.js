// Penerjemah antara riwayat obrolan Veno dan API tiap penyedia.
// Riwayat: {role: 'user', text, jam?, images?: [{type, data}]} | {role: 'assistant', text, calls: [{id, name, args, extra?}], raw?} | {role: 'tool', id, name, text, error?}
import {HttpError, getJson, stream} from './http.js';
import {loose, spoken} from './mend.js';

const ANTHROPIC = '2026-10-21';
const FALLBACK = /^claude-(opus-5|sonnet-5-[56]|fable-5-[12])/;

// Sebagian model menulis pikirannya di dalam <think>; itu bukan jawaban.
export const visible = text => text.replace(/<think(ing)?>[\s\S]*?(<\/think(ing)?>|$)/g, '').replace(/^\s+/, '');
const parse = loose;

// Pesan pengguna beserta jam pengirimannya. Jamnya tersimpan di pesan itu, jadi pesan lama selalu dikirim persis sama dan cache penyedianya tetap berlaku.
// bekal: catatan aplikasi yang ikut terkirim, tetapi bukan kata-kata pengguna.
export const stamped = m => [m.text, m.bekal, m.jam && `[Jam pesan ini: ${m.jam}]`].filter(Boolean).join('\n\n');

export function toOpenAI(system, messages) {
    // Potret jendela dikirim sebagai pesan tersendiri, sesudah semua jawaban alat di giliran itu.
    const out = [], late = [], flush = () => { if (late.length) out.push({role: 'user', content: [{type: 'text', text: 'Potret jendela dari alat barusan.'}, ...late.splice(0)]}); };
    const one = m => m.role === 'user' ? {role: 'user', content: m.images?.length ? [{type: 'text', text: stamped(m)}, ...m.images.map(i => ({type: 'image_url', image_url: {url: `data:${i.type};base64,${i.data}`}}))] : stamped(m)}
        : m.role === 'tool' ? {role: 'tool', tool_call_id: m.id, content: m.text}
            : {role: 'assistant', content: m.text || (m.calls?.length ? null : '…'), ...m.calls?.length ? {tool_calls: m.calls.map(c => ({id: c.id, type: 'function', function: {name: c.name, arguments: JSON.stringify(c.args ?? {})}, ...c.extra ?? {}}))} : {}};
    for (const m of messages) { if (m.role !== 'tool') flush(); out.push(one(m)); if (m.image) late.push({type: 'image_url', image_url: {url: `data:${m.image.type};base64,${m.image.data}`}}); }
    flush();
    return [{role: 'system', content: system}, ...out];
}

export function toAnthropic(messages) {
    const out = [];
    for (const m of messages) {
        const blocks = m.role === 'user' ? [...(m.images ?? []).map(i => ({type: 'image', source: {type: 'base64', media_type: i.type, data: i.data}})), {type: 'text', text: stamped(m)}]
            : m.role === 'tool' ? [{type: 'tool_result', tool_use_id: m.id, content: m.image ? [{type: 'text', text: m.text}, {type: 'image', source: {type: 'base64', media_type: m.image.type, data: m.image.data}}] : m.text || '(kosong)', ...m.error ? {is_error: true} : {}}]
                : m.raw ?? [...m.text ? [{type: 'text', text: m.text}] : [], ...(m.calls ?? []).map(c => ({type: 'tool_use', id: c.id, name: c.name, input: c.args ?? {}}))];
        if (!blocks.length) blocks.push({type: 'text', text: '…'});
        const role = m.role === 'assistant' ? 'assistant' : 'user';
        if (out.at(-1)?.role === role) out.at(-1).content.push(...blocks); else out.push({role, content: [...blocks]});
    }
    return out;
}

// Menyatukan potongan panggilan alat; sebagian penyedia tidak memberi nomor urut.
export function mergeCalls(list, parts) {
    for (const p of parts ?? []) {
        let c = p.index !== undefined ? list.find(q => q.index === p.index && (!p.id || !q.id || q.id === p.id)) : p.id ? list.find(q => q.id === p.id) : list.at(-1);
        if (!c) list.push(c = {index: p.index, id: '', name: '', json: '', extra: null});
        if (p.id) c.id = p.id;
        if (p.function?.name && !c.name) c.name = p.function.name;
        const a = p.function?.arguments;
        if (a) c.json += typeof a === 'string' ? a : JSON.stringify(a);
        if (p.extra_content) c.extra = {extra_content: p.extra_content}; // tanda tangan pikiran Gemini harus dikembalikan utuh
    }
    return list;
}
const finish = list => list.filter(c => c.name).map((c, i) => ({id: c.id || `veno_${Date.now().toString(36)}_${i}`, name: c.name, args: parse(c.json), ...c.extra ? {extra: c.extra} : {}}));

async function openai(cfg, {system, messages, tools, onText, cancel}) {
    const body = {model: cfg.model, stream: true, ...cfg.uncounted ? {} : {stream_options: {include_usage: true}}, messages: toOpenAI(system, messages), ...cfg.effort ? {reasoning_effort: cfg.effort} : {}};
    if (tools.length) body.tools = tools.map(t => ({type: 'function', function: {name: t.name, description: t.description, parameters: t.parameters}}));
    let text = '', stop = null, use = null;
    const calls = [];
    for await (const o of stream(`${cfg.url}/chat/completions`, cfg.key ? {Authorization: `Bearer ${cfg.key}`} : {}, body, cancel)) {
        if (o.error) throw new Error(`Penyedianya menjawab dengan kesalahan: ${String(o.error.message ?? o.error).slice(0, 300)}`);
        if (o.usage) use = {masuk: o.usage.prompt_tokens ?? 0, cache: o.usage.prompt_tokens_details?.cached_tokens ?? 0, keluar: o.usage.completion_tokens ?? 0};
        const c = o.choices?.[0], d = c?.delta ?? c?.message;
        if (typeof d?.content === 'string' && d.content) { text += d.content; onText(visible(text)); }
        mergeCalls(calls, d?.tool_calls);
        if (c?.finish_reason) stop = c.finish_reason;
    }
    let said = visible(text).trimEnd(), done = finish(calls);
    // Sebagian model menulis panggilan alatnya sebagai teks biasa.
    if (!done.length && tools.length && /<(tool_call|function=)/.test(said)) { const s = spoken(said, new Set(tools.map(t => t.name))); said = s.text; done = s.calls.map((c, i) => ({id: `veno_${Date.now().toString(36)}_${i}`, ...c})); }
    return {text: said, calls: done, stop: {length: 'panjang', content_filter: 'tolak'}[stop] ?? null, use};
}

async function anthropic(cfg, {system, messages, tools, onText, cancel}) {
    const back = cfg.official && FALLBACK.test(cfg.model);
    const headers = {'anthropic-version': ANTHROPIC, 'x-api-key': cfg.key, ...back ? {'anthropic-beta': 'server-side-fallback-2026-07-01'} : {}};
    const body = {model: cfg.model, max_tokens: ['xhigh', 'max'].includes(cfg.effort) ? 64000 : 32000, stream: true, system, messages: toAnthropic(messages), cache_control: {type: 'ephemeral'}, ...back ? {fallbacks: 'default'} : {}, ...cfg.effort ? {output_config: {effort: cfg.effort}} : {}};
    if (tools.length) body.tools = tools.map(t => ({name: t.name, description: t.description, input_schema: t.parameters}));
    const blocks = [], use = {masuk: 0, cache: 0, keluar: 0};
    let stop = null;
    const said = () => blocks.filter(b => b?.type === 'text').map(b => b.text).join('');
    for await (const e of stream(`${cfg.url}/messages`, headers, body, cancel)) {
        if (e.type === 'error') throw Object.assign(new Error(`Penyedianya menjawab dengan kesalahan: ${String(e.error?.message ?? '').slice(0, 300)}`), {again: /overloaded|api_error|rate_limit/.test(e.error?.type ?? '')});
        const u = e.type === 'message_start' ? e.message?.usage : null;
        if (u) Object.assign(use, {masuk: (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), cache: u.cache_read_input_tokens ?? 0});
        if (e.type === 'content_block_start') blocks[e.index] = {...e.content_block, ...e.content_block.type === 'tool_use' ? {json: ''} : {}};
        else if (e.type === 'content_block_delta') {
            const b = blocks[e.index], d = e.delta;
            if (d.type === 'text_delta') { b.text += d.text; onText(said()); }
            else if (d.type === 'input_json_delta') b.json += d.partial_json;
            else if (d.type === 'thinking_delta') b.thinking += d.thinking;
            else if (d.type === 'signature_delta') b.signature = (b.signature ?? '') + d.signature;
        } else if (e.type === 'message_delta') { stop = e.delta.stop_reason ?? stop; use.keluar = e.usage?.output_tokens ?? use.keluar; }
    }
    const raw = blocks.filter(Boolean).map(({json, ...b}) => json === undefined ? b : {...b, input: parse(json) ?? {}});
    const calls = stop === 'tool_use' ? blocks.filter(b => b?.type === 'tool_use').map(b => ({id: b.id, name: b.name, args: parse(b.json)})) : [];
    return {text: said().trim(), calls, raw: calls.length ? raw : undefined, stop: {max_tokens: 'panjang', refusal: 'tolak'}[stop] ?? null, use};
}

// cfg: {api: 'openai' | 'anthropic', url, key, model, official, effort}. effort diturunkan di cfg bila modelnya tidak mengenalnya.
export async function ask(cfg, req) {
    const run = cfg.api === 'anthropic' ? anthropic : openai;
    try { return await run(cfg, req); } catch (e) {
        if (e instanceof HttpError && [400, 422].includes(e.status) && cfg.effort && /effort|reasoning|output_config|support think/i.test(e.message)) { cfg.effort = {max: 'xhigh', xhigh: 'high'}[cfg.effort] ?? ''; return ask(cfg, req); }
        if (e instanceof HttpError && [400, 422].includes(e.status) && !cfg.uncounted && /stream_options|include_usage/i.test(e.message)) { cfg.uncounted = true; return ask(cfg, req); } // penyedianya tidak bisa menghitung token
        if (e instanceof HttpError && [400, 404, 415, 422, 500].includes(e.status) && req.messages.some(m => m.image || m.images) && /image|vision|multimodal|content/i.test(e.message))
            return {...await ask(cfg, {...req, messages: req.messages.map(({image: _i, images: _j, ...m}) => m)}), blind: true}; // modelnya tidak bisa melihat gambar
        if (!(e instanceof HttpError) || ![400, 404, 422].includes(e.status) || !req.tools.length || !/tool|function/i.test(e.message)) throw e;
        return {...await run(cfg, {...req, tools: [], messages: req.messages.filter(m => m.role !== 'tool').map(({calls: _c, ...m}) => m)}), toolless: true}; // modelnya tidak mengenal alat
    }
}

export async function listModels(cfg, cancel = null) {
    const headers = cfg.api === 'anthropic' ? {'anthropic-version': ANTHROPIC, 'x-api-key': cfg.key} : cfg.key ? {Authorization: `Bearer ${cfg.key}`} : {};
    const o = await getJson(`${cfg.url}/models${cfg.api === 'anthropic' ? '?limit=1000' : ''}`, headers, cancel);
    return (o.data ?? o.models ?? []).map(m => String(m.id ?? m.name ?? '').replace(/^models\//, '')).filter(Boolean);
}
