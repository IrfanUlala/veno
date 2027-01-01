# Contributing

Issues and pull requests are welcome in English or Indonesian.

1. For anything large, open an issue first.
2. Fork, then branch from `main`.
3. Run the tests: `gjs -m gnome-extension/tests/test.js`
4. For desktop app changes, also run `cargo check` in `apps/desktop/src-tauri`.
5. Open a pull request that says what changed and how you tested it.

## Guidelines

- Keep `sim.js` and `commands.js` free of GNOME imports so they stay testable.
- A new action needs a parser test. If it can lose user data, it also needs a confirmation.
- Follow the rules in [ARCHITECTURE.md](docs/ARCHITECTURE.md#rules).
- Veno is an original character. Do not submit art based on characters you do not own.

Extension errors appear in `journalctl --user -f -o cat /usr/bin/gnome-shell`. On Wayland, log out and back in to load code changes.

Contributions are licensed under GPL-2.0-or-later. Contributions to the paths listed in [LICENSE-CHARACTER.md](LICENSE-CHARACTER.md) are licensed under the Veno Character License instead, and you allow the owner of the main repository to relicense them as part of Veno.
