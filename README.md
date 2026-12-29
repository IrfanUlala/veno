<p align="center"><img src="assets/veno.png" width="260" alt="Veno, a golden slime with branching veins"></p>

# Veno

[Bahasa Indonesia](README.id.md)

**A living slime that will become your desktop AI agent.** Veno crawls around your screen, reacts to you and carries out desktop actions. It is inspired by *Physarum polycephalum*, the brainless slime mold that still finds its way.

> [!NOTE]
> Early prototype. The GNOME body works; the AI agent is not built yet.

| Part | Status |
|---|---|
| Animated body and basic actions, GNOME Shell 50 | Working prototype |
| Desktop app for chat, history and approvals | Skeleton only |
| AI agent | Planned |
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

Veno only runs actions from a fixed list, never shell commands. Closing a window always asks first. The extension makes no network requests.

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

[GPL-2.0-or-later](LICENSE)
