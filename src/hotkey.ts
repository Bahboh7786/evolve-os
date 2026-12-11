import { BrowserWindow, globalShortcut } from 'electron';

let currentAccelerator: string | null = null;
let getWindow: (() => BrowserWindow | null) | null = null;

// Toggle the window: bring it to the front (restoring from tray/taskbar if
// needed), or hide it again if it's already focused and on top. Hiding lets
// Windows return focus to whatever was behind it.
function toggleWindow(win: BrowserWindow | null): void {
  if (!win || win.isDestroyed()) return;
  if (win.isVisible() && win.isFocused()) {
    win.hide();
    return;
  }
  if (win.isMinimized()) win.restore();
  if (!win.isVisible()) win.show();
  if (process.platform === 'win32') win.moveTop();
  win.focus();
}

// Store the window getter so the hotkey callback can reach the window.
export function initHotkey(winGetter: () => BrowserWindow | null): void {
  getWindow = winGetter;
}

// (Re)register the global hotkey. An empty string disables it. Returns false
// if registration failed (e.g. the accelerator is invalid or already taken).
export function setHotkey(accelerator: string): boolean {
  if (!getWindow) return false;

  if (currentAccelerator) {
    globalShortcut.unregister(currentAccelerator);
    currentAccelerator = null;
  }

  const accel = accelerator.trim();
  if (!accel) return true; // disabled

  const ok = globalShortcut.register(accel, () => toggleWindow(getWindow!()));
  if (ok) currentAccelerator = accel;
  else console.error(`Failed to register global shortcut "${accel}"`);
  return ok;
}

export function clearHotkey(): void {
  if (currentAccelerator) {
    globalShortcut.unregister(currentAccelerator);
    currentAccelerator = null;
  }
}
