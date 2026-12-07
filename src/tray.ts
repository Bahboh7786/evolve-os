import { app, BrowserWindow, Menu, nativeImage, Tray } from 'electron';
import path from 'node:path';
import { clearAllClips, redoClips, undoClips } from './store';

// The tray reuses the same icon.ico as the app/installer. In dev it's read
// from the project root; when packaged, `extraResource` copies it beside the
// asar so it's reachable via process.resourcesPath.
export function resolveIconPath(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'icon.ico');
  }
  return path.join(app.getAppPath(), 'icon.ico');
}

// Module-level so the tray object isn't garbage-collected away.
let tray: Tray | null = null;

export function createTray(getWindow: () => BrowserWindow | null) {
  const icon = nativeImage.createFromPath(resolveIconPath());
  tray = new Tray(icon);
  tray.setToolTip('Evolve OS');

  const showWindow = () => {
    const win = getWindow();
    if (win) {
      win.show();
      win.focus();
    }
  };

  // Right-click menu.
  const menu = Menu.buildFromTemplate([
    { label: 'Show Evolve OS', click: showWindow },
    { label: 'Hide window', click: () => getWindow()?.hide() },
    { type: 'separator' },
    { label: 'Undo', click: () => undoClips() },
    { label: 'Redo', click: () => redoClips() },
    { label: 'Clear history', click: () => clearAllClips() },
    { label: 'Toggle DevTools', click: () => getWindow()?.webContents.toggleDevTools() },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]);
  tray.setContextMenu(menu);

  // Left-click also opens the window.
  tray.on('click', showWindow);
}