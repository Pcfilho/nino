jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

let mockParams: { petId?: string; id?: string } = { petId: 'pet-1' };
// As `jest.fn()` nascem DENTRO da fábrica de propósito: `babel-plugin-jest-hoist` sobe o
// `jest.mock` acima dos imports, então uma referência a um `const` do módulo de teste é lida antes
// de existir e o mock entrega `router: undefined`. Recuperamos as mesmas funções pelo import.
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

jest.mock('@/lib/notifications', () => ({
  requestPermissions: jest.fn(async () => true),
}));

// Os dois estados de query são MUTÁVEIS de propósito (docs/agents/cercas-de-teste.md): o defeito que
// a regra 4 do padrão previne é TEMPORAL — "o formulário montou antes de a semente chegar" — e nesta
// tela a semente tem DUAS metades que chegam em tempos diferentes (o plano, do cache da lista; o
// interruptor de lembretes, de uma leitura de disco). Um mock que devolvesse as duas prontas e
// congeladas apagaria justamente a janela onde o defeito mora.
const mockDietsQuery: { data: unknown[] | undefined; isLoading: boolean; error: unknown } = {
  data: [],
  isLoading: false,
  error: null,
};
const mockReminderFlag: { data: boolean | undefined; isPending: boolean } = {
  data: false,
  isPending: false,
};
const mockCreate = { mutateAsync: jest.fn(async () => undefined), isPending: false, error: null };
const mockUpdate = { mutateAsync: jest.fn(async () => undefined), isPending: false, error: null };
jest.mock('@/hooks/queries/useDiets', () => ({
  useDiets: () => mockDietsQuery,
  useDietReminderFlag: () => mockReminderFlag,
  useCreateDiet: () => mockCreate,
  useUpdateDiet: () => mockUpdate,
  useDeleteDiet: () => ({ mutateAsync: jest.fn(), error: null }),
}));

