import { act, render } from '@testing-library/react-native';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

import i18n from '@/i18n';
import { GenerationSkeleton } from './GenerationSkeleton';

jest.mock('@/components/ui/NinoMascot', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    NinoMascot: ({ pose }: { pose: string }) =>
      React.createElement(View, { testID: `nino-mascot-${pose}` }),
  };
});

const MESSAGE_INTERVAL_MS = 2200;

/**
 * A fala da espera mora no BALÃO do `NinoGuide` (spec 13 §3), não num `<Text>` solto abaixo do
 * quadro. Lemos pelo `accessibilityLabel` do balão porque é ele que o VoiceOver anuncia — a mesma
 * string que o tutor vê, pela porta que a spec §6 cobra ("o balão carrega o texto").
 */
function falaDoNino(utils: { getByTestId: (id: string) => { props: Record<string, unknown> } }) {
  return String(utils.getByTestId('nino-guide-bubble').props.accessibilityLabel);
}

describe('GenerationSkeleton', () => {
  afterEach(async () => {
    if (i18n.language !== 'pt') await act(async () => void (await i18n.changeLanguage('pt')));
  });

  it('usa a fala personalizada quando o nome do pet existe (geração subsequente)', async () => {
    const utils = await render(<GenerationSkeleton petName="Mel" />);

    expect(falaDoNino(utils)).toBe('Deixa eu olhar bem a carinha de Mel.');
  });

  it('usa a fala sem nome quando o nome ainda não existe (primeira geração do funil)', async () => {
    const utils = await render(<GenerationSkeleton />);

    expect(falaDoNino(utils)).toBe('Deixa eu olhar bem essa carinha.');
  });

  it('trata nome só de espaços como ausente', async () => {
    const utils = await render(<GenerationSkeleton petName="   " />);

    expect(falaDoNino(utils)).toBe('Deixa eu olhar bem essa carinha.');
  });

  it('nunca renderiza o placeholder cru do nome em nenhum passo do ciclo', async () => {
    jest.useFakeTimers();
    try {
      const utils = await render(<GenerationSkeleton />);
      const seen: string[] = [];

      // Passa por todos os passos do ciclo (o ciclo é circular: 1 volta + 1 passo).
      for (let step = 0; step < 6; step += 1) {
        seen.push(falaDoNino(utils));
        await act(async () => {
          jest.advanceTimersByTime(MESSAGE_INTERVAL_MS);
        });
      }

      expect(seen.length).toBeGreaterThan(1);
      for (const message of seen) {
        expect(message).not.toContain('{nome}');
        expect(message).not.toContain('{{nome}}');
        expect(message.trim()).toBe(message);
        expect(message.length).toBeGreaterThan(0);
      }
      // A primeira fala volta a aparecer ao fechar a volta — e continua sem nome.
      expect(seen[0]).toBe('Deixa eu olhar bem essa carinha.');
      expect(seen).toContain('Deixa eu olhar bem essa carinha.');
    } finally {
      jest.useRealTimers();
    }
  });

  // #568 (cerca): o mascote tinha `pose="happy"` fixo — nenhum `setInterval` de imagem existia,
  // só o de texto. Corrigido, o mascote cicla pensando → desenhando → pintando no MESMO tick da
  // mensagem (sem timer segundo). Contra o código antigo esta cerca falha porque `nino-mascot-happy`
  // é o único testID que aparece em qualquer step — nunca `nino-mascot-pensando`/`desenhando`/`pintando`.
  it('o mascote cicla pensando → desenhando → pintando durante a espera, nunca fica parado', async () => {
    jest.useFakeTimers();
    try {
      const { queryByTestId } = await render(<GenerationSkeleton />);
      const seenPoses: string[] = [];
      // `includeHiddenElements`: o `NinoGuide` esconde o mascote do VoiceOver
      // (`accessibilityElementsHidden`), e o RNTL filtra elementos escondidos por padrão — sem a
      // opção esta cerca ficaria VACUAMENTE verde, achando `nenhuma-das-3` em todos os passos.
      const visivel = { includeHiddenElements: true } as const;

      for (let step = 0; step < 4; step += 1) {
        const poses = ['pensando', 'desenhando', 'pintando'] as const;
        const found = poses.find((pose) => queryByTestId(`nino-mascot-${pose}`, visivel) !== null);
        seenPoses.push(found ?? 'nenhuma-das-3');
        await act(async () => {
          jest.advanceTimersByTime(MESSAGE_INTERVAL_MS);
        });
      }

      expect(seenPoses).toEqual(['pensando', 'desenhando', 'pintando', 'pensando']);
      expect(queryByTestId('nino-mascot-happy', visivel)).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  // #568 (cerca): o quadro de 240pt era um `Animated.View` vazio (`colors.muted`, shimmer de
  // opacidade) sem NENHUM conteúdo — nem imagem, nem testID. Corrigido, com uma foto em memória o
  // quadro mostra ELA, esmaecida. Contra o código antigo esta cerca falha porque nem
  // `capture-generating-frame` nem `capture-generating-photo` existem na árvore.
  it('o quadro mostra a foto do tutor, esmaecida, quando ela está em memória', async () => {
    const { getByTestId, queryByTestId } = await render(
      <GenerationSkeleton photoDataUrl="data:image/jpeg;base64,QUFB" />,
    );

    expect(getByTestId('capture-generating-frame')).toBeTruthy();
    const photo = getByTestId('capture-generating-photo');
    expect(photo.props.source).toEqual([{ uri: 'data:image/jpeg;base64,QUFB' }]);
    expect(photo.props.style).toMatchObject({ opacity: 0.4 });
    // Cerca de leitura: nada de "quadrado cinza sem explicação" quando a foto existe.
    expect(queryByTestId('capture-generating-photo')).not.toBeNull();
  });

  // #568 (cerca da borda): quando a foto NÃO está em memória (job retomado, #339), o quadro não
  // pode virar um `<Image>` quebrado (source undefined) nem desaparecer — cai no retângulo suave
  // que já existia. Contra o código antigo esta cerca falha porque `capture-generating-frame`
  // (o testID que a MESMA árvore usa nos dois ramos, com/sem foto) não existe.
  it('sem foto em memória, o quadro cai num fallback são — nunca um <Image> quebrado', async () => {
    const { getByTestId, queryByTestId } = await render(<GenerationSkeleton />);

    expect(getByTestId('capture-generating-frame')).toBeTruthy();
    expect(queryByTestId('capture-generating-photo')).toBeNull();
  });

  it('mantém as duas formas em en', async () => {
    await act(async () => void (await i18n.changeLanguage('en')));

    const named = await render(<GenerationSkeleton petName="Mel" />);
    expect(falaDoNino(named)).toBe('Let me take a good look at Mel.');

    const nameless = await render(<GenerationSkeleton />);
    expect(falaDoNino(nameless)).toBe('Let me take a good look at that little face.');
  });
});
