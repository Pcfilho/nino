jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  Stack: { Screen: () => null },
  // `useFocusEffect` real exige um navegador montado. O stub roda o efeito como um useEffect,
  // que é exatamente o comportamento na primeira exibição da tela (mesmo padrão de
  // `AnonHome/index.test.tsx`, que consome `anotherCartoonAction` do mesmo jeito).
  useFocusEffect: (effect: () => undefined | (() => void)) => {
    const { useEffect } = require('react');
    useEffect(effect, [effect]);
  },
}));

const mockProfileQuery: { data: unknown; isLoading: boolean; error: unknown } = {
  data: null,
  isLoading: false,
  error: null,
};
const mockCreateMutation = {
  mutateAsync: jest.fn(async (..._args: unknown[]) => undefined),
  isPending: false,
  error: null as unknown,
};
const mockUpdateMutation = {
  mutateAsync: jest.fn(async (..._args: unknown[]) => undefined),
  isPending: false,
  error: null as unknown,
};
jest.mock('@/hooks/queries/usePetProfile', () => ({
  usePetProfile: () => mockProfileQuery,
  useCreatePetProfile: () => mockCreateMutation,
  useUpdatePetProfile: () => mockUpdateMutation,
}));

// #228: PetIdentityCard usa o peso mais recente pro stat "peso" — useWeights chama useAuth por
// baixo, que exige <AuthProvider> (não montado aqui). Mesmo nível de mock que usePetProfile acima.
const mockWeightsQuery: { data: unknown } = { data: [] };
jest.mock('@/hooks/queries/useWeights', () => ({
  useWeights: () => mockWeightsQuery,
}));

// #502: a linha "Nino Pro" é a porta permanente do paywall, e ela MUDA com o entitlement (quem já
// paga não recebe convite). `useBilling` lança fora do `<BillingProvider>`, que não é montado
// aqui. O estado é MUTÁVEL de propósito: mock congelado apagaria a dependência junto com o defeito
// (docs/agents/cercas-de-teste.md) — é trocando `isPro` que os dois testes abaixo divergem.
const mockBillingState = { isPro: false };
jest.mock('@/billing/BillingProvider', () => ({
  useBilling: () => mockBillingState,
}));

import { act, fireEvent, render } from '@testing-library/react-native';
import { router } from 'expo-router';

import '@/i18n';
import { useOnboardingStore } from '@/stores/useOnboardingStore';
import { useSheetReturnStore } from '@/stores/useSheetReturnStore';

import { PetProfileScreen } from './index';

// Acha o primeiro nó de um tipo na árvore de `toJSON()` — usado pra inspecionar props de
// componentes nativos (ex.: ScrollView) sem depender de UNSAFE_getByType (removido no RNTL v14).
function findNode(tree: unknown, type: string): { props: Record<string, unknown> } | null {
  const nodes = Array.isArray(tree) ? tree : [tree];
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const candidate = node as {
      type?: string;
      children?: unknown;
      props?: Record<string, unknown>;
    };
    if (candidate.type === type) return candidate as { props: Record<string, unknown> };
    if (candidate.children) {
      const found = findNode(candidate.children, type);
      if (found) return found;
    }
  }
  return null;
}

// Todos os nós de um tipo (o `findNode` acima devolve só o primeiro) — a cerca do #575 precisa
// olhar TODO `TextInput` da árvore, não um: o defeito volta pelo campo que ninguém inspecionou.
function findAllNodes(tree: unknown, type: string): { props: Record<string, unknown> }[] {
  const nodes = Array.isArray(tree) ? tree : [tree];
  const found: { props: Record<string, unknown> }[] = [];
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const candidate = node as {
      type?: string;
      children?: unknown;
      props?: Record<string, unknown>;
    };
    if (candidate.type === type) found.push(candidate as { props: Record<string, unknown> });
    if (candidate.children) found.push(...findAllNodes(candidate.children, type));
  }
  return found;
}

