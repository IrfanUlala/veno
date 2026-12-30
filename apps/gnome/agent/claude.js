// Otak "Claude": Claude Code yang sudah login di komputer ini. Alat bawaannya dimatikan;
// ia hanya memakai alat Veno lewat server MCP kecil di soket pribadi, jadi izinnya sama dengan otak lain.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.DataInputStream.prototype, 'read_line_async', 'read_line_finish_utf8');
Gio._promisify(Gio.Subprocess.prototype, 'wait_async', 'wait_finish');
Gio._promisify(Gio.Subprocess.prototype, 'communicate_utf8_async', 'communicate_utf8_finish');
Gio._promisify(Gio.OutputStream.prototype, 'write_bytes_async', 'write_bytes_finish');
const HERE = GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]);
const enc = o => new TextEncoder().encode(`${JSON.stringify(o)}\n`);

// Satu sambungan MCP: satu baris JSON untuk tiap pesan. run(nama, isian) → {ok, text, image?}
export async function serve(conn, tools, run) {
    const input = new Gio.DataInputStream({base_stream: conn.get_input_stream()}), out = conn.get_output_stream();
    // Bergiliran dan tanpa menunggu di jalur utama: potret yang besar atau pembaca yang lambat tidak boleh membekukan jendelanya.
    let last = Promise.resolve();
    const send = o => { last = last.then(async () => {
        const all = enc({jsonrpc: '2.0', ...o});
        for (let at = 0; at < all.length;) at += await out.write_bytes_async(new GLib.Bytes(all.subarray(at, at + 65536)), GLib.PRIORITY_DEFAULT, null);
    }).catch(e => { if (!(e instanceof GLib.Error)) logError(e, 'Veno'); }); }; // GLib.Error: pembacanya sudah pergi
    for (;;) {
        const [l] = await input.read_line_async(GLib.PRIORITY_DEFAULT, null);
        if (l === null) return;
        const {id, method, params} = JSON.parse(l);
        if (id === undefined) continue;
        if (method === 'initialize') send({id, result: {protocolVersion: params.protocolVersion, capabilities: {tools: {}}, serverInfo: {name: 'veno', version: '1'}}});
        else if (method === 'tools/list') send({id, result: {tools: tools.map(t => ({name: t.name, description: t.description, inputSchema: t.parameters}))}});
        else if (method === 'tools/call') run(params.name, params.arguments ?? {}).then(r => send({id, result: {content: [{type: 'text', text: r.text}, ...r.image ? [{type: 'image', data: r.image.data, mimeType: r.image.type}] : []], isError: !r.ok}}));
        else if (method === 'ping') send({id, result: {}});
        else send({id, error: {code: -32601, message: 'tidak ada'}});
    }
}

class ToolServer {
    constructor(tools, run) {
        this.dir = `${GLib.get_user_runtime_dir()}/veno-${GLib.uuid_string_random()}`;
        if (GLib.mkdir_with_parents(this.dir, 0o700) !== 0) throw new Error('Tidak bisa membuat folder sementara.');
        this.path = `${this.dir}/alat`;
        this.service = new Gio.SocketService();
        this.service.add_address(new Gio.UnixSocketAddress({path: this.path}), Gio.SocketType.STREAM, Gio.SocketProtocol.DEFAULT, null);
        this.service.connect('incoming', (_s, c) => { serve(c, tools, run).catch(e => logError(e, 'Veno')); return true; });
        this.service.start();
    }

    close() { this.service.stop(); this.service.close(); GLib.unlink(this.path); GLib.rmdir(this.dir); }
}

function launcher(program, home) {
    const l = new Gio.SubprocessLauncher({flags: Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE});
    l.set_cwd(home);
    for (const v of GLib.listenv()) if (/^(CLAUDECODE|CLAUDE_CODE_|CLAUDE_EFFORT|ANTHROPIC_)/.test(v)) l.unsetenv(v); // selalu memakai login miliknya
    l.setenv('PATH', `${GLib.path_get_dirname(program)}:${GLib.getenv('PATH')}`, true);
    return l;
}
const homeDir = () => { const home = `${GLib.get_user_data_dir()}/veno/claude`; GLib.mkdir_with_parents(home, 0o700); return home; };

// Sisa langganan menurut Claude Code sendiri. Perintah ini tidak memanggil model, jadi tidak memakai kuota.
export function usageLines(text) {
    const lines = [...text.matchAll(/^Current (session|week)(?: \(([^)]*)\))?:\s*(\d+)% used(?:.*?resets ([^\n]*))?/gm)].map(([, kind, which, used, reset]) =>
        `${kind === 'session' ? 'Sesi 5 jam' : `Minggu ini${which && which !== 'all models' ? ` (${which})` : ''}`}: ${used}% terpakai, sisa ${Math.max(0, 100 - used)}%${reset ? `, diisi lagi ${reset.trim()}` : ''}`);
    return lines.length ? lines : [text.trim().split('\n').slice(0, 6).join('\n').slice(0, 500) || 'Tidak ada keterangan'];
}
export async function claudeUsage(program) {
    const p = launcher(program, homeDir()).spawnv(['timeout', '20', program, '-p', '--output-format', 'json', '--tools', '', '--setting-sources', '', '--strict-mcp-config', '--no-session-persistence', '/usage']);
    const [out, err] = await p.communicate_utf8_async('', null);
    let r;
    try { r = JSON.parse(out); } catch { throw new Error(err.trim().split('\n').at(-1).slice(0, 200) || 'Claude Code tidak menjawab.'); }
    if (r.is_error || typeof r.result !== 'string') throw new Error(String(r.result ?? 'Claude Code tidak menjawab.').slice(0, 200));
    return usageLines(r.result);
}

