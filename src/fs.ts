import { app, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

export type FsNode = {
  name: string;
  path: string;
  isDir: boolean;
};

export type ListResult = {
  ok: boolean;
  nodes: FsNode[];
};

export type OpenResult = {
  ok: boolean;
  error?: string;
};

export type MoveResult = {
  ok: boolean;
  canceled?: boolean;
  action: 'moved' | 'copied';
  source: string;
  dest: string;
  error?: string;
};

export type FileOp = {
  id: number;
  kind: 'move' | 'copy';
  source: string;
  dest: string;
  overwrote: string | null;
};

export type ConflictDecision = 'overwrite' | 'rename' | 'cancel';
export type ConflictResolver = (
  destPath: string,
  isDir: boolean,
) => Promise<ConflictDecision>;

// Windows system folders we never want to surface in the tree.
const SKIP_NAMES = new Set([
  '$RECYCLE.BIN',
  'System Volume Information',
  'Recovery',
  'Config.Msi',
]);

const fileUndoStack: FileOp[] = [];
const fileRedoStack: FileOp[] = [];
let nextOpId = 1;

function backupDir(): string {
  return path.join(app.getPath('userData'), 'fileops-backup');
}

function backupPathFor(opId: number, name: string): string {
  return path.join(backupDir(), `${opId}-${name}`);
}

function errMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

// List a directory's immediate children. Directories first, then files,
// alphabetical and case-insensitive. Hidden/system entries are skipped.
export function listChildren(dir: string, includeFiles: boolean): ListResult {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return { ok: false, nodes: [] };
  }

  const nodes: FsNode[] = [];
  for (const entry of entries) {
    const name = entry.name;
    if (name.startsWith('.')) continue;
    if (SKIP_NAMES.has(name)) continue;
    if (entry.isSymbolicLink()) continue; // never follow symlinks (loop safety)

    const full = path.join(dir, name);
    if (entry.isDirectory()) {
      nodes.push({ name, path: full, isDir: true });
    } else if (includeFiles && entry.isFile()) {
      nodes.push({ name, path: full, isDir: false });
    }
  }

  nodes.sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });

  return { ok: true, nodes };
}

// Open a path with the OS default handler: folders open in Explorer,
// files open in their associated app.
export async function openPath(target: string): Promise<OpenResult> {
  try {
    const error = await shell.openPath(target);
    if (error) return { ok: false, error };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errMessage(err) };
  }
}

// Move a path (rename) on the same volume, or copy + delete across volumes.
// Used for both the initial operation and undo/redo.
async function relocate(src: string, dst: string): Promise<void> {
  try {
    await fs.promises.rename(src, dst);
    return;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EXDEV') throw err;
  }
  const st = await fs.promises.lstat(src);
  if (st.isDirectory()) await copyDir(src, dst);
  else await fs.promises.copyFile(src, dst);
  await removePath(src);
}

async function copyDir(src: string, dst: string): Promise<void> {
  await fs.promises.mkdir(dst, { recursive: true });
  const entries = await fs.promises.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      await copyDir(s, d);
    } else if (entry.isFile()) {
      await fs.promises.copyFile(s, d);
    }
  }
}

async function removePath(p: string): Promise<void> {
  await fs.promises.rm(p, { recursive: true, force: true });
}

// Copy a path (for "copy" operations and redo).
async function copyPath(src: string, dst: string): Promise<void> {
  const st = await fs.promises.lstat(src);
  if (st.isDirectory()) await copyDir(src, dst);
  else await fs.promises.copyFile(src, dst);
}

