jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

const mockReplace = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    replace: (...args: unknown[]) => mockReplace(...args),
    push: (...args: unknown[]) => mockPush(...args),
  },
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  trackWithSession: (...args: unknown[]) => mockTrack(...args),
}));

const mockPersist = jest.fn();
// O mock é do MÓDULO FOLHA, nunca do barril `./hooks`: o barril passou a exportar também o
// `useInterviewFlow` e o `useInterviewOutcome`, e mockar o barril inteiro apagaria os dois em
// silêncio — a tela montaria sem máquina de passos e o erro apareceria longe da causa.
jest.mock('./hooks/useInterviewPersistence', () => ({
  useInterviewPersistence: () => mockPersist,
}));

jest.mock('@/components/ui/NinoMascot', () => ({ NinoMascot: () => null }));

import type { GenerationPetIdentity } from '@nino/shared';
import { act, fireEvent, render, type RenderResult } from '@testing-library/react-native';

import '@/i18n';
import { useOnboardingStore } from '@/stores/useOnboardingStore';

import { NinoInterviewScreen } from './index';

const IDENTITY: GenerationPetIdentity = {
  species: 'dog',
  breedGuess: 'vira-lata caramelo',
  baseColor: 'caramelo',
  coatLength: 'short',
  earType: 'floppy',
  faceShape: 'round',
  confidence: 0.91,
};

// RNTL 14 (React 19) ja e async por dentro: `render` e `fireEvent` devolvem promise e cada um
// abre o SEU act(). Envolver `fireEvent` num `act()` nosso por cima abria um segundo act sobre
// o primeiro — era dai que saiam os seis avisos de "overlapping act()". Basta aguardar.
async function press(screen: RenderResult, testID: string) {
  await fireEvent.press(screen.getByTestId(testID));
}

function mount(): Promise<RenderResult> {
  return render(<NinoInterviewScreen />);
}

/** O tipo de elemento que o RNTL devolve, derivado dele mesmo (nao e o `ReactTestInstance`). */
type Element = ReturnType<RenderResult['getByTestId']>;

interface FiberLike {
  memoizedProps?: Record<string, unknown> | null;
  return?: FiberLike | null;
  type?: unknown;
}

/**
 * O `onPress` REAL do Pressable — mesma busca que o `fireEvent` do RNTL faz por dentro.
 *
 * Precisamos do handler cru so nos testes de reentrancia: eles exigem DOIS toques no MESMO
 * tick, e `fireEvent` abre um act() por chamada, entao duas chamadas se sobrepoem (era dai que
 * saiam os seis avisos de "overlapping act()"). O elemento do `getByTestId` e o host (uma View):
 * o handler mora no FIBER do componente composto acima dele, que o RNTL 14 esconde da arvore.
 */
function pressHandler(element: Element): () => void {
  for (let node: Element | null = element; node; node = node.parent as Element | null) {
    if (typeof node.props?.onPress === 'function') return node.props.onPress as () => void;
    let fiber = (node as unknown as { unstable_fiber?: FiberLike }).unstable_fiber;
    while (fiber?.memoizedProps) {
      const fromFiber = fiber.memoizedProps.onPress;
      if (typeof fromFiber === 'function') return fromFiber as () => void;
      if (!fiber.return || typeof fiber.return.type === 'string') break;
      fiber = fiber.return;
    }
  }
  throw new Error('nenhum onPress na arvore acima do elemento');
}

