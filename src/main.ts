import { app, BrowserWindow, Menu } from 'electron';
import path from 'node:path';
import started from 'electron-squirrel-startup';
import db from './db';
import { startClipboardWatcher } from './clipboard';
import { registerIpcHandlers } from './ipc';
import { createTray, resolveIconPath } from './tray';
import { loadSettings, getSettings } from './settings';
import { pruneBackups } from './fs';
import { clearHotkey, initHotkey, setHotkey } from './hotkey';

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (started) {
  app.quit();
}

// No menu bar — actions live in the tray icon's right-click menu.
Menu.setApplicationMenu(null);

let mainWindow: BrowserWindow | null = null;
let isQuitting = false;

const createWindow = () => {
  const settings = getSettings();
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 600,
    minWidth: 570,
    minHeight: 415,
    alwaysOnTop: settings.alwaysOnTop,
    frame: false,
    transparent: true,
    icon: resolveIconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(
      path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`),
    );
  }

  // Close-to-tray: hide instead of quitting, unless we're really quitting.
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });
};

app.whenReady().then(() => {
  const settings = loadSettings();
  pruneBackups();

  const { count } = db
    .prepare('SELECT COUNT(*) AS count FROM clips')
    .get() as { count: number };
  console.log(`Clips in the database: ${count}`);

  startClipboardWatcher(settings.pollIntervalMs);
  registerIpcHandlers(() => mainWindow);
  createWindow();
  createTray(() => mainWindow);

  initHotkey(() => mainWindow);
  setHotkey(settings.globalHotkey);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// Tray "Quit" sets this so the window can actually close.
app.on('before-quit', () => {
  isQuitting = true;
});

app.on('will-quit', () => {
  clearHotkey();
});

// Keep running in the tray even if all windows close.
app.on('window-all-closed', () => {
  // Intentionally do nothing — the app lives in the tray now.
});
