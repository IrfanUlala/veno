<p align="center"><img src="assets/veno.png" width="260" alt="Veno, a grinning golden slime face with tentacle eyes"></p>

# Veno

[Bahasa Indonesia](README.id.md)

**A living slime that is your desktop AI agent.** Veno crawls around your screen, reacts to you and carries out desktop actions. It is inspired by *Physarum polycephalum*, the brainless slime mold that still finds its way.

> [!NOTE]
> Early prototype. The GNOME body and AI agent are ready to try.

| Part | Status |
|---|---|
| Animated body and basic actions, GNOME Shell 50 | Working prototype |
| Window for chat, tasks, history and approvals, GNOME | Working prototype |
| AI agent, GNOME | Working prototype |
| Cross-platform app (Tauri) | Skeleton only |
| Desktop control on other platforms | Planned |

Fedora with GNOME is the current focus.

## Try it on Fedora

```sh
git clone https://github.com/IrfanUlala/veno.git
cd veno
./gnome-extension/install.sh
```

Log out and back in, then run `gnome-extensions enable veno@venoslime`.

| Do this | How |
|---|---|
| Give a command | `Super+Alt+V`, or click Veno |
| Drag | Approach slowly, then hold left click |
| Sleep or wake | Right-click Veno |
| Emergency stop | `Super+Alt+Esc` (restart from the panel menu) |

Commands work in Indonesian and English: `open browser`, `focus terminal`, `workspace 2`, `close window`. The interface text is Indonesian for now.

### Update

```sh
cd veno
git pull
./gnome-extension/install.sh
```

Log out and back in to load the new version.

### Disable or uninstall

```sh
gnome-extensions disable veno@venoslime     # turn off, keep installed
gnome-extensions uninstall veno@venoslime   # remove
```

### Veno does not appear

1. Check the version with `gnome-shell --version`. Only GNOME 50 is supported.
2. If `gnome-extensions info veno@venoslime` says the extension does not exist, run `install.sh` again, then log out and back in.
3. Make sure extensions are allowed at all: `gsettings set org.gnome.shell disable-user-extensions false`
4. Run `gnome-extensions enable veno@venoslime`.
5. If "Veno" is in the top panel but the slime is missing, it may be stopped. Choose **Hentikan / hidupkan** from that menu. Veno also hides while a window is fullscreen, and lives only on the primary monitor.
6. Still missing? Look for errors with `journalctl --user -b -o cat /usr/bin/gnome-shell | grep -i veno` and include them in a [bug report](https://github.com/IrfanUlala/veno/issues/new/choose).

## Safety

The extension only runs actions from a fixed list and makes no network requests. Closing windows is always confirmed on screen.

Using the computer (reading a window, clicking, typing) needs one on-screen consent, which expires after 30 unused minutes, when Veno closes, or on emergency stop. You can turn it off, or drop the consent, on the permission page. Typing into terminals is confirmed, except a harmless one-line command you wrote yourself. Buttons such as Send, Delete or Pay, unnamed buttons, unrecognised points, and Enter outside search fields, address bars and text editors are asked about in the chat, and password fields are never read or filled. To read windows, Veno turns on the desktop's accessibility service.

The Veno window sends your chat, relevant memories and the contents of windows it looks at, sometimes as a screenshot, to the active brain provider. Search terms go to Brave Search and to Google in your browser. Keys are kept in the system keyring. Task mode is off by default. When on, Veno edits files and runs sandboxed, low-risk commands without asking in projects it can roll back; turn this off on the permission page to be asked first. Deleting, commands with internet access, commits, pushes and secret files are still asked about, but a project's own dev server starts without asking when you request it, and runs with internet access. With `bubblewrap` installed, commands run in a sandbox: only that folder is writable, keys and browser profiles are hidden, and there is no internet unless you allow it. Without it, commands run with all your permissions. Read them before allowing them. In a project, `/undo` reverts file changes, including those made by commands, but not files ignored by git, secret files, very large files, or anything outside the project folder. In a general chat, changes made by commands cannot be undone. Matching pieces of old chats and documents are also sent to the brain when Veno searches them; documents come only from folders you choose. Input for MCP tools and APIs goes to the services you register, and MCP server programs run with your permissions, outside the sandbox. Actions are logged in `~/.local/share/veno/aktivitas.jsonl` for 30 days, without typed text, window contents or file contents. `Super+Alt+Esc` stops everything.

## Veno window (GNOME)

Where you talk to Veno and configure everything. Press `Super+Alt+V` or click its body on the desktop to open it. The interface is in Indonesian; Veno itself can speak Indonesian, English, Javanese or Sundanese.

- **Chat**: searches the web, uses apps such as Firefox for you, opens apps, switches windows and workspaces, remembers things about you, searches old chats and documents
- **Tasks**: the brain works in one folder you choose, reading and editing files and running commands, while Veno watches and gets bored. Off by default
- **Brain**: 9router, Anthropic, Claude (Claude Code login), Gemini, GPT, Ollama, or any provider with its own URL and token. Existing setups on the machine can be imported
- **Project hooks**: your own commands, such as a linter, that always run after Veno edits a file or before it closes a task. Add them on the project page. They run in the same sandbox as Veno's commands, without internet; without `bubblewrap` they run with all your permissions. Their output is sent to the active brain
- **Abilities**: skills and plugins from Claude Code, Codex and others. Only the skills inside a plugin are supported, not its MCP servers or hooks
- **Connections**: MCP servers and API services you register yourself
- **Activity**: Veno's health, repeated problems, schedules and the log
- **Requirements**: what Veno needs on this computer, what is missing and how to add it
- **Interaction**: language, reactions to typing and the pointer, and apps to leave alone

Type `/` in the chat for commands such as `/usage`, `/effort` and `/compact`. Press F1 for help.

```sh
./gnome-extension/install-symbiote.sh   # the desktop body; log out and back in
./apps/gnome/install.sh                 # the window, added to the app menu
```

Straight from this folder, without installing:

```sh
./apps/gnome/veno          # the real window
./apps/gnome/veno --demo   # sample content, saves nothing
```

## Desktop app

Built with [Tauri](https://tauri.app). The release workflow is configured for `.deb`, `.rpm`, `.AppImage`, `.dmg` and `.exe`. An Arch `PKGBUILD` draft is in `packaging/arch`. There are no releases yet.

```sh
sudo dnf install webkit2gtk4.1-devel librsvg2-devel openssl-devel gcc rpm-build
cd apps/desktop
npm install
npm run dev
```

## More

[Architecture](docs/ARCHITECTURE.md) · [Roadmap](docs/ROADMAP.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

## License

Veno comes under two licenses:

- **Program code**: open source, [GPL-2.0-or-later](LICENSE)
- **Veno the character** (body, face, movement, behaviour, personality and artwork): source-available, [Veno Character License](LICENSE-CHARACTER.md)

You may read, run and change the character, and publish it in a fork that stays linked to this repository. **Do not copy or rewrite it into another repository, app or product** without written permission.