import { fireEvent, render, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import '@/i18n';

const mockRouter = { back: jest.mocked(router.back), push: jest.mocked(router.push) };

import { DietPlanFormScreen } from './index';

const plan = {
  id: 'diet-1',
  petId: 'pet-1',
  foodName: 'Ração seca premium',
  portionAmount: 120,
  portionUnit: 'g' as const,
  mealsPerDay: 2,
  times: ['07:00', '19:00'],
  notes: null,
  active: true,
  createdAt: '2026-07-01T00:00:00Z',
  updatedAt: '2026-07-01T00:00:00Z',
};

function reset() {
  mockParams = { petId: 'pet-1' };
  mockDietsQuery.data = [];
  mockDietsQuery.isLoading = false;
  mockReminderFlag.data = false;
  mockReminderFlag.isPending = false;
  mockCreate.mutateAsync.mockClear();
  mockUpdate.mutateAsync.mockClear();
  mockRouter.back.mockClear();
}

describe('DietPlanFormScreen (#404 regra 1, o formulário do plano em rota própria)', () => {
  beforeEach(reset);

  it('sem `id`, salva um plano novo e volta pela pilha (nenhum caminho de volta a construir)', async () => {
    const screen = await render(<DietPlanFormScreen />);

    await fireEvent.changeText(screen.getByTestId('diet-food-input'), 'Ração');
    await fireEvent.changeText(screen.getByTestId('diet-portion-input'), '80');
    await fireEvent.press(screen.getByTestId('diet-save'));

    expect(mockCreate.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ input: expect.objectContaining({ foodName: 'Ração' }) })
    );
    expect(mockUpdate.mutateAsync).not.toHaveBeenCalled();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('com `id`, os campos nascem semeados do plano que a lista já tinha em cache, e salvar chama update', async () => {
    mockParams = { petId: 'pet-1', id: 'diet-1' };
    mockDietsQuery.data = [plan];

    const screen = await render(<DietPlanFormScreen />);

    expect(screen.getByTestId('diet-food-input').props.value).toBe('Ração seca premium');
    expect(screen.getByTestId('diet-portion-input').props.value).toBe('120');
    expect(screen.getByTestId('diet-time-1')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('diet-save'));

    expect(mockUpdate.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'diet-1' })
    );
    expect(mockCreate.mutateAsync).not.toHaveBeenCalled();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  // A RUGA desta tela. O interruptor não é campo do plano: vem de uma leitura de disco assíncrona
  // (`hasDietReminders`). A cerca prova que ele nasce LIGADO quando o disco diz que há lembretes —
  // o que só é possível porque a rota espera essa metade da semente antes de montar o formulário.
  it('a semente ASSÍNCRONA chega junto: com lembretes no disco, o interruptor nasce ligado', async () => {
    mockParams = { petId: 'pet-1', id: 'diet-1' };
    mockDietsQuery.data = [plan];
    mockReminderFlag.data = true;

    const screen = await render(<DietPlanFormScreen />);

    expect(screen.getByTestId('diet-reminders-toggle').props.value).toBe(true);
  });

  // O par da cerca acima, e é ela que proíbe o atalho tentador: semear por `useEffect` depois de
  // montar. Enquanto a leitura de disco está em voo, NÃO existe formulário na tela — então não
  // existe interruptor para o tutor tocar e ser sobrescrito quando o disco responder.
  it('enquanto a leitura de disco está em voo, o formulário NÃO monta (nada para sobrescrever depois)', async () => {
    mockParams = { petId: 'pet-1', id: 'diet-1' };
    mockDietsQuery.data = [plan];
    mockReminderFlag.data = undefined;
    mockReminderFlag.isPending = true;

    const screen = await render(<DietPlanFormScreen />);

    expect(screen.getByTestId('diet-form-loading')).toBeTruthy();
    expect(screen.queryByTestId('diet-form')).toBeNull();
    expect(screen.queryByTestId('diet-reminders-toggle')).toBeNull();
    expect(screen.queryByTestId('diet-food-input')).toBeNull();
  });

  it('cold start com `id`: enquanto o plano não chegou, mostra spinner e NÃO monta o formulário', async () => {
    mockParams = { petId: 'pet-1', id: 'diet-1' };
    mockDietsQuery.data = undefined;
    mockDietsQuery.isLoading = true;

    const screen = await render(<DietPlanFormScreen />);

    expect(screen.getByTestId('diet-form-loading')).toBeTruthy();
    expect(screen.queryByTestId('diet-form')).toBeNull();
  });

  it('`id` que não existe na lista mostra erro de sistema (destructive), não um formulário vazio', async () => {
    mockParams = { petId: 'pet-1', id: 'nao-existe' };
    mockDietsQuery.data = [plan];

    const screen = await render(<DietPlanFormScreen />);

    expect(screen.getByTestId('diet-form-not-found').props.className).toContain('destructive');
    expect(screen.queryByTestId('diet-form')).toBeNull();
  });

  it('criar não espera leitura de disco nenhuma: sem `id` não há plano, e o interruptor nasce desligado', async () => {
    mockReminderFlag.data = undefined;
    mockReminderFlag.isPending = true;

    const screen = await render(<DietPlanFormScreen />);

    expect(screen.getByTestId('diet-form')).toBeTruthy();
    expect(screen.getByTestId('diet-reminders-toggle').props.value).toBe(false);
  });
});

// #404 (regra 8): a issue pede que a UI torne `times.length !== mealsPerDay` IMPOSSÍVEL, não só
// rejeitado no submit. A prova aqui não é "o schema recusa" (isso sobrevive a uma tela que ainda
// deixa o tutor produzir o estado divergente) — é que a única affordance pra mudar o número de
// refeições é adicionar/remover uma LINHA de horário, e cada ação escreve `times` e `mealsPerDay`
// juntos (ver `setTimes` em `index.tsx`). Reverter `setTimes` pra mexer só em `times` (regressão
// plausível: alguém "simplificando" o helper) deixa este arquivo vermelho.
//
// As cinco cercas abaixo moravam em `DietPlan/index.test.tsx` e atravessaram com o formulário.
describe('DietPlanFormScreen (#404, regra 8: times e mealsPerDay não podem divergir pela UI)', () => {
  beforeEach(reset);

  it('abre com 1 linha de horário e nenhum botão de remover (piso de 1 refeição)', async () => {
    const { getByTestId, queryByTestId } = await render(<DietPlanFormScreen />);

    expect(getByTestId('diet-time-0')).toBeTruthy();
    expect(queryByTestId('diet-time-1')).toBeNull();
    expect(queryByTestId('diet-time-remove-0')).toBeNull();
  });

  it('adicionar linha soma times E mealsPerDay juntos — o payload enviado sai com os dois iguais', async () => {
    const { getByTestId } = await render(<DietPlanFormScreen />);

    await fireEvent.press(getByTestId('diet-time-add'));
    expect(getByTestId('diet-time-1')).toBeTruthy();
    expect(getByTestId('diet-time-remove-0')).toBeTruthy();

    await fireEvent.changeText(getByTestId('diet-food-input'), 'Ração');
    await fireEvent.changeText(getByTestId('diet-portion-input'), '80');
    await fireEvent.press(getByTestId('diet-save'));

    expect(mockCreate.mutateAsync).toHaveBeenCalledTimes(1);
    // `nextDefaultTime` soma 1h ao último horário livre: 1 linha padrão ('08:00') + 1 adicionada
    // vira '09:00' — o valor exato prova que `times` e `mealsPerDay` saem IGUAIS no payload, sem
    // ler `.mock.calls` cru (o `jest.fn()` sem tipo de argumento explícito não infere a tupla).
    expect(mockCreate.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({ times: ['08:00', '09:00'], mealsPerDay: 2 }),
      })
    );
  });

  it('remover linha derruba mealsPerDay junto — nunca diverge', async () => {
    const { getByTestId, queryByTestId } = await render(<DietPlanFormScreen />);

    await fireEvent.press(getByTestId('diet-time-add'));
    await fireEvent.press(getByTestId('diet-time-add'));
    expect(getByTestId('diet-time-2')).toBeTruthy();

    await fireEvent.press(getByTestId('diet-time-remove-2'));
    expect(queryByTestId('diet-time-2')).toBeNull();

    await fireEvent.changeText(getByTestId('diet-food-input'), 'Ração');
    await fireEvent.changeText(getByTestId('diet-portion-input'), '80');
    await fireEvent.press(getByTestId('diet-save'));

    expect(mockCreate.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({ times: ['08:00', '09:00'], mealsPerDay: 2 }),
      })
    );
  });

  it('não deixa passar de 8 linhas — teto do schema (`MEALS_PER_DAY_MAX`)', async () => {
    const { getByTestId, queryByTestId } = await render(<DietPlanFormScreen />);

    for (let i = 0; i < 7; i += 1) {
      await fireEvent.press(getByTestId('diet-time-add'));
    }

    expect(getByTestId('diet-time-7')).toBeTruthy();
    expect(queryByTestId('diet-time-add')).toBeNull();
  });

  it('horário duplicado usa o token de atenção (accent), nunca destructive — e não salva (spec-02 §5 / spec-12 §3)', async () => {
    const { getByTestId } = await render(<DietPlanFormScreen />);

    await fireEvent.press(getByTestId('diet-time-add'));

    // diet-time-0 nasce em '08:00'; força diet-time-1 pro MESMO horário — mesmo formato de
    // evento cru do SO usado em `TimeField.test.tsx` (nativeEvent.timestamp).
    await fireEvent(getByTestId('diet-time-1'), 'change', {
      nativeEvent: { timestamp: new Date(1970, 0, 1, 8, 0).getTime() },
    });

    await fireEvent.changeText(getByTestId('diet-food-input'), 'Ração');
    await fireEvent.changeText(getByTestId('diet-portion-input'), '80');
    await fireEvent.press(getByTestId('diet-save'));

    expect(mockCreate.mutateAsync).not.toHaveBeenCalled();
    const errorNode = getByTestId('diet-times-error');
    expect(errorNode.props.className).toContain('accent');
    expect(errorNode.props.className).not.toContain('destructive');
  });

  it('o rodapé ("salvar") fica fora do ScrollView — regra 4', async () => {
    const { getByTestId } = await render(<DietPlanFormScreen />);

    const scroll = within(getByTestId('diet-form-scroll'));
    expect(scroll.getByTestId('diet-form')).toBeTruthy();
    expect(scroll.queryByTestId('diet-save')).toBeNull();
    expect(getByTestId('diet-save')).toBeTruthy();
  });
});
