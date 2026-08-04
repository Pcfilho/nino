jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));

// #246: cerca de IDENTIDADE — a doutrina (docs/design/native-ios-liquid-glass.md §4) proíbe
// glass no núcleo emocional em QUALQUER estado. Espiona o componente em si (não um efeito
// visual indireto) para pegar uma regressão que reintroduza <FloatingSurface> no ramo
// resting/paused, mesmo que a tela continue "parecendo" opaca no snapshot.
const mockFloatingSurface = jest.fn((props: { children?: React.ReactNode }) => {
  const { View } = require('react-native');
  return <View testID="floating-surface-mock">{props.children}</View>;
});
jest.mock('@/components/ui', () => {
  const actual = jest.requireActual('@/components/ui');
  return { ...actual, FloatingSurface: (props: { children?: React.ReactNode }) => mockFloatingSurface(props) };
});

import type { DailyDigest, NinoEvolution } from '@nino/shared';

// #248: "Marco de vínculo: 1 cuidados" — a chave usava a forma plural fixa mesmo com count=1.
// mockData é reatribuído por teste para exercitar milestone=1 e milestone>=2 sem duplicar mocks.
let mockData: NinoEvolution | null = null;

jest.mock('@/hooks/queries/useNinoEvolution', () => ({
  useNinoEvolution: () => ({ data: mockData }),
}));

// O card lê o digest de hoje para saber se há um cuidado esperando (gatilho de `concerned`,
// spec-08 §1). É a MESMA query da tela Hoje, deduplicada pelo React Query.
const mockDigest: { value: DailyDigest | undefined } = { value: undefined };
jest.mock('@/hooks/queries/useDailyDigest', () => ({
  useDailyDigest: () => ({ data: mockDigest.value }),
}));

import { render } from '@testing-library/react-native';

import '@/i18n';

import { NinoBondCard } from './NinoBondCard';

const NOW = new Date(2026, 6, 29, 9, 0, 0);
const at = (hour: number, minute = 0) => new Date(2026, 6, 29, hour, minute).toISOString();

const evolution = (overrides: Partial<NinoEvolution> = {}): NinoEvolution => ({
  petId: '018f47e2-7d9a-7f21-a506-4b6be6f27abe',
  careCount: 3,
  milestone: 1,
  nextMilestone: 7,
  expression: 'resting',
  paused: false,
  latestCareType: 'weight_logged',
  latestCareAt: at(8),
  ...overrides,
});

const lateDoseDigest = (): DailyDigest => ({
  petId: '018f47e2-7d9a-7f21-a506-4b6be6f27abe',
  date: '2026-07-29',
  state: 'pending',
  items: [
    {
      id: 'medication:med-1',
      kind: 'medication',
      medicationId: '018f47e2-7d9a-7f21-a506-4b6be6f27ac1',
      medicationName: 'Apoquel',
      dosage: '16mg',
      scheduledAt: at(6),
    },
  ],
});

beforeAll(() => {
  // Só a `Date`: a janela noturna (22h-6h) da spec-08 troca a expressão, então um teste com
  // relógio real passaria de dia e reprovaria de madrugada.
  jest.useFakeTimers({
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'performance',
      'hrtime',
    ],
  });
  jest.setSystemTime(NOW);
});

afterAll(() => {
  jest.useRealTimers();
});

beforeEach(() => {
  mockData = null;
  mockDigest.value = undefined;
});

describe('NinoBondCard (#248, plural do marco de vínculo)', () => {
  it('milestone=1 usa a forma singular: "1 cuidado"', async () => {
    mockData = evolution({ expression: 'happy', careCount: 1, milestone: 1 });

    const screen = await render(<NinoBondCard petId="pet-1" />);

    expect(screen.getByText('Marco de vínculo: 1 cuidado')).toBeTruthy();
    expect(screen.queryByText('Marco de vínculo: 1 cuidados')).toBeNull();
  });

  it('milestone=2 usa a forma plural: "2 cuidados"', async () => {
    mockData = evolution({ expression: 'celebrating', careCount: 2, milestone: 2 });

    const screen = await render(<NinoBondCard petId="pet-1" />);

    expect(screen.getByText('Marco de vínculo: 2 cuidados')).toBeTruthy();
  });

  it('milestone=0 não mostra a linha de marco', async () => {
    mockData = evolution({ careCount: 0, milestone: 0, nextMilestone: 1, latestCareType: null });

    const screen = await render(<NinoBondCard petId="pet-1" />);

    expect(screen.queryByText(/Marco de vínculo/)).toBeNull();
  });
});

