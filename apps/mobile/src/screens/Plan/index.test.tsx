jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

const mockRouterPush = jest.fn();
const mockRouterReplace = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockRouterPush(...args),
    replace: (...args: unknown[]) => mockRouterReplace(...args),
  },
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  trackWithSession: (...args: unknown[]) => mockTrack(...args),
}));

import { act, fireEvent, render, within } from '@testing-library/react-native';

import '@/i18n';
import { useOnboardingStore } from '@/stores/useOnboardingStore';

import { PlanScreen } from './index';

describe('PlanScreen (#41, plano personalizado pós-reveal)', () => {
  beforeEach(() => {
    mockTrack.mockClear();
    mockRouterPush.mockClear();
    mockRouterReplace.mockClear();
    useOnboardingStore.getState().reset();
  });

  it('dispara plan_viewed ao montar', async () => {
    await act(async () => {
      render(<PlanScreen />);
    });

    expect(mockTrack).toHaveBeenCalledWith('plan_viewed');
  });

  it('personaliza o plano com o nome do pet coletado no quiz de onboarding', async () => {
    useOnboardingStore.getState().setPetName('Frajola');

    const { getAllByText } = await render(<PlanScreen />);

    expect(getAllByText(/Frajola/).length).toBeGreaterThan(0);
  });

  it('cai no nome genérico quando o onboarding não foi preenchido (ex.: bypass de teste)', async () => {
    const { getAllByText } = await render(<PlanScreen />);

    expect(getAllByText(/seu pet/).length).toBeGreaterThan(0);
  });

  // Cerca do #313. O par `NinoMascot` + <Text> centrado que estava aqui é o "mascote-selo" que o
  // censo do canon nomeia (`docs/design/components/nino-guide.md:279`): `plan.intro` já é primeira
  // pessoa do Nino ("Montei o plano do…"), só não estava no balão.
  //
  // A asserção é sobre o BALÃO, não sobre a frase: reverter para o par mascote+parágrafo mantém a
  // frase na tela (os dois testes de nome acima continuam verdes — foi assim que o defeito
  // sobreviveu) e apaga `nino-guide-bubble`. É a ausência do balão que fica vermelha.
  it('põe plan.intro no balão do NinoGuide, e não num parágrafo solto (#313)', async () => {
    useOnboardingStore.getState().setPetName('Frajola');

    const { getByTestId } = await render(<PlanScreen />);

    const bubble = getByTestId('nino-guide-bubble');
    expect(within(bubble).getByText(/^Montei o plano do Frajola/)).toBeTruthy();
    // §2.4 do canon: é o balão que carrega o texto acessível — o mascote fica escondido do
    // VoiceOver justamente para a fala não ser anunciada duas vezes.
    expect(bubble.props.accessibilityLabel).toContain('Montei o plano do Frajola');
  });

  // #375: era "avança pro soft paywall". A aresta `Plan → /paywall` MORREU, e por DERIVAÇÃO de
  // duas decisões do Paulo em 2026-07-22 (a aterrissagem pós-funil é a tab Hoje; o paywall sai do
  // funil porque o lock virou gancho no gesto de salvar), não por uma terceira decisão.
  //
  // O teste não foi apagado, foi REESCRITO para o comportamento novo — e ele afirma as duas
  // metades, porque cada uma pega uma regressão diferente: o DESTINO certo, e que ninguém
  // ressuscitou a aresta velha.
  it('fecha o funil no portão, e não sobra aresta pro paywall (#375)', async () => {
    const { getByTestId } = await render(<PlanScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('plan-continue'));
    });

    // O PORTÃO, e não `/daily-digest` direto: este CTA é alcançável pelo ANÔNIMO (quem recusou o
    // signup), e mandá-lo pro shell o joga contra o guard do #374. Quem prova isso de verdade é
    // `__tests__/aterrissagem-navegacao.test.tsx`, com o router REAL — aqui o `expo-router` é
    // mockado, então esta asserção só cobre "qual string foi chamada". As duas se completam, e
    // esta sozinha é insuficiente por construção.
    expect(mockRouterReplace).toHaveBeenCalledWith('/');
    // A aresta velha não voltou, por nenhum dos dois verbos.
    expect(mockRouterPush).not.toHaveBeenCalledWith('/paywall');
    expect(mockRouterReplace).not.toHaveBeenCalledWith('/paywall');
  });
});
