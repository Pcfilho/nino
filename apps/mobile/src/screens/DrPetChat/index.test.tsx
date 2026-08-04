jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

// #234 (B2 residual): useSafeAreaInsets exige <SafeAreaProvider>, que este teste não monta —
// só o hook precisa de mock, SafeAreaView segue real (já funcionava sem provider nos testes).
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const mockSetOptions = jest.fn();
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ petId: 'pet-1' }),
  useNavigation: () => ({ setOptions: (...args: unknown[]) => mockSetOptions(...args) }),
}));

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, loading: false, getToken: async () => 'mock-token' }),
}));

const mockBilling = { isPro: false };
jest.mock('@/billing/BillingProvider', () => ({
  useBilling: () => mockBilling,
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  trackWithSession: (...args: unknown[]) => mockTrack(...args),
}));

const mockPetQuery: { data: unknown } = {
  data: { id: 'pet-1', name: 'Rex', species: 'dog', avatarUri: null, photoUri: null },
};
jest.mock('@/hooks/queries/usePetProfile', () => ({
  usePetProfileById: () => mockPetQuery,
  usePetProfile: () => mockPetQuery,
}));

// `TypingShimmer` roda um `withRepeat(..., -1)` do Reanimated (animação INFINITA) + um
// `setInterval` de 2.2s. O teste da mensagem órfã avança 45s de tempo falso, o que dirige as
// duas coisas — e uma animação infinita nunca assenta, então a rajada de frames estoura o
// timeout sob carga e ainda deixa o worker do Jest pendurado. Mesmo mecanismo do #207
// (spring do NinoMascot), e mesma solução: o shimmer não é objeto deste teste, só a presença
// dele. Mantém o testID pra as asserções continuarem válidas.
jest.mock('./components/TypingShimmer', () => ({
  TypingShimmer: () =>
    require('react').createElement(require('react-native').View, { testID: 'dr-pet-typing' }),
}));

const mockConversationState: { data: unknown; isLoading: boolean; error: unknown } = {
  data: null,
  isLoading: false,
  error: null,
};
const mockMutateAsync = jest.fn(async (..._args: unknown[]) => ({ id: 'assistant-msg-1' }));
const mockSendState: { isPending: boolean } = { isPending: false };
jest.mock('@/hooks/queries/useDrPetChat', () => ({
  MAX_POLL_WAIT_MS: 45_000,
  useDrPetConversation: () => mockConversationState,
  useSendDrPetMessage: () => ({
    mutateAsync: (...args: unknown[]) => mockMutateAsync(...args),
    isPending: mockSendState.isPending,
  }),
}));

import { act, fireEvent, render } from '@testing-library/react-native';

import '@/i18n';
import { ApiRequestError } from '@/lib/api';

import { DrPetChatScreen } from './index';

// Acha o primeiro nó de um tipo na árvore de `toJSON()` — mesmo helper usado em
// PetProfile/PetHealthExport/MedicationCalendar/DietPlan pra inspecionar props de componentes
// nativos (ex.: ScrollView) sem depender de UNSAFE_getByType (removido no RNTL v14).
function findNode(tree: unknown, type: string): { props: Record<string, unknown> } | null {
  const nodes = Array.isArray(tree) ? tree : [tree];
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const candidate = node as { type?: string; children?: unknown; props?: Record<string, unknown> };
    if (candidate.type === type) return candidate as { props: Record<string, unknown> };
    if (candidate.children) {
      const found = findNode(candidate.children, type);
      if (found) return found;
    }
  }
  return null;
}

function scrollViewNode(tree: unknown) {
  return findNode(tree, 'RCTScrollView') ?? findNode(tree, 'ScrollView');
}

const CONVERSATION_ID = 'conv-1';
// Data ANTIGA por padrão: mensagem de outro dia não consome a cota de hoje, então os testes que
// não são sobre cota não precisam saber que ela existe.
const OUTRO_DIA = '2026-07-20T00:00:00.000Z';

function conversationFixture(
  messages: { role: 'user' | 'assistant'; status: string; content?: string; id?: string; createdAt?: string }[],
) {
  return {
    id: CONVERSATION_ID,
    petId: 'pet-1',
    personaName: 'Dr. Rex',
    createdAt: OUTRO_DIA,
    updatedAt: OUTRO_DIA,
    messages: messages.map((message, index) => ({
      id: message.id ?? `msg-${index}`,
      turnId: `turn-${index}`,
      content: message.content ?? '',
      disclaimer: null,
      promptVersion: null,
      modelId: null,
      createdAt: OUTRO_DIA,
      ...message,
    })),
  };
}

