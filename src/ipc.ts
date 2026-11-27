import { ipcMain } from 'electron';
import {
  clearAllClips,
  copyClipToSystem,
  deleteClip,
  listClips,
  redoClips,
  undoClips,
} from './store';

// Expose the store's functions to the renderer over IPC.
export function registerIpcHandlers() {
  ipcMain.handle('clips:list', () => listClips());
  ipcMain.handle('clips:copy', (_event, id: number) => copyClipToSystem(id));
  ipcMain.handle('clips:delete', (_event, id: number) => deleteClip(id));
  ipcMain.handle('clips:clear', () => clearAllClips());
  ipcMain.handle('clips:undo', () => undoClips());
  ipcMain.handle('clips:redo', () => redoClips());

  ipcMain.handle('devtools:toggle', (event) => {
    event.sender.toggleDevTools();
    return true;
  });
}