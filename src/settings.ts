import { app, BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { setPollInterval } from './clipboard';

export type QuickLaunch = {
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
};

const DEFAULT_SETTINGS: Settings = {
  alwaysOnTop: true,
  glassOpacity: 0.85,
  pollIntervalMs: 750,
  textEditor: 'notepad',
  notepadPlusPlusPath: '',
  extraLaunchers: [],
};

let settings: Settings = { ...DEFAULT_SETTINGS };

function settingsPath(): string {
  return path.join(app.getPath('userData'), 'settings.json');
}

export function loadSettings(): Settings {
  try {
    const raw = fs.readFileSync(settingsPath(), 'utf8');
    settings = { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    settings = { ...DEFAULT_SETTINGS };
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
