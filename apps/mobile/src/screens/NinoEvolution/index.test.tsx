jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: () => ({ petId: 'pet-1' }),
}));

jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));

import type { NinoEvolution } from '@nino/shared';

const mockEvolution: { value: NinoEvolution | undefined; error: Error | null } = {
  value: undefined,
  error: null,
};
jest.mock('@/hooks/queries/useNinoEvolution', () => ({
  useNinoEvolution: () => ({
    data: mockEvolution.value,
    isLoading: false,
    error: mockEvolution.error,
  }),
}));

jest.mock('@/hooks/queries/useDailyDigest', () => ({
  useDailyDigest: () => ({ data: undefined }),
}));

import { render } from '@testing-library/react-native';

import '@/i18n';

import { NinoEvolutionScreen } from './index';

const evolution = (overrides: Partial<NinoEvolution> = {}): NinoEvolution => ({
  petId: '018f47e2-7d9a-7f21-a506-4b6be6f27abe',
  careCount: 3,
  milestone: 1,
  nextMilestone: 7,
  expression: 'resting',
  paused: false,
  latestCareType: 'weight_logged',
  latestCareAt: '2026-07-29T11:00:00.000Z',
  ...overrides,
});

beforeEach(() => {
  mockEvolution.value = evolution();
  mockEvolution.error = null;
});

describe('NinoEvolutionScreen — a trilha de marcos', () => {
  it('mostra os quatro marcos do contrato, com o conquistado e o próximo marcados', async () => {
    const screen = await render(<NinoEvolutionScreen />);

    for (const milestone of [1, 7, 21, 50]) {
      expect(screen.getByTestId(`nino-milestone-trail-${milestone}`)).toBeTruthy();
    }
    expect(screen.getByTestId('nino-milestone-trail-1-chip')).toHaveTextContent('Conquistado');
    expect(screen.getByTestId('nino-milestone-trail-7-chip')).toHaveTextContent('Próximo');
    // Marco distante não ganha selo nenhum: promessa não é conquista.
    expect(screen.queryByTestId('nino-milestone-trail-21-chip')).toBeNull();
  });

  it('diz quantos cuidados existem e quanto falta para o próximo marco', async () => {
    const screen = await render(<NinoEvolutionScreen />);

    expect(screen.getByTestId('nino-milestone-trail-count')).toHaveTextContent(
      '3 cuidados registrados até aqui'
    );
    expect(screen.getByTestId('nino-milestone-trail-remaining')).toHaveTextContent(
      'Faltam 4 cuidados para o próximo marco'
    );
  });

  // ADR 0007: o acumulador só anda pra frente. Com todos os marcos batidos não existe "reiniciar
  // a jornada" nem contador voltando a zero — a trilha termina em celebração e fica lá.
  it('com todos os marcos batidos, celebra em vez de reiniciar a contagem', async () => {
    mockEvolution.value = evolution({ careCount: 60, milestone: 50, nextMilestone: null });

    const screen = await render(<NinoEvolutionScreen />);

    expect(screen.getByTestId('nino-milestone-trail-remaining')).toHaveTextContent(
      'Vocês passaram por todos os marcos 🧡'
    );
    expect(screen.getByTestId('nino-milestone-trail-50-chip')).toHaveTextContent('Conquistado');
  });

  it('zero cuidados não é falha: nenhum marco conquistado, nenhuma cobrança', async () => {
    mockEvolution.value = evolution({ careCount: 0, milestone: 0, nextMilestone: 1 });

    const screen = await render(<NinoEvolutionScreen />);

    expect(screen.queryByTestId('nino-milestone-trail-1-chip')).toHaveTextContent('Próximo');
    expect(screen.getByTestId('nino-milestone-trail-remaining')).toHaveTextContent(
      'Falta 1 cuidado para o próximo marco'
    );
  });

  it('erro de carga vira Banner, nunca texto solto (padroes-de-tela.md §8.3)', async () => {
    mockEvolution.value = undefined;
    mockEvolution.error = new Error('offline');

    const screen = await render(<NinoEvolutionScreen />);

    expect(screen.getByTestId('nino-evolution-error')).toBeTruthy();
    expect(screen.queryByTestId('nino-milestone-trail')).toBeNull();
  });
});
