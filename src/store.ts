import { clipboard } from 'electron';
import db from './db';

// A full clipboard row, so we can restore deleted clips on undo.
export type ClipRow = {
  id: number;
  content: string;
  type: string;
  hash: string;
  pinned: number;
  created_at: number;
};

// Undo/redo history. Each entry is a batch of clips removed in ONE action.
const undoStack: ClipRow[][] = [];
const redoStack: ClipRow[][] = [];

const selectRow = db.prepare(
  'SELECT id, content, type, hash, pinned, created_at FROM clips WHERE id = ?',
);
const selectAll = db.prepare(
  'SELECT id, content, type, hash, pinned, created_at FROM clips',
);
const deleteById = db.prepare('DELETE FROM clips WHERE id = ?');
const deleteAll = db.prepare('DELETE FROM clips');
const insertRow = db.prepare(
  `INSERT OR REPLACE INTO clips (id, content, type, hash, pinned, created_at)
   VALUES (@id, @content, @type, @hash, @pinned, @created_at)`,
);

export function listClips() {
  return db
    .prepare(
      `SELECT id, content, type, pinned, created_at
       FROM clips
       ORDER BY created_at DESC, id DESC
       LIMIT 200`,
    )
    .all();
}

export async function copyClipToSystem(id: number): Promise<boolean> {
  const row = selectRow.get(id) as ClipRow | undefined;
  if (!row) return false;
  await clipboard.writeText(row.content);
  return true;
}

export function deleteClip(id: number): boolean {
  const row = selectRow.get(id) as ClipRow | undefined;
  if (!row) return false;
  deleteById.run(id);
  undoStack.push([row]);
  redoStack.length = 0;
  return true;
}

export function clearAllClips(): boolean {
  const rows = selectAll.all() as ClipRow[];
  deleteAll.run();
  if (rows.length > 0) {
    undoStack.push(rows);
    redoStack.length = 0;
  }
  return true;
}

export function undoClips(): boolean {
  const batch = undoStack.pop();
  if (!batch) return false;
  for (const row of batch) insertRow.run(row);
  redoStack.push(batch);
  return true;
}

export function redoClips(): boolean {
  const batch = redoStack.pop();
  if (!batch) return false;
  for (const row of batch) deleteById.run(row.id);
  undoStack.push(batch);
  return true;
}