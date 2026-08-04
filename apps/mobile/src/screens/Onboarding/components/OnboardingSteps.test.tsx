jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: null, loading: false, getToken: async () => null }),
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  trackWithSession: (...args: unknown[]) => mockTrack(...args),
}));

// Grava as props de cada render do mascote. É por aqui que se prova que o `morph` da tela ainda
// atravessa o `NinoGuide` até o `NinoMascot` — a transição de saída da primeira tela do hook não
// tem efeito observável em teste (é uma spring do Reanimated), então a cerca é a passagem da prop.
const mascotRenders: { morph?: boolean; size?: number }[] = [];
// Pelo MESMO caminho por onde o `NinoGuide` importa o mascote (`@/components/ui/NinoMascot`):
// mockar outro especificador não alcançaria o componente do balão, e a cerca do `morph` passaria
// a medir o nada.
jest.mock('@/components/ui/NinoMascot', () => ({
  NinoMascot: (props: { morph?: boolean; size?: number }) => {
    mascotRenders.push({ morph: props.morph, size: props.size });
    return null;
  },
}));

import { act, fireEvent, render, within } from '@testing-library/react-native';
import { Dimensions, StyleSheet, type ViewStyle } from 'react-native';

import '@/i18n';
import { NINO_GUIDE_STAGE_MASCOT_SIZE } from '@/components/ui';
import { resources } from '@/i18n/resources';

import * as OnboardingSteps from './OnboardingSteps';
import {
  BLOB_DRIFT_MAX_X,
  EDGE_BLEED_MARGIN,
  MINT_BOX,
  MINT_VISIBLE_RIGHT_PCT,
  NinoIntroStep,
  SAGE_BOX,
  SAGE_VISIBLE_LEFT_PCT,
} from './OnboardingSteps';