// Hasil: {text, session, use, stop}. effort: '' berarti bawaan model. session: percakapan sebelumnya yang dilanjutkan, atau null.
// images: gambar dari pengguna, [{type, data}].
// idle: detik tanpa kabar sebelum dianggap macet. max: batas putaran; lewat dari itu prosesnya dihentikan dan stop berisi 'batas'. onSession dipanggil begitu nomor sesinya diketahui.
export async function askClaude({program, model, effort = '', system, prompt, images = [], session, tools, runTool, onText, onRound = () => {}, onUse = () => {}, onSession = () => {}, max = Infinity, idle = 180, cancel}) {
    // Diam terlalu lama padahal tidak sedang menunggu alat atau persetujuan: dianggap macet.
    let using = 0, beat = GLib.get_monotonic_time(), stuck = false, watch = 0;
    const tool = async (...a) => { using++; try { return await runTool(...a); } finally { using--; beat = GLib.get_monotonic_time(); } };
    const server = new ToolServer(tools, tool);
    try {
        const l = launcher(program, homeDir());
        l.setenv('MCP_TOOL_TIMEOUT', '3600000', true);
        const mcp = JSON.stringify({mcpServers: {veno: {command: 'python3', args: ['-I', `${HERE}/pipe.py`, server.path]}}});
        const p = l.spawnv([program, '-p', ...images.length ? ['--input-format', 'stream-json'] : [], '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--model', model, ...effort ? ['--effort', effort] : [], '--tools', '', '--setting-sources', '',
            '--strict-mcp-config', '--mcp-config', mcp, '--allowedTools', 'mcp__veno', '--system-prompt', system, ...session ? ['--resume', session] : []]);
        const stop = cancel?.connect(() => p.send_signal(15));
        watch = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, Math.max(1, Math.round(idle / 10)), () => { if (!using && GLib.get_monotonic_time() - beat > idle * 1e6) { stuck = true; p.force_exit(); } return GLib.SOURCE_CONTINUE; });
        const into = p.get_stdin_pipe(), out = new Gio.DataInputStream({base_stream: p.get_stdout_pipe()}), err = new Gio.DataInputStream({base_stream: p.get_stderr_pipe()});
        const said = [], spent = {masuk: 0, cache: 0, keluar: 0};
        let text = '', result = null, trouble = '', rounds = 0, id = session;
        const errors = (async () => {
            for (;;) {
                const [line] = await err.read_line_async(GLib.PRIORITY_DEFAULT, null);
                if (line === null) return;
                trouble = (trouble + line).slice(-400);
            }
        })().catch(() => {});
        try { into.write_all(images.length ? enc({type: 'user', message: {role: 'user', content: [...images.map(i => ({type: 'image', source: {type: 'base64', media_type: i.type, data: i.data}})), {type: 'text', text: prompt}]}}) : new TextEncoder().encode(prompt), null); into.close(null); } catch { /* prosesnya sudah mati; dijelaskan di bawah */ }
        for (;;) {
            const [line] = await out.read_line_async(GLib.PRIORITY_DEFAULT, null);
            if (line === null) break;
            beat = GLib.get_monotonic_time();
            let o;
            try { o = JSON.parse(line); } catch { continue; }
            const e = o.type === 'stream_event' ? o.event : null;
            if (o.type === 'system' && o.session_id && o.session_id !== id) onSession(id = o.session_id);
            if (e?.type === 'message_start') { if (++rounds > max) { p.send_signal(15); break; } if (text) said.push(text); text = ''; onRound(); }
            // Pemakaian sementara selama berjalan; angka pastinya ada di hasil akhirnya.
            if (e?.type === 'message_start' || e?.type === 'message_delta') {
                const u = e.message?.usage ?? e.usage ?? {};
                if (e.type === 'message_start') { spent.masuk += (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0); spent.cache += u.cache_read_input_tokens ?? 0; } else spent.keluar += u.output_tokens ?? 0;
                onUse({...spent});
            }
            if (e?.type === 'content_block_delta' && e.delta.type === 'text_delta') onText(text += e.delta.text);
            if (o.type === 'result') result = o;
        }
        await p.wait_async(null);
        await errors;
        if (stop) cancel.disconnect(stop);
        cancel?.set_error_if_cancelled();
        const all = () => [...said, text].filter(Boolean).join('\n\n').trim();
        if (rounds > max) return {text: all(), session: id, use: null, stop: 'batas'};
        if (stuck && !result) throw new Error(`Claude Code gagal: tidak ada kabar selama ${idle} detik, jadi dihentikan.`);
        if (!result || result.is_error) throw new Error(`Claude Code gagal: ${String(result?.result ?? trouble).slice(0, 300) || 'tanpa keterangan'}`);
        const u = result.usage ?? {}, cache = u.cache_read_input_tokens ?? 0;
        return {text: all() || (result.result ?? '').trim(), session: result.session_id, stop: null,
            use: {masuk: (u.input_tokens ?? 0) + cache + (u.cache_creation_input_tokens ?? 0), cache, keluar: u.output_tokens ?? 0, usd: result.total_cost_usd ?? 0}};
    } finally { if (watch) GLib.source_remove(watch); server.close(); }
}
