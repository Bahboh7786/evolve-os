import { app, BrowserWindow, Menu, nativeImage, Tray } from 'electron';
import { clearAllClips, redoClips, undoClips } from './store';

// The icon is embedded as a base64 PNG so there are no file-path headaches.
// (Swap for a real .ico file when we package the app.)
const ICON =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAA1klEQVR4nO2XwQ2EIBBFbYBS6MIe6IEe6MFqvO7Z+/ajQxwSgxLYEfjG7CTvYjT/AzPjMAz/+DH096OIkbCEYyw/Uy2FDTETawb/jqkp7Fe2FAjH+G/Gu+JOIBzjpOJTBfHAhFi5bCf4zGuLB/I5IUy44sTMiZuG4oF0ieqyOr/LnBJXHcQD547ZOPnyyaj3ft7LgL0y0KL2U5x7whMMwI8AnoTYMmQTuEbEBrCtmE3gfkYdkrFsRNPIgeRgAjeSVd4J2VB6MIEbyyMjmIvJhRHM1ey1sQFoenD38napmAAAAABJRU5ErkJggg==';

// Module-level so the tray object isn't garbage-collected away.
let tray: Tray | null = null;

export function createTray(getWindow: () => BrowserWindow | null) {
  const icon = nativeImage.createFromDataURL(ICON);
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