describe('PetProfileScreen (#185, crash de loop infinito no seletor Zustand)', () => {
  beforeEach(() => {
    mockProfileQuery.data = null;
    mockProfileQuery.isLoading = false;
    mockProfileQuery.error = null;
    mockWeightsQuery.data = [];
    mockCreateMutation.mutateAsync.mockClear();
    mockUpdateMutation.mutateAsync.mockClear();
    useOnboardingStore.getState().reset();
  });

  it('monta sem loop de render — regressão do "Maximum update depth exceeded"/"getSnapshot should be cached" (#185)', async () => {
    // Se o seletor de useOnboardingStore voltasse a montar um objeto novo por render (em vez
    // de campos primitivos), este `render` já lançaria o erro de profundidade de update do
    // React antes do teste chegar até aqui.
    await act(async () => {
      render(<PetProfileScreen />);
    });
  });

  // A semente da criação (nome/espécie do onboarding) foi com o formulário para
  // `PetProfileForm/index.test.tsx` — o #404 (regra 1) tirou o form desta tela.
});

describe('PetProfileScreen (#186, header nativo headerLargeTitle)', () => {
  it('ScrollView usa contentInsetAdjustmentBehavior="automatic" — mesmo padrão de vaccinations/weights/medications', async () => {
    const { toJSON } = await render(<PetProfileScreen />);

    const scrollView = findNode(toJSON(), 'RCTScrollView') ?? findNode(toJSON(), 'ScrollView');
    expect(scrollView?.props.contentInsetAdjustmentBehavior).toBe('automatic');
  });
});