describe('NinoBondCard (#246, núcleo emocional nunca é glass)', () => {
  beforeEach(() => {
    mockFloatingSurface.mockClear();
  });

  it('estado "resting" renderiza superfície sólida, nunca FloatingSurface', async () => {
    mockData = evolution({ careCount: 0, milestone: 0, latestCareType: null });

    const screen = await render(<NinoBondCard petId="pet-1" />);

    expect(mockFloatingSurface).not.toHaveBeenCalled();
    expect(screen.queryByTestId('floating-surface-mock')).toBeNull();
    expect(screen.getByTestId('nino-bond-card-solid')).toBeTruthy();
  });

  it('estado "paused" renderiza superfície sólida, nunca FloatingSurface', async () => {
    mockData = evolution({ paused: true });

    const screen = await render(<NinoBondCard petId="pet-1" />);

    expect(mockFloatingSurface).not.toHaveBeenCalled();
    expect(screen.queryByTestId('floating-surface-mock')).toBeNull();
    expect(screen.getByTestId('nino-bond-card-solid')).toBeTruthy();
  });

  it('estados "happy"/"celebrating" continuam com o gradient sólido (inalterado)', async () => {
    mockData = evolution({ expression: 'happy', careCount: 2 });

    const screen = await render(<NinoBondCard petId="pet-1" />);

    expect(mockFloatingSurface).not.toHaveBeenCalled();
    expect(screen.getByTestId('nino-bond-card-glow')).toBeTruthy();
    expect(screen.queryByTestId('nino-bond-card-solid')).toBeNull();
  });

  // spec-08 §1: com um cuidado esperando, o card fica NEUTRO-QUENTE. Nem festivo (o gradient
  // menta de "em dia") nem vermelho — a cor da urgência mora no chip, não na superfície.
  it('estado "concerned" não usa o gradient de comemoração', async () => {
    mockData = evolution({ expression: 'happy', careCount: 2 });
    mockDigest.value = lateDoseDigest();

    const screen = await render(<NinoBondCard petId="pet-1" />);

    expect(screen.queryByTestId('nino-bond-card-glow')).toBeNull();
    expect(screen.getByTestId('nino-bond-card-solid')).toBeTruthy();
  });
});

