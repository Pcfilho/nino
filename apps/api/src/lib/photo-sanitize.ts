import sharp from 'sharp';

export class UnreadablePhotoError extends Error {
  readonly code = 'photo_unreadable';
}

const PASSTHROUGH_FORMATS = new Set(['png', 'webp']);
const JPEG_QUALITY = 95;

export async function sanitizeUploadedPhoto(
  bytes: Buffer,
  contentType: string,
): Promise<{ bytes: Buffer; contentType: string }> {
  let format: string | undefined;
  try {
    format = (await sharp(bytes, { failOn: 'error' }).metadata()).format;
  } catch (error) {
    throw new UnreadablePhotoError(
      `foto não pôde ser decodificada (${contentType}): ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!format) throw new UnreadablePhotoError(`formato de imagem não reconhecido (${contentType})`);

  const normalized = sharp(bytes, { failOn: 'error' }).rotate();
  try {
    if (PASSTHROUGH_FORMATS.has(format)) {
      const out = await normalized.toFormat(format as 'png' | 'webp').toBuffer();
      return { bytes: out, contentType: `image/${format}` };
    }
    const out = await normalized.jpeg({ quality: JPEG_QUALITY, mozjpeg: true }).toBuffer();
    return { bytes: out, contentType: 'image/jpeg' };
  } catch (error) {
    throw new UnreadablePhotoError(
      `foto não pôde ser reencodada (${format}): ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
