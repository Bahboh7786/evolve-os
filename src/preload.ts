import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('evolveOS', {
  getClips: (): Promise<Clip[]> => ipcRenderer.invoke('clips:list'),
  copyClip: (id: number): Promise<boolean> => ipcRenderer.invoke('clips:copy', id),
  addClip: (content: string): Promise<boolean> =>
    ipcRenderer.invoke('clips:add', content),
  deleteClip: (id: number): Promise<boolean> => ipcRenderer.invoke('clips:delete', id),
  clearClips: (): Promise<boolean> => ipcRenderer.invoke('clips:clear'),
  undo: (): Promise<boolean> => ipcRenderer.invoke('clips:undo'),
  redo: (): Promise<boolean> => ipcRenderer.invoke('clips:redo'),
  moveClip: (draggedId: number, targetId: number, after: boolean): Promise<boolean> =>
    ipcRenderer.invoke('clips:move', draggedId, targetId, after),
  toggleDevTools: (): Promise<boolean> => ipcRenderer.invoke('devtools:toggle'),
});