/** N mensagens do tutor enviadas HOJE — é isso que a cota diária conta (spec-07 §6). */
function enviadasHoje(total: number) {
  const hoje = new Date().toISOString();
  return Array.from({ length: total }, (_, index) => ({
    role: 'user' as const,
    status: 'completed',
    content: `pergunta ${index}`,
    id: `hoje-${index}`,
    createdAt: hoje,
  }));
}

describe('DrPetChatScreen (#203)', () => {
  beforeEach(() => {
    mockTrack.mockClear();
    mockSetOptions.mockClear();
    mockMutateAsync.mockClear();
    mockMutateAsync.mockResolvedValue({ id: 'assistant-msg-1' });
    mockSendState.isPending = false;
    mockBilling.isPro = false;
    mockPetQuery.data = { id: 'pet-1', name: 'Rex', species: 'dog', avatarUri: null, photoUri: null };
    mockConversationState.data = null;
    mockConversationState.isLoading = false;
    mockConversationState.error = null;
  });

  it('disclaimer CFMV fica sempre visível, mesmo durante o carregamento — sem modal/popover', async () => {
    mockConversationState.isLoading = true;
    const { getByTestId } = await render(<DrPetChatScreen />);

    expect(getByTestId('dr-pet-disclaimer')).toBeTruthy();
    expect(getByTestId('dr-pet-loading')).toBeTruthy();
  });

  it('mostra o loading enquanto a conversa carrega', async () => {
    mockConversationState.isLoading = true;
    const { getByTestId } = await render(<DrPetChatScreen />);

    expect(getByTestId('dr-pet-loading')).toBeTruthy();
  });

  it('mostra erro gentil quando a conversa falha ao carregar', async () => {
    mockConversationState.error = new Error('network');
    const { getByTestId } = await render(<DrPetChatScreen />);

    expect(getByTestId('dr-pet-load-error')).toBeTruthy();
  });

  it('usa a persona "Dr. [nome do pet]" na tela — nunca o rótulo genérico "Dr. Pet"', async () => {
    mockConversationState.data = conversationFixture([]);
    const { getByText, getAllByText } = await render(<DrPetChatScreen />);

    expect(getAllByText('Dr. Rex').length).toBeGreaterThan(0);
    expect(() => getByText('Dr. Pet')).toThrow();
  });

  // Esta cerca já cobrou o CONTRÁRIO, e a troca é o achado do gate de 2026-07-29 no device.
  //
  // O débito de `check-header-shown-layout.js` foi pago tirando a decisão de header de DENTRO da
  // tela — não ligando o header nativo. A versão anterior ligou, e mandar `setOptions({title})` para
  // um header ligado produziu dois "Dr. {nome}" empilhados (y=73 e y=74) e empurrou o disclaimer
  // CFMV, que é o item sticky 0 do scroll (#195), para y=10: atrás da status bar. Sumiu da tela um
  // texto REGULATÓRIO que a spec-07 exige sempre visível.
  //
  // Agora o `_layout` declara `headerShown: false` (exceção §4.3 do `navegacao.md`, a mesma do
  // `/daily-digest`: a tela desenha o próprio cabeçalho) e a persona vive só no `DrPetHeader`.
  // Chamar `setOptions` de novo é regressão, então a cerca cobra a AUSÊNCIA.
  it('não manda título para header nativo — o cabeçalho é desenhado pela tela', async () => {
    mockConversationState.data = conversationFixture([]);
    const { getByTestId } = await render(<DrPetChatScreen />);

    expect(mockSetOptions).not.toHaveBeenCalled();
    // E a persona não sumiu junto: ela continua na tela, no cabeçalho próprio.
    expect(getByTestId('dr-pet-persona')).toBeTruthy();
  });

  it('mostra o disclaimer CFMV exato do backend (@nino/shared), fixo na tela', async () => {
    mockConversationState.data = conversationFixture([]);
    const { getByText } = await render(<DrPetChatScreen />);

    expect(
      getByText(
        'O Dr. Pet oferece orientação educativa e não substitui consulta veterinária. Não diagnostica nem prescreve tratamentos.',
      ),
    ).toBeTruthy();
  });

  it('renderiza o estado vazio quando a conversa não tem mensagens ainda', async () => {
    mockConversationState.data = conversationFixture([]);
    const { getByTestId } = await render(<DrPetChatScreen />);

    expect(getByTestId('dr-pet-empty')).toBeTruthy();
  });

  it('renderiza as mensagens existentes como bolhas', async () => {
    mockConversationState.data = conversationFixture([
      { role: 'user', status: 'completed', content: 'Ele parou de comer hoje' },
      { role: 'assistant', status: 'completed', content: 'Isso pode ter algumas causas...' },
    ]);
    const { getByText } = await render(<DrPetChatScreen />);

    expect(getByText('Ele parou de comer hoje')).toBeTruthy();
    expect(getByText('Isso pode ter algumas causas...')).toBeTruthy();
  });

  it('mostra o shimmer com mensagens rotativas (não spinner) enquanto a resposta está queued/processing', async () => {
    mockConversationState.data = conversationFixture([
      { role: 'user', status: 'completed', content: 'Oi' },
      { role: 'assistant', status: 'processing' },
    ]);
    const { getByTestId, queryByTestId } = await render(<DrPetChatScreen />);

    expect(getByTestId('dr-pet-typing')).toBeTruthy();
    // A mensagem do assistente ainda vazia (queued/processing) não vira bolha própria.
    expect(queryByTestId('dr-pet-message-msg-1')).toBeNull();
  });

  it(
    'mensagem órfã (Sherlock, review #208): depois de MAX_POLL_WAIT_MS sem resposta, troca o shimmer eterno por um estado recuperável',
    async () => {
      // Timeout maior que o default de 5s: avançar 45s de tempo falso faz o intervalo de
      // rotação do TypingShimmer (2.2s) disparar ~20 vezes numa rajada só, e processar esse
      // volume de re-renders sob carga (suíte inteira rodando em paralelo) pode passar de 5s
      // reais mesmo sendo tempo FALSO pro componente.
      jest.useFakeTimers();
      try {
        mockConversationState.data = conversationFixture([
          { role: 'user', status: 'completed', content: 'Oi' },
          { role: 'assistant', status: 'processing' },
        ]);
        const { getByTestId, queryByTestId } = await render(<DrPetChatScreen />);

        expect(getByTestId('dr-pet-typing')).toBeTruthy();

        await act(async () => {
          jest.advanceTimersByTime(45_000);
        });

        expect(queryByTestId('dr-pet-typing')).toBeNull();
        expect(getByTestId('dr-pet-reply-stuck')).toBeTruthy();
      } finally {
        jest.useRealTimers();
      }
    },
    15_000,
  );

  it('mensagem com status failed mostra copy gentil e recuperável, nunca o conteúdo cru (vazio)', async () => {
    mockConversationState.data = conversationFixture([
      { role: 'user', status: 'completed', content: 'Oi' },
      { role: 'assistant', status: 'failed' },
    ]);
    const { getByText } = await render(<DrPetChatScreen />);

    expect(getByText('Não consegui responder agora. Pergunte de novo?')).toBeTruthy();
  });

  it('envia mensagem: chama a mutation com o texto digitado, limpa o campo e dispara analytics', async () => {
    mockConversationState.data = conversationFixture([]);
    const { getByTestId } = await render(<DrPetChatScreen />);

    await act(async () => {
      fireEvent.changeText(getByTestId('dr-pet-input'), 'Meu pet está mancando');
    });
    await act(async () => {
      fireEvent.press(getByTestId('dr-pet-send'));
    });

    expect(mockMutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ conversationId: CONVERSATION_ID, content: 'Meu pet está mancando' }),
    );
    expect(mockTrack).toHaveBeenCalledWith('dr_pet_message_sent', { pet_id: 'pet-1' });
    expect(getByTestId('dr-pet-input').props.value).toBe('');
  });

  it('desabilita o envio quando o campo está vazio', async () => {
    mockConversationState.data = conversationFixture([]);
    const { getByTestId } = await render(<DrPetChatScreen />);

    expect(getByTestId('dr-pet-send').props.accessibilityState.disabled).toBe(true);
  });

  describe('perguntas rápidas (spec-07 §4/§5)', () => {
    it('tocar num chip ENVIA a pergunta, não preenche o campo', async () => {
      mockConversationState.data = conversationFixture([]);
      const { getByTestId } = await render(<DrPetChatScreen />);

      await act(async () => {
        fireEvent.press(getByTestId('dr-pet-quick-question-food'));
      });

      expect(mockMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({ content: 'Pode comer banana?' }),
      );
      expect(getByTestId('dr-pet-input').props.value).toBe('');
      expect(mockTrack).toHaveBeenCalledWith('dr_pet_chip_tapped', { pet_id: 'pet-1', chip: 'food' });
    });

    it('as perguntas variam por espécie', async () => {
      mockPetQuery.data = { id: 'pet-1', name: 'Mel', species: 'cat', avatarUri: null, photoUri: null };
      mockConversationState.data = conversationFixture([]);
      const { getByTestId, queryByTestId } = await render(<DrPetChatScreen />);

      expect(getByTestId('dr-pet-quick-question-hairball')).toBeTruthy();
      expect(queryByTestId('dr-pet-quick-question-deworming')).toBeNull();
    });

    it('somem enquanto a resposta está sendo digitada (shimmer) e enquanto o tutor digita', async () => {
      mockConversationState.data = conversationFixture([
        { role: 'user', status: 'completed', content: 'Oi' },
        { role: 'assistant', status: 'processing' },
      ]);
      const { queryByTestId } = await render(<DrPetChatScreen />);

      expect(queryByTestId('dr-pet-quick-question-food')).toBeNull();
    });

    it('somem quando há rascunho no campo — tocar num chip descartaria o que o tutor escreveu', async () => {
      mockConversationState.data = conversationFixture([
        { role: 'user', status: 'completed', content: 'Oi' },
        { role: 'assistant', status: 'completed', content: 'Olá!' },
      ]);
      const { getByTestId, queryByTestId } = await render(<DrPetChatScreen />);

      expect(queryByTestId('dr-pet-quick-question-food')).toBeTruthy();
      await act(async () => {
        fireEvent.changeText(getByTestId('dr-pet-input'), 'Ele está');
      });
      expect(queryByTestId('dr-pet-quick-question-food')).toBeNull();
    });
  });

  describe('cota diária (spec-07 §6/§6b, ADR 0007 §3)', () => {
    it('nada de contador permanente: com o dia inteiro pela frente, nenhum aviso', async () => {
      mockConversationState.data = conversationFixture(enviadasHoje(1));
      const { queryByTestId } = await render(<DrPetChatScreen />);

      expect(queryByTestId('dr-pet-quota-hint')).toBeNull();
      expect(queryByTestId('dr-pet-quota-card')).toBeNull();
    });

    it('avisa na penúltima conversa do dia, sem tirar o campo', async () => {
      mockConversationState.data = conversationFixture(enviadasHoje(2));
      const { getByTestId, getByText } = await render(<DrPetChatScreen />);

      expect(getByText('Te resta 1 conversa hoje')).toBeTruthy();
      expect(getByTestId('dr-pet-input')).toBeTruthy();
    });

    it('esgotado no grátis: card no lugar do input, nunca modal, histórico livre', async () => {
      const messages = [
        ...enviadasHoje(3),
        { role: 'assistant' as const, status: 'completed', content: 'Resposta antiga', id: 'a1' },
      ];
      mockConversationState.data = conversationFixture(messages);
      const { getByTestId, getByText, queryByTestId } = await render(<DrPetChatScreen />);

      expect(getByTestId('dr-pet-quota-card')).toBeTruthy();
      expect(queryByTestId('dr-pet-input')).toBeNull();
      // O histórico continua na tela: o card substitui o INPUT, não a conversa.
      expect(getByText('Resposta antiga')).toBeTruthy();
      // O convite fica na copy enquanto o paywall não tem porta no shell (`navegacao.md` §5.3).
      // A forma do botão é cercada em `components/DrPetQuotaCard.test.tsx`.
      expect(
        getByText(
          'Suas conversas de hoje acabaram. Elas voltam amanhã, ou o plano completo libera o Dr. Rex sempre.',
        ),
      ).toBeTruthy();
    });

    it('a resposta em voo termina mesmo com a cota fechada', async () => {
      mockConversationState.data = conversationFixture([
        ...enviadasHoje(3),
        { role: 'assistant' as const, status: 'processing', id: 'voando' },
      ]);
      const { getByTestId } = await render(<DrPetChatScreen />);

      expect(getByTestId('dr-pet-quota-card')).toBeTruthy();
      expect(getByTestId('dr-pet-typing')).toBeTruthy();
    });

    it('pro nunca vê upsell: o teto vira handoff CFMV e dispara dr_pet_pro_cap_hit', async () => {
      mockBilling.isPro = true;
      mockConversationState.data = conversationFixture(enviadasHoje(30));
      const { getByTestId, queryByTestId } = await render(<DrPetChatScreen />);

      expect(getByTestId('dr-pet-quota-card')).toBeTruthy();
      expect(queryByTestId('dr-pet-quota-cta')).toBeNull();
      expect(getByTestId('dr-pet-quota-handoff')).toBeTruthy();
      expect(mockTrack).toHaveBeenCalledWith('dr_pet_pro_cap_hit', { pet_id: 'pet-1' });
    });

    it('o teto do pro não é o do grátis: 4 conversas fecham o dia de quem não paga e não o de quem paga', async () => {
      mockBilling.isPro = true;
      mockConversationState.data = conversationFixture(enviadasHoje(4));
      const { getByTestId, queryByTestId } = await render(<DrPetChatScreen />);

      expect(queryByTestId('dr-pet-quota-card')).toBeNull();
      expect(getByTestId('dr-pet-input')).toBeTruthy();
    });
  });

  describe('erros estruturados do backend (achado explícito, copy gentil)', () => {
    it('drpet_rate_limit_exceeded mostra quantos segundos esperar', async () => {
      mockConversationState.data = conversationFixture([]);
      mockMutateAsync.mockRejectedValueOnce(
        new ApiRequestError(429, { code: 'drpet_rate_limit_exceeded', limit: 5, retryAfterMs: 8000 }),
      );

      const { getByTestId, getByText } = await render(<DrPetChatScreen />);
      await act(async () => {
        fireEvent.changeText(getByTestId('dr-pet-input'), 'Oi');
      });
      await act(async () => {
        fireEvent.press(getByTestId('dr-pet-send'));
      });

      expect(getByTestId('dr-pet-error-banner')).toBeTruthy();
      expect(getByText('Espere 8s e mande de novo.')).toBeTruthy();
      // Devolve o texto pro tutor não perder o que escreveu.
      expect(getByTestId('dr-pet-input').props.value).toBe('Oi');
    });

    // Mudou de destino no rework do espaço de confiança: a cota do dia é o único erro que tem uma
    // SUPERFÍCIE própria (o card no lugar do input), então repetir a mesma notícia num banner
    // acima dele seria o aviso duplicado que a ADR 0007 chama de drama.
    it('drpet_daily_message_quota_exhausted fecha o dia no card, sem banner duplicado', async () => {
      mockConversationState.data = conversationFixture([]);
      mockMutateAsync.mockRejectedValueOnce(
        new ApiRequestError(429, {
          code: 'drpet_daily_message_quota_exhausted',
          limit: 10,
          resetAt: '2026-07-21T00:00:00.000Z',
        }),
      );

      const { getByTestId, queryByTestId } = await render(<DrPetChatScreen />);
      await act(async () => {
        fireEvent.changeText(getByTestId('dr-pet-input'), 'Oi');
      });
      await act(async () => {
        fireEvent.press(getByTestId('dr-pet-send'));
      });

      expect(getByTestId('dr-pet-quota-card')).toBeTruthy();
      expect(queryByTestId('dr-pet-error-banner')).toBeNull();
    });

    it('drpet_daily_global_quota_exhausted não culpa o tutor', async () => {
      mockConversationState.data = conversationFixture([]);
      mockMutateAsync.mockRejectedValueOnce(
        new ApiRequestError(429, { code: 'drpet_daily_global_quota_exhausted', limit: 100 }),
      );

      const { getByTestId, getByText } = await render(<DrPetChatScreen />);
      await act(async () => {
        fireEvent.changeText(getByTestId('dr-pet-input'), 'Oi');
      });
      await act(async () => {
        fireEvent.press(getByTestId('dr-pet-send'));
      });

      expect(getByText('Muita gente está usando o Dr. Pet. Tente de novo daqui a pouco.')).toBeTruthy();
    });

    it('drpet_kill_switch_enabled (503) explica manutenção', async () => {
      mockConversationState.data = conversationFixture([]);
      mockMutateAsync.mockRejectedValueOnce(new ApiRequestError(503, { code: 'drpet_kill_switch_enabled' }));

      const { getByTestId, getByText } = await render(<DrPetChatScreen />);
      await act(async () => {
        fireEvent.changeText(getByTestId('dr-pet-input'), 'Oi');
      });
      await act(async () => {
        fireEvent.press(getByTestId('dr-pet-send'));
      });

      expect(getByText('O Dr. Pet está em manutenção. Tente de novo daqui a pouco.')).toBeTruthy();
    });

    it('erro não estruturado que NÃO é de rede cai no fallback genérico, não trava a tela', async () => {
      mockConversationState.data = conversationFixture([]);
      mockMutateAsync.mockRejectedValueOnce(new Error('boom'));

      const { getByTestId, getByText } = await render(<DrPetChatScreen />);
      await act(async () => {
        fireEvent.changeText(getByTestId('dr-pet-input'), 'Oi');
      });
      await act(async () => {
        fireEvent.press(getByTestId('dr-pet-send'));
      });

      expect(getByText('Não consegui responder. Tente de novo.')).toBeTruthy();
    });
  });

  describe('sem conexão (spec-07 §7)', () => {
    it('falha de rede desabilita o campo com placeholder honesto e derruba o status online', async () => {
      mockConversationState.data = conversationFixture([]);
      mockMutateAsync.mockRejectedValueOnce(new TypeError('Network request failed'));

      const { getByTestId, getByText, queryByTestId } = await render(<DrPetChatScreen />);
      expect(getByTestId('dr-pet-status-dot')).toBeTruthy();

      await act(async () => {
        fireEvent.changeText(getByTestId('dr-pet-input'), 'Oi');
      });
      await act(async () => {
        fireEvent.press(getByTestId('dr-pet-send'));
      });

      const input = getByTestId('dr-pet-input');
      expect(input.props.editable).toBe(false);
      expect(input.props.placeholder).toBe('Sem conexão. Suas perguntas esperam aqui.');
      expect(getByText('Sem conexão')).toBeTruthy();
      expect(queryByTestId('dr-pet-status-dot')).toBeNull();
      // Uma falha, um aviso: o estado offline JÁ diz o que houve, o banner genérico não acrescenta.
      expect(queryByTestId('dr-pet-error-banner')).toBeNull();
    });
  });

  describe('#195 (Lupa): header nativo headerLargeTitle não pode sobrepor o disclaimer', () => {
    // insets.top só cobre a status bar, não a altura real do headerLargeTitle expandido — por
    // isso o fix não é padding manual, é o disclaimer virar item 0 sticky de um ScrollView com
    // contentInsetAdjustmentBehavior="automatic" (mesmo mecanismo nativo do #186/#191), em TODOS
    // os estados da tela (loading/erro/carregado), não só no feliz.
    it('estado de loading: disclaimer é sticky num ScrollView com inset automático', async () => {
      mockConversationState.isLoading = true;
      const { toJSON } = await render(<DrPetChatScreen />);

      const scrollView = scrollViewNode(toJSON());
      expect(scrollView?.props.contentInsetAdjustmentBehavior).toBe('automatic');
      expect(scrollView?.props.stickyHeaderIndices).toEqual([0]);
    });

    it('estado de erro: disclaimer é sticky num ScrollView com inset automático', async () => {
      mockConversationState.error = new Error('network');
      const { toJSON } = await render(<DrPetChatScreen />);

      const scrollView = scrollViewNode(toJSON());
      expect(scrollView?.props.contentInsetAdjustmentBehavior).toBe('automatic');
      expect(scrollView?.props.stickyHeaderIndices).toEqual([0]);
    });

    it('estado carregado: disclaimer é sticky no ScrollView de mensagens com inset automático', async () => {
      mockConversationState.data = conversationFixture([]);
      const { toJSON } = await render(<DrPetChatScreen />);

      const scrollView = scrollViewNode(toJSON());
      expect(scrollView?.props.contentInsetAdjustmentBehavior).toBe('automatic');
      expect(scrollView?.props.stickyHeaderIndices).toEqual([0]);
    });
  });

  it('mostra o avatar/foto do pet quando disponível, no lugar do placeholder', async () => {
    mockPetQuery.data = {
      id: 'pet-1',
      name: 'Rex',
      species: 'dog',
      avatarUri: 'https://cdn/x.png',
      photoUri: null,
    };
    mockConversationState.data = conversationFixture([]);
    const { getByLabelText, queryByTestId } = await render(<DrPetChatScreen />);

    expect(getByLabelText('Dr. Rex')).toBeTruthy();
    expect(queryByTestId('dr-pet-avatar-fallback')).toBeNull();
  });
});
