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

interface QuickLaunch {
  id: string;
  label: string;
  path: string;
}

interface FavoriteFolder {
  id: string;
  label: string;
  path: string;
}

interface FavoriteEntry {
  id: string;
  label: string;
  path: string;
  missing: boolean;
}

interface FsNode {
  name: string;
  path: string;
  isDir: boolean;
}

interface ListResult {
  ok: boolean;
  nodes: FsNode[];
}

interface OpenResult {
  ok: boolean;
  error?: string;
}

interface MoveResult {
  ok: boolean;
  canceled?: boolean;
  action: 'moved' | 'copied';
  source: string;
  dest: string;
  error?: string;
}

interface Settings {
  alwaysOnTop: boolean;
  glassOpacity: number;
  pollIntervalMs: number;
  textEditor: 'notepad' | 'notepad++';
  notepadPlusPlusPath: string;
  extraLaunchers: QuickLaunch[];
  favoriteFolders: FavoriteFolder[];
  globalHotkey: string;
  fileClickAction: 'path' | 'file';
  fileCtrlClickAction: 'path' | 'file';
}

interface HotkeyResult {
  ok: boolean;
}

interface CopyResult {
  ok: boolean;
  error?: string;
}

interface LaunchResult {
  ok: boolean;
  error?: string;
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
    setGlobalHotkey(accelerator: string): Promise<HotkeyResult>;
    copyFile(filePath: string): Promise<CopyResult>;
    getFavorites(): Promise<FavoriteEntry[]>;
    listFolder(dir: string, includeFiles: boolean): Promise<ListResult>;
    openFolder(target: string): Promise<OpenResult>;
    moveEntry(source: string, destDir: string, copy: boolean): Promise<MoveResult>;
    undoMove(): Promise<MoveResult>;
    redoMove(): Promise<MoveResult>;
    addFavorite(folderPath: string): Promise<FavoriteEntry[]>;
    removeFavorite(id: string): Promise<FavoriteEntry[]>;
    pickFavorite(): Promise<FavoriteEntry[]>;
    launchText(): Promise<LaunchResult>;
    launchPaint(): Promise<LaunchResult>;
    launchCustom(id: string): Promise<LaunchResult>;
    getTextEditorIcon(): Promise<string>;
    getPaintIcon(): Promise<string>;
    getCustomIcon(id: string): Promise<string>;
    toggleDevTools(): Promise<boolean>;
    hideToTray(): Promise<boolean>;
    setZoom(factor: number): Promise<boolean>;
    beginDrag(x: number, y: number): void;
    dragMove(x: number, y: number): void;
    endDrag(): void;
  };
}
