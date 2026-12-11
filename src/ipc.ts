import { BrowserWindow, dialog, ipcMain, screen } from 'electron';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  listChildren,
  moveEntry,
  openPath,
  redoLastFileOp,
  undoLastFileOp,
} from './fs';
import {
  addClip,
  clearAllClips,
  clearImages,
  copyClipToSystem,
  copyImageToSystem,
  deleteClip,
  deleteImage,
  editClip,
  getAllClips,
  importClips,
  listClips,
  listImages,
  moveClip,
  redoClips,
  redoImages,
  togglePin,
  undoClips,
  undoImages,
} from './store';
import { applySettings, getSettings } from './settings';
import { setHotkey } from './hotkey';
import {
  getCustomIcon,
  getPaintIcon,
  getTextEditorIcon,
  launchCustom,
  launchPaint,
  launchTextEditor,
} from './launch';

// Offset between the cursor and the window origin during a manual drag.
let dragOffset: { x: number; y: number } | null = null;

// Constrain a window position to a single display's work area, snapping to
// edges/corners when close. Prevents the window from straddling two monitors.
function snapToDisplay(
  x: number,
  y: number,
  width: number,
  height: number,
): { x: number; y: number } {
  const SNAP = 16;
  const display = screen.getDisplayMatching({ x, y, width, height });
  const wa = display.workArea;

  let nx = x;
  let ny = y;
  if (Math.abs(nx - wa.x) <= SNAP) nx = wa.x;
  if (Math.abs(ny - wa.y) <= SNAP) ny = wa.y;
  if (Math.abs(nx + width - (wa.x + wa.width)) <= SNAP) {
    nx = wa.x + wa.width - width;
  }
  if (Math.abs(ny + height - (wa.y + wa.height)) <= SNAP) {
    ny = wa.y + wa.height - height;
  }

  nx = Math.min(Math.max(nx, wa.x), wa.x + wa.width - width);
  ny = Math.min(Math.max(ny, wa.y), wa.y + wa.height - height);
  return { x: Math.round(nx), y: Math.round(ny) };
}

