import sharp from 'sharp';

import { sanitizeUploadedPhoto, UnreadablePhotoError } from './photo-sanitize';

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

  it('remove EXIF, incluindo GPS, da imagem resultante', async () => {
    const { bytes } = await sanitizeUploadedPhoto(await comExif(1), 'image/jpeg');

    const meta = await sharp(bytes).metadata();
    expect(meta.exif).toBeUndefined();
    expect(bytes.includes(Buffer.from('iPhone 15 Pro'))).toBe(false);
  });

  it('aplica a Orientation aos PIXELS antes de descartar os metadados', async () => {
    const original = await sharp(await comExif(6)).metadata();
    expect(original.width).toBe(40);
    expect(original.height).toBe(20);

    const { bytes } = await sanitizeUploadedPhoto(await comExif(6), 'image/jpeg');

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

  it('rejeita conteúdo que não é imagem em vez de deixar passar', async () => {
    await expect(
      sanitizeUploadedPhoto(Buffer.from('isto não é uma imagem'), 'image/jpeg'),
    ).rejects.toBeInstanceOf(UnreadablePhotoError);
  });
});
