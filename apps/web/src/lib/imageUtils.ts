/** Client-side image resizing & metadata-stripping pre-processor.
 *  Handles large iPhone camera photos cleanly and converts Safari-decodable HEIC to JPEG before upload.
 *  The server additionally strips all EXIF/GPS metadata with sharp. */

export async function compressImageForUpload(
  file: File,
  maxDimension = 1600,
  quality = 0.85,
): Promise<{ blob: Blob; filename: string }> {
  // Keep GIF animations intact
  if (file.type === 'image/gif') {
    return { blob: file, filename: file.name || 'image.gif' };
  }

  try {
    const bitmap = await createImageBitmap(file);
    let { width, height } = bitmap;
    if (width > maxDimension || height > maxDimension) {
      const ratio = Math.min(maxDimension / width, maxDimension / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return { blob: file, filename: file.name };
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const targetType = file.type === 'image/png' && file.size < 900_000 ? 'image/png' : 'image/jpeg';
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, targetType, quality),
    );
    if (!blob) return { blob: file, filename: file.name };
    const ext = targetType === 'image/png' ? 'png' : 'jpg';
    const base = (file.name || 'photo').replace(/\.[^.]+$/, '');
    return { blob, filename: `${base}.${ext}` };
  } catch {
    return { blob: file, filename: file.name || 'photo.jpg' };
  }
}
