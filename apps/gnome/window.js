// Jendela Veno: Veno yang hidup dan menu di kiri, halaman di kanan. Agent berjalan di proses ini, bukan di shell.
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import {Tank} from './tank.js';
import {ChatPage} from './chat.js';
import {Telegram} from './agent/telegram.js';
import {MemoryPage} from './memory.js';
import {BrainPage} from './brain.js';
import {AbilityPage} from './ability.js';
import {Background, autostart} from './background.js';
import {Kendali} from './kendali.js';
import {CarePage} from './care.js';
import {DetailPage} from './detail.js';
import {help} from './help.js';
import {importer} from './importer.js';
import {LinkPage} from './link.js';
import {NeedsPage} from './needs.js';
import {accessPage, bodyPage, interactPage} from './body.js';
import {ProjectList, exists, group, homeOf, nameOf, robot, tilde} from './projects.js';
import {EFFORTS, PROVIDERS, missing, parseCustoms} from './providers.js';
import {Agent} from './agent/agent.js';
import {Briefs} from './agent/brief.js';
import {Desktop} from './agent/desktop.js';
import {checkup} from './agent/health.js';
import {relabel} from './agent/import.js';
import {keep, stopAll} from './agent/jobs.js';
import {Hooks} from './agent/hooks.js';
import {Lessons} from './agent/lessons.js';
import {Peta} from './agent/peta.js';
import {Links} from './agent/links.js';
import {Wants} from './agent/wants.js';
import {Recall} from './agent/recall.js';
import {Schedule} from './agent/schedule.js';
import {Skills} from './agent/skills.js';
import {lend} from './agent/mulut.js';
import {hush} from './agent/voice.js';
import {stop as stopVoice} from './agent/pocket.js';
import {Calls, voiceGroup} from './suara.js';
import {folderProblem} from './agent/tools.js';
import * as laptop from './agent/find.js';
import {HERE} from './settings.js';

// Dua yang pertama adalah percakapan dan dibuka lewat daftar proyek; selebihnya ada di bagian Pengaturan.
const TALKS = 2;
const PAGES = [
    ['chat', 'Obrolan', ''], ['work', 'Proyek', ''], ['memory', 'Ingatan', 'user-bookmarks-symbolic'], ['brain', 'Otak', 'network-server-symbolic'],
    ['ability', 'Kemampuan', 'application-x-addon-symbolic'], ['link', 'Sambungan', 'network-wired-symbolic'], ['care', 'Aktivitas', 'view-list-symbolic'], ['needs', 'Kebutuhan', 'computer-symbolic'], ['body', 'Tubuh', 'preferences-desktop-appearance-symbolic'], ['interact', 'Interaksi', 'input-mouse-symbolic'], ['access', 'Izin', 'security-high-symbolic'],
];

