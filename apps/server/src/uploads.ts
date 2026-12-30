import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { AppError } from './errors.js';

export interface DetectedMedia {
  mimeType: string;
  ext: string;
  width: number | null;
  height: number | null;
  isAudio: boolean;
}

const MAX_IMAGE_DIMENSION = 1600;

/** Strict magic-byte detection for images. Rejects SVG/HTML/executables to prevent XSS. */
export function detectImageType(buf: Buffer): DetectedMedia | null {
  if (buf.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) {
    return { mimeType: 'image/png', ext: 'png', width: null, height: null, isAudio: false };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: 'jpg', width: null, height: null, isAudio: false };
  }

  // GIF: GIF87a / GIF89a
  if (
    buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) && buf[5] === 0x61
  ) {
    const width = buf.length >= 10 ? buf.readUInt16LE(6) : null;
    const height = buf.length >= 10 ? buf.readUInt16LE(8) : null;
    return { mimeType: 'image/gif', ext: 'gif', width, height, isAudio: false };
  }

  // WebP: RIFF....WEBP
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return { mimeType: 'image/webp', ext: 'webp', width: null, height: null, isAudio: false };
  }

  return null;
}

/** Strict magic-byte detection for browser-recorded voice notes. */
export function detectAudioType(buf: Buffer): DetectedMedia | null {
  if (buf.length < 12) return null;

  // WebM / Matroska (EBML header 1A 45 DF A3)
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return { mimeType: 'audio/webm', ext: 'webm', width: null, height: null, isAudio: true };
  }

  // Ogg (OggS)
  if (buf.toString('ascii', 0, 4) === 'OggS') {
    return { mimeType: 'audio/ogg', ext: 'ogg', width: null, height: null, isAudio: true };
  }

  // WAV (RIFF....WAVE)
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE') {
    return { mimeType: 'audio/wav', ext: 'wav', width: null, height: null, isAudio: true };
  }

  // MP4 / M4A (....ftyp)
  if (buf.toString('ascii', 4, 8) === 'ftyp') {
    return { mimeType: 'audio/mp4', ext: 'm4a', width: null, height: null, isAudio: true };
  }

  // MP3 (ID3 tag or frame sync FF FB / FF F3 / FF F2)
  if (
    buf.toString('ascii', 0, 3) === 'ID3' ||
    (buf[0] === 0xff && (buf[1] === 0xfb || buf[1] === 0xf3 || buf[1] === 0xf2))
  ) {
    return { mimeType: 'audio/mpeg', ext: 'mp3', width: null, height: null, isAudio: true };
  }

  return null;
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

/**
 * Saves a private image after stripping ALL EXIF/GPS/camera metadata via sharp,
 * auto-rotating to display orientation, and constraining dimensions to <= 1600px.
 */
export async function savePrivateUpload(
  uploadDir: string,
  buffer: Buffer,
  maxBytes: number,
  allowAudio = false,
  sealed = false,
): Promise<{ storageKey: string; detected: DetectedMedia; finalBytes: number }> {
  if (buffer.length === 0) {
    throw new AppError(400, 'EMPTY_FILE', 'File is empty.');
  }
  if (buffer.length > maxBytes) {
    throw new AppError(413, 'FILE_TOO_LARGE', 'File exceeds the maximum allowed size.');
  }

  if (sealed) {
    await ensureUploadDir(uploadDir);
    const storageKey = randomUUID()+'.bin';
    await fs.writeFile(resolveSafeStoragePath(uploadDir,storageKey),buffer,{mode:0o600});
    return {storageKey,detected:{mimeType:'application/octet-stream',ext:'bin',width:null,height:null,isAudio:false},finalBytes:buffer.length};
  }
  if (allowAudio) {
    const audio = detectAudioType(buffer);
    if (audio) {
      await ensureUploadDir(uploadDir);
      const storageKey = `${randomUUID()}.${audio.ext}`;
      const dest = resolveSafeStoragePath(uploadDir, storageKey);
      await fs.writeFile(dest, buffer, { mode: 0o600 });
      return { storageKey, detected: audio, finalBytes: buffer.length };
    }
  }

  const detected = detectImageType(buffer);
  if (!detected) {
    throw new AppError(
      415,
      'UNSUPPORTED_FILE',
      allowAudio
        ? 'Only PNG, JPEG, WebP, GIF images or WebM/M4A/Ogg/WAV/MP3 audio are allowed.'
        : 'Only PNG, JPEG, WebP, and GIF images are allowed.',
    );
  }

  let outputBuf = buffer;
  let finalMime = detected.mimeType;
  let finalExt = detected.ext;
  let width: number | null = detected.width;
  let height: number | null = detected.height;

  // Re-encode JPEG/PNG/WebP through sharp to strictly strip EXIF/GPS/XMP/IPTC metadata
  if (detected.mimeType !== 'image/gif') {
    try {
      const pipeline = sharp(buffer, { limitInputPixels: 40_000_000 })
        .rotate() // apply orientation tag BEFORE stripping metadata
        .resize({
          width: MAX_IMAGE_DIMENSION,
          height: MAX_IMAGE_DIMENSION,
          fit: 'inside',
          withoutEnlargement: true,
        });

      const res =
        detected.mimeType === 'image/png'
          ? await pipeline.png({ compressionLevel: 8 }).toBuffer({ resolveWithObject: true })
          : detected.mimeType === 'image/webp'
            ? await pipeline.webp({ quality: 84 }).toBuffer({ resolveWithObject: true })
            : await pipeline.jpeg({ quality: 84, mozjpeg: true }).toBuffer({ resolveWithObject: true });

      outputBuf = res.data;
      width = res.info.width ?? null;
      height = res.info.height ?? null;
      // sharp strips all metadata (EXIF/GPS/IPTC/XMP/ICC unless withMetadata is called)
    } catch {
      throw new AppError(400, 'INVALID_IMAGE', 'Image file could not be safely processed.');
    }
  }

  await ensureUploadDir(uploadDir);
  const storageKey = `${randomUUID()}.${finalExt}`;
  const dest = resolveSafeStoragePath(uploadDir, storageKey);
  await fs.writeFile(dest, outputBuf, { mode: 0o600 });

  return {
    storageKey,
    detected: { mimeType: finalMime, ext: finalExt, width, height, isAudio: false },
    finalBytes: outputBuf.length,
  };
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