// A precedência da spec-08 §1: celebrating > concerned > happy > sleeping > resting. Ela é
// invisível para tipo e lint — o backend manda UMA expressão, e quem decide o que aparece na
// tela é este componente.
describe('NinoBondCard — precedência de expressão (spec-08 §1)', () => {
  it('uma dose atrasada há mais de 2h vence o "happy" do backend e explica o motivo no chip', async () => {
    mockData = evolution({ expression: 'happy' });
    mockDigest.value = lateDoseDigest();

    const screen = await render(<NinoBondCard petId="pet-1" />);

    expect(screen.getByText('Estou de olho num cuidado')).toBeTruthy();
    expect(screen.getByTestId('nino-bond-card-concern')).toHaveTextContent(
      'Dose das 06:00 esperando'
    );
  });

  it('celebrar vence a preocupação: o marco recém-batido não é engolido por uma pendência', async () => {
    mockData = evolution({ expression: 'celebrating' });
    mockDigest.value = lateDoseDigest();

    const screen = await render(<NinoBondCard petId="pet-1" />);

    expect(screen.getByText('Novo marco de vínculo!')).toBeTruthy();
    expect(screen.queryByText('Estou de olho num cuidado')).toBeNull();
  });

  // O digest marca `due_soon` pelo `reminderDaysBefore` do registro, que o tutor pode ter posto
  // em 30 ou 60 dias. Herdar aquele limiar deixaria o Nino preocupado por dois meses.
  it('vacina para daqui a 30 dias não preocupa: o teto é o da spec-08 (7 dias), não o do lembrete', async () => {
    mockData = evolution({ expression: 'happy' });
    mockDigest.value = {
      ...lateDoseDigest(),
      items: [
        {
          id: 'immunization:imm-1',
          kind: 'immunization',
          immunizationId: '018f47e2-7d9a-7f21-a506-4b6be6f27ac2',
          name: 'V10',
          nextDueAt: '2026-08-28',
          status: 'due_soon',
        },
      ],
    };

    const screen = await render(<NinoBondCard petId="pet-1" />);

    expect(screen.queryByTestId('nino-bond-card-concern')).toBeNull();
  });

  it('vacina dentro dos 7 dias preocupa, e o chip diz o fato com plural correto', async () => {
    mockData = evolution({ expression: 'happy' });
    mockDigest.value = {
      ...lateDoseDigest(),
      items: [
        {
          id: 'immunization:imm-1',
          kind: 'immunization',
          immunizationId: '018f47e2-7d9a-7f21-a506-4b6be6f27ac2',
          name: 'V10',
          nextDueAt: '2026-07-30',
          status: 'due_soon',
        },
      ],
    };

    const screen = await render(<NinoBondCard petId="pet-1" />);

    expect(screen.getByTestId('nino-bond-card-concern')).toHaveTextContent('V10 vence em 1 dia');
  });

  it('vacina já vencida não vira "vence em 0 dias": sem contagem, só o fato', async () => {
    mockData = evolution({ expression: 'happy' });
    mockDigest.value = {
      ...lateDoseDigest(),
      items: [
        {
          id: 'immunization:imm-1',
          kind: 'immunization',
          immunizationId: '018f47e2-7d9a-7f21-a506-4b6be6f27ac2',
          name: 'V10',
          nextDueAt: '2026-07-20',
          status: 'overdue',
        },
      ],
    };

    const screen = await render(<NinoBondCard petId="pet-1" />);

    expect(screen.getByTestId('nino-bond-card-concern')).toHaveTextContent('V10 está esperando');
  });

  it('dose dentro da janela de 2h não preocupa ninguém: o gatilho é objetivo, não é ansiedade', async () => {
    mockData = evolution({ expression: 'happy' });
    mockDigest.value = { ...lateDoseDigest(), items: [] };

    const screen = await render(<NinoBondCard petId="pet-1" />);

    expect(screen.queryByTestId('nino-bond-card-concern')).toBeNull();
    expect(screen.getByTestId('nino-bond-card-glow')).toBeTruthy();
  });
});

// ADR 0007 regra 1: falha do tutor PAUSA a evolução, nunca a regride e nunca vira cara triste.
// `paused` é estado de EVOLUÇÃO (spec-08 §1) e por isso COEXISTE com a expressão ativa.
describe('NinoBondCard — paused coexiste com a expressão, e acolhe na volta', () => {
  it('pausado e feliz ao mesmo tempo: a cara é a do cuidado de hoje, a nota é a da volta', async () => {
    mockData = evolution({ expression: 'happy', paused: true });

    const screen = await render(<NinoBondCard petId="pet-1" />);

    expect(screen.getByText('Nino ficou feliz com esse cuidado')).toBeTruthy();
    expect(screen.getByTestId('nino-bond-card-paused')).toHaveTextContent(
      'Que bom ver você de voltaO vínculo continua aqui, no seu ritmo.'
    );
  });

  it('a nota da volta não cobra e não conta ausência', async () => {
    mockData = evolution({ paused: true });

    const screen = await render(<NinoBondCard petId="pet-1" />);

    const note = screen.getByTestId('nino-bond-card-paused');
    expect(note).toHaveTextContent('Que bom ver você de voltaO vínculo continua aqui, no seu ritmo.');
    expect(screen.queryByText(/dias sem|você não|esqueceu/i)).toBeNull();
  });
});

describe('NinoBondCard — variante de palco', () => {
  it('o palco não é pressionável quando a tela já É o destino do card', async () => {
    mockData = evolution();

    const screen = await render(<NinoBondCard petId="pet-1" interactive={false} variant="stage" />);

    expect(screen.queryByTestId('nino-bond-card')).toBeNull();
    expect(screen.getByTestId('nino-bond-card-solid')).toBeTruthy();
  });
});