export function loadStyle() {
    Adw.StyleManager.get_default().color_scheme = Adw.ColorScheme.FORCE_DARK; // tubuhnya hitam; ruangnya malam
    const css = new Gtk.CssProvider();
    css.load_from_path(`${HERE}/style.css`);
    Gtk.StyleContext.add_provider_for_display(Gdk.Display.get_default(), css, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
}

export class VenoWindow {
    // programs dan desktop diisi oleh contoh tampilan dan tes; selebihnya dicari sendiri. data: folder data Veno; null berarti tanpa pencarian dan skill buatan sendiri.
    constructor(application, {settings, store, keyring, chats, activity = null, backups = null, desktop = null, programs = null, demo = false, data = null}) {
        Object.assign(this, {application, settings, store, keyring, chats, activity, backups, has: {}, found: null, programs: programs ?? {}, demo});
        this.win = new Adw.ApplicationWindow({application, title: 'Veno', default_width: 980, default_height: 760, width_request: 360, height_request: 480});
        this.desktop = desktop ?? new Desktop(() => this.agent.stopAll(), () => this._body());
        if (!desktop) lend(this.desktop); // yang dibacakan diucapkan kepalanya
        this.desktop.context = () => this.win.get_display().get_app_launch_context(); // supaya peramban yang dibuka langsung tampil di depan
        this.skills = new Skills(settings, undefined, data ? `${data}/skills` : null);
        this.trail = data ? `${data}/jejak` : null; // potret folder kerja, untuk melihat dan mengembalikan perubahan
        this.recall = data ? new Recall(settings, data) : null;
        this.schedule = new Schedule(data ? `${data}/jadwal.json` : null);
        this.wants = new Wants(data ? `${data}/kurang.json` : null);
        if (data) keep(`${data}/latar.json`);
        this.links = new Links(this);
        this.lessons = new Lessons(data ? `${data}/pelajaran.json` : null);
        this.peta = new Peta(data ? `${data}/peta.json` : null);
        this.hooks = new Hooks(data ? `${data}/hook.json` : null);
        this.briefs = new Briefs(data ? `${data}/proyek` : null, chats);
        this.telegram = new Telegram(this);
        this.background = new Background(this);
        // Teks yang disorot atau disalin, dibaca hanya saat alatnya dipanggil. Wayland hanya memberikannya ke jendela yang sedang dipakai.
        this.clip = primary => new Promise(done => { const d = this.win.get_display(), c = primary ? d.get_primary_clipboard() : d.get_clipboard(); c.read_text_async(null, (_c, r) => { try { done(c.read_text_finish(r)); } catch { done(null); } }); });
        this.agent = new Agent(this);

        this.tank = new Tank(settings);
        this.chat = new ChatPage(this);
        this.work = new ChatPage(this, 'work');
        this.memory = new MemoryPage(this);
        this.brain = new BrainPage(this);
        this.ability = new AbilityPage(this);
        this.link = new LinkPage(this);
        this.care = new CarePage(this);
        this.needs = new NeedsPage(this);
        this.detail = new DetailPage(this);
        this.side = new ProjectList(this); chats.changed = () => this.side.refresh();
        this.stack = new Gtk.Stack({transition_type: Gtk.StackTransitionType.CROSSFADE, transition_duration: 120, vexpand: true});
        const views = {chat: this.chat.widget, work: this.work.widget, memory: this.memory.widget, brain: this.brain.widget, ability: this.ability.widget, link: this.link.widget, care: this.care.widget, needs: this.needs.widget, body: bodyPage(settings), interact: interactPage(settings, this.voices = voiceGroup(this)), access: accessPage(settings)};
        for (const [id] of PAGES) this.stack.add_named(views[id], id);
        this.stack.add_named(this.detail.widget, 'detail');

        const group = new Gio.SimpleActionGroup();
        group.add_action(settings.create_action('brain'));
        this.win.insert_action_group('set', group);
        const page = new Gio.SimpleAction({name: 'page', parameter_type: new GLib.VariantType('s')}), model = new Gio.SimpleAction({name: 'model'});
        page.connect('activate', (_a, v) => this.go(v.unpack()));
        model.connect('activate', () => { if (this.active) this.brain.pickModel(this.active, this._talk === this.work && this.heavy(this.active.id) ? 'heavy' : ''); });
        const effort = this._effort = new Gio.SimpleAction({name: 'effort', parameter_type: new GLib.VariantType('s'), state: new GLib.Variant('s', '')});
        effort.connect('activate', (_a, v) => { if (this.active) this.setEffort(this.active.id, v.unpack()); });
        this.win.add_action(page); this.win.add_action(model); this.win.add_action(effort);
        const aid = new Gio.SimpleAction({name: 'help'}), keys = new Gtk.ShortcutController({scope: Gtk.ShortcutScope.MANAGED});
        aid.connect('activate', () => this.help());
        this.win.add_action(aid); keys.add_shortcut(Gtk.Shortcut.new(Gtk.ShortcutTrigger.parse_string('F1'), Gtk.NamedAction.new('win.help'))); this.win.add_controller(keys);

        this._layout();
        this.win.connect('notify::is-active', () => this.tank.run(this.win.is_active));
        this.win.connect('close-request', () => {
            this.tank.run(false);
            if (!this.agent.runs.size && !settings.get_boolean('background')) { this.close(); return false; }
            this.win.visible = false; // tugasnya diteruskan; kabarnya lewat notifikasi
            if (this.agent.runs.size) this._notify('Veno masih bekerja', 'Jendelanya ditutup, tetapi tugasnya diteruskan.');
            return true;
        });
        for (const k of ['brain', 'models', 'router-url', 'ollama-url', 'backup-brain', 'light-models', 'work-models', 'efforts']) settings.connect(`changed::${k}`, () => this.refresh());
        settings.connect('changed::customs', () => { this.brain.build(); this.refresh(); });
        this.refresh(); this._body();
        this.ready = Promise.all([this._keys(), programs ? null : this.scan().catch(e => logError(e, 'Veno'))]).then(() => { this.refresh(); this._cut(); });
        if (data) { this.kendali = new Kendali(this); this.kendali.sync(); } // tanpa data: jendela contoh atau tes, tidak menyentuh soket Veno yang asli
        if (data) relabel(chats).catch(e => logError(e, 'Veno'));
        if (data) { settings.connect('changed::background', () => { try { autostart(settings.get_boolean('background')); } catch (e) { logError(e, 'Veno'); this.toast('Mulai otomatisnya tidak bisa diatur.'); } }); this.background.start(); this.calls.start(); this.telegram.start().catch(e => logError(e, 'Veno')); }
        // Dilanjutkan di proyek yang terakhir dipakai, bukan di obrolan yang tidak bisa menyentuh berkas.
        this.go(settings.get_boolean('allow-work') && !folderProblem(settings.get_string('work-folder')) ? 'work' : 'chat');
    }

    close() { if (this._toys) GLib.source_remove(this._toys); this._toys = 0; this.work.background.close(); this.telegram.stop(); this.calls?.stop(); stopAll(); hush(); stopVoice(); this.kendali?.stop(); this.background.stop(); this.links.close(); hush(); }
    quit() { this.agent.stopAll(); this.close(); this.application.quit(); }
    help() { if (this._aid) return this._aid; this._aid = help(this); this._aid.dialog.connect('closed', () => { this._aid = null; }); return this._aid; }
    checkup() { return checkup(this); }
    bringIn() { return (this._importer = importer(this)); }

    _layout() {
        const state = new Gtk.Label({css_classes: ['suasana'], margin_top: 10, margin_bottom: 6, margin_start: 12, margin_end: 12, wrap: true, justify: Gtk.Justification.CENTER});
        let until = 0;
        const mood = () => { if (GLib.get_monotonic_time() > until) state.label = `Veno sedang ${this.tank.mood}`; };
        this.tank.connect('notify::mood', mood); mood();
        this.tank.said = text => { state.label = `"${text}"`; until = GLib.get_monotonic_time() + 4e6; GLib.timeout_add(GLib.PRIORITY_DEFAULT, 4100, () => { mood(); return GLib.SOURCE_REMOVE; }); };
        this.asleep = new Gtk.Label({label: 'Tubuhnya di desktop tidak aktif', css_classes: ['caption', 'dimmed'], margin_bottom: 6, wrap: true, justify: Gtk.Justification.CENTER,
            tooltip_text: 'Pasang dan nyalakan ekstensi symbiote@venoslime, lalu keluar dan masuk lagi ke sesi.'});
        this.nav = new Gtk.ListBox({css_classes: ['navigation-sidebar']});
        for (const [id, name, icon] of PAGES.slice(TALKS)) {
            const box = new Gtk.Box({spacing: 12});
            box.append(new Gtk.Image({icon_name: icon})); box.append(new Gtk.Label({label: name}));
            this.nav.append(new Gtk.ListBoxRow({child: box, name: id}));
        }
        this.nav.connect('row-activated', (_l, r) => this.go(r.name));
        const side = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL});
        this.tabs = new Gtk.Stack({vhomogeneous: false});
        this.tabs.add_titled(this.side.widget, 'proyek', 'Proyek'); this.tabs.add_titled(this.nav, 'atur', 'Pengaturan');
        // Kembali ke daftar proyek berarti kembali ke percakapan yang tadi dibuka.
        this.tabs.connect('notify::visible-child-name', () => { if (this.tabs.visible_child_name !== 'proyek' || this._talk || this.stack.visible_child_name === 'detail') return; const {show_content} = this.split; this.go(this.talk.mode); this.split.show_content = show_content; });
        for (const w of [this.tank, state, this.asleep, new Gtk.StackSwitcher({stack: this.tabs, halign: Gtk.Align.CENTER, margin_top: 4, margin_bottom: 6}), this.tabs]) side.append(w);
        const left = new Adw.ToolbarView({content: new Gtk.ScrolledWindow({child: side, hscrollbar_policy: Gtk.PolicyType.NEVER})});
        left.add_top_bar(new Adw.HeaderBar());

        const bar = new Adw.HeaderBar({title_widget: this.heading = new Adw.WindowTitle()});
        this.fresh = new Gtk.Button({icon_name: 'document-new-symbolic'});
        this.fresh.connect('clicked', () => this._talk?.clear());
        this.past = new Gtk.MenuButton({icon_name: 'document-open-recent-symbolic', tooltip_text: 'Semua sesi', popover: new Gtk.Popover()});
        this.past.popover.connect('show', () => this._history());
        bar.pack_start(this.fresh); bar.pack_start(this.past);
        bar.pack_end(new Gtk.Button({icon_name: 'help-browser-symbolic', tooltip_text: 'Bantuan (F1)', action_name: 'win.help'}));
        const box = new Gtk.Box({spacing: 6}), count = new Gtk.Label({css_classes: ['caption-heading'], visible: false});
        box.append(new Gtk.Image({icon_name: 'applications-engineering-symbolic'})); box.append(count);
        this.mend = new Gtk.Button({child: box, tooltip_text: 'Perbaikan Veno'}); this.mend.connect('clicked', () => this.care.showMends());
        bar.pack_end(this.mend);
        this.calls = new Calls(this); bar.pack_end(this.calls.mark);
        // n: banyaknya masalah berulang. state: '', 'jalan', atau 'siap' bila ada perbaikan yang menunggu keputusan.
        this.mendable = (n, state) => {
            count.label = state === 'siap' ? 'Siap' : state ? '…' : `${n}`; count.visible = !!state || n > 0;
            this.mend.tooltip_text = state === 'siap' ? 'Perbaikan menunggu keputusan Anda' : state ? 'Veno sedang memperbaiki kodenya' : n ? `${n} masalah bisa diperbaiki` : 'Perbaikan Veno';
        };
        this.care._trouble();
        this.toasts = new Adw.ToastOverlay({child: this.stack});
        const right = new Adw.ToolbarView({content: this.toasts});
        right.add_top_bar(bar);
        if (this.demo) right.add_top_bar(new Adw.Banner({title: 'Contoh tampilan: isinya karangan dan tidak ada yang disimpan', revealed: true}));
        this.page = new Adw.NavigationPage({title: 'Obrolan', child: right});
        this.split = new Adw.NavigationSplitView({sidebar: new Adw.NavigationPage({title: 'Veno', child: left}), content: this.page, min_sidebar_width: 250, max_sidebar_width: 280, show_content: true});
        this.win.content = this.split;
        const small = new Adw.Breakpoint({condition: Adw.BreakpointCondition.parse('max-width: 640sp')});
        small.add_setter(this.split, 'collapsed', true);
        this.win.add_breakpoint(small);
    }

    // Halaman percakapan yang sedang dibuka, bila ada.
    get _talk() { return {chat: this.chat, work: this.work}[this.stack.visible_child_name]; }
    // Halaman percakapan yang sedang atau terakhir dibuka.
    get talk() { return this._talk ?? this._last ?? this.chat; }

    // Judul jendela: sesi yang dibuka, dan di proyek mana ia bekerja.
    title() {
        const page = this._talk, c = page?.shown.chat, home = c && homeOf(c);
        if (this.stack.visible_child_name === 'detail') { const {root} = this.detail; this.page.title = this.heading.title = nameOf(root); this.heading.subtitle = tilde(root); this.side.refresh(); return; }
        this.page.title = this.heading.title = c ? (page.shown.title || c.title || 'Sesi baru').replace(/\s+/g, ' ') : PAGES.find(p => p[0] === this.stack.visible_child_name)[1];
        this.heading.subtitle = !c ? '' : home ? `${nameOf(home)}${c.salinan ? ' (salinan)' : ''} · ${tilde(home)}` : 'Tanpa proyek';
        this.side.refresh();
    }

    // Proyek yang foldernya masih ada, terakhir dipakai lebih dulu. Hasil: [{name, root}]
    projects() {
        const now = GLib.get_monotonic_time();
        if (!this._known || now > this._known.until) this._known = {until: now + 3e6, list: group(this.chats.heads(), ['work-folder', 'source-folder'].map(k => this.settings.get_string(k)).filter(exists)).filter(p => p.root && !p.gone).slice(0, 15).map(({name, root}) => ({name, root}))};
        return this._known.list;
    }
    // Nama proyek yang berisi kode Veno sendiri, bila foldernya sudah dipilih.
    get source() { const f = this.settings.get_string('source-folder'); return exists(f) ? nameOf(f) : ''; }

    // Membuka sebuah sesi, di halaman mana pun tempatnya.
    openChat(id) {
        const mode = this.work.threads.find(id) ? 'work' : this.chat.threads.find(id) ? 'chat' : this.chats.load(id)?.mode === 'work' ? 'work' : 'chat';
        this.go(mode); this[mode].open(id);
    }
    // Memilih proyek; root kosong berarti tanpa proyek. Obrolan umum yang sudah berisi ikut pindah, selain itu dimulai sesi baru. Yang sedang diketik tidak hilang.
    toProject(root, fresh = false) {
        const from = this.talk, c = from.shown.chat, to = root ? this.work : this.chat;
        if (!fresh && from.mode === to.mode && homeOf(c) === root) { this.go(to.mode); return; }
        if (!fresh && root && from.mode === 'chat' && c.messages.length) { from.move(from.shown, root); return; }
        if (root ? !to.setFolder(root) : to.clear()) return;
        to.take(from); this.go(to.mode);
    }

    // Halaman sebuah proyek: rangkuman, catatan, ingatan, dan sesinya.
    showProject(root) {
        this.detail.show(root); this.side.open.add(root);
        this.stack.visible_child_name = 'detail';
        this.nav.unselect_all(); this.tabs.visible_child_name = 'proyek';
        this.fresh.visible = this.past.visible = false;
        this.title(); this.split.show_content = true;
    }

    go(id) {
        const i = PAGES.findIndex(p => p[0] === id);
        if (i < 0) return;
        this.stack.visible_child_name = id;
        if (this._talk) this._last = this._talk;
        if (i < TALKS) this.nav.unselect_all(); else this.nav.select_row(this.nav.get_row_at_index(i - TALKS));
        this.tabs.visible_child_name = i < TALKS ? 'proyek' : 'atur';
        this.title();
        this.fresh.visible = this.past.visible = !!this._talk;
        this.fresh.tooltip_text = id === 'work' ? 'Sesi baru di proyek ini' : 'Obrolan baru';
        this.split.show_content = true;
        if (id === 'memory') { this.memory.lessons(); this.memory.map(); }
        this._talk?.focus();
    }

    _history() {
        const list = new Gtk.ListBox({css_classes: ['navigation-sidebar'], selection_mode: Gtk.SelectionMode.NONE}), pop = this.past.popover;
        const chats = this.chats.heads().filter(c => !robot(c)).sort((a, b) => b.at - a.at).slice(0, 50);
        for (const c of chats) {
            const row = new Gtk.Box({spacing: 8}), text = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, hexpand: true});
            text.append(new Gtk.Label({label: c.title || 'Tanpa judul', xalign: 0, ellipsize: 3, max_width_chars: 34}));
            text.append(new Gtk.Label({label: `${GLib.DateTime.new_from_unix_local(Math.floor(c.at / 1000)).format('%d/%m/%Y %H:%M')} · ${nameOf(homeOf(c))}`, xalign: 0, css_classes: ['caption', 'dimmed']}));
            const del = new Gtk.Button({icon_name: 'user-trash-symbolic', tooltip_text: 'Hapus obrolan ini', css_classes: ['flat'], valign: Gtk.Align.CENTER});
            del.connect('clicked', () => {
                if (c.salinan && GLib.file_test(c.folder, GLib.FileTest.IS_DIR)) { pop.popdown(); this.openChat(c.id); this.toast('Gabungkan atau buang dulu salinannya.'); return; }
                this.chats.remove(c.id); this.chat.forget(c.id); this.work.forget(c.id); this._history();
            });
            row.append(text); row.append(del);
            const r = new Gtk.ListBoxRow({child: row});
            r.connect('activate', () => { pop.popdown(); this.openChat(c.id); });
            list.append(r);
        }
        list.connect('row-activated', (_l, r) => { pop.popdown(); this.openChat(chats[r.get_index()].id); });
        const more = new Gtk.Button({label: 'Impor dari Claude Code…', css_classes: ['flat']}), all = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 6});
        more.connect('clicked', () => { pop.popdown(); this.bringIn(); });
        all.append(chats.length ? new Gtk.ScrolledWindow({child: list, propagate_natural_height: true, max_content_height: 420, min_content_width: 320, hscrollbar_policy: Gtk.PolicyType.NEVER})
            : new Gtk.Label({label: 'Belum ada riwayat', css_classes: ['dimmed'], margin_top: 12, margin_bottom: 12, margin_start: 18, margin_end: 18}));
        all.append(more); pop.child = all;
    }

    // Pekerjaan yang masih tercatat berjalan saat jendela baru dibuka berarti aplikasinya mati di tengah jalan. Ditawarkan sekali saja.
    _cut() {
        const cut = ['chat', 'work'].flatMap(m => this.chats.list(m)).filter(c => c.state === 'berjalan' && !this.agent.live.has(c.id)).sort((a, b) => b.at - a.at);
        for (const c of cut) { c.state = 'terputus'; try { this.chats.save(c, false); } catch (e) { logError(e, 'Veno'); } }
        if (cut.length) this.toast(`Terputus tadi: ${cut[0].title}`, 'Buka', () => this.openChat(cut[0].id));
    }

    toast(title, button = null, run = null) {
        const t = new Adw.Toast({title, use_markup: false, timeout: 5});
        if (button) { t.button_label = button; t.connect('button-clicked', run); }
        this.toasts.add_toast(t);
    }
    _notify(title, body, id = 'veno') { const n = new Gio.Notification(); n.set_title(title); n.set_body(body); this.application.send_notification(id, n); }

    // Penyedia bawaan dan buatan sendiri.
    get providers() { return [...PROVIDERS, ...parseCustoms(this.settings.get_string('customs'))]; }
    provider(id) { return this.providers.find(p => p.id === id) ?? null; }
    get active() { return this.provider(this.settings.get_string('brain')); }
    urlOf(p) { return p.url ? this.settings.get_string(p.url) : p.base; }
    get customs() { return parseCustoms(this.settings.get_string('customs')).map(({id, name, base, api}) => ({id, name, url: base, api})); }
    saveCustoms(list) { this.settings.set_string('customs', JSON.stringify(list)); }
    get models() { return this.settings.get_value('models').deepUnpack(); }
    setModel(id, name) { this.settings.set_value('models', new GLib.Variant('a{ss}', {...this.models, [id]: name})); }
    effort(id) { const e = this.settings.get_value('efforts').deepUnpack()[id] ?? ''; return Object.hasOwn(EFFORTS, e) ? e : ''; }
    setEffort(id, e) { const all = {...this.settings.get_value('efforts').deepUnpack(), [id]: e}; if (!e) delete all[id]; this.settings.set_value('efforts', new GLib.Variant('a{ss}', all)); }
    light(id) { return this.settings.get_value('light-models').deepUnpack()[id] ?? ''; }
    setLight(id, name) { const all = {...this.settings.get_value('light-models').deepUnpack(), [id]: name}; if (!name) delete all[id]; this.settings.set_value('light-models', new GLib.Variant('a{ss}', all)); }
    // Model di dalam proyek; kosong berarti sama dengan model utama.
    heavy(id) { return this.settings.get_value('work-models').deepUnpack()[id] ?? ''; }
    setHeavy(id, name) { const all = {...this.settings.get_value('work-models').deepUnpack(), [id]: name}; if (!name) delete all[id]; this.settings.set_value('work-models', new GLib.Variant('a{ss}', all)); }
    setKey(id, on) { this.has[id] = on; this.refresh(); }
    lack(p) { return missing(p, {key: !!this.has[p?.id], program: !!this.programs[p?.id], url: p?.url ? this.settings.get_string(p.url) : '', models: this.models}); }
    brainMissing() { return this.lack(this.active); }
    refresh() { this._effort.state = new GLib.Variant('s', this.active ? this.effort(this.active.id) : ''); this.brain.refresh(); this.chat.refresh(); this.work.refresh(); }

    async scan() { const {found, programs} = await laptop.scan(); this.found = found; this.programs = programs; this.refresh(); }
    async startRouter() {
        if (this._starting) return;
        this._starting = true;
        this.toast('Menyalakan 9router…');
        try { await laptop.startRouter(this.programs['9router'], this.settings.get_string('router-url')); this.toast('9router sudah menyala. Kirim lagi pesannya.'); }
        catch (e) { logError(e, 'Veno'); this.toast(e.message); }
        finally { this._starting = false; }
    }

    // Kabar dari halaman percakapan ke tubuh Veno, di jendela dan di desktop.
    watching(on, ok = true) {
        this.tank.watch(on, ok); this.desktop.watch(on, ok);
        if (this._toys) GLib.source_remove(this._toys);
        this._toys = 0; this._sent = '';
        if (!on) return;
        const tell = () => { const p = this.places(), s = JSON.stringify(p); if (s !== this._sent) { this._sent = s; this.desktop.places?.(p); } return GLib.SOURCE_CONTINUE; };
        tell(); this._toys = GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, 400, tell);
    }
    // Mikrofonnya sedang mendengarkan pengguna; tubuhnya memperlihatkannya. level: kerasnya suara, 0 sampai 1.
    hearing(on, level = 0) { this.tank.hear(on, level); this.desktop.hear?.(on, level); }
    // Semua ingatannya dihapus.
    forgotten() { this.tank.forget(); this.desktop.forget?.(); }
    // Letak widget percakapan di jendela ini: [x, y, lebar, tinggi]. Kosong bila yang terbuka halaman lain atau sebuah dialog.
    places() {
        const {win} = this, out = {width: win.get_width(), height: win.get_height(), places: {}}, page = this._talk;
        if (!page || win.visible_dialog) return out;
        const view = page.shown.scroll.compute_bounds(win), box = r => [r.get_x(), r.get_y(), r.get_width(), r.get_height()].map(Math.round);
        for (const [name, w] of Object.entries(page.toys)) {
            if (!w?.get_mapped()) continue;
            let [ok, r] = w.compute_bounds(win);
            if (ok && view[0] && (name === 'pesan' || name === 'kartu')) [ok, r] = r.intersection(view[1]); // hanya bagian yang tidak tergulir
            if (ok && r.get_width() > 8 && r.get_height() > 8) out.places[name] = box(r);
        }
        return out;
    }
    // Tahap pekerjaannya, nama dari STAGES di status.js. Tubuhnya bergerak mengikutinya.
    staging(name) { this.tank.stage(name); this.desktop.stage?.(name); }
    asked(title) { this.desktop.asked(); if (!this.win.is_active) this._notify('Veno menunggu jawaban Anda', title); }
    // state: 'selesai', 'sebagian', 'bertanya', atau 'terhenti'
    // of: {id, title, name, away, spoken, failed}. title diisi bila ada beberapa pekerjaan; away: yang terbuka percakapan lain.
    finished(mode, state, text, of = {}) {
        const ok = state !== 'terhenti'; this.care._trouble();
        if (mode === 'chat' && (state === 'selesai' || state === 'bertanya')) this.tank.feel('senang', 2);
        this.calls?.report(state, ok ? text : '', of).catch(e => logError(e, 'Veno'));
        if (this.win.is_active) return;
        if (mode === 'work') this._notify({selesai: 'Tugasnya selesai', sebagian: 'Tugasnya belum tuntas', bertanya: 'Veno bertanya'}[state] ?? 'Tugasnya berhenti', `${of.title ? `${of.title}. ` : ''}${text.slice(0, 200) || 'Buka Veno untuk melihatnya.'}`, of.title ? `tugas-${of.id}` : 'veno');
        else if (ok && text) { if (this.desktop.alive) this.desktop.say(text); else this._notify('Veno', text.slice(0, 200)); }
    }
    _body() { this.asleep.visible = !this.desktop.alive; }

    async _keys() {
        try { for (const p of this.providers) if (p.key !== 'none') this.has[p.id] = await this.keyring.has(p.id); }
        catch (e) { logError(e, 'Veno'); this.toast('Keyring sistem tidak bisa dibaca, jadi status kunci tidak diketahui.'); }
    }
}
