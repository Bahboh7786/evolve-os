/// <reference types="@electron-forge/plugin-vite/forge-vite-env" />
declare module '*.css';
interface Clip {
  id: number;
  content: string;
  type: string;
  pinned: number;
  created_at: number;
}

interface Window {
  evolveOS: {
    getClips(): Promise<Clip[]>;
    copyClip(id: number): Promise<boolean>;
    addClip(content: string): Promise<boolean>;
    deleteClip(id: number): Promise<boolean>;
    clearClips(): Promise<boolean>;
    undo(): Promise<boolean>;
    redo(): Promise<boolean>;
    moveClip(draggedId: number, targetId: number, after: boolean): Promise<boolean>;
    toggleDevTools(): Promise<boolean>;
  };
}