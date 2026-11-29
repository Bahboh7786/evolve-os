import { clipboard, nativeImage } from 'electron';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import db from './db';

const insertClip = db.prepare(`
  INSERT OR IGNORE INTO clips (content, type, hash, position, created_at)
  VALUES (@content, 'text', @hash, @created_at, @created_at)
`);
const insertImage = db.prepare(`
  INSERT OR IGNORE INTO images (hash, data, width, height, kind, size, mime, url, position, created_at)
  VALUES (@hash, @data, @width, @height, 'image', @size, @mime, @url, @created_at, @created_at)
`);
const insertFile = db.prepare(`
  INSERT OR IGNORE INTO images (hash, data, width, height, kind, size, mime, path, name, position, created_at)
  VALUES (@hash, @data, @width, @height, 'file', @size, @mime, @path, @name, @created_at, @created_at)
`);

// A single signature that identifies whatever is currently on the clipboard
// (text, image, or file), so the poll loop doesn't re-save the same thing.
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
const IMAGE_EXTENSIONS = [
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.bmp',
  '.ico',
  '.avif',
];
const EXT_TO_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
  '.avif': 'image/avif',
};
const FILE_THUMB_MAX = 160;

// When an image is copied from a webpage, the clipboard's text/html holds an
// <img src="…"> — pull that URL out so we can record the source.
async function extractSourceUrl(
  items: Electron.ClipboardItem[],
): Promise<string | null> {
  for (const item of items) {
    if (!item.types.includes('text/html')) continue;
    const blob = (await item.getType('text/html')) as Blob;
    const html = await blob.text();
    const m = html.match(/<img[^>]+src\s*=\s*["']([^"']+)["']/i);
    if (m) return m[1];
  }
  return null;
}

async function extractImage(
  items: Electron.ClipboardItem[],
): Promise<{ data: Buffer; mime: string; url: string | null } | null> {
  for (const item of items) {
    const type = IMAGE_TYPES.find((t) => item.types.includes(t));
    if (!type) continue;
    const blob = (await item.getType(type)) as Blob;
    const buf = Buffer.from(await blob.arrayBuffer());
    const img = nativeImage.createFromBuffer(buf);
    if (!img.isEmpty()) {
      return { data: img.toPNG(), mime: type, url: await extractSourceUrl(items) };
    }
  }
  return null;
}

// If the clipboard holds a copied *file* (Explorer copy), return its path.
async function extractFilePath(
  items: Electron.ClipboardItem[],
): Promise<string | null> {
  for (const item of items) {
    if (!item.types.includes('text/uri-list')) continue;
    const blob = (await item.getType('text/uri-list')) as Blob;
    const text = await blob.text();
    const uri = text.split(/\r?\n/).find((l) => l.trim().startsWith('file:'));
    if (!uri) continue;
    try {
      return fileURLToPath(uri.trim());
    } catch {
      continue;
    }
  }
  return null;
}

async function checkClipboard() {
  const items = await clipboard.read();

  // 1. Image content.
  const img = await extractImage(items);
  if (img) {
    const hash = createHash('sha256').update(img.data).digest('hex');
    const signature = 'image:' + hash;
    if (signature === lastSignature) return;
    lastSignature = signature;

    const size = nativeImage.createFromBuffer(img.data).getSize();
    const info = insertImage.run({
      hash,
      data: img.data,
      width: size.width,
      height: size.height,
      size: img.data.length,
      mime: img.mime,
      url: img.url,
      created_at: Date.now(),
    });
    if (info.changes > 0) {
      console.log(`Saved image (${size.width}x${size.height})`);
    }
    return;
  }

  // 2. Copied file (image file).
  const filePath = await extractFilePath(items);
  if (filePath) {
    if (!IMAGE_EXTENSIONS.includes(path.extname(filePath).toLowerCase())) {
      return; // not an image file — ignore for now.
    }
    let raw: Buffer;
    try {
      raw = fs.readFileSync(filePath);
    } catch {
      return; // file was moved/deleted between copy and poll.
    }
    const image = nativeImage.createFromBuffer(raw);
    if (image.isEmpty()) return;

    const hash = createHash('sha256').update(filePath).digest('hex');
    const signature = 'file:' + hash;
    if (signature === lastSignature) return;
    lastSignature = signature;

    const size = image.getSize();
    const scale = Math.min(1, FILE_THUMB_MAX / size.width, FILE_THUMB_MAX / size.height);
    const thumb = image.resize({
      width: Math.round(size.width * scale),
      height: Math.round(size.height * scale),
    });

    const info = insertFile.run({
      hash,
      data: thumb.toPNG(),
      width: size.width,
      height: size.height,
      size: raw.length,
      mime: EXT_TO_MIME[path.extname(filePath).toLowerCase()] ?? null,
      path: filePath,
      name: path.basename(filePath),
      created_at: Date.now(),
    });
    if (info.changes > 0) {
      console.log(`Saved file: ${path.basename(filePath)}`);
    }
    return;
  }

  // 3. Text.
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
