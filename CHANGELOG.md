# Changelog

## Unreleased

- GNOME Shell 50 extension: animated body, dragging, command box, app, window and workspace actions, emergency stop
- Tauri desktop app skeleton and multi-platform release workflow
- Veno's body is now a constantly morphing liquid mass: it clumps, stretches, splits, melts, grows and snaps arms, and leaves sticky strings, drips and bubbles
- GNOME window (`apps/gnome`): chat, tasks, memory, brain, abilities, body, interaction and permission pages, with a live Veno
- Agent with 9router, Anthropic, Claude Code, Gemini, GPT, Ollama and custom providers; imports existing setups; model picker; skills from installed coding agents
- Opt-in task mode: files and terminal commands in one chosen folder, each approved first, while Veno watches
- D-Bus bridge between the window and the body
- Veno can use the computer: it reads a window's contents, clicks, types, presses keys and scrolls, after one on-screen consent that expires after 30 unused minutes. Typing into terminals and pressing risky buttons still ask every time, and password fields are never read or filled
- One permission gate for every tool: pressing Enter in other apps, unnamed buttons and unrecognised points now ask first, except in search fields, address bars and text editors
- Local activity log without typed text, window contents or file contents, kept for 30 days
- File changes made in task mode can be undone; the old contents are kept for 30 days
- Longer tasks get a visible plan: a step only counts as done with evidence, and unfinished steps are checked once before Veno reports back
- Messages sent while Veno is working steer the running task; interrupted tasks can be resumed after a crash
- Short provider outages are retried, repeated failures are stopped, and Claude Code now has a step limit too
- Notifications tell finished, partly finished and waiting-for-an-answer tasks apart; token use is shown per task
- Veno's body follows the chosen way of speaking, and text written on your behalf no longer uses Veno's persona
- Web pages inside browsers are readable, several clicks and keystrokes can run as one checked sequence, and Veno can zoom in or read the selected text
- Memories can belong to one project and replace older ones; long chats are summarised; old chats and chosen document folders (text, Markdown, PDF) are searchable locally
- Terminal commands run in a bubblewrap sandbox: only the work folder is writable, keys and browser profiles are hidden, and there is no internet unless you allow it
- Move, rename and trash files with undo; read SQLite databases
- MCP servers and registered API services, each call approved first, with keys kept in the keyring
- Activity page with health checks, repeated failures, schedules and the log
- Scheduled requests, optional background running, skills saved from successful work, spoken answers, a backup brain and a token limit
- Veno can repair a copy of its own code; safety code and existing tests are off limits, and nothing is installed before you review it
- Web search and page reading, with the results also shown in the browser; opens new windows on request and works around broken app shortcuts
- Web forms are read and filled in one go through Firefox's accessibility service, including fields inside popups and below the fold; every field is read back and the empty ones are named
- Reasoning effort per provider, from the chat menu, the Brain page or `/effort`
- Slash commands with suggestions, such as `/usage`, `/context`, `/compact`, `/model`, `/status` and `/export`; active skills can be called the same way
- Video uploads: Veno reads a package (`meta.txt`, video, thumbnail), picks files through the desktop's file dialog after approval, fills title, description and tags with the exact text, and asks before scheduling
- The pointer now moves along a human-like path carried by a tentacle instead of jumping
- While Veno holds the pointer, the physical mouse and touchpad are locked and a sign on its body says so; the keyboard stays free. The lock ends when the task finishes, fails, is stopped, or needs an answer
- Requirements page that checks this computer and explains how to fill the gaps, and a help window (F1)
- White body colour
- Movement follows physics: free fall and throws keep their momentum, grips take hold gradually, climbing is slower than descending, and swings conserve angular momentum
- Veno's language, typing reactions, visits and avoided apps are configurable
