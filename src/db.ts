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
    created_at INTEGER NOT NULL
  );
`);

console.log(`Database ready at: ${dbPath}`);

export default db;