function uniquePath(dest: string): string {
  const dir = path.dirname(dest);
  const ext = path.extname(dest);
  const base = path.basename(dest, ext);
  let candidate = dest;
  let i = 2;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${base} (${i})${ext}`);
    i += 1;
  }
  return candidate;
}

// True when `child` is `parent` or a descendant of it.
function isInside(parent: string, child: string): boolean {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

export async function moveEntry(
  source: string,
  destDir: string,
  copy: boolean,
  resolveConflict: ConflictResolver,
): Promise<MoveResult> {
  const action: 'moved' | 'copied' = copy ? 'copied' : 'moved';
  const make = (
    ok: boolean,
    dest: string,
    extra: { error?: string; canceled?: boolean } = {},
  ): MoveResult => ({ ok, action, source, dest, ...extra });

  let srcStat: fs.Stats;
  try {
    srcStat = fs.statSync(source);
  } catch {
    return make(false, '', { error: 'Source no longer exists' });
  }
  const isDir = srcStat.isDirectory();

  let dest = path.join(destDir, path.basename(source));

  // No-op: dropping onto the same folder.
  if (path.resolve(source) === path.resolve(dest)) {
    return make(false, dest, { canceled: true });
  }
  // Never move a folder into itself or one of its descendants.
  if (!copy && isDir && isInside(source, destDir)) {
    return make(false, dest, { error: 'Cannot move a folder into itself' });
  }

  const opId = nextOpId++;
  let overwrote: string | null = null;

  if (fs.existsSync(dest)) {
    const decision = await resolveConflict(dest, isDir);
    if (decision === 'cancel') return make(false, dest, { canceled: true });
    if (decision === 'rename') {
      dest = uniquePath(dest);
    } else {
      // Overwrite: back the existing target up so undo can restore it.
      overwrote = backupPathFor(opId, path.basename(dest));
      try {
        fs.mkdirSync(backupDir(), { recursive: true });
        const st = fs.lstatSync(dest);
        if (st.isDirectory()) await copyDir(dest, overwrote);
        else await fs.promises.copyFile(dest, overwrote);
      } catch (err) {
        return make(false, dest, {
          error: `Could not back up existing item: ${errMessage(err)}`,
        });
      }
      await removePath(dest);
    }
  }

  try {
    if (copy) await copyPath(source, dest);
    else await relocate(source, dest);
  } catch (err) {
    if (overwrote) await removePath(overwrote).catch(() => {});
    return make(false, dest, { error: errMessage(err) });
  }

  const op: FileOp = { id: opId, kind: copy ? 'copy' : 'move', source, dest, overwrote };
  fileUndoStack.push(op);
  fileRedoStack.length = 0;

  return make(true, dest);
}

export async function undoLastFileOp(): Promise<MoveResult> {
  const op = fileUndoStack.pop();
  if (!op) {
    return { ok: false, action: 'moved', source: '', dest: '', error: 'Nothing to undo' };
  }
  const action: 'moved' | 'copied' = op.kind === 'copy' ? 'copied' : 'moved';
  const make = (
    ok: boolean,
    source: string,
    dest: string,
    error?: string,
  ): MoveResult => ({ ok, action, source, dest, ...(error ? { error } : {}) });

  try {
    if (op.kind === 'move') {
      await relocate(op.dest, op.source);
    } else {
      await removePath(op.dest);
    }
    if (op.overwrote) {
      await relocate(op.overwrote, op.dest);
    }
    fileRedoStack.push(op);
    return make(true, op.dest, op.source);
  } catch (err) {
    fileUndoStack.push(op);
    return make(false, op.dest, op.source, errMessage(err));
  }
}

export async function redoLastFileOp(): Promise<MoveResult> {
  const op = fileRedoStack.pop();
  if (!op) {
    return { ok: false, action: 'moved', source: '', dest: '', error: 'Nothing to redo' };
  }
  const action: 'moved' | 'copied' = op.kind === 'copy' ? 'copied' : 'moved';
  const make = (
    ok: boolean,
    source: string,
    dest: string,
    error?: string,
  ): MoveResult => ({ ok, action, source, dest, ...(error ? { error } : {}) });

  try {
    if (op.overwrote) {
      fs.mkdirSync(backupDir(), { recursive: true });
      if (fs.existsSync(op.dest)) {
        const st = fs.lstatSync(op.dest);
        if (st.isDirectory()) await copyDir(op.dest, op.overwrote);
        else await fs.promises.copyFile(op.dest, op.overwrote);
        await removePath(op.dest);
      }
    }
    if (op.kind === 'move') {
      await relocate(op.source, op.dest);
    } else {
      await copyPath(op.source, op.dest);
    }
    fileUndoStack.push(op);
    return make(true, op.source, op.dest);
  } catch (err) {
    fileRedoStack.push(op);
    return make(false, op.source, op.dest, errMessage(err));
  }
}

// Remove stale overwrite backups from previous sessions (history is in-memory).
export function pruneBackups(): void {
  try {
    fs.rmSync(backupDir(), { recursive: true, force: true });
  } catch {
    // best-effort
  }
}
