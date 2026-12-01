import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('evolveOS', {
  getClips: (): Promise<Clip[]> => ipcRenderer.invoke('clips:list'),
  copyClip: (id: number): Promise<boolean> => ipcRenderer.invoke('clips:copy', id),
  addClip: (content: string): Promise<boolean> =>
    ipcRenderer.invoke('clips:add', content),
  deleteClip: (id: number): Promise<boolean> =>
    ipcRenderer.invoke('clips:delete', id),
  togglePin: (id: number): Promise<boolean> =>
    ipcRenderer.invoke('clips:pin', id),
  editClip: (id: number, content: string): Promise<boolean> =>
    ipcRenderer.invoke('clips:edit', id, content),
  clearClips: (): Promise<boolean> => ipcRenderer.invoke('clips:clear'),
  undo: (): Promise<boolean> => ipcRenderer.invoke('clips:undo'),
  redo: (): Promise<boolean> => ipcRenderer.invoke('clips:redo'),
  moveClip: (draggedId: number, targetId: number, after: boolean): Promise<boolean> =>
    ipcRenderer.invoke('clips:move', draggedId, targetId, after),

  getImages: (): Promise<ImageItem[]> => ipcRenderer.invoke('images:list'),
  copyImage: (id: number): Promise<boolean> =>
    ipcRenderer.invoke('images:copy', id),
  deleteImage: (id: number): Promise<boolean> =>
    ipcRenderer.invoke('images:delete', id),
  clearImages: (): Promise<boolean> => ipcRenderer.invoke('images:clear'),
  undoImages: (): Promise<boolean> => ipcRenderer.invoke('images:undo'),
  redoImages: (): Promise<boolean> => ipcRenderer.invoke('images:redo'),

  importClips: (): Promise<ImportResult> => ipcRenderer.invoke('clips:import'),
  exportClips: (): Promise<ExportResult> => ipcRenderer.invoke('clips:export'),
  getSettings: (): Promise<Settings> => ipcRenderer.invoke('settings:get'),
  setSettings: (partial: Partial<Settings>): Promise<Settings> =>
    ipcRenderer.invoke('settings:set', partial),
  toggleDevTools: (): Promise<boolean> => ipcRenderer.invoke('devtools:toggle'),
  hideToTray: (): Promise<boolean> => ipcRenderer.invoke('window:hide'),
  beginDrag: (x: number, y: number): void =>
    ipcRenderer.send('window:begin-drag', x, y),
  dragMove: (x: number, y: number): void =>
    ipcRenderer.send('window:drag-move', x, y),
  endDrag: (): void => ipcRenderer.send('window:drag-end'),
});
