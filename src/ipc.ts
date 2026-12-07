import { BrowserWindow, dialog, ipcMain } from 'electron';
import fs from 'node:fs';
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

  ipcMain.on('window:begin-drag', (_event, x: number, y: number) => {
    const win = getWindow();
    if (!win) return;
    const [wx, wy] = win.getPosition();
    dragOffset = { x: x - wx, y: y - wy };
  });

  ipcMain.on('window:drag-move', (_event, x: number, y: number) => {
    const win = getWindow();
    if (!win || !dragOffset) return;
    win.setPosition(
      Math.round(x - dragOffset.x),
      Math.round(y - dragOffset.y),
    );
  });

  ipcMain.on('window:drag-end', () => {
    dragOffset = null;
  });
}
