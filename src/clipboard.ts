import { clipboard, nativeImage } from 'electron';
import { createHash } from 'node:crypto';
import db from './db';

const insertClip = db.prepare(`
  INSERT OR IGNORE INTO clips (content, type, hash, position, created_at)
  VALUES (@content, 'text', @hash, @created_at, @created_at)
`);
const insertImage = db.prepare(`
  INSERT OR IGNORE INTO images (hash, data, width, height, position, created_at)
  VALUES (@hash, @data, @width, @height, @created_at, @created_at)
`);

// A single signature that identifies whatever is currently on the clipboard
// (text OR image), so the poll loop doesn't re-save the same thing.
let lastSignature: string | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let currentIntervalMs = 750;

const IMAGE_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/bmp',
];

// Read the clipboard as an image (PNG bytes), or null if there is no image.
// Electron 45 removed readImage(); images now come through the MIME-based
// clipboard.read() / ClipboardItem API.
async function readClipboardImage(): Promise<Buffer | null> {
  const items = await clipboard.read();
  for (const item of items) {
    const type = IMAGE_TYPES.find((t) => item.types.includes(t));
    if (!type) continue;
    const blob = (await item.getType(type)) as Blob;
    const buf = Buffer.from(await blob.arrayBuffer());
    const img = nativeImage.createFromBuffer(buf);
    // Normalize to PNG when we can parse it; skip formats we can't decode.
    if (!img.isEmpty()) return img.toPNG();
  }
  return null;
}

async function checkClipboard() {
  // Non-text media takes priority when it's present.
  const png = await readClipboardImage();
  if (png) {
    const hash = createHash('sha256').update(png).digest('hex');
    const signature = 'image:' + hash;
    if (signature === lastSignature) return;
    lastSignature = signature;

    const size = nativeImage.createFromBuffer(png).getSize();
    const info = insertImage.run({
      hash,
      data: png,
      width: size.width,
      height: size.height,
      created_at: Date.now(),
    });
    if (info.changes > 0) {
      console.log(`Saved image (${size.width}x${size.height})`);
    }
    return;
  }

  const text = await clipboard.readText();
  if (!text) return;

  const hash = createHash('sha256').update(text).digest('hex');
  const signature = 'text:' + hash;
  if (signature === lastSignature) return;
  lastSignature = signature;

  const info = insertClip.run({ content: text, hash, created_at: Date.now() });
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
