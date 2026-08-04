import { createRef } from 'react';
import { render } from '@testing-library/react-native';
import { View } from 'react-native';

import '@/i18n';
import { ShareCard, WATERMARK_BAND_HEIGHT } from './ShareCard';

function flatStyle(node: { props: { style?: unknown } }): Record<string, unknown> {
  const style = node.props.style;
  const parts = Array.isArray(style) ? style : [style];
  return Object.assign({}, ...parts.filter(Boolean).map((s) => s as Record<string, unknown>));
}

describe('ShareCard', () => {
  it('renderiza o retrato e a marca d\'água no formato stories (9:16)', async () => {
    const { getByTestId } = await render(
      <ShareCard portraitUrl="http://x/heroi.png" format="stories" />,
    );

    const card = getByTestId('share-card');
    expect(card).toBeTruthy();
    expect(getByTestId('share-card-watermark')).toBeTruthy();
  });

  it('renderiza no formato feed (1:1) sem quebrar', async () => {
    const { getByTestId } = await render(
      <ShareCard portraitUrl="http://x/heroi.png" format="feed" />,
    );

    expect(getByTestId('share-card')).toBeTruthy();
  });

  it('encaminha o ref pro View raiz (necessário pro react-native-view-shot capturar)', async () => {
    const ref = createRef<View>();
    await render(<ShareCard ref={ref} portraitUrl="http://x/heroi.png" format="stories" />);

    expect(ref.current).not.toBeNull();
  });

  // Lei de forma da #340 / spec-06 §9.4: o watermark fica FORA da arte, nunca sobreposto ao pet.
  // Se alguém voltar a fazê-lo `absolute` sobre a imagem, estes testes quebram.
  describe('watermark fora da arte (#340, spec-06 §9.4)', () => {
    it.each([
      ['stories', 270, 480],
      ['feed', 360, 360],
    ] as const)(
      'no formato %s a faixa é rodapé do card e a arte perde a altura da faixa',
      async (format, width, height) => {
        const { getByTestId } = await render(
          <ShareCard portraitUrl="http://x/heroi.png" format={format} />
        );

        const card = flatStyle(getByTestId('share-card'));
        const art = flatStyle(getByTestId('share-card-art'));
        const band = flatStyle(getByTestId('share-card-watermark-band'));

        // O card conserva a proporção declarada — o arquivo salvo tem o mesmo enquadramento
        // do compartilhado.
        expect(card.width).toBe(width);
        expect(card.height).toBe(height);

        // A faixa é descontada da arte, não sobreposta a ela.
        expect(art.height).toBe(height - WATERMARK_BAND_HEIGHT);
        expect(band.height).toBe(WATERMARK_BAND_HEIGHT);
        expect(Number(art.height) + Number(band.height)).toBe(height);

        // E a faixa não é overlay.
        expect(band.position).not.toBe('absolute');
        expect(getByTestId('share-card-watermark')).toBeTruthy();
      }
    );
  });
});
