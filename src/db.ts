import Database from 'better-sqlite3';
import { app } from 'electron';
import path from 'node:path';

// The database file lives in Electron's per-app data folder.
// On Windows this is: C:\Users\seanp\AppData\Roaming\evolve-os
const dbPath = path.join(app.getPath('userData'), 'evolve-os.db');

// Open the database. If the file doesn't exist yet, SQLite creates it.
const db = new Database(dbPath);

// WAL mode makes repeated small writes faster and safer.
db.pragma('journal_mode = WAL');

// Create our table. "IF NOT EXISTS" = safe to run on every launch.
db.exec(`
  CREATE TABLE IF NOT EXISTS clips (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    content    TEXT NOT NULL,
    type       TEXT NOT NULL DEFAULT 'text',
    hash       TEXT NOT NULL UNIQUE,
    pinned     INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    position   INTEGER NOT NULL DEFAULT 0
  );
`);

// Migration: databases created before drag-to-reorder existed don't have the
// "position" column. Add it, then seed it from created_at so the existing
// newest-first order is preserved.
const cols = db.prepare(`PRAGMA table_info(clips)`).all() as Array<{
  name: string;
}>;
if (!cols.some((col) => col.name === 'position')) {
  db.exec(`ALTER TABLE clips ADD COLUMN position INTEGER NOT NULL DEFAULT 0`);
  db.exec(`UPDATE clips SET position = created_at`);
}

// Non-text media (images) live in their own table; data is stored as PNG bytes.
db.exec(`
  CREATE TABLE IF NOT EXISTS images (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    hash       TEXT NOT NULL UNIQUE,
    data       BLOB NOT NULL,
    width      INTEGER NOT NULL,
    height     INTEGER NOT NULL,
    kind       TEXT NOT NULL DEFAULT 'image',
    size       INTEGER NOT NULL DEFAULT 0,
    mime       TEXT,
    url        TEXT,
    path       TEXT,
    name       TEXT,
    created_at INTEGER NOT NULL,
    position   INTEGER NOT NULL DEFAULT 0
  );
`);

// Migration: older images tables lack the newer metadata columns.
const imgCols = db.prepare(`PRAGMA table_info(images)`).all() as Array<{
  name: string;
}>;
if (!imgCols.some((c) => c.name === 'kind')) {
  db.exec(`ALTER TABLE images ADD COLUMN kind TEXT NOT NULL DEFAULT 'image'`);
}
if (!imgCols.some((c) => c.name === 'size')) {
  db.exec(`ALTER TABLE images ADD COLUMN size INTEGER NOT NULL DEFAULT 0`);
}
if (!imgCols.some((c) => c.name === 'mime')) {
  db.exec(`ALTER TABLE images ADD COLUMN mime TEXT`);
}
if (!imgCols.some((c) => c.name === 'url')) {
  db.exec(`ALTER TABLE images ADD COLUMN url TEXT`);
}
if (!imgCols.some((c) => c.name === 'path')) {
  db.exec(`ALTER TABLE images ADD COLUMN path TEXT`);
}
if (!imgCols.some((c) => c.name === 'name')) {
  db.exec(`ALTER TABLE images ADD COLUMN name TEXT`);
}
// Backfill byte size from the stored blob for existing image rows.
db.exec(`UPDATE images SET size = length(data) WHERE size = 0 AND kind = 'image'`);

console.log(`Database ready at: ${dbPath}`);

export default db;