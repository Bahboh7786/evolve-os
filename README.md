# Evolve OS

A lightweight clipboard manager / history app for Windows. It watches your
clipboard, keeps a searchable history of everything you copy, and lives quietly
in your system tray.

## Features

- **Clipboard watcher** — polls the clipboard and saves text to a local SQLite
  database, de-duplicating via SHA-256 so repeats never clutter your history.
- **History list** — click any clip to copy it back; delete single clips, clear
  all, and undo/redo any delete.
- **Live search** — filter the list as you type.
- **Quick-add** — type text and hit **Ctrl+C** (or Enter) to copy it straight
  into the clipboard and history.
- **Drag-to-reorder** — drag clips to reorder them; the order persists across
  restarts.
- **Pin (Save)** — pin clips so they survive "Clear all".
- **Edit** — rewrite a clip's text in place.
- **Import / Export** — back up and restore your history as JSON.
- **Settings** — always-on-top, glass opacity, poll interval, text editor and
  quick-launch programs, global hotkey, and file-click behavior (persisted to
  disk).
- **System tray** — close-to-tray, right-click menu (Show/Hide, Undo, Redo,
  Clear, DevTools, Quit).
- **Frameless glass UI** — always-on-top, draggable-anywhere, transparent
  window.
- **Places panel** — a resizable filesystem-tree sidebar: pin favorite folders
  (Desktop, Downloads, and Documents are auto-seeded), expand/collapse, click to
  open in Explorer (Ctrl+click), drag files/folders to move (Ctrl+drag copies)
  with collision prompts and full undo/redo, per-folder hide/show (session-only),
  and a refresh button to re-scan after changes in Explorer. File rows copy
  their path by default, or the file itself on Ctrl+click (both configurable).
- **Global hotkey** — `Alt` + backtick (configurable in Settings) toggles the
  window to the front or back, even when always-on-top is off.
- **Ctrl+wheel zoom** — scales the whole UI (persisted across restarts).
- **Single-display locking** — the window snaps to edges/corners and stays
  within one monitor instead of straddling two.

## Tech stack

- Electron (Forge) + Vite + TypeScript
- better-sqlite3 (native SQLite)
- Vanilla renderer (no UI framework)

## Requirements

- Node.js 20+ (developed on Node 24) and npm
- Windows (the `.exe` and Squirrel installer are Windows-only)
- Visual Studio Build Tools (C++ workload) — only needed to *rebuild* the native
  `better-sqlite3` module; not required for normal `npm start`.

## Getting started

```bash
npm install
npm start        # run in development (Vite dev server + HMR)
```

## Scripts

| Command | Description |
| --- | --- |
| `npm start` | Run the app in development |
| `npm run package` | Package the app (no installer) |
| `npm run make` | Build the Windows installer + `.exe` (Squirrel) |
| `npm run rebuild` | Rebuild the native `better-sqlite3` module for Electron |
| `npm run typecheck` | Type-check with `tsc --noEmit` |
| `npm run lint` | Lint + format check |

## Packaging

`npm run make` produces:

- `out/evolve-os-win32-x64/evolve-os.exe` — the unpacked app
- `out/make/squirrel.windows/x64/evolve-os-0.1.0 Setup.exe` — the installer

The custom app/installer/tray icon lives at `icon.ico` (shipped via
`extraResource` so the tray can load it at runtime). A
one-click desktop launcher is included as `launch.cmd` (idempotent — it won't
start a second instance).

## Project structure

| File | Purpose |
| --- | --- |
| `src/main.ts` | App lifecycle, window, tray wiring |
| `src/db.ts` | SQLite schema + migration |
| `src/clipboard.ts` | Clipboard watcher (polling + dedupe) |
| `src/store.ts` | Data operations + undo/redo |
| `src/settings.ts` | Settings load/save/apply |
| `src/fs.ts` | Filesystem tree (list, move/copy, undo/redo, backups) |
| `src/hotkey.ts` | Global hotkey (show/hide toggle) |
| `src/ipc.ts` | Main-process IPC handlers |
| `src/tray.ts` | System tray icon + menu |
| `src/preload.ts` | Context bridge (`window.evolveOS`) |
| `src/renderer.ts` | UI logic |
| `index.html`, `src/index.css` | Markup + styling |

## Notes / gotchas

- `better-sqlite3` is a native module and must be marked `external` in
  `vite.main.config.mts` (it can't be bundled). If it stops working after an
  upgrade, run `npm run rebuild`.
- The database lives in `%APPDATA%\evolve-os\evolve-os.db`; settings live in
  `%APPDATA%\evolve-os\settings.json`.
- The window "closes" to the tray — use **Quit** in the tray menu to actually
  exit.
- Overwritten files during a move/copy are backed up to
  `%APPDATA%\evolve-os\fileops-backup` (pruned on startup) so undo can restore
  them.