// Expose the store's functions to the renderer over IPC.
export function registerIpcHandlers(getWindow: () => BrowserWindow | null) {
  // Text clips
  ipcMain.handle('clips:list', () => listClips());
  ipcMain.handle('clips:copy', (_event, id: number) => copyClipToSystem(id));
  ipcMain.handle('clips:add', (_event, content: string) => addClip(content));
  ipcMain.handle('clips:delete', (_event, id: number) => deleteClip(id));
  ipcMain.handle('clips:pin', (_event, id: number) => togglePin(id));
  ipcMain.handle('clips:edit', (_event, id: number, content: string) =>
    editClip(id, content),
  );
  ipcMain.handle('clips:clear', () => clearAllClips());
  ipcMain.handle('clips:undo', () => undoClips());
  ipcMain.handle('clips:redo', () => redoClips());
  ipcMain.handle(
    'clips:move',
    (_event, draggedId: number, targetId: number, after: boolean) =>
      moveClip(draggedId, targetId, after),
  );

  // Images (non-text media)
  ipcMain.handle('images:list', () => listImages());
  ipcMain.handle('images:copy', (_event, id: number) => copyImageToSystem(id));
  ipcMain.handle('images:delete', (_event, id: number) => deleteImage(id));
  ipcMain.handle('images:clear', () => clearImages());
  ipcMain.handle('images:undo', () => undoImages());
  ipcMain.handle('images:redo', () => redoImages());

  ipcMain.handle('clips:export', async () => {
    const win = getWindow();
    const options = {
      title: 'Export clips',
      defaultPath: 'evolve-os-clips.json',
      filters: [{ name: 'JSON', extensions: ['json'] }],
    };
    const res = win
      ? await dialog.showSaveDialog(win, options)
      : await dialog.showSaveDialog(options);
    if (res.canceled || !res.filePath) return { canceled: true };

    const clips = getAllClips();
    fs.writeFileSync(res.filePath, JSON.stringify(clips, null, 2));
    return { canceled: false, path: res.filePath, count: clips.length };
  });

  ipcMain.handle('clips:import', async () => {
    const win = getWindow();
    const options = {
      title: 'Import clips',
      properties: ['openFile' as const],
      filters: [{ name: 'JSON', extensions: ['json'] }],
    };
    const res = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options);
    if (res.canceled || res.filePaths.length === 0) return { canceled: true };

    try {
      const raw = fs.readFileSync(res.filePaths[0], 'utf8');
      const entries = JSON.parse(raw);
      if (!Array.isArray(entries)) {
        return { canceled: false, error: 'Import file must be a JSON array' };
      }
      const added = importClips(entries);
      return { canceled: false, count: added };
    } catch {
      return { canceled: false, error: 'Could not read that file as JSON' };
    }
  });

  ipcMain.handle('settings:get', () => getSettings());
  ipcMain.handle('settings:set', (_event, partial) =>
    applySettings(getWindow(), partial),
  );

  ipcMain.handle('hotkey:set', (_event, accelerator: string) => {
    const ok = setHotkey(accelerator);
    if (ok) applySettings(getWindow(), { globalHotkey: accelerator });
    return { ok };
  });

  // Places panel (filesystem tree)
  const listFavorites = () =>
    getSettings().favoriteFolders.map((f) => ({
      id: f.id,
      label: f.label,
      path: f.path,
      missing: !fs.existsSync(f.path),
    }));

  const addFavorite = (folderPath: string) => {
    const current = getSettings();
    const norm = (p: string) => path.resolve(p).toLowerCase();
    if (
      folderPath &&
      !current.favoriteFolders.some((f) => norm(f.path) === norm(folderPath))
    ) {
      const label = path.basename(folderPath) || folderPath;
      applySettings(getWindow(), {
        favoriteFolders: [
          ...current.favoriteFolders,
          { id: randomUUID(), label, path: folderPath },
        ],
      });
    }
    return listFavorites();
  };

  ipcMain.handle('places:get-favorites', () => listFavorites());

  ipcMain.handle('places:list', (_event, dir: string, includeFiles: boolean) =>
    listChildren(dir, includeFiles),
  );

  ipcMain.handle('places:open', (_event, target: string) => openPath(target));

  ipcMain.handle(
    'places:move',
    (_event, source: string, destDir: string, copy: boolean) =>
      moveEntry(source, destDir, copy, async (destPath, isDir) => {
        const buttons = isDir
          ? ['Keep both', 'Cancel']
          : ['Overwrite', 'Keep both', 'Cancel'];
        const options = {
          type: 'question' as const,
          title: 'File conflict',
          message: `"${path.basename(destPath)}" already exists in this folder.`,
          detail: isDir ? 'Folders cannot be overwritten.' : undefined,
          buttons,
          defaultId: isDir ? 0 : 1,
          cancelId: buttons.length - 1,
          noLink: true,
        };
        const win = getWindow();
        const res = win
          ? await dialog.showMessageBox(win, options)
          : await dialog.showMessageBox(options);
        if (isDir) return res.response === 0 ? 'rename' : 'cancel';
        return (['overwrite', 'rename', 'cancel'] as const)[res.response] ?? 'cancel';
      }),
  );

  ipcMain.handle('places:undo', () => undoLastFileOp());
  ipcMain.handle('places:redo', () => redoLastFileOp());

  ipcMain.handle('places:add-favorite', (_event, folderPath: string) =>
    addFavorite(folderPath),
  );

  ipcMain.handle('places:remove-favorite', (_event, id: string) => {
    const current = getSettings();
    applySettings(getWindow(), {
      favoriteFolders: current.favoriteFolders.filter((f) => f.id !== id),
    });
    return listFavorites();
  });

  ipcMain.handle('places:pick-favorite', async () => {
    const options = {
      title: 'Add a folder',
      properties: ['openDirectory' as const],
    };
    const win = getWindow();
    const res = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options);
    if (res.canceled || res.filePaths.length === 0) return listFavorites();
    return addFavorite(res.filePaths[0]);
  });

  ipcMain.handle('launch:text', () => launchTextEditor());
  ipcMain.handle('launch:paint', () => launchPaint());
  ipcMain.handle('launch:custom', (_event, id: string) => launchCustom(id));

  ipcMain.handle('icons:text', () => getTextEditorIcon());
  ipcMain.handle('icons:paint', () => getPaintIcon());
  ipcMain.handle('icons:custom', (_event, id: string) => getCustomIcon(id));

  ipcMain.handle('devtools:toggle', (event) => {
    event.sender.toggleDevTools();
    return true;
  });

  ipcMain.handle('window:hide', () => {
    getWindow()?.hide();
    return true;
  });

  ipcMain.handle('zoom:set', (_event, factor: number) => {
    const win = getWindow();
    if (!win || win.isDestroyed()) return false;
    if (Number.isFinite(factor) && factor >= 0.5 && factor <= 2.5) {
      win.webContents.setZoomFactor(factor);
    }
    return true;
  });

  ipcMain.handle('file:copy', (_event, filePath: string) => {
    return new Promise<{ ok: boolean; error?: string }>((resolve) => {
      // Copy the file itself to the clipboard (as a FileDropList) so it can be
      // pasted in Explorer. PowerShell's Set-Clipboard -LiteralPath does this.
      const safe = filePath.replace(/'/g, "''");
      const command = `Set-Clipboard -LiteralPath '${safe}'`;
      execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', command],
        { timeout: 10000, windowsHide: true },
        (error) => {
          if (error) {
            resolve({ ok: false, error: 'Could not copy file to clipboard' });
          } else {
            resolve({ ok: true });
          }
        },
      );
    });
  });

  ipcMain.on('window:begin-drag', (_event, x: number, y: number) => {
    const win = getWindow();
    if (!win) return;
    const [wx, wy] = win.getPosition();
    dragOffset = { x: x - wx, y: y - wy };
  });

  ipcMain.on('window:drag-move', (_event, x: number, y: number) => {
    const win = getWindow();
    if (!win || !dragOffset) return;
    const { width, height } = win.getBounds();
    const pos = snapToDisplay(x - dragOffset.x, y - dragOffset.y, width, height);
    win.setPosition(pos.x, pos.y);
  });

  ipcMain.on('window:drag-end', () => {
    dragOffset = null;
  });
}
