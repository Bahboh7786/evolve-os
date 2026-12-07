import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';
import { getSettings } from './settings';

export type LaunchResult = {
  ok: boolean;
  error?: string;
};

// Common Notepad++ install locations, used when no custom path is configured.
const NOTEPADPP_PATHS = [
  'C:\\Program Files\\Notepad++\\notepad++.exe',
  'C:\\Program Files (x86)\\Notepad++\\notepad++.exe',
];

// Append a line to a log file so launch failures can be diagnosed after the fact.
function log(message: string): void {
  try {
    const file = path.join(app.getPath('userData'), 'launch.log');
    fs.appendFileSync(file, `${new Date().toISOString()} ${message}\n`);
  } catch {
    // Logging must never break a launch.
  }
  console.log(`[launch] ${message}`);
}

// Open a program via the shell. We use cmd's `start`, which goes through
// ShellExecute (the same path as double-clicking in Explorer). That both
// resolves bare names like "mspaint.exe" (via App Paths + PATH) and launches
// the app in the foreground, focused and on top of other windows.
function openProgram(target: string): LaunchResult {
  const child = spawn('cmd.exe', ['/c', 'start', '', target], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.on('error', (err) => {
    log(`start error for "${target}": ${err.message}`);
  });
  child.on('close', (code) => {
    if (code !== 0) log(`start for "${target}" exited with code ${code}`);
  });
  child.unref();
  log(`launched "${target}"`);
  return { ok: true };
}

function resolveNotepadPlusPlus(): string | null {
  const configured = getSettings().notepadPlusPlusPath;
  if (configured && fs.existsSync(configured)) return configured;
  for (const candidate of NOTEPADPP_PATHS) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

// Resolve the real executable paths for Notepad and Paint. Paint ships only as
// a per-user App Execution Alias on Windows 10/11.
function resolveNotepadPath(): string | null {
  const candidate = path.join(
    process.env.SystemRoot ?? 'C:\\Windows',
    'System32',
    'notepad.exe',
  );
  return fs.existsSync(candidate) ? candidate : null;
}

function resolvePaintAliasPath(): string | null {
  const local = process.env.LOCALAPPDATA;
  if (!local) return null;
  const candidate = path.join(local, 'Microsoft', 'WindowsApps', 'mspaint.exe');
  return fs.existsSync(candidate) ? candidate : null;
}

// The per-user App Execution Alias is fast to check but only exposes a generic
// icon, so for the real Paint icon we resolve the actual exe via PowerShell
// (Get-AppxPackage) and cache the result for the lifetime of the process.
let cachedPaintExe: string | null | undefined;

async function resolveRealPaintExe(): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        '(Get-AppxPackage Microsoft.Paint | Select-Object -First 1 -ExpandProperty InstallLocation)',
      ],
      { timeout: 5000, windowsHide: true },
      (error, stdout) => {
        if (error) {
          resolve(resolvePaintAliasPath());
          return;
        }
        const dir = String(stdout || '')
          .trim()
          .split(/\r?\n/)
          .pop()
          ?.trim();
        const exe = dir ? path.join(dir, 'PaintApp', 'mspaint.exe') : null;
        resolve(exe && fs.existsSync(exe) ? exe : resolvePaintAliasPath());
      },
    );
  });
}

async function resolvePaintIconPath(): Promise<string | null> {
  if (cachedPaintExe !== undefined) return cachedPaintExe;
  cachedPaintExe = await resolveRealPaintExe();
  return cachedPaintExe;
}

// Extract an app's icon as a PNG data URL (empty string if unavailable).
async function iconToDataUrl(filePath: string | null): Promise<string> {
  if (!filePath) return '';
  try {
    const icon = await app.getFileIcon(filePath, { size: 'large' });
    if (icon.isEmpty()) return '';
    return icon.toDataURL();
  } catch {
    return '';
  }
}

export async function getTextEditorIcon(): Promise<string> {
  const settings = getSettings();
  if (settings.textEditor === 'notepad++') {
    return iconToDataUrl(resolveNotepadPlusPlus());
  }
  return iconToDataUrl(resolveNotepadPath());
}

export async function getPaintIcon(): Promise<string> {
  return iconToDataUrl(await resolvePaintIconPath());
}

export async function getCustomIcon(id: string): Promise<string> {
  const launcher = getSettings().extraLaunchers.find((item) => item.id === id);
  if (!launcher || !launcher.path) return '';
  return iconToDataUrl(fs.existsSync(launcher.path) ? launcher.path : null);
}

// Open a new text file in the configured editor (Notepad by default).
export function launchTextEditor(): LaunchResult {
  const settings = getSettings();
  if (settings.textEditor === 'notepad++') {
    const executable = resolveNotepadPlusPlus();
    if (!executable) {
      const message = 'Notepad++ was not found. Set its path in Settings.';
      log(message);
      return { ok: false, error: message };
    }
    return openProgram(executable);
  }

  return openProgram('notepad.exe');
}

// Open Microsoft Paint.
export function launchPaint(): LaunchResult {
  return openProgram('mspaint.exe');
}

// Launch one of the user's custom quick-launch programs by id.
export function launchCustom(id: string): LaunchResult {
  const launcher = getSettings().extraLaunchers.find((item) => item.id === id);
  if (!launcher || !launcher.path) {
    return { ok: false, error: 'That program is no longer configured.' };
  }
  // If the path looks like a filesystem path, confirm it exists first.
  const looksLikePath =
    path.isAbsolute(launcher.path) ||
    launcher.path.includes('\\') ||
    launcher.path.includes('/');
  if (looksLikePath && !fs.existsSync(launcher.path)) {
    return { ok: false, error: `Could not find "${launcher.path}"` };
  }
  return openProgram(launcher.path);
}