describe('NinoIntroStep', () => {
  beforeEach(() => {
    mockTrack.mockClear();
    mascotRenders.length = 0;
  });

  it('apresenta o Nino e entrega o CTA', async () => {
    const { getByText, getByTestId } = await render(<NinoIntroStep onNext={jest.fn()} />);

    expect(getByText(resources.pt.translation.onboarding.nino.speech)).toBeTruthy();
    expect(getByTestId('onboarding-nino-cta')).toBeTruthy();
  });

  // Decisão do Paulo (2026-07-27, de olho no simulador): a tela PEDE uma foto e a copy já é
  // primeira pessoa do Nino, então pela lei do anfitrião ela tem fala — e fala mora DENTRO do
  // balão. A cerca é o `within`: com a fala em <Text> solto abaixo do mascote (a composição de
  // antes) o texto existe na tela e passa em qualquer `getByText`, mas não está no balão.
  it('põe a fala do Nino dentro do balão do NinoGuide, não em texto solto', async () => {
    const { getByTestId } = await render(<NinoIntroStep onNext={jest.fn()} />);

    const guide = getByTestId('onboarding-nino-guide');
    const bubble = within(guide).getByTestId('nino-guide-bubble');
    expect(
      within(bubble).getByText(resources.pt.translation.onboarding.nino.speech)
    ).toBeTruthy();
  });

  // Cerca de copy do canon (nino-guide.md §2.0): a fala do balão tem ≤90 caracteres, nos dois
  // idiomas. Ela nasce aqui porque este PR JUNTOU duas strings numa só — a junção é exatamente o
  // movimento que estoura o teto sem ninguém perceber.
  it('mantém a fala do balão dentro do teto de 90 caracteres (pt e en)', () => {
    expect(resources.pt.translation.onboarding.nino.speech.length).toBeLessThanOrEqual(90);
    expect(resources.en.translation.onboarding.nino.speech.length).toBeLessThanOrEqual(90);
  });

  // Critério da spec-06 §13: "Welcome sem cards de arquétipo E SEM WIDGET SUBSTITUTO no lugar
  // deles". Os cards foram cortados no #300 porque a escolha não se manifestava no cartoon
  // devolvido; o espaço tem que virar respiro, não outro widget.
  it('não tem cards de arquétipo nem substituto no lugar deles', async () => {
    const { queryByTestId } = await render(<NinoIntroStep onNext={jest.fn()} />);

    expect(queryByTestId('onboarding-nino-archetypes')).toBeNull();
    for (const id of ['gentle', 'curious', 'playful']) {
      expect(queryByTestId(`onboarding-nino-${id}`)).toBeNull();
    }
  });

  // A microcopy de confiança segue a spec-06 §2 ao pé da letra, "leva menos de 30s" incluso.
  // O número é LACUNA DECLARADA (§12.3): a geração leva 20-40s e o funil ainda soma captura +
  // consent + permissão, então a promessa pode não fechar — mas §13 diz que lacuna do §12 só
  // fecha por DECISÃO REGISTRADA do Paulo, nunca por preenchimento silencioso num PR. Este
  // teste prende a microcopy à spec vigente; quando a decisão vier, ela troca spec e teste
  // junto. Ver #337 (review) — o corte anterior foi revertido por ser decisão sem gate.
  it('renderiza a microcopy de confiança da spec-06 §2', async () => {
    const { getByText } = await render(<NinoIntroStep onNext={jest.fn()} />);

    expect(getByText('Grátis e sem cadastro · leva menos de 30s')).toBeTruthy();
  });

  // spec-06 §8 (emenda 2026-07-21): "cada blob é cortado por pelo menos uma borda da TELA" —
  // contorno inteiramente visível é objeto parado no canto, não ambiente. A conta que garante
  // isso parte da caixa do mascote, e a caixa mudou de 176 para os 160pt do `stage`: a cerca é
  // sobre o CONTORNO VISÍVEL em coordenadas de tela, não sobre o número que a tela passa.
  it('mantém cada blob cortado por uma borda da tela com o mascote do stage', async () => {
    const { getByTestId } = await render(<NinoIntroStep onNext={jest.fn()} />);
    const { width: screenWidth } = Dimensions.get('window');
    // Onde a caixa-âncora (o quadrado do mascote, centrado na tela) começa e termina.
    const anchorLeft = (screenWidth - NINO_GUIDE_STAGE_MASCOT_SIZE) / 2;

    // `react-native-svg` entrega o style já como ARRAY (o dele + o nosso), então achatar.
    const offset = (testID: string) =>
      StyleSheet.flatten(getByTestId(testID).props.style) as ViewStyle;

    const sageVisibleLeft =
      anchorLeft + Number(offset('onboarding-blob-c').left) + SAGE_VISIBLE_LEFT_PCT * SAGE_BOX;

    const anchorRight = anchorLeft + NINO_GUIDE_STAGE_MASCOT_SIZE;
    const mintVisibleRight =
      anchorRight -
      Number(offset('onboarding-blob-d').right) -
      MINT_BOX +
      MINT_VISIBLE_RIGHT_PCT * MINT_BOX;

    // Negativo à esquerda e além da largura à direita = cortado pela borda, com a folga medida.
    expect(sageVisibleLeft).toBeCloseTo(-EDGE_BLEED_MARGIN, 5);
    expect(mintVisibleRight).toBeCloseTo(screenWidth + EDGE_BLEED_MARGIN, 5);
  });

  // O ambiente passou a DERIVAR (2026-07-27). Isso transforma o critério da spec-06 §8 de uma
  // afirmação sobre uma posição numa afirmação sobre TODO INSTANTE do ciclo — e a cerca acima,
  // que lê a âncora estática, deixaria de cobrir o caso sozinha. A conta é em coordenadas de
  // tela: no pior instante da deriva, a borda visível do blob ainda está fora da tela.
  it('mantém o corte na borda mesmo no pior instante da deriva do ambiente', async () => {
    await render(<NinoIntroStep onNext={jest.fn()} />);

    const sageVisibleLeftNoPiorInstante = -EDGE_BLEED_MARGIN + BLOB_DRIFT_MAX_X;

    expect(sageVisibleLeftNoPiorInstante).toBeLessThan(0);
    // A ponta que prova o defeito: com amplitude igual à folga, o contorno encosta na borda e o
    // ambiente vira objeto parado no canto. É o número que um "deixa mais vivo" mexeria.
    expect(-EDGE_BLEED_MARGIN + EDGE_BLEED_MARGIN).not.toBeLessThan(0);
  });

  // A tela inteira ganhou camadas absolutas por cima do conteúdo (deriva do ambiente, poça de luz
  // do CTA). Uma delas capturando toque apagaria em silêncio a ÚNICA coisa que esta tela tem que
  // fazer, e nenhum teste de render pega isso: o RNTL dispara o press direto no elemento, sem
  // hit-testing. A cerca é a prop.
  it('não deixa nenhuma camada decorativa interceptar o toque do CTA', async () => {
    const { getByTestId } = await render(<NinoIntroStep onNext={jest.fn()} />);

    for (const id of ['onboarding-blob-c-drift', 'onboarding-blob-d-drift', 'onboarding-cta-glow']) {
      expect(getByTestId(id).props.pointerEvents).toBe('none');
    }
  });

  // O `morph` mora AQUI, junto da transição, porque é a mesma cena — e porque este teste tem de
  // ser o ÚLTIMO do arquivo: o `await act` de 240ms com timer real emite "overlapping act()
  // calls" e TODO `render` depois dele volta com árvore vazia (medido: os testes acima passam
  // sozinhos e falham com `toJSON() === null` se rodarem depois deste). Teste novo que renderiza
  // a tela entra ACIMA daqui.
  //
  // A cerca do `morph`: ele é a transição de saída da PRIMEIRA tela do hook e o `NinoGuide` não
  // o tinha. Ao migrar a tela para o balão, a animação sairia em silêncio — nenhum tipo, nenhum
  // diff, nenhum teste acusaria. A asserção prende a corrente inteira: tela → NinoGuide →
  // NinoMascot.
  it('faz a transição de saída antes de seguir para a prova, com o morph no mascote', async () => {
    const onNext = jest.fn();
    const { getByTestId } = await render(<NinoIntroStep onNext={onNext} />);
    expect(mascotRenders.at(-1)).toEqual({ morph: false, size: NINO_GUIDE_STAGE_MASCOT_SIZE });

    fireEvent.press(getByTestId('onboarding-nino-cta'));
    expect(mockTrack).toHaveBeenCalledWith('onboarding_nino_morph_completed');
    expect(onNext).not.toHaveBeenCalled();

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 240));
    });
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(mascotRenders.at(-1)?.morph).toBe(true);
  });
});

// Critério da #337: "nenhum componente de step não-montado permanece em OnboardingSteps.tsx".
// Cerca mecânica — sem ela, um step ressuscita num rebase e ninguém percebe, que foi exatamente
// como os seis chegaram até aqui.
describe('código morto do onboarding', () => {
  it('não exporta nenhum dos steps que nenhuma rota montava', () => {
    for (const dead of [
      'WelcomeStep',
      'ValueStep',
      'SpeciesStep',
      'NameStep',
      'ArchetypeStep',
      'PermissionStep',
    ]) {
      expect(OnboardingSteps).not.toHaveProperty(dead);
    }
  });
});
