/// <reference types="@electron-forge/plugin-vite/forge-vite-env" />
declare module '*.css';
interface Clip {
  id: number;
  content: string;
  type: string;
  pinned: number;
  created_at: number;
}

interface ImageItem {
  id: number;
  kind: 'image' | 'file';
  width: number;
  height: number;
  size?: number;
  mime?: string;
  url?: string;
  created_at: number;
  thumb: string;
  path?: string;
  name?: string;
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
    getImages(): Promise<ImageItem[]>;
    copyImage(id: number): Promise<boolean>;
    deleteImage(id: number): Promise<boolean>;
    clearImages(): Promise<boolean>;
    undoImages(): Promise<boolean>;
    redoImages(): Promise<boolean>;
    importClips(): Promise<ImportResult>;
    exportClips(): Promise<ExportResult>;
    getSettings(): Promise<Settings>;
    setSettings(partial: Partial<Settings>): Promise<Settings>;
    toggleDevTools(): Promise<boolean>;
    hideToTray(): Promise<boolean>;
    beginDrag(x: number, y: number): void;
    dragMove(x: number, y: number): void;
    endDrag(): void;
  };
}
