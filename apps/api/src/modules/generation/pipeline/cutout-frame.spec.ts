import { join } from 'node:path';
import sharp from 'sharp';

import { CUTOUT_TRIM_ALPHA_THRESHOLD, trimTransparentFrame } from './cutout-frame';

async function alphaBox(bytes: Uint8Array, threshold = 0) {
  const image = sharp(Buffer.from(bytes));
  const { width = 0, height = 0 } = await image.metadata();
  const raw = await image.ensureAlpha().raw().toBuffer();
  let top = height, bottom = -1, left = width, right = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (raw[(y * width + x) * 4 + 3]! > threshold) {
        if (y < top) top = y;
        if (y > bottom) bottom = y;
        if (x < left) left = x;
        if (x > right) right = x;
      }
    }
  }
  return { width, height, marginTop: top, marginBottom: height - 1 - bottom, marginLeft: left, marginRight: width - 1 - right };
}

/**
 * O ruído de alfa 1 até as bordas é o que diferencia esta fixture de uma "limpa": sem ele, um
 * recorte com limiar 0 passaria nos testes e seria no-op em produção.
 */
async function cutoutComoARecraftDevolve({ lado = 1024, margem = 80, silhueta = true } = {}): Promise<Uint8Array> {
  const conteudo = lado - margem * 2;
  const pet = silhueta
    ? { input: Buffer.from(`<svg width="${conteudo}" height="${conteudo}"><circle cx="${conteudo / 2}" cy="${conteudo / 2}" r="${conteudo / 2}" fill="rgb(200,120,60)"/></svg>`), top: margem, left: margem }
    : {
        input: await sharp({ create: { width: conteudo, height: conteudo, channels: 4, background: { r: 200, g: 120, b: 60, alpha: 1 } } }).png().toBuffer(),
        top: margem,
        left: margem,
      };
  return new Uint8Array(
    await sharp({ create: { width: lado, height: lado, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 / 255 } } })
      .composite([pet])
      .png()
      .toBuffer(),
  );
}

describe('recorte da moldura transparente do cutout', () => {
  it('a base do ARQUIVO passa a ser a base do PET', async () => {
    const original = await cutoutComoARecraftDevolve({ lado: 400, margem: 40 });

    const recortado = await trimTransparentFrame(original);

    const caixa = await alphaBox(recortado, CUTOUT_TRIM_ALPHA_THRESHOLD);
    expect(caixa).toMatchObject({ width: 320, height: 320, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 });
  });

  it('o ruído de alfa 1 da Recraft NÃO conta como conteúdo — senão o recorte vira no-op silencioso', async () => {
    const original = await cutoutComoARecraftDevolve({ lado: 400, margem: 40 });
    expect(await alphaBox(original, 0)).toMatchObject({ width: 400, marginBottom: 0 });

    const recortado = await trimTransparentFrame(original);

    expect(await sharp(Buffer.from(recortado)).metadata()).toMatchObject({ width: 320, height: 320 });
  });

  it('o limiar fica dentro do platô medido (3..32), não em cima da borda', () => {
    expect(CUTOUT_TRIM_ALPHA_THRESHOLD).toBeGreaterThanOrEqual(3);
    expect(CUTOUT_TRIM_ALPHA_THRESHOLD).toBeLessThanOrEqual(32);
  });

  it('falha ABERTA: bytes que o sharp não lê devolvem o original em vez de derrubar geração paga', async () => {
    const lixo = new Uint8Array([1, 2, 3, 4, 5]);

    await expect(trimTransparentFrame(lixo)).resolves.toBe(lixo);
  });

  it('cutout inteiramente transparente não explode — quem o barra é o QC, adiante', async () => {
    const vazio = new Uint8Array(
      await sharp({ create: { width: 64, height: 64, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).webp().toBuffer(),
    );

    await expect(trimTransparentFrame(vazio)).resolves.toBeDefined();
  });

  it('recorte que deixaria o cutout SEM alfa devolve o original — o QC exige alfa', async () => {
    const petQuadradoEOpaco = await cutoutComoARecraftDevolve({ lado: 400, margem: 40, silhueta: false });

    const resultado = await trimTransparentFrame(petQuadradoEOpaco);

    expect(resultado).toBe(petQuadradoEOpaco);
  });

  it('silhueta real mantém alfa E é recortada', async () => {
    const original = await cutoutComoARecraftDevolve({ lado: 400, margem: 40 });

    const recortado = await trimTransparentFrame(original);

    expect(await sharp(Buffer.from(recortado)).metadata()).toMatchObject({ hasAlpha: true, width: 320 });
  });
});

/** Contra o artefato real, caso a fixture sintética esteja mentindo sobre o que a Recraft devolve. */
describe('recorte contra cutout real da Recraft (v7, versionado no repo)', () => {
  const REAL = join(__dirname, '../../../../../..', 'docs/research/mascot-evolution/v7-cutout-recraft/cutout-pro.webp');

  it('o arquivo real tem margem embaixo, e o recorte a elimina', async () => {
    const original = new Uint8Array(await sharp(REAL).toBuffer());
    const antes = await alphaBox(original, CUTOUT_TRIM_ALPHA_THRESHOLD);
    expect(antes.width).toBe(1024);
    expect(antes.marginBottom).toBeGreaterThan(0);

    const recortado = await trimTransparentFrame(original);

    const depois = await alphaBox(recortado, CUTOUT_TRIM_ALPHA_THRESHOLD);
    expect(depois.marginBottom).toBe(0);
    expect(depois.height).toBeLessThan(antes.height);
    // Piso do QC (`GENERATION_QC_MIN_DIMENSION`, default 256).
    expect(depois.width).toBeGreaterThanOrEqual(256);
    expect(depois.height).toBeGreaterThanOrEqual(256);
  });
});
