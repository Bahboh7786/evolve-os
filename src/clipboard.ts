import { clipboard } from 'electron';
import { createHash } from 'node:crypto';
import db from './db';

// A "prepared statement" — SQL compiled once, then run many times.
const insertClip = db.prepare(`
  INSERT OR IGNORE INTO clips (content, type, hash, position, created_at)
  VALUES (@content, 'text', @hash, @created_at, @created_at)
`);

// Remember the last thing we saw, so we don't save it over and over.
let lastHash: string | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let currentIntervalMs = 750;

async function checkClipboard() {
  const text = await clipboard.readText();

  // Nothing to save (empty clipboard, or clipboard holds an image/file).
  if (!text) {
    return;
  }

  const hash = createHash('sha256').update(text).digest('hex');

  if (hash === lastHash) {
    return;
  }
  lastHash = hash;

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
// on a timer.
export function startClipboardWatcher(intervalMs = 750) {
  currentIntervalMs = intervalMs;
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(checkClipboard, intervalMs);
}

// Change the poll speed at runtime (from Settings).
export function setPollInterval(intervalMs: number) {
  if (intervalMs === currentIntervalMs) return;
  startClipboardWatcher(intervalMs);
}

export function getPollInterval() {
  return currentIntervalMs;
}
