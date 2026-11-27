/// <reference types="@electron-forge/plugin-vite/forge-vite-env" />
declare module '*.css';
interface Clip {
  id: number;
  content: string;
  type: string;
  pinned: number;
  created_at: number;
}

interface Settings {
  alwaysOnTop: boolean;
  glassOpacity: number;
  pollIntervalMs: number;
}

interface ImportResult {
  canceled: boolean;
  count?: number;
  error?: string;
}

interface ExportResult {
  canceled: boolean;
  path?: string;
  count?: number;
}

interface Window {
  evolveOS: {
    getClips(): Promise<Clip[]>;
    copyClip(id: number): Promise<boolean>;
    addClip(content: string): Promise<boolean>;
    deleteClip(id: number): Promise<boolean>;
    togglePin(id: number): Promise<boolean>;
    editClip(id: number, content: string): Promise<boolean>;
    clearClips(): Promise<boolean>;
    undo(): Promise<boolean>;
    redo(): Promise<boolean>;
    moveClip(draggedId: number, targetId: number, after: boolean): Promise<boolean>;
    importClips(): Promise<ImportResult>;
    exportClips(): Promise<ExportResult>;
    getSettings(): Promise<Settings>;
    setSettings(partial: Partial<Settings>): Promise<Settings>;
    toggleDevTools(): Promise<boolean>;
  };
}
