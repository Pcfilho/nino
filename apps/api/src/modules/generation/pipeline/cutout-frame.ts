import { Logger } from '@nestjs/common';
import sharp from 'sharp';

const logger = new Logger('CutoutFrame');

/**
 * Alfa abaixo disto é ruído de encode, não conteúdo.
 *
 * O WebP da Recraft traz alfa 1 encostando nas quatro bordas em todos os cutouts medidos, então
 * tratar `alfa > 0` como conteúdo faz o recorte virar no-op silencioso. Platô medido: 3..32.
 * Detalhes e tabela na issue #513.
 */
export const CUTOUT_TRIM_ALPHA_THRESHOLD = 10;

async function keptAlphaChannel(bytes: Buffer): Promise<boolean> {
  return (await sharp(bytes).metadata()).hasAlpha === true;
}

/**
 * Recorta a moldura transparente para que a base do arquivo seja a base do pet.
 *
 * O prompt de produção pede margem em todos os lados e a Recraft preserva o canvas, então o cutout
 * chega 1024x1024 com o pet flutuando. O cliente só enxerga o tamanho do arquivo, nunca o bbox do
 * alfa — qualquer âncora derivada das dimensões erra por essa margem.
 *
 * Falha aberta: enquadramento não vale uma geração já paga no Gemini e na Recraft.
 */
export async function trimTransparentFrame(bytes: Uint8Array): Promise<Uint8Array> {
  try {
    const trimmed = await sharp(Buffer.from(bytes))
      .trim({ threshold: CUTOUT_TRIM_ALPHA_THRESHOLD })
      .webp()
      .toBuffer();

    // A libwebp descarta alfa inteiramente opaco, e o QC exige `hasAlpha` — sem esta guarda o
    // recorte reprovaria a geração em `qc_missing_alpha`.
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