describe('PetProfileScreen (#228, cartão de identidade RG/carteirinha)', () => {
  beforeEach(() => {
    mockProfileQuery.data = {
      id: 'pet-1',
      name: 'Thor',
      species: 'dog',
      sizeCategory: 'large',
      breed: 'Golden Retriever',
      baseColor: 'caramelo',
      birthdate: '2023-01-01',
      birthdateIsEstimated: false,
      sex: 'm',
      neutered: true,
      photoUri: null,
      avatarUri: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    mockWeightsQuery.data = [{ id: 'w-1', weightKg: 28, measuredAt: '2026-06-01', notes: null }];
  });

  it('mostra idade calculada, peso mais recente e porte — nunca a data crua em ISO', async () => {
    const { getByText, queryByText } = await render(<PetProfileScreen />);

    expect(getByText('3 anos')).toBeTruthy();
    expect(getByText('28 kg')).toBeTruthy();
    expect(getByText('Grande')).toBeTruthy();
    expect(queryByText('2023-01-01')).toBeNull();
  });

  // #502: a asserção mudou de forma junto com a tela. Antes, "o resto é secondary" media pílulas
  // brancas; agora o resto NÃO É BOTÃO — é linha de lista com chevron, que
  // `hierarquia-de-botoes.md` §3 classifica como o que não é botão. A prova mecânica disso é o
  // chevron, que o `ListItem` só renderiza quando a linha é tocável.
  it('um único botão na tela (RG e cards do pet); o resto é linha de lista com chevron', async () => {
    const { getByTestId, queryByTestId } = await render(<PetProfileScreen />);

    expect(getByTestId('pet-profile-share-cards').props.accessibilityRole).toBe('button');
    expect(getByTestId('pet-profile-share-cards').props.className).not.toContain('bg-secondary');

    for (const row of [
      'pet-profile-edit',
      'pet-profile-settings',
      'pet-profile-health-export',
      'pet-profile-new-cartoon',
    ]) {
      expect(queryByTestId(`${row}-chevron`)).toBeTruthy();
      expect(getByTestId(row).props.className).not.toContain('bg-primary');
      expect(getByTestId(row).props.className).not.toContain('bg-secondary');
    }
  });
});

// ============================================================================================
// #369 · o motor de aquisição morria depois de UM uso: `/capture` só era alcançável pelo fim do
// onboarding, e quem já tinha perfil nunca mais passava por lá. Não existia CTA de gerar novo
// cartoon em tela nenhuma do app. Estas cercas guardam a porta que faltava.
//
// #508: o sheet de motivo virou a rota `/new-cartoon` — a pergunta "de quem" (ausente nesta
// porta, decisão do Maestro na #369) e a UI de motivo viraram cerca de
// `NewCartoonScreen.test.tsx`; a rota não renderiza mais dentro desta árvore. O que sobra AQUI é
// só a integração: o CTA empilha a rota com o `petName`, e o sinal que ela devolve por
// `useSheetReturnStore` empilha a captura com o `petId`.
// ============================================================================================
describe('PetProfileScreen (#369, CTA de gerar novo cartoon)', () => {
  beforeEach(() => {
    mockProfileQuery.data = {
      id: 'pet-1',
      name: 'Thor',
      species: 'dog',
      sizeCategory: 'large',
      breed: 'Golden Retriever',
      baseColor: 'caramelo',
      birthdate: '2023-01-01',
      birthdateIsEstimated: false,
      sex: 'm',
      neutered: true,
      photoUri: null,
      avatarUri: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    mockWeightsQuery.data = [];
    (router.push as jest.Mock).mockClear();
    useSheetReturnStore.setState({ newCartoonAction: null });
  });

  it('o CTA existe junto do cartoon, e é secundário (não rouba o RG do #228)', async () => {
    const { getByTestId } = await render(<PetProfileScreen />);

    expect(getByTestId('pet-profile-new-cartoon')).toBeTruthy();
    // #502: virou linha de lista. "Secundário" deixou de ser a pílula branca e passou a ser o que
    // ele sempre quis dizer aqui: não é o botão laranja da tela.
    expect(getByTestId('pet-profile-new-cartoon').props.className).not.toContain('bg-primary');
  });

  it('o CTA empilha a rota `/new-cartoon` com o petName, sem sheet embutido', async () => {
    const { getByTestId, queryByTestId } = await render(<PetProfileScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('pet-profile-new-cartoon'));
    });

    expect(router.push).toHaveBeenCalledWith({
      pathname: '/new-cartoon',
      params: { petName: 'Thor' },
    });
    expect(queryByTestId('new-cartoon-reason')).toBeNull();
  });

  // CERCA do vínculo: sem o `petId` na navegação a geração nasce ÓRFÃ (`generation_jobs.pet_id`
  // nulo) e o cartoon novo não é de pet nenhum. E `push`, nunca `replace`: desistir da captura
  // tem que devolver o tutor ao pet dele, não deixá-lo num beco (§9.5).
  //
  // A rota `/new-cartoon` não devolve callback — o motivo fica em
  // `useSheetReturnStore.newCartoonAction` até `router.back()` (mesma receita do
  // `/another-cartoon`, #347), e é este efeito de FOCO que decide empilhar `/capture`.
  it('ao voltar da rota com um motivo, empilha a captura com o petId e consome o sinal', async () => {
    const { getByTestId } = await render(<PetProfileScreen />);
    (router.push as jest.Mock).mockClear();

    await act(async () => {
      useSheetReturnStore.getState().completeNewCartoon({ tags: ['cor-errada'] });
    });

    expect(router.push).toHaveBeenCalledWith({
      pathname: '/capture',
      params: { petId: 'pet-1' },
    });
    expect(useSheetReturnStore.getState().newCartoonAction).toBeNull();
    expect(getByTestId('pet-profile-view')).toBeTruthy();
  });

  // O motivo é OPCIONAL: exigir tag para deixar o tutor gerar de novo transformaria a pesquisa em
  // pedágio (mesma família da decisão recusada §11.5) — sem tag nenhuma ainda empilha a captura.
  it('seguir sem tag nenhuma continua levando à captura', async () => {
    await render(<PetProfileScreen />);
    (router.push as jest.Mock).mockClear();

    await act(async () => {
      useSheetReturnStore.getState().completeNewCartoon({ tags: [] });
    });

    expect(router.push).toHaveBeenCalledWith({
      pathname: '/capture',
      params: { petId: 'pet-1' },
    });
  });

  // Sem escolha nenhuma (voltou pelo gesto nativo do sheet, sem confirmar) não empilha a captura
  // sozinha — o marcador nunca foi gravado, então não há sinal para o efeito de foco consumir.
  it('sem motivo confirmado (voltou pelo gesto nativo) não empilha a captura sozinha', async () => {
    await render(<PetProfileScreen />);

    expect(router.push).not.toHaveBeenCalledWith(expect.objectContaining({ pathname: '/capture' }));
  });
});

