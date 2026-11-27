import { clipboard } from 'electron';
import { createHash } from 'node:crypto';
import db from './db';

// A "prepared statement" — SQL compiled once, then run many times.
// The @name placeholders get filled from the object passed to .run().
const insertClip = db.prepare(`
  INSERT OR IGNORE INTO clips (content, type, hash, position, created_at)
  VALUES (@content, 'text', @hash, @created_at, @created_at)
`);

// Remember the last thing we saw, so we don't save it over and over.
let lastHash: string | null = null;

async function checkClipboard() {
  const text = await clipboard.readText();

  // Nothing to save (empty clipboard, or clipboard holds an image/file).
  if (!text) {
    return;
  }

  // Hash the text. Same text → same hash → lets us de-duplicate.
  const hash = createHash('sha256').update(text).digest('hex');

  // Already saved this exact thing just now? Skip.
  if (hash === lastHash) {
    return;
  }
  lastHash = hash;

  // Save it. "OR IGNORE" = if this exact text is already in the table,
  // do nothing (no duplicate rows).
  const info = insertClip.run({
    content: text,
    hash,
    created_at: Date.now(),
  });

  if (info.changes > 0) {
    const preview = text.length > 40 ? text.slice(0, 40) + '…' : text;
    console.log(`Saved clip: "${preview}"`);
  }
}

// Start polling. Electron has no "clipboard changed" event, so we check
// on a timer (every 750ms by default).
export function startClipboardWatcher(intervalMs = 750) {
  setInterval(checkClipboard, intervalMs);
}