import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { AppError } from './errors.js';

export interface DetectedImage {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';
  ext: string;
  width: number | null;
  height: number | null;
}

/** Strict magic-byte detection. Rejects SVG/HTML/arbitrary binaries to prevent XSS. */
export function detectImageType(buf: Buffer): DetectedImage | null {
  if (buf.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    const width = buf.length >= 24 ? buf.readUInt32BE(16) : null;
    const height = buf.length >= 24 ? buf.readUInt32BE(20) : null;
    return { mimeType: 'image/png', ext: 'png', width, height };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    const dims = parseJpegDimensions(buf);
    return { mimeType: 'image/jpeg', ext: 'jpg', width: dims.width, height: dims.height };
  }

  // GIF: GIF87a / GIF89a
  if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    const width = buf.length >= 10 ? buf.readUInt16LE(6) : null;
    const height = buf.length >= 10 ? buf.readUInt16LE(8) : null;
    return { mimeType: 'image/gif', ext: 'gif', width, height };
  }

  // WebP: RIFF....WEBP
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { mimeType: 'image/webp', ext: 'webp', width: null, height: null };
  }

  return null;
}

function parseJpegDimensions(buf: Buffer): { width: number | null; height: number | null } {
  let offset = 2;
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) break;
    const marker = buf[offset + 1]!;
    if (marker === 0xc0 || marker === 0xc2) {
      return {
        height: buf.readUInt16BE(offset + 5),
        width: buf.readUInt16BE(offset + 7),
      };
    }
    const len = buf.readUInt16BE(offset + 2);
    if (len < 2) break;
    offset += 2 + len;
  }
  return { width: null, height: null };
}

export async function ensureUploadDir(uploadDir: string): Promise<void> {
  await fs.mkdir(uploadDir, { recursive: true, mode: 0o700 });
}

export function resolveSafeStoragePath(uploadDir: string, storageKey: string): string {
  const base = path.resolve(uploadDir);
  const safeName = path.basename(storageKey);
  const full = path.resolve(base, safeName);
  if (!full.startsWith(base + path.sep)) {
    throw new AppError(400, 'INVALID_PATH', 'Invalid storage key.');
  }
  return full;
}

export async function savePrivateUpload(
  uploadDir: string,
  buffer: Buffer,
  maxBytes: number,
): Promise<{ storageKey: string; detected: DetectedImage }> {
  if (buffer.length === 0) {
    throw new AppError(400, 'EMPTY_FILE', 'File is empty.');
  }
  if (buffer.length > maxBytes) {
    throw new AppError(413, 'FILE_TOO_LARGE', 'File exceeds the maximum allowed size.');
  }
  const detected = detectImageType(buffer);
  if (!detected) {
    throw new AppError(415, 'UNSUPPORTED_FILE', 'Only PNG, JPEG, WebP, and GIF images are allowed.');
  }
  await ensureUploadDir(uploadDir);
  const storageKey = `${randomUUID()}.${detected.ext}`;
  const dest = resolveSafeStoragePath(uploadDir, storageKey);
  await fs.writeFile(dest, buffer, { mode: 0o600 });
  return { storageKey, detected };
}

export async function readPrivateUpload(uploadDir: string, storageKey: string): Promise<Buffer> {
  const filePath = resolveSafeStoragePath(uploadDir, storageKey);
  try {
    return await fs.readFile(filePath);
  } catch {
    throw new AppError(404, 'FILE_NOT_FOUND', 'Attachment not found.');
  }
}

export async function deletePrivateUpload(uploadDir: string, storageKey: string): Promise<void> {
  const filePath = resolveSafeStoragePath(uploadDir, storageKey);
  try {
    await fs.unlink(filePath);
  } catch {
    // ignore missing file during cleanup
  }
}
