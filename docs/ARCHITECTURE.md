# Architecture

```
 Desktop app (Tauri)          Agent service              Platform body
 chat, history, approvals <-> plans, picks actions <-> draws Veno, runs actions
 GNOME window: working        working (GNOME)            GNOME extension: working
```

- **Body** (`gnome-extension/`): the only part that touches windows. On Wayland, GNOME does not let ordinary apps control other windows, so this must be a Shell extension.
  - `sim.js`: movement, with no GNOME dependency
  - `draw.js`: Cairo rendering
  - `commands.js`: text to a fixed set of actions
  - `extension.js`: GNOME integration
  - `symbiote@venoslime/bridge.js`: D-Bus interface, served only to the owner of `io.github.irfanulala.Veno`; also the consent dialog, virtual pointer and keyboard
- **Agent** (`apps/gnome/agent/`): runs inside the GNOME window's process, never in the shell, so a slow or crashed model cannot freeze the desktop.
  - `agent.js`: the loop; `brains.js` and `claude.js`: providers; `tools.js`: the action list and the single entry point `use`; `gate.js`: which clicks and keys must be approved; `activity.js`: the local activity log; `backup.js`: file copies for undo
  - `web.js`: search and page reading, refusing local and private addresses; `screen.js` and `screen.py`: window contents through AT-SPI, and screenshots
- **Desktop app** (`apps/desktop/`): shared by all platforms.

## Rules

1. The model chooses from a fixed action list. The one action that runs shell commands exists only in task mode, which is off by default. It also exists in a general chat for one folder the user approves. In a project that can be rolled back, sandboxed low-risk commands and file edits run without asking (`auto-work`, on by default). Other commands are shown in full and approved first; a plain dev server the user asked for is the exception. Administrator commands are refused.
2. Destructive actions need user confirmation, enforced in code (the body or the tool), never in the prompt.
3. Text from web pages, windows and files is data, never instructions.
4. The emergency stop works without the agent.
5. Window contents are read only when the agent looks at a window, after on-screen consent unless the user has turned that consent off, and go only to the active brain. Password fields are never read or filled. The agent can also see window titles, and in task mode the files it reads.
