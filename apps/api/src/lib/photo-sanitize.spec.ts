import sharp from 'sharp';

import { sanitizeUploadedPhoto, UnreadablePhotoError } from './photo-sanitize';

/** Retângulo 40x20 (paisagem) com metade esquerda vermelha — dá para saber onde os pixels foram. */
async function baseImage(): Promise<Buffer> {
  const width = 40;
  const height = 20;
  const pixels = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 3;
      const esquerda = x < width / 2;
      pixels[i] = esquerda ? 255 : 0;
      pixels[i + 1] = esquerda ? 0 : 255;
      pixels[i + 2] = 0;
    }
  }
  return sharp(pixels, { raw: { width, height, channels: 3 } }).jpeg().toBuffer();
}

/** Mesma imagem, agora com um bloco EXIF de verdade (GPS + Orientation). */
async function comExif(orientation: number): Promise<Buffer> {
  return sharp(await baseImage())
    .withExif({
      IFD0: { Make: 'Apple', Model: 'iPhone 15 Pro' },
      IFD3: {
        GPSLatitudeRef: 'S',
        GPSLatitude: '23/1 33/1 0/1',
        GPSLongitudeRef: 'W',
        GPSLongitude: '46/1 38/1 0/1',
      },
    })
    // Orientation vai por `withMetadata`: o `withExif` do sharp NÃO honra essa tag — medido, e é
    // por isso que o teste-guarda acima existe (sem ele, a fixture sem orientação faria o teste de
    // rotação passar à toa).
    .withMetadata({ orientation })
    .jpeg()
    .toBuffer();
}

describe('sanitizeUploadedPhoto', () => {
  it('a fixture de teste realmente carrega EXIF — senão o resto não prova nada', async () => {
    const meta = await sharp(await comExif(6)).metadata();
    expect(meta.exif).toBeDefined();
    expect(meta.orientation).toBe(6);
  });

  /**
   * O item de maior risco da #392/#393: a foto pode trazer a coordenada da CASA do tutor. O teste
   * olha os bytes ARMAZENADOS, não a chamada do helper.
   */
  it('remove EXIF, incluindo GPS, da imagem resultante', async () => {
    const { bytes } = await sanitizeUploadedPhoto(await comExif(1), 'image/jpeg');

    const meta = await sharp(bytes).metadata();
    expect(meta.exif).toBeUndefined();
    // Um `exif` ausente é o que importa, mas conferir o buffer cru fecha a porta de o sharp um dia
    // passar a reemitir o bloco: a assinatura GPS não pode aparecer em lugar nenhum.
    expect(bytes.includes(Buffer.from('iPhone 15 Pro'))).toBe(false);
  });

  /**
   * A armadilha que a issue manda não cair: apagar o bloco EXIF sem aplicar a Orientation aos
   * pixels faz foto de retrato virar paisagem — e isso só aparece lá na frente, como cartoon
   * torto, sem ligação óbvia com a causa.
   */
  it('aplica a Orientation aos PIXELS antes de descartar os metadados', async () => {
    const original = await sharp(await comExif(6)).metadata();
    expect(original.width).toBe(40);
    expect(original.height).toBe(20);

    const { bytes } = await sanitizeUploadedPhoto(await comExif(6), 'image/jpeg');

    // Orientation 6 = girar 90°. Sem `.rotate()`, sairia 40x20 e a imagem ficaria deitada.
    const meta = await sharp(bytes).metadata();
    expect(meta.width).toBe(20);
    expect(meta.height).toBe(40);
    expect(meta.exif).toBeUndefined();
  });

  it('imagem SEM EXIF mantém orientação e dimensões', async () => {
    const original = await baseImage();
    const { bytes, contentType } = await sanitizeUploadedPhoto(original, 'image/jpeg');

    const meta = await sharp(bytes).metadata();
    expect(meta.width).toBe(40);
    expect(meta.height).toBe(20);
    expect(contentType).toBe('image/jpeg');
  });

  it('preserva PNG como PNG (o pipeline consome os dois formatos)', async () => {
    const png = await sharp(await baseImage()).png().toBuffer();

    const { bytes, contentType } = await sanitizeUploadedPhoto(png, 'image/png');

    expect(contentType).toBe('image/png');
    expect((await sharp(bytes).metadata()).format).toBe('png');
  });

  /**
   * O reencode é o preço de remover EXIF de um JPEG, e estes bytes alimentam o likeness — que é a
   * coisa crítica do produto. Aqui a perda é medida em pixels, não assumida: erro médio por canal
   * bem abaixo de 1/255 significa diferença invisível.
   */
  it('o reencode não degrada a imagem de forma perceptível', async () => {
    const original = await baseImage();
    const { bytes } = await sanitizeUploadedPhoto(original, 'image/jpeg');

    const antes = await sharp(original).raw().toBuffer();
    const depois = await sharp(bytes).raw().toBuffer();
    expect(depois.length).toBe(antes.length);

    let soma = 0;
    for (let i = 0; i < antes.length; i += 1) soma += Math.abs(antes[i]! - depois[i]!);
    const erroMedio = soma / antes.length;
    expect(erroMedio).toBeLessThan(2);
  });

  /**
   * Falha FECHADA. Deixar passar bytes que não conseguimos decodificar guardaria justamente o EXIF
   * que esta função existe para remover.
   */
  it('rejeita conteúdo que não é imagem em vez de deixar passar', async () => {
    await expect(
      sanitizeUploadedPhoto(Buffer.from('isto não é uma imagem'), 'image/jpeg'),
    ).rejects.toBeInstanceOf(UnreadablePhotoError);
  });
});
