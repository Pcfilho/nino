import { Logger } from '@nestjs/common';
import sharp from 'sharp';

const logger = new Logger('CutoutFrame');

export const CUTOUT_TRIM_ALPHA_THRESHOLD = 10;

async function keptAlphaChannel(bytes: Buffer): Promise<boolean> {
  return (await sharp(bytes).metadata()).hasAlpha === true;
}

export async function trimTransparentFrame(bytes: Uint8Array): Promise<Uint8Array> {
  try {
    const trimmed = await sharp(Buffer.from(bytes))
      .trim({ threshold: CUTOUT_TRIM_ALPHA_THRESHOLD })
      .webp()
      .toBuffer();

    if (!(await keptAlphaChannel(trimmed))) {
      logger.warn('recorte deixaria o cutout sem canal alfa: seguindo com o enquadramento original');
      return bytes;
    }
    return new Uint8Array(trimmed);
  } catch (error) {
    logger.warn({ err: error }, 'recorte da moldura falhou: seguindo com o cutout original');
    return bytes;
  }
}
