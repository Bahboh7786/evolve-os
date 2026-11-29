import { clipboard, nativeImage, ClipboardItem } from 'electron';
import { createHash } from 'node:crypto';
import db from './db';

// A full clipboard row, so we can restore deleted clips on undo.
export type ClipRow = {
  id: number;
  content: string;
  type: string;
  hash: string;
  pinned: number;
  created_at: number;
  position: number;
};

// A full image row, so we can restore deleted images on undo.
export type ImageRow = {
  id: number;
  hash: string;
  data: Buffer;
  width: number;
  height: number;
  kind: string;
  size: number;
  mime: string | null;
  url: string | null;
  path: string | null;
  name: string | null;
  created_at: number;
  position: number;
};

// Undo/redo history. Each entry is a batch of clips removed in ONE action.
const undoStack: ClipRow[][] = [];
const redoStack: ClipRow[][] = [];

const selectRow = db.prepare(
  'SELECT id, content, type, hash, pinned, created_at, position FROM clips WHERE id = ?',
);
const selectUnpinned = db.prepare(
  'SELECT id, content, type, hash, pinned, created_at, position FROM clips WHERE pinned = 0',
);
const deleteById = db.prepare('DELETE FROM clips WHERE id = ?');
const deleteUnpinned = db.prepare('DELETE FROM clips WHERE pinned = 0');
const insertRow = db.prepare(
  `INSERT OR REPLACE INTO clips (id, content, type, hash, pinned, created_at, position)
   VALUES (@id, @content, @type, @hash, @pinned, @created_at, @position)`,
);
const insertNewClip = db.prepare(
  `INSERT OR IGNORE INTO clips (content, type, hash, position, created_at)
   VALUES (@content, 'text', @hash, @created_at, @created_at)`,
);
const insertImported = db.prepare(
  `INSERT OR IGNORE INTO clips (content, type, hash, pinned, position, created_at)
   VALUES (@content, @type, @hash, @pinned, @created_at, @created_at)`,
);
const updatePosition = db.prepare('UPDATE clips SET position = ? WHERE id = ?');
const togglePinned = db.prepare(
  'UPDATE clips SET pinned = CASE pinned WHEN 0 THEN 1 ELSE 0 END WHERE id = ?',
);
const updateContent = db.prepare(
  'UPDATE clips SET content = @content, hash = @hash WHERE id = @id',
);
const findByHash = db.prepare('SELECT id FROM clips WHERE hash = ? AND id != ?');