// #404 (padrão canônico de formulário) — mesma prova das outras 5 telas já convertidas, replicada
// aqui pra fechar a #404. Cada `it` prova UMA regra da issue pelo COMPONENTE/comportamento, não
// pela existência de um elemento qualquer.

// #404 (regra 1, decisão do Paulo de 26/07/2026 — PUSH): o formulário saiu daqui e virou a rota
// `/pet-profile-form`. Esta tela usava `editing`/`creating` em vez de `showForm` — o mesmo estado
// inline com dois nomes —, e é a única das seis cuja rota NÃO recebe param nenhum: `usePetProfile()`
// é query de singular, então quem decide entre criar e editar é o cache (ver `PetProfileForm`).
//
// A metade "a rota existe e renderiza" está em `src/__tests__/formulario-em-rota-propria.test.tsx`
// e em `src/screens/PetProfileForm/index.test.tsx` (as regras 2 a 8, que vieram junto).
describe('PetProfileScreen (#404 regra 1, o perfil voltou a ser só o documento do pet)', () => {
  beforeEach(() => {
    mockProfileQuery.data = null;
    mockProfileQuery.isLoading = false;
    mockProfileQuery.error = null;
    mockWeightsQuery.data = [];
    (router.push as jest.Mock).mockClear();
    useOnboardingStore.getState().reset();
  });

  // A asserção é DEPOIS do toque em "Criar perfil", e isso não é detalhe: com `creating` de volta,
  // um teste que só renderiza a tela PASSA — `creating` nasce `false` e o form só aparece no segundo
  // render. Cerca vacuamente verde é o defeito que a #371 documentou.
  it('nem depois de tocar em "Criar perfil" a tela mostra formulário: não há mais estado inline', async () => {
    const screen = await render(<PetProfileScreen />);

    await act(async () => {
      fireEvent.press(screen.getByTestId('pet-profile-empty-cta'));
    });

    expect(screen.queryByTestId('pet-profile-form')).toBeNull();
    expect(screen.queryByTestId('pet-profile-name-input')).toBeNull();
    expect(screen.queryByTestId('pet-profile-save')).toBeNull();
    expect(screen.queryByTestId('pet-profile-cancel')).toBeNull();
    expect(findAllNodes(screen.toJSON(), 'TextInput')).toHaveLength(0);
  });

  it('"Criar perfil" empurra a rota do cadastro, sem param nenhum', async () => {
    const screen = await render(<PetProfileScreen />);

    await act(async () => {
      fireEvent.press(screen.getByTestId('pet-profile-empty-cta'));
    });

    expect(router.push).toHaveBeenCalledWith('/pet-profile-form');
  });

  // #502 (`padroes-de-tela.md` §8 regra 2): o ramo de CARGA e o de conteúdo montam o MESMO shell.
  // Antes, carga era um `SafeAreaView` centrado e conteúdo era um `FormScreen` — e a tela pulava
  // quando os dados chegavam. A cerca é o `testID` de tela existir nos dois, com o mesmo nome (é
  // dele que `maestro/flows/tab-bar.yaml` depende para provar que a tab abriu).
  it('o ramo de carga e o de conteúdo montam o mesmo shell de tela', async () => {
    mockProfileQuery.isLoading = true;
    const screen = await render(<PetProfileScreen />);

    expect(screen.getByTestId('pet-profile-screen')).toBeTruthy();
    expect(screen.getByTestId('pet-profile-loading')).toBeTruthy();

    // `rerender` e não um segundo `render`: o ponto é que os dados chegam NA MESMA árvore, que é
    // o que acontece no device quando a query resolve. Com dois `render` a prova seria só "os
    // dois ramos têm o testID", que passaria mesmo com shells diferentes.
    mockProfileQuery.isLoading = false;
    await act(async () => {
      screen.rerender(<PetProfileScreen />);
    });

    expect(screen.getByTestId('pet-profile-screen')).toBeTruthy();
    expect(screen.queryByTestId('pet-profile-loading')).toBeNull();
  });

  // O par `editing`/`creating` era a mesma coisa com dois nomes, e as duas afordâncias precisam de
  // cerca: "Editar perfil" cai num caminho diferente de "Criar perfil" no código antigo.
  it('nem depois de tocar em "Editar perfil": a mesma rota, e o documento do pet continua na tela', async () => {
    mockProfileQuery.data = {
      id: 'pet-1',
      name: 'Thor',
      species: 'dog',
      sizeCategory: 'large',
      breed: 'Golden Retriever',
      baseColor: 'caramelo',
      birthdate: '2023-01-01',
      birthdateIsEstimated: false,
      sex: 'm',
      neutered: true,
      photoUri: null,
      avatarUri: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const screen = await render(<PetProfileScreen />);

    await act(async () => {
      fireEvent.press(screen.getByTestId('pet-profile-edit'));
    });

    expect(router.push).toHaveBeenCalledWith('/pet-profile-form');
    expect(screen.queryByTestId('pet-profile-form')).toBeNull();
    // O documento (cartão de identidade + CTAs) não é mais trocado pelo formulário.
    expect(screen.getByTestId('pet-profile-view')).toBeTruthy();
    expect(screen.getByTestId('pet-profile-new-cartoon')).toBeTruthy();
  });
});

// ============================================================================================
// #502 · A PORTA DO PAYWALL (issue #502; lacuna §5.3 de `docs/design/navegacao.md`, fechada).
//
// `/paywall` ficou com ZERO chamador no app inteiro quando a #375 matou a aresta `Plan → /paywall`
// — e com isso a política inteira de `docs/product/monetization.md` virou inexecutável (§7 da
// emenda). Esta é a porta permanente: uma LINHA no documento do pet, superfície de desejo, longe
// de qualquer tela onde o tutor registra cuidado.
//
// Reverta o `onPress` da linha e o primeiro teste cai; troque `isPro` por uma constante e o
// segundo cai. A cerca app-wide (nenhuma OUTRA porta, nenhuma porta no funil) mora em
// `src/__tests__/aterrissagem-pos-funil.test.ts`.
// ============================================================================================
describe('PetProfileScreen (#502, a linha Nino Pro é o endereço permanente do paywall)', () => {
  beforeEach(() => {
    mockProfileQuery.data = {
      id: 'pet-1',
      name: 'Thor',
      species: 'dog',
      sizeCategory: 'large',
      breed: 'Golden Retriever',
      baseColor: 'caramelo',
      birthdate: '2023-01-01',
      birthdateIsEstimated: false,
      sex: 'm',
      neutered: true,
      photoUri: null,
      avatarUri: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    mockProfileQuery.isLoading = false;
    mockProfileQuery.error = null;
    mockWeightsQuery.data = [];
    mockBillingState.isPro = false;
    (router.push as jest.Mock).mockClear();
  });

  it('grátis: a linha abre o paywall, e o param diz de qual porta o tutor veio', async () => {
    const { getByTestId } = await render(<PetProfileScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('pet-profile-pro'));
    });

    expect(router.push).toHaveBeenCalledWith({
      pathname: '/paywall',
      params: { source: 'pet_profile' },
    });
  });

  // ADR 0007 §3 + regra de ouro do canon: quem já paga não recebe convite. A prova é o CHEVRON —
  // sem `onPress` o `ListItem` vira `View` pura, então nem a afordância de toque sobra. Uma
  // asserção só de texto passaria com a linha ainda tocável.
  it('pro: a linha vira informação, não convite (sem toque, sem chevron, sem push)', async () => {
    mockBillingState.isPro = true;
    const { getByTestId, queryByTestId } = await render(<PetProfileScreen />);

    expect(getByTestId('pet-profile-pro')).toBeTruthy();
    expect(queryByTestId('pet-profile-pro-chevron')).toBeNull();

    await act(async () => {
      fireEvent.press(getByTestId('pet-profile-pro'));
    });

    expect(router.push).not.toHaveBeenCalled();
  });

  // A regra de ouro proíbe lock no loop de cuidado. Esta tela não registra cuidado, mas ela é a
  // vizinha mais próxima do documento do pet — e é aqui que um "Pro" a mais nasceria por reflexo.
  it('existe UMA linha de Pro na tela, não um upsell por cartão', async () => {
    const { getAllByText } = await render(<PetProfileScreen />);

    expect(getAllByText('Nino Pro')).toHaveLength(1);
  });
});