describe('NinoInterviewScreen (#346, a entrevista que substitui o formulario pos-signup)', () => {
  beforeEach(() => {
    mockReplace.mockClear();
    mockPush.mockClear();
    mockTrack.mockClear();
    mockPersist.mockReset();
    mockPersist.mockReturnValue(true); // "despachou" — o caminho normal
    useOnboardingStore.getState().reset();
    useOnboardingStore.getState().setPetName('Bidu');
  });

  describe('abertura com identidade da vision', () => {
    beforeEach(() => {
      useOnboardingStore.getState().setVisionIdentity(IDENTITY);
    });

    it('abre CONFIRMANDO por toque o que a vision ja viu, sem pedir digitacao', async () => {
      const screen = await mount();

      expect(screen.getByText(/Reparei umas coisas no Bidu/)).toBeTruthy();
      expect(screen.getByTestId('interview-trait-breed')).toBeTruthy();
      expect(screen.getByTestId('interview-trait-color')).toBeTruthy();
      expect(screen.getByTestId('interview-trait-coat')).toBeTruthy();
      expect(screen.getByText('vira-lata caramelo')).toBeTruthy();
      expect(screen.getByText('pelo curto')).toBeTruthy();
      // Confirmacao por TOQUE: a entrevista inteira roda sem teclado.
      expect(screen.queryByTestId('interview-identity-input')).toBeNull();
    });

    it('deixa corrigir uma ficha errada com um toque, e ela nao ecoa no plano', async () => {
      const screen = await mount();

      await press(screen, 'interview-trait-breed');
      expect(screen.getByTestId('interview-trait-breed').props.accessibilityState.selected).toBe(
        false
      );

      await press(screen, 'interview-identity-confirm');
      await press(screen, 'interview-age-skip');
      await press(screen, 'interview-weight-skip');
      await press(screen, 'interview-vaccines-skip');

      const echo = screen.getByTestId('care-plan-echo');
      expect(echo.props.children).not.toContain('vira-lata caramelo');
      expect(echo.props.children).toContain('caramelo');
    });

    it('nao pergunta a especie quando a vision ja disse qual e', async () => {
      const screen = await mount();

      expect(screen.queryByTestId('interview-species-dog')).toBeNull();
    });
  });

  describe('sem identidade da vision (degradacao prevista)', () => {
    it('PERGUNTA a especie em vez de confirmar', async () => {
      const screen = await mount();

      expect(screen.queryByTestId('interview-trait-breed')).toBeNull();
      expect(screen.getByText(/Ele é cão ou gato\?/)).toBeTruthy();
      expect(screen.getByTestId('interview-species-dog')).toBeTruthy();
      expect(screen.getByTestId('interview-species-cat')).toBeTruthy();
    });

    it('a especie respondida se manifesta no plano', async () => {
      const screen = await mount();

      await press(screen, 'interview-species-cat');
      await press(screen, 'interview-age-skip');
      await press(screen, 'interview-weight-skip');
      await press(screen, 'interview-vaccines-skip');

      expect(screen.getByText(/o peso costuma variar mais devagar/)).toBeTruthy();
    });

    it('pular ate a especie ainda entrega os tres itens do plano, so que degradados', async () => {
      const screen = await mount();

      await press(screen, 'interview-identity-skip');
      await press(screen, 'interview-age-skip');
      await press(screen, 'interview-weight-skip');
      await press(screen, 'interview-vaccines-skip');

      expect(screen.getByTestId('care-plan-vaccine')).toBeTruthy();
      expect(screen.getByTestId('care-plan-weight')).toBeTruthy();
      expect(screen.getByTestId('care-plan-watch')).toBeTruthy();
      expect(screen.getByText(/A curva de peso é um bom começo/)).toBeTruthy();
      expect(screen.queryByTestId('care-plan-echo')).toBeNull();
      expect(screen.getByTestId('interview-plan-finish')).toBeTruthy();
    });

    it('a escala de peso segue a especie respondida', async () => {
      const screen = await mount();

      await press(screen, 'interview-species-cat');
      await press(screen, 'interview-age-skip');

      expect(screen.getByText('Até 3 kg')).toBeTruthy();
      expect(screen.queryByText('Até 10 kg')).toBeNull();
    });

    it('sem especie a escala de peso e NEUTRA — dono de gato nao leva faixa de cao', async () => {
      const screen = await mount();

      await press(screen, 'interview-identity-skip');
      await press(screen, 'interview-age-skip');

      expect(screen.getByText('Até 5 kg')).toBeTruthy();
      expect(screen.queryByText('Até 10 kg')).toBeNull();
      expect(screen.queryByText('Até 3 kg')).toBeNull();
    });
  });

  describe('tudo pulavel (ADR 0007)', () => {
    beforeEach(() => {
      useOnboardingStore.getState().setVisionIdentity(IDENTITY);
    });

    it('cada passo de pergunta oferece pular, e nenhum bloqueia', async () => {
      const screen = await mount();

      expect(screen.getByTestId('interview-identity-skip')).toBeTruthy();
      await press(screen, 'interview-identity-skip');
      expect(screen.getByTestId('interview-age-skip')).toBeTruthy();
      await press(screen, 'interview-age-skip');
      expect(screen.getByTestId('interview-weight-skip')).toBeTruthy();
      await press(screen, 'interview-weight-skip');
      expect(screen.getByTestId('interview-vaccines-skip')).toBeTruthy();
      await press(screen, 'interview-vaccines-skip');

      expect(screen.getByTestId('interview-plan')).toBeTruthy();
    });

    it('pular tudo entrega um plano coerente e sem pendencia acusatoria', async () => {
      const screen = await mount();

      await press(screen, 'interview-identity-skip');
      await press(screen, 'interview-age-skip');
      await press(screen, 'interview-weight-skip');
      await press(screen, 'interview-vaccines-skip');

      // Os tres itens continuam na tela, com copy de convite.
      expect(screen.getByTestId('care-plan-vaccine')).toBeTruthy();
      expect(screen.getByTestId('care-plan-weight')).toBeTruthy();
      expect(screen.getByTestId('care-plan-watch')).toBeTruthy();
      expect(screen.getAllByText(/Quando você quiser me contar/).length).toBe(1);
      expect(screen.getByText(/A carteira de vacinação do Bidu fica aqui/)).toBeTruthy();
      // A especie veio da vision e sobrevive ao skip, entao "o que acompanhar" nao degrada.
      expect(screen.getByText(/Nos cães, o peso costuma variar junto/)).toBeTruthy();
      // Nada de cobranca: nenhuma copy de pendencia/falta/obrigacao.
      expect(screen.queryByText(/pendente|pendência|falta preencher|obrigatóri/i)).toBeNull();
      // Persistiu uma vez so, com o que sobrou de resposta (nada, neste caso).
      expect(mockPersist).toHaveBeenCalledTimes(1);
      expect(mockPersist).toHaveBeenCalledWith(
        expect.objectContaining({ ageBand: null, weightBand: null, vaccineStatus: null })
      );
    });

    it('pular tudo ainda leva pra casa', async () => {
      const screen = await mount();

      await press(screen, 'interview-identity-skip');
      await press(screen, 'interview-age-skip');
      await press(screen, 'interview-weight-skip');
      await press(screen, 'interview-vaccines-skip');
      await press(screen, 'interview-plan-finish');

      expect(mockReplace).toHaveBeenCalledWith('/daily-digest');
    });
  });

  describe('o plano reflete as respostas dadas', () => {
    beforeEach(() => {
      useOnboardingStore.getState().setVisionIdentity(IDENTITY);
    });

    it('idade, peso e vacina viram linhas visiveis do plano', async () => {
      const screen = await mount();

      await press(screen, 'interview-identity-confirm');
      await press(screen, 'interview-age-adult');
      await press(screen, 'interview-weight-sm');
      await press(screen, 'interview-vaccines-up-to-date');

      // idade -> o que acompanhar (e NAO o card de vacina: cadencia por idade e fala clinica)
      expect(screen.getByText(/curva de peso costuma ficar bem estável/)).toBeTruthy();
      // vacina -> status, com a promessa CONDICIONADA ao cadastro da carteira
      expect(screen.getByText(/Que bom que estão em dia/)).toBeTruthy();
      expect(screen.getByText(/Cadastre a carteira do Bidu aqui/)).toBeTruthy();
      // peso -> faixa + dose/porcao
      expect(screen.getByText('Peso do Bidu: De 10 a 25 kg.')).toBeTruthy();
      expect(screen.getByText(/Guardei o porte dele a partir dessa faixa/)).toBeTruthy();
      // identidade confirmada -> eco no cabecalho
      expect(screen.getByTestId('care-plan-echo').props.children).toContain('vira-lata caramelo');
      // nenhuma linha de convite sobrou
      expect(screen.queryByText(/Quando você quiser me contar/)).toBeNull();
    });

    it('persiste uma vez so, com o que foi respondido', async () => {
      const screen = await mount();

      await press(screen, 'interview-identity-confirm');
      await press(screen, 'interview-age-puppy');
      await press(screen, 'interview-weight-xs');
      await press(screen, 'interview-vaccines-unsure');

      expect(mockPersist).toHaveBeenCalledTimes(1);
      expect(mockPersist).toHaveBeenCalledWith({
        species: 'dog',
        ageBand: 'puppy',
        weightBand: 'xs',
        weightKg: null,
        vaccineStatus: 'unsure',
        traits: { breed: 'vira-lata caramelo', color: 'caramelo', coat: 'pelo curto' },
        // #341: `null` porque este tutor JA tinha nome (o passo do nome nem existiu). O campo so
        // se preenche pra quem pulou o nome no reveal e respondeu aqui.
        name: null,
      });
    });

    it('sempre mostra o disclaimer de que quem fecha o calendario e o veterinario', async () => {
      const screen = await mount();

      await press(screen, 'interview-identity-skip');
      await press(screen, 'interview-age-skip');
      await press(screen, 'interview-weight-skip');
      await press(screen, 'interview-vaccines-skip');

      expect(screen.getByTestId('care-plan-disclaimer')).toBeTruthy();
    });
  });

  describe('peso digitado (#peso-digitado — o pedido do Paulo: "por conta das medicações")', () => {
    beforeEach(() => {
      useOnboardingStore.getState().setVisionIdentity(IDENTITY);
    });

    it('digitar "8,5" chega como 8.5 no que a entrevista persiste', async () => {
      const screen = await mount();

      await press(screen, 'interview-identity-confirm');
      await press(screen, 'interview-age-adult');
      await fireEvent.changeText(screen.getByTestId('interview-weight-input'), '8,5');
      await press(screen, 'interview-weight-submit');
      await press(screen, 'interview-vaccines-unsure');

      expect(mockPersist).toHaveBeenCalledWith(
        expect.objectContaining({ weightKg: 8.5, weightBand: null })
      );
    });

    it('o plano ecoa o valor digitado, com copy de curva (nao de faixa)', async () => {
      const screen = await mount();

      await press(screen, 'interview-identity-confirm');
      await press(screen, 'interview-age-adult');
      await fireEvent.changeText(screen.getByTestId('interview-weight-input'), '8,5');
      await press(screen, 'interview-weight-submit');
      await press(screen, 'interview-vaccines-unsure');

      // O tutor digitou "8,5" duas linhas acima. Ler "8.5" de volta seria o mesmo número escrito
      // errado, na tela que ele abre logo depois de digitar — e este teste nascia afirmando o
      // ponto, ou seja, prendendo o defeito.
      expect(screen.getByText('Peso do Bidu: 8,5 kg.')).toBeTruthy();
      expect(screen.getByText(/Comecei a curva de peso do Bidu com esse valor/)).toBeTruthy();
      // nao e mais tratado como faixa: nenhuma copy de faixa nem de convite sobrou.
      expect(screen.queryByText(/Quando você quiser me contar/)).toBeNull();
    });

    it('texto invalido (vazio, "abc", "0") nao avanca o passo', async () => {
      const screen = await mount();

      await press(screen, 'interview-identity-confirm');
      await press(screen, 'interview-age-adult');
      await fireEvent.changeText(screen.getByTestId('interview-weight-input'), 'abc');
      await press(screen, 'interview-weight-submit');

      expect(screen.getByTestId('interview-weight-input')).toBeTruthy();
    });

    it('tocar a faixa DEPOIS de digitar substitui o numero, nunca acumula os dois', async () => {
      const screen = await mount();

      await press(screen, 'interview-identity-confirm');
      await press(screen, 'interview-age-adult');
      await fireEvent.changeText(screen.getByTestId('interview-weight-input'), '8,5');
      // Sem tocar em "confirmar" — muda de ideia e usa a faixa (o atalho) direto.
      await press(screen, 'interview-weight-sm');
      await press(screen, 'interview-vaccines-unsure');

      expect(mockPersist).toHaveBeenCalledWith(
        expect.objectContaining({ weightBand: 'sm', weightKg: null })
      );
    });

    it('pular depois de digitar retrata o numero: nao sobra lixo pro plano', async () => {
      const screen = await mount();

      await press(screen, 'interview-identity-confirm');
      await press(screen, 'interview-age-adult');
      await fireEvent.changeText(screen.getByTestId('interview-weight-input'), '8,5');
      await press(screen, 'interview-weight-submit');
      // Volta do passo seguinte (vacinas) pro peso pra retratar o que acabou de responder.
      await press(screen, 'interview-vaccines-back');
      await press(screen, 'interview-weight-skip');
      await press(screen, 'interview-vaccines-unsure');

      expect(mockPersist).toHaveBeenCalledWith(
        expect.objectContaining({ weightBand: null, weightKg: null })
      );
      expect(screen.getByText(/Quando você quiser me contar o peso/)).toBeTruthy();
    });
  });

  describe('a porta nunca e so pra frente (spec-06 §9.5)', () => {
    beforeEach(() => {
      useOnboardingStore.getState().setVisionIdentity(IDENTITY);
    });

    it('da pra voltar e trocar uma resposta que saiu errada', async () => {
      const screen = await mount();

      await press(screen, 'interview-identity-confirm');
      await press(screen, 'interview-age-senior');
      // Errou: volta e corrige.
      await press(screen, 'interview-weight-back');
      expect(screen.getByTestId('interview-age')).toBeTruthy();
      await press(screen, 'interview-age-adult');
      await press(screen, 'interview-weight-skip');
      await press(screen, 'interview-vaccines-skip');

      // A idade corrigida se manifesta em "o que acompanhar", nao mais no card de vacina.
      expect(screen.getByText(/curva de peso costuma ficar bem estável/)).toBeTruthy();
      expect(screen.queryByText(/curva de peso é o que eu mais acompanho/)).toBeNull();
    });

    it('o primeiro passo nao oferece voltar', async () => {
      const screen = await mount();

      expect(screen.queryByTestId('interview-identity-back')).toBeNull();
    });

    it('mostra a resposta anterior marcada quando o tutor volta pra corrigir', async () => {
      const screen = await mount();

      await press(screen, 'interview-identity-confirm');
      await press(screen, 'interview-age-senior');
      await press(screen, 'interview-weight-back');

      // Sem isto, voltar levava a uma tela IDENTICA a da primeira vez e o tutor tinha que
      // lembrar de cabeca no que tinha tocado (§9.5 pela metade).
      expect(screen.getByTestId('interview-age-senior').props.accessibilityState.selected).toBe(
        true
      );
      expect(screen.getByTestId('interview-age-adult').props.accessibilityState.selected).toBe(
        false
      );
    });

    it('PULAR depois de voltar RETRATA a resposta: nao sobra no plano nem no PATCH', async () => {
      const screen = await mount();

      await press(screen, 'interview-identity-confirm');
      await press(screen, 'interview-age-senior');
      // Se arrepende: volta e pula, em vez de trocar por outra faixa.
      await press(screen, 'interview-weight-back');
      await press(screen, 'interview-age-skip');
      await press(screen, 'interview-weight-skip');
      await press(screen, 'interview-vaccines-skip');

      // A linha de idoso NAO pode sobreviver a retratacao...
      expect(screen.queryByText(/curva de peso é o que eu mais acompanho/)).toBeNull();
      expect(screen.getByText(/Quando você quiser me contar/)).toBeTruthy();
      // ...e o PATCH nao pode gravar um birthdate de 9 anos atras que o tutor acabou de tirar.
      expect(mockPersist).toHaveBeenCalledWith(expect.objectContaining({ ageBand: null }));
    });

    it('a especie da VISION sobrevive ao skip, mas a que o tutor respondeu e retratada', async () => {
      const screen = await mount();

      // Modo `confirm`: a especie veio da vision, o tutor nunca a afirmou.
      await press(screen, 'interview-identity-skip');
      await press(screen, 'interview-age-skip');
      await press(screen, 'interview-weight-skip');
      await press(screen, 'interview-vaccines-skip');

      expect(mockPersist).toHaveBeenCalledWith(expect.objectContaining({ species: 'dog' }));
    });
  });

  describe('o plano leva pra carteira de verdade (§10.2, manifestacao executavel)', () => {
    it('o card de vacina abre a carteira de vacinacao, respondido ou pulado', async () => {
      const screen = await mount();

      await press(screen, 'interview-identity-skip');
      await press(screen, 'interview-age-skip');
      await press(screen, 'interview-weight-skip');
      await press(screen, 'interview-vaccines-skip');
      await press(screen, 'care-plan-vaccine-action');

      expect(mockPush).toHaveBeenCalledWith('/vaccinations');
      expect(mockTrack).toHaveBeenCalledWith('nino_interview_plan_action', { item: 'vaccine' });
    });

    it('so o card de vacina tem porta; peso e acompanhamento sao leitura', async () => {
      const screen = await mount();

      await press(screen, 'interview-identity-skip');
      await press(screen, 'interview-age-skip');
      await press(screen, 'interview-weight-skip');
      await press(screen, 'interview-vaccines-skip');

      expect(screen.getByTestId('care-plan-vaccine-action')).toBeTruthy();
      expect(screen.queryByTestId('care-plan-weight-action')).toBeNull();
      expect(screen.queryByTestId('care-plan-watch-action')).toBeNull();
    });
  });

  describe('trava de reentrancia', () => {
    beforeEach(() => {
      useOnboardingStore.getState().setVisionIdentity(IDENTITY);
    });

    it('dois toques na mesma opcao nao pulam a pergunta seguinte', async () => {
      const screen = await mount();

      await press(screen, 'interview-identity-confirm');
      // Os dois toques tem que cair no MESMO tick, antes do commit — por isso o handler cru.
      const tap = pressHandler(screen.getByTestId('interview-age-adult'));
      await act(async () => {
        tap();
        tap();
      });

      // Sem a trava, o segundo toque avancaria de novo e a pergunta do peso sumiria.
      expect(screen.getByTestId('interview-weight')).toBeTruthy();
      expect(
        mockTrack.mock.calls.filter(([event]) => event === 'nino_interview_answered')
      ).toHaveLength(1);
    });

    it('dois toques em pular nao pulam duas perguntas', async () => {
      const screen = await mount();

      const tap = pressHandler(screen.getByTestId('interview-identity-skip'));
      await act(async () => {
        tap();
        tap();
      });

      expect(screen.getByTestId('interview-age')).toBeTruthy();
    });
  });

  it('nao descarta a entrevista quando o perfil do pet ainda nao chegou', async () => {
    useOnboardingStore.getState().setVisionIdentity(IDENTITY);
    mockPersist.mockReturnValue(false); // usePetProfile ainda carregando / sem cache
    const screen = await mount();

    await press(screen, 'interview-identity-confirm');
    await press(screen, 'interview-age-adult');
    await press(screen, 'interview-weight-skip');
    await press(screen, 'interview-vaccines-skip');

    // A tentativa fica registrada em vez de sumir calada...
    expect(mockTrack).toHaveBeenCalledWith('nino_interview_persist_deferred');
    // ...e o plano aparece do mesmo jeito: o valor da entrevista e a devolutiva.
    expect(screen.getByTestId('care-plan-vaccine')).toBeTruthy();

    // Quando o perfil chega, a proxima tentativa despacha e a trava fecha.
    mockPersist.mockReturnValue(true);
    await press(screen, 'interview-plan-finish');
    expect(mockTrack).toHaveBeenCalledWith(
      'nino_interview_completed',
      expect.objectContaining({ persisted: false })
    );
  });

  describe('slot de curiosidade de raca (#348)', () => {
    it('devolve a curiosidade curada entre as perguntas, depois da confirmacao', async () => {
      useOnboardingStore.getState().setVisionIdentity(IDENTITY);
      const screen = await render(<NinoInterviewScreen />);

      // Antes de confirmar, o slot ainda nao esta na tela (ele vive no passo da idade).
      expect(screen.queryByTestId('breed-curiosity')).toBeNull();

      await press(screen, 'interview-identity-confirm');

      expect(screen.getByTestId('breed-curiosity')).toBeTruthy();
      expect(screen.getByText(/cão não-oficial do Brasil/)).toBeTruthy();
    });

    it('raca sem curiosidade escrita nao abre buraco na entrevista', async () => {
      useOnboardingStore.getState().setVisionIdentity({ ...IDENTITY, breedGuess: 'border collie' });
      const screen = await render(<NinoInterviewScreen />);

      await press(screen, 'interview-identity-confirm');

      expect(screen.queryByTestId('breed-curiosity')).toBeNull();
      // A entrevista segue igual: as opcoes de idade continuam onde estavam.
      expect(screen.getByTestId('interview-age-adult')).toBeTruthy();
    });

    it('raca derrubada pelo tutor nao vira curiosidade', async () => {
      useOnboardingStore.getState().setVisionIdentity(IDENTITY);
      const screen = await render(<NinoInterviewScreen />);

      await press(screen, 'interview-trait-breed');
      await press(screen, 'interview-identity-confirm');

      expect(screen.queryByTestId('breed-curiosity')).toBeNull();
    });

    it('pular a confirmacao mantem o palpite da vision: pular nao e negar', async () => {
      useOnboardingStore.getState().setVisionIdentity(IDENTITY);
      const screen = await render(<NinoInterviewScreen />);

      await press(screen, 'interview-identity-skip');

      expect(screen.getByTestId('breed-curiosity')).toBeTruthy();
    });

    it('sem identidade da vision nao ha curiosidade nenhuma', async () => {
      const screen = await render(<NinoInterviewScreen />);

      await press(screen, 'interview-species-dog');

      expect(screen.queryByTestId('breed-curiosity')).toBeNull();
    });
  });

  // ── #341: a SEGUNDA chance de dar nome ao pet.
  //
  // Quem pula o nome no reveal chega aqui com o pet ja criado, mas chamado de "seu pet". Antes
  // da revisao do PR #427 esse tutor nem pet tinha (o seed estourava `missing_name`); agora o pet
  // nasce com o fallback, e sem uma pergunta aqui ele ficaria "seu pet" pra sempre, com o plano
  // de cuidado inteiro falando assim e nenhuma saida DENTRO do fluxo.
  describe('nome do pet, pra quem pulou no reveal (#341)', () => {
    beforeEach(() => {
      useOnboardingStore.getState().setPetName('');
    });

    it('pergunta o nome, e pergunta ANTES de tudo: todo passo seguinte fala o nome', async () => {
      const screen = await mount();

      expect(screen.getByTestId('interview-name')).toBeTruthy();
      expect(screen.getByTestId('interview-name-input')).toBeTruthy();
      // A pergunta nao cobra o que ele pulou: pular foi um direito, nao uma pendencia (ADR 0007).
      expect(screen.queryByText(/ainda não me disse|você não disse|faltou/i)).toBeNull();
    });

    it('quem JA tem nome nunca ve este passo: seria perguntar o que ele acabou de responder', async () => {
      useOnboardingStore.getState().setPetName('Bidu');

      const screen = await mount();

      expect(screen.queryByTestId('interview-name')).toBeNull();
      expect(screen.queryByTestId('interview-name-input')).toBeNull();
    });

    it('o nome respondido vale imediatamente na pergunta seguinte, sem esperar o PATCH', async () => {
      const screen = await mount();

      await fireEvent.changeText(screen.getByTestId('interview-name-input'), '  Frajola  ');
      await press(screen, 'interview-name-submit');

      // Passo seguinte ja fala "Frajola", nao "seu pet".
      expect(screen.getByText(/Ainda não consegui reparar direito no Frajola/)).toBeTruthy();
      expect(screen.queryByText(/reparar direito no seu pet/)).toBeNull();
    });

    it('o nome respondido chega ao perfil, aparado', async () => {
      const screen = await mount();

      await fireEvent.changeText(screen.getByTestId('interview-name-input'), '  Frajola  ');
      await press(screen, 'interview-name-submit');
      await press(screen, 'interview-species-dog');
      await press(screen, 'interview-age-puppy');
      await press(screen, 'interview-weight-xs');
      await press(screen, 'interview-vaccines-unsure');

      expect(mockPersist).toHaveBeenCalledWith(expect.objectContaining({ name: 'Frajola' }));
    });

    it('nunca manda o nome do pet pro analytics: o evento diz que respondeu, nao o que', async () => {
      const screen = await mount();

      await fireEvent.changeText(screen.getByTestId('interview-name-input'), 'Frajola');
      await press(screen, 'interview-name-submit');

      expect(mockTrack).toHaveBeenCalledWith('nino_interview_answered', {
        step: 'name',
        value: 'answered',
      });
      // Texto livre escrito pelo tutor sobre o pet dele nao vai pro analytics em hipotese nenhuma.
      expect(mockTrack).not.toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ value: 'Frajola' })
      );
    });

    it('voltar pro passo do nome devolve o que ele digitou, nao um campo vazio', async () => {
      const screen = await mount();

      await fireEvent.changeText(screen.getByTestId('interview-name-input'), 'Frajola');
      await press(screen, 'interview-name-submit');
      await press(screen, 'interview-identity-back');

      // §9.5: voltar so serve pra CORRIGIR se ele enxerga o que tinha respondido.
      expect(screen.getByTestId('interview-name-input').props.value).toBe('Frajola');
    });

    it('vazio nao passa: sem nome digitado o botao nao avanca', async () => {
      const screen = await mount();

      await fireEvent.changeText(screen.getByTestId('interview-name-input'), '   ');
      await press(screen, 'interview-name-submit');

      // Continua no mesmo passo. Nao e bloqueio: pular segue disponivel logo abaixo.
      expect(screen.getByTestId('interview-name-input')).toBeTruthy();
      expect(screen.getByTestId('interview-name-skip')).toBeTruthy();
    });

    it('pular de novo e um direito, e o generico volta a valer sem nenhuma cobranca', async () => {
      const screen = await mount();

      await press(screen, 'interview-name-skip');

      expect(mockTrack).toHaveBeenCalledWith('nino_interview_step_skipped', { step: 'name' });
      // O fallback assume, e a entrevista segue inteira falando "seu pet" sem acusar ninguem.
      expect(screen.getByText(/Ainda não consegui reparar direito no seu pet/)).toBeTruthy();
    });

    it('quem pulou o nome nao manda `name` no PATCH: nada de gravar o generico no perfil', async () => {
      const screen = await mount();

      await press(screen, 'interview-name-skip');
      await press(screen, 'interview-species-dog');
      await press(screen, 'interview-age-puppy');
      await press(screen, 'interview-weight-xs');
      await press(screen, 'interview-vaccines-unsure');

      expect(mockPersist).toHaveBeenCalledWith(expect.objectContaining({ name: null }));
    });

    it('cai no nome generico no resto da entrevista quando o nome foi pulado', async () => {
      useOnboardingStore.getState().setVisionIdentity(null);
      const screen = await mount();

      await press(screen, 'interview-name-skip');

      expect(screen.getByText(/Ainda não consegui reparar direito no seu pet/)).toBeTruthy();
    });
  });

  // ── O TRILHO DA CONVERSA (TODO aberto do #346, fechado aqui).
  //
  // A orientação existe; o que ela NÃO pode ser é um stepper. As cercas abaixo são de TOM, não de
  // pixel: o que reprova é a entrevista voltar a parecer formulário — número na tela, régua sobre
  // a devolutiva do plano, ou passo pulado marcado como lacuna.
  describe('trilho de passos, sem virar stepper', () => {
    it('tem um ponto por PERGUNTA, e o plano não conta como pergunta', async () => {
      useOnboardingStore.getState().setVisionIdentity(IDENTITY);
      const screen = await mount();

      // identidade + idade + peso + vacinas. O plano é a chegada, não uma pergunta.
      expect(screen.getByTestId('interview-trail-dot-0')).toBeTruthy();
      expect(screen.getByTestId('interview-trail-dot-3')).toBeTruthy();
      expect(screen.queryByTestId('interview-trail-dot-4')).toBeNull();
    });

    it('cresce com o passo do nome, que só existe pra quem pulou no reveal (#341)', async () => {
      useOnboardingStore.getState().setPetName('');
      useOnboardingStore.getState().setVisionIdentity(IDENTITY);
      const screen = await mount();

      expect(screen.getByTestId('interview-trail-dot-4')).toBeTruthy();
      expect(screen.queryByTestId('interview-trail-dot-5')).toBeNull();
    });

    it('some no plano: régua cheia sobre a devolutiva a transformaria em fim de formulário', async () => {
      useOnboardingStore.getState().setVisionIdentity(IDENTITY);
      const screen = await mount();

      expect(screen.getByTestId('interview-trail')).toBeTruthy();

      await press(screen, 'interview-identity-skip');
      await press(screen, 'interview-age-skip');
      await press(screen, 'interview-weight-skip');
      await press(screen, 'interview-vaccines-skip');

      expect(screen.getByTestId('interview-plan')).toBeTruthy();
      expect(screen.queryByTestId('interview-trail')).toBeNull();
    });

    // ADR 0007 regra 1: pular é direito, não dívida. Um ponto oco/apagado no passo pulado
    // devolveria à tela a contabilidade do que o tutor "deixou de responder".
    it('não distingue o passo PULADO do RESPONDIDO: pular não vira lacuna visível', async () => {
      useOnboardingStore.getState().setVisionIdentity(IDENTITY);
      const screen = await mount();

      await press(screen, 'interview-identity-skip'); // passo 0 pulado
      await press(screen, 'interview-age-adult'); // passo 1 respondido

      const pulado = screen.getByTestId('interview-trail-dot-0').props.className as string;
      const respondido = screen.getByTestId('interview-trail-dot-1').props.className as string;
      expect(pulado).toBe(respondido);
      // E o que ainda não veio é o único que se distingue dos dois.
      expect(screen.getByTestId('interview-trail-dot-3').props.className).not.toBe(pulado);
    });

    // A diferença entre trilho e stepper é exatamente esta: nenhum "3 de 7" na tela. O número
    // existe, e vive no `accessibilityValue` — onde ele orienta quem não enxerga o trilho, em vez
    // de pressionar quem enxerga.
    it('não põe contagem na tela, e entrega a posição ao leitor de tela', async () => {
      useOnboardingStore.getState().setVisionIdentity(IDENTITY);
      const screen = await mount();

      await press(screen, 'interview-identity-skip');

      expect(screen.queryByText(/\d+\s*(de|of|\/)\s*\d+/)).toBeNull();
      expect(screen.getByTestId('interview-trail').props.accessibilityValue).toEqual({
        min: 1,
        max: 4,
        now: 2,
      });
    });
  });

  it('instrumenta os passos vistos, pulados e respondidos', async () => {
    useOnboardingStore.getState().setVisionIdentity(IDENTITY);
    const screen = await mount();

    expect(mockTrack).toHaveBeenCalledWith('nino_interview_step_viewed', { step: 'identity' });

    await press(screen, 'interview-identity-skip');
    expect(mockTrack).toHaveBeenCalledWith('nino_interview_step_skipped', { step: 'identity' });

    await press(screen, 'interview-age-young');
    expect(mockTrack).toHaveBeenCalledWith('nino_interview_answered', {
      step: 'age',
      value: 'young',
    });
  });
});
