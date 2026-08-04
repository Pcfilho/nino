import sharp from 'sharp';

export class UnreadablePhotoError extends Error {
  readonly code = 'photo_unreadable';
}

/** Formatos que o pipeline consome direto; qualquer outro é reencodado para JPEG. */
const PASSTHROUGH_FORMATS = new Set(['png', 'webp']);
const JPEG_QUALITY = 95;

/**
 * Sanitiza a foto ORIGINAL do tutor antes de ela chegar ao bucket (#393).
 *
 * EXIF não carrega só geolocalização — carrega a casa do usuário, o horário, o modelo do aparelho
 * e, às vezes, o número de série. Nada disso serve ao cartoon, e tudo isso ficava gravado.
 *
 * A ARMADILHA, e é o motivo desta função existir em vez de um "strip" de uma linha: EXIF também
 * carrega ORIENTATION, e muito decodificador usa esse campo para girar a imagem na exibição.
 * Apagar o bloco inteiro sem mais nada faz foto de retrato virar paisagem — e o efeito só aparece
 * lá na frente, como um cartoon torto, sem ligação óbvia com a causa. Por isso a ordem importa:
 * `.rotate()` sem argumento aplica a orientação do EXIF aos PIXELS, e só depois os metadados são
 * descartados (o sharp não os reemite a menos que se peça `withMetadata()`).
 *
 * Falha FECHADA: se a imagem não for decodificável, a foto não é gravada. Guardar bytes que não
 * conseguimos inspecionar é exatamente o que esta issue existe para impedir.
 */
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

  // `.rotate()` SEM argumento = aplicar a orientação declarada no EXIF aos pixels. Com argumento
  // seria uma rotação fixa, que estragaria toda foto já na orientação certa.
  // Instância nova para a transformação: a de cima já foi consumida pelo `metadata()`.
  const normalized = sharp(bytes, { failOn: 'error' }).rotate();
  try {
    if (PASSTHROUGH_FORMATS.has(format)) {
      const out = await normalized.toFormat(format as 'png' | 'webp').toBuffer();
      return { bytes: out, contentType: `image/${format}` };
    }
    // HEIC do iPhone, TIFF, GIF e o próprio JPEG caem aqui. Qualidade alta de propósito: estes
    // bytes alimentam o likeness, que é a coisa crítica do produto — economizar tamanho aqui
    // sairia caro no lugar errado.
    const out = await normalized.jpeg({ quality: JPEG_QUALITY, mozjpeg: true }).toBuffer();
    return { bytes: out, contentType: 'image/jpeg' };
  } catch (error) {
    throw new UnreadablePhotoError(
      `foto não pôde ser reencodada (${format}): ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
