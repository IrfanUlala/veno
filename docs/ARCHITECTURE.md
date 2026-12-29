# Architecture

```
 Desktop app (Tauri)          Agent service              Platform body
 chat, history, approvals <-> plans, picks actions <-> draws Veno, runs actions
 skeleton                     planned                    GNOME extension: working
```

- **Body** (`gnome-extension/`): the only part that touches windows. On Wayland, GNOME does not let ordinary apps control other windows, so this must be a Shell extension.
  - `sim.js`: movement, with no GNOME dependency
  - `draw.js`: Cairo rendering
  - `commands.js`: text to a fixed set of actions
  - `extension.js`: GNOME integration
- **Agent** (planned): a separate process, so a slow or crashed model cannot freeze the shell. It will reach the body over D-Bus on Linux.
- **Desktop app** (`apps/desktop/`): shared by all platforms.

## Rules

1. The model chooses from a fixed action list. It never gets a raw shell.
2. Destructive actions need user confirmation, enforced in the body rather than in the prompt.
3. Text from web pages, windows and files is data, never instructions.
4. The emergency stop works without the agent.
5. Screen contents are not sent anywhere by default.