export function listClips() {
  return db
    .prepare(
      `SELECT id, content, type, pinned, created_at
       FROM clips
       ORDER BY position DESC, id DESC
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

export async function addClip(content: string): Promise<boolean> {
  const text = content;
  if (!text.trim()) return false;

  const hash = createHash('sha256').update(text).digest('hex');
  const now = Date.now();

  // Save it to history immediately — position = now puts it at the top.
  insertNewClip.run({ content: text, hash, created_at: now });

  // …and put it on the system clipboard, which is the whole point.
  await clipboard.writeText(text);
  return true;
}

export function togglePin(id: number): boolean {
  const row = selectRow.get(id) as ClipRow | undefined;
  if (!row) return false;
  togglePinned.run(id);
  return true;
}

export function editClip(id: number, content: string): boolean {
  const text = content;
  if (!text.trim()) return false;

  const row = selectRow.get(id) as ClipRow | undefined;
  if (!row) return false;

  const hash = createHash('sha256').update(text).digest('hex');
  // Reject if the new text already exists on a different clip.
  if (findByHash.get(hash, id)) return false;

  updateContent.run({ content: text, hash, id });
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
  // Pinned clips are "saved" and survive a clear.
  const rows = selectUnpinned.all() as ClipRow[];
  deleteUnpinned.run();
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

export function moveClip(
  draggedId: number,
  targetId: number,
  after: boolean,
): boolean {
  if (draggedId === targetId) return false;

  // Build the full current order (not just the visible 200), then splice the
  // dragged clip in next to the target so re-numbering stays correct.
  const rows = db
    .prepare('SELECT id FROM clips ORDER BY position DESC, id DESC')
    .all() as Array<{ id: number }>;
  const ids = rows.map((row) => row.id);

  const from = ids.indexOf(draggedId);
  const target = ids.indexOf(targetId);
  if (from === -1 || target === -1) return false;

  ids.splice(from, 1);
  let insertAt = ids.indexOf(targetId);
  if (after) insertAt += 1;
  ids.splice(insertAt, 0, draggedId);

  // Renumber everything so the order is stored cleanly.
  const n = ids.length;
  const tx = db.transaction(() => {
    ids.forEach((id, index) => {
      // Higher position = higher up the list.
      updatePosition.run(n - index, id);
    });
  });
  tx();
  return true;
}

// Full list (no LIMIT) for export.
export function getAllClips() {
  return db
    .prepare(
      'SELECT content, type, pinned, created_at FROM clips ORDER BY position DESC, id DESC',
    )
    .all();
}

// Import from an array of entries (already JSON-parsed by the caller).
// Returns how many clips were actually added (duplicates are skipped).
export function importClips(
  entries: Array<{
    content: string;
    type?: string;
    pinned?: number;
    created_at?: number;
  }>,
): number {
  let added = 0;
  const tx = db.transaction(() => {
    for (const e of entries) {
      const content = e.content;
      if (!content) continue;
      const hash = createHash('sha256').update(content).digest('hex');
      const created_at = e.created_at ?? Date.now();
      const info = insertImported.run({
        content,
        type: e.type ?? 'text',
        hash,
        pinned: e.pinned ?? 0,
        created_at,
      });
      if (info.changes > 0) added += 1;
    }
  });
  tx();
  return added;
}

// ---------------------------------------------------------------------------
// Images (non-text media)
// ---------------------------------------------------------------------------

const imageUndoStack: ImageRow[][] = [];
const imageRedoStack: ImageRow[][] = [];

const selectImage = db.prepare(
  'SELECT id, hash, data, width, height, kind, size, mime, url, path, name, created_at, position FROM images WHERE id = ?',
);
const selectAllImages = db.prepare(
  'SELECT id, hash, data, width, height, kind, size, mime, url, path, name, created_at, position FROM images',
);
const deleteImageById = db.prepare('DELETE FROM images WHERE id = ?');
const deleteAllImages = db.prepare('DELETE FROM images');
const insertImageRow = db.prepare(
  `INSERT OR REPLACE INTO images (id, hash, data, width, height, kind, size, mime, url, path, name, created_at, position)
   VALUES (@id, @hash, @data, @width, @height, @kind, @size, @mime, @url, @path, @name, @created_at, @position)`,
);

const THUMB_MAX = 256;

// Return image metadata + a small thumbnail (data URL) for the list.
export function listImages() {
  const rows = db
    .prepare(
      'SELECT id, data, width, height, kind, size, mime, url, path, name, created_at FROM images ORDER BY position DESC, id DESC LIMIT 200',
    )
    .all() as Array<{
    id: number;
    data: Buffer;
    width: number;
    height: number;
    kind: string;
    size: number;
    mime: string | null;
    url: string | null;
    path: string | null;
    name: string | null;
    created_at: number;
  }>;
  return rows.map((row) => {
    let img = nativeImage.createFromBuffer(row.data);
    if (row.kind !== 'file') {
      // Image content: downscale the full image to a thumbnail (never upscale).
      if (row.width > THUMB_MAX || row.height > THUMB_MAX) {
        const scale = Math.min(THUMB_MAX / row.width, THUMB_MAX / row.height);
        img = img.resize({
          width: Math.round(row.width * scale),
          height: Math.round(row.height * scale),
        });
      }
    }
    return {
      id: row.id,
      kind: row.kind as 'image' | 'file',
      width: row.width,
      height: row.height,
      size: row.size,
      mime: row.mime ?? undefined,
      url: row.url ?? undefined,
      created_at: row.created_at,
      thumb: img.toDataURL(),
      path: row.path ?? undefined,
      name: row.name ?? undefined,
    };
  });
}

export async function copyImageToSystem(id: number): Promise<boolean> {
  const row = selectImage.get(id) as ImageRow | undefined;
  if (!row) return false;
  if (row.kind === 'file') {
    // Copy the file's path as text (re-copying the file itself is a TODO).
    if (row.path) await clipboard.writeText(row.path);
    return true;
  }
  const blob = new Blob([new Uint8Array(row.data)], { type: 'image/png' });
  await clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  return true;
}

export function deleteImage(id: number): boolean {
  const row = selectImage.get(id) as ImageRow | undefined;
  if (!row) return false;
  deleteImageById.run(id);
  imageUndoStack.push([row]);
  imageRedoStack.length = 0;
  return true;
}

export function clearImages(): boolean {
  const rows = selectAllImages.all() as ImageRow[];
  deleteAllImages.run();
  if (rows.length > 0) {
    imageUndoStack.push(rows);
    imageRedoStack.length = 0;
  }
  return true;
}

export function undoImages(): boolean {
  const batch = imageUndoStack.pop();
  if (!batch) return false;
  for (const row of batch) insertImageRow.run(row);
  imageRedoStack.push(batch);
  return true;
}

export function redoImages(): boolean {
  const batch = imageRedoStack.pop();
  if (!batch) return false;
  for (const row of batch) deleteImageById.run(row.id);
  imageUndoStack.push(batch);
  return true;
}
