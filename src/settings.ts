import { app, BrowserWindow } from 'electron';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { setPollInterval } from './clipboard';

export type QuickLaunch = {
  id: string;
  label: string;
  path: string;
};

export type FavoriteFolder = {
  id: string;
  label: string;
  path: string;
};

export type Settings = {
  alwaysOnTop: boolean;
  glassOpacity: number;
  pollIntervalMs: number;
  textEditor: 'notepad' | 'notepad++';
  notepadPlusPlusPath: string;
  extraLaunchers: QuickLaunch[];
  favoriteFolders: FavoriteFolder[];
  globalHotkey: string;
  fileClickAction: 'path' | 'file';
  fileCtrlClickAction: 'path' | 'file';
};

const DEFAULT_SETTINGS: Settings = {
  alwaysOnTop: true,
  glassOpacity: 0.85,
  pollIntervalMs: 750,
  textEditor: 'notepad',
  notepadPlusPlusPath: '',
  extraLaunchers: [],
  favoriteFolders: [],
  globalHotkey: 'Alt+`',
  fileClickAction: 'path',
  fileCtrlClickAction: 'file',
};

let settings: Settings = { ...DEFAULT_SETTINGS };

function settingsPath(): string {
  return path.join(app.getPath('userData'), 'settings.json');
}

// First-run (or first-launch-after-upgrade) favorites: the folders users
// actually care about, so they never have to see the C:\Users\... chain.
function seedFavoriteFolders(): FavoriteFolder[] {
  const favorites: FavoriteFolder[] = [];
  const candidates: Array<[string, string]> = [
    ['Desktop', app.getPath('desktop')],
    ['Downloads', app.getPath('downloads')],
    ['Documents', app.getPath('documents')],
  ];
  for (const [label, folder] of candidates) {
    try {
      if (folder && fs.existsSync(folder)) {
        favorites.push({ id: randomUUID(), label, path: folder });
      }
    } catch {
      // A missing path just means we skip that favorite.
    }
  }
  return favorites;
}

export function loadSettings(): Settings {
  try {
    const raw = fs.readFileSync(settingsPath(), 'utf8');
    const parsed = JSON.parse(raw) as Partial<Settings>;
    // If favorites are absent (older settings file), seed them once.
    const favoriteFolders = parsed.favoriteFolders ?? seedFavoriteFolders();
    settings = { ...DEFAULT_SETTINGS, ...parsed, favoriteFolders };
  } catch {
    settings = { ...DEFAULT_SETTINGS, favoriteFolders: seedFavoriteFolders() };
  }
  return { ...settings };
}

export function getSettings(): Settings {
  return { ...settings };
}

export function applySettings(
  win: BrowserWindow | null,
  partial: Partial<Settings>,
): Settings {
  settings = { ...settings, ...partial };

  if (win && !win.isDestroyed()) {
    win.setAlwaysOnTop(settings.alwaysOnTop);
  }
  setPollInterval(settings.pollIntervalMs);

  try {
    fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 2));
  } catch (err) {
    console.error('Failed to save settings', err);
  }

  return { ...settings };
}
