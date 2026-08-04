import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';

// ============================================================================================
// #340 · spec-06 §9.4 / §11.5 — ESTA É A CERCA do "compartilhar e salvar sem conta".
//
// A decisão que ela protege: o print é o CANAL DE AQUISIÇÃO. Um usuário ANÔNIMO tem que
// conseguir chegar até a saída com o cartoon na mão. Segurar o arquivo como refém do signup é
// decisão RECUSADA (§11.5) — o signup vende continuidade, nunca a custódia do arquivo.
//
// COMO a cerca funciona: este arquivo renderiza o corredor inteiro (reveal -> sheet de formato
// -> compartilhar/salvar) com a árvore VAZIA de provedores. Não há ClerkProvider, não há
// AuthProvider, não há BillingProvider, não há QueryClientProvider. Logo:
//
//   - um `useAuth()` / `useUser()` / `useBilling()` novo em QUALQUER componente do corredor
//     lança na renderização (esses hooks exigem o provider acima) e derruba estes testes;
//   - um `<Redirect>` / guard de rota que troque o reveal por um paywall derruba o `getByTestId`;
//   - um `if (!user) return <Paywall/>` antes do CTA derruba a asserção de push.
//
// Ou seja: a regressão é pega pelo COMPORTAMENTO, não por texto de fonte.
//
// #508 — ATUALIZAÇÃO DO DESENHO: o sheet `/share-format` deixou de EXECUTAR a captura/o
// compartilhamento. Suspendendo o `router.back()`, a folha nativa de compartilhar aparecia
// completa; com `back()` antes OU depois do `shareAsync`, ela morria — a UIKit descarta uma
// apresentação feita durante o dismiss de outra. A execução mudou para a ORIGEM (`SingleReveal`),
// que segura os `ShareCard` pré-renderizados fora da tela e executa quando recebe a escolha via
// prop `pendingShareChoice`. Esta cerca passa a medir DUAS coisas (ver as duas primeiras `it`s do
// describe de baixo), e não só "o arquivo chegou":
//
//   (a) o SHEET não executa mais nada — só devolve a escolha e fecha;
//   (b) a ORIGEM, ao receber a escolha, executa com o FORMATO certo (não um fixo).
//
// #508 (retomada) — quem CONSOME `useSheetReturnStore.shareChoice` não é mais o `SingleReveal`: é
// a ROTA (`capture.tsx`), porque só ela recebe de verdade o evento de foco que o dismiss do sheet
// emite (`SingleReveal` é um componente aninhado, e `useFocusEffect` num aninhado nunca disparava —
// medido no device). `RevealHarness`, logo abaixo, reproduz em miniatura o papel da rota: lê o
// store e entrega a escolha pronta ao `SingleReveal` via prop. O que ESTE arquivo prova é que o
// executor (`SingleReveal` + `useShareCorridorExecutor`) funciona sem sessão nem provider quando
// alimentado pelo caminho real — a sequência de navegação ponta a ponta (rota real, foco real) é
// coberta em `src/__tests__/capture.test.tsx`.
// ============================================================================================

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));
jest.mock('@sentry/react-native', () => ({
  captureMessage: jest.fn(),
  captureException: jest.fn(),
  init: jest.fn(),
}));

// Router falso que LIGA as duas metades do corredor: o que o reveal empurra vira os params que o
// sheet lê. `useFocusEffect` aqui existe só para `RevealHarness` (abaixo) — que faz o papel da
// ROTA, mesmo mecanismo de `capture.tsx` — não para `SingleReveal`, que desde a retomada do #508
// não consome mais o store sozinho.
const routerPushes: { pathname: string; params: Record<string, string | undefined> }[] = [];
const searchParams: Record<string, string | undefined> = {};
const mockRouterBack = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: (arg: { pathname: string; params: Record<string, string | undefined> }) => {
      routerPushes.push(arg);
      Object.assign(searchParams, arg.params);
    },
    back: (...args: unknown[]) => mockRouterBack(...args),
  },
  useLocalSearchParams: () => searchParams,
  useFocusEffect: (effect: () => undefined | (() => void)) => {
    const { useEffect } = require('react');
    useEffect(effect, [effect]);
  },
  Stack: { Screen: () => null },
}));

jest.mock('@/lib/analytics', () => ({ trackWithSession: jest.fn() }));
// `useRating` só existe aqui porque arrasta o App Check nativo (Firebase) pro bundle de teste.
// Mockar a REDE é legítimo; o que esta cerca não pode mockar é sessão/entitlement, e não mocka:
// nenhum provider de auth ou billing aparece neste arquivo, nem real nem falso.
jest.mock('@/hooks/useRating', () => ({
  useRating: () => ({ submit: jest.fn(async () => undefined), submitted: false, error: null }),
}));
jest.mock('@/lib/reviewPrompt', () => ({
  hasPromptedForReview: jest.fn(async () => true),
  markPromptedForReview: jest.fn(async () => undefined),
}));
jest.mock('expo-store-review', () => ({
  isAvailableAsync: jest.fn(async () => false),
  requestReview: jest.fn(async () => undefined),
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success' },
}));

const mockShareAsync = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: (...args: unknown[]) => mockShareAsync(...args),
}));

const mockSaveToLibraryAsync = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  saveToLibraryAsync: (...args: unknown[]) => mockSaveToLibraryAsync(...args),
}));

// Guarda a LARGURA do nó apontado pelo ref recebido — os dois `ShareCard` pré-renderizados no
// reveal usam o mesmo testID estático "share-card" (ver `ShareCard.tsx`), então testID sozinho
// não prova QUAL formato foi capturado. A largura, sim: stories é 270 (9:16), feed é 360 (1:1)
// (`DIMENSIONS` em `ShareCard.tsx`) — é o jeito de provar que o formato que VOLTA do sheet é o
// que de fato é capturado, e não sempre o mesmo card por acidente.
const capturedRefWidths: (number | undefined)[] = [];
const mockCaptureRef = jest.fn(async (ref: unknown) => {
  const node = (ref as { current?: { props?: { style?: { width?: number } } } })?.current;
  capturedRefWidths.push(node?.props?.style?.width);
  return 'file:///mock-cache/share-card.png';
});
jest.mock('react-native-view-shot', () => ({
  captureRef: (...args: unknown[]) => mockCaptureRef(...(args as [unknown])),
}));

// expo-image mockado pra disparar onLoad ao montar (mesmo padrão de capture.test.tsx): os CTAs de
// saída só aparecem com a imagem carregada, e o mock nativo nunca dispara sozinho. Passa o
// `testID` e (quando existir) as `style`/`source` adiante — o `ShareCard` off-screen não passa
// `onLoad`, então este mock não trava nada quando usado por ele.
jest.mock('expo-image', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    Image: (props: Record<string, unknown>) => {
      const onLoad = props.onLoad as (() => void) | undefined;
      React.useEffect(() => {
        onLoad?.();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 1x ao montar, como o onLoad real.
      }, []);
      return <View testID={props.testID as string} />;
    },
  };
});

// A árvore deste arquivo é VAZIA de provedores de propósito (é a cerca do §11.5), e o `SheetScreen`
// do `/share-format` lê `useSafeAreaInsets`, que exige um `SafeAreaProvider`. Montar o provider real
// aqui enfraqueceria a cerca — ela existe justamente para que provider NOVO no corredor derrube o
// teste. Mock PARCIAL (`requireActual` + só o hook trocado): `SafeAreaView`/`SafeAreaProvider`
// continuam os reais, então um componente que passe a montá-los não é escondido por este mock.
jest.mock('react-native-safe-area-context', () => ({
  ...(jest.requireActual('react-native-safe-area-context') as object),
  useSafeAreaInsets: () => ({ top: 47, right: 0, bottom: 34, left: 0 }),
}));

import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';

import '@/i18n';
import { type ShareChoice, useSheetReturnStore } from '@/stores/useSheetReturnStore';
import { ShareFormatScreen } from './ShareFormatScreen';
import { SingleReveal } from './SingleReveal';

const PORTRAIT = 'http://x/heroi.png';

// #508 (retomada): `SingleReveal` não lê mais `useSheetReturnStore.shareChoice` sozinho — quem
// consome é a ROTA (`capture.tsx`), que entrega a escolha pronta via prop. Este harness reproduz
// EM MINIATURA esse papel — mesmo `useFocusEffect` que a rota real usa — só para manter a árvore
// sem provider deste arquivo exercitando o executor real. A sequência de navegação ponta a ponta
// (a rota de verdade recebendo o foco do dismiss do sheet) é o que `capture.test.tsx` cobre.
function RevealHarness({ onRetake }: { onRetake: () => void }) {
  const shareChoice = useSheetReturnStore((s) => s.shareChoice);
  const consumeShareChoice = useSheetReturnStore((s) => s.consumeShareChoiceAction);
  const [pendingShareChoice, setPendingShareChoice] = useState<ShareChoice | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!shareChoice) return;
      consumeShareChoice();
      setPendingShareChoice(shareChoice);
    }, [shareChoice, consumeShareChoice]),
  );
  return (
    <SingleReveal
      jobId="job-1"
      portraitUrl={PORTRAIT}
      onRetake={onRetake}
      pendingShareChoice={pendingShareChoice}
      onShareChoiceHandled={() => setPendingShareChoice(null)}
    />
  );
}

// A árvore renderizada NÃO tem provider nenhum. Isso é o ponto do teste, não um descuido.
async function renderRevealAnonimo() {
  return await render(<RevealHarness onRetake={() => {}} />);
}

async function renderSheetAnonimo() {
  return await render(<ShareFormatScreen />);
}

describe('#340/#508 — corredor de saída do cartoon funciona ANÔNIMO (cerca, spec-06 §9.4/§11.5)', () => {
  beforeEach(() => {
    routerPushes.length = 0;
    Object.keys(searchParams).forEach((k) => delete searchParams[k]);
    mockShareAsync.mockClear();
    mockSaveToLibraryAsync.mockClear();
    mockCaptureRef.mockClear();
    capturedRefWidths.length = 0;
    mockRouterBack.mockClear();
    useSheetReturnStore.setState({ shareChoice: null });
  });

  it('o reveal mostra os DOIS CTAs de saída sem sessão nem entitlement', async () => {
    const { getByTestId, findByTestId } = await renderRevealAnonimo();

    expect(await findByTestId('reveal-share')).toBeTruthy();
    expect(getByTestId('reveal-save')).toBeTruthy();
  });

  // CERCA (a): o sheet, sozinho, NÃO executa nada — só grava a escolha e fecha. Se ele voltasse a
  // capturar/compartilhar, este teste estouraria por módulo nativo real (nenhum destes mocks
  // precisaria existir para o SHEET; eles só existem aqui para a ORIGEM, testada em seguida).
  it('CERCA (a): o sheet só devolve a escolha (format+intent) e fecha — não captura nem compartilha', async () => {
    searchParams.intent = 'share';
    const sheet = await renderSheetAnonimo();

    await act(async () => {
      fireEvent.press(sheet.getByTestId('share-format-stories'));
    });

    expect(useSheetReturnStore.getState().shareChoice).toEqual({ format: 'stories', intent: 'share' });
    expect(mockRouterBack).toHaveBeenCalled();
    expect(mockCaptureRef).not.toHaveBeenCalled();
    expect(mockShareAsync).not.toHaveBeenCalled();
  });

  // CERCA (c) — REGRESSÃO DO DESENHO, não do resultado. `SingleReveal`, SOZINHO (sem o
  // `RevealHarness` que faz o papel da rota), NÃO PODE reagir a `useSheetReturnStore.shareChoice`:
  // é exatamente essa reação direta — um componente aninhado consumindo o store por conta própria —
  // que existia no desenho antigo e nunca disparava no device real (`useFocusEffect` num componente
  // aninhado não recebe o evento de foco do dismiss do sheet). Se alguém reintroduzir esse consumo
  // dentro de `SingleReveal` — a "limpeza" que moveria a lógica de volta pra perto de onde ela é
  // usada —, este teste cai: o mock de `useFocusEffect` deste arquivo roda como um `useEffect`
  // comum, então o `SingleReveal` reintroduzido passaria a reagir à mutação do store abaixo, e as
  // duas asserções de "não chamado" quebrariam. (O mock não sabe distinguir "sou a rota" de "sou
  // aninhado" — nenhum teste deste repo sabe; é por isso que a cerca mede a FORMA — a prop, não o
  // store — e não a semântica de foco real, que só existe no device.)
  it('CERCA (c): SingleReveal sozinho NÃO reage a shareChoice — quem entrega é a prop, não o store', async () => {
    const { getByTestId } = await render(
      <SingleReveal
        jobId="job-1"
        portraitUrl={PORTRAIT}
        onRetake={() => {}}
        pendingShareChoice={null}
        onShareChoiceHandled={() => {}}
      />,
    );
    await waitFor(() => expect(getByTestId('reveal-share')).toBeTruthy());

    await act(async () => {
      useSheetReturnStore.getState().completeShareChoice({ format: 'feed', intent: 'share' });
    });

    // Sem `pendingShareChoice` mudando, nada é executado — a mutação do store, sozinha, não basta.
    expect(mockCaptureRef).not.toHaveBeenCalled();
    expect(mockShareAsync).not.toHaveBeenCalled();
  });

  // CERCA (b): a ORIGEM (o reveal) executa com o formato que voltou do sheet — não um fixo. As
  // duas asserções trocadas (stories/feed) é o que prova que o formato realmente viaja, e não que
  // qualquer captura por acaso funciona.
  it('CERCA (b): COMPARTILHAR vai do reveal até o arquivo compartilhado no FORMATO escolhido, sem conta', async () => {
    const reveal = await renderRevealAnonimo();
    const shareCta = await reveal.findByTestId('reveal-share');
    await act(async () => {
      fireEvent.press(shareCta);
    });

    expect(routerPushes).toEqual([
      { pathname: '/share-format', params: expect.objectContaining({ intent: 'share' }) },
    ]);

    // O sheet devolve a escolha (formato FEED, não o primeiro da lista) diretamente no store —
    // é o que a rota real faria ao fechar.
    await act(async () => {
      useSheetReturnStore.getState().completeShareChoice({ format: 'feed', intent: 'share' });
    });

    await waitFor(() => expect(mockCaptureRef).toHaveBeenCalled());
    // feed é 360×360 (1:1) — stories seria 270 (9:16). Provar a largura prova o FORMATO, porque
    // o testID dos dois cards pré-renderizados é o mesmo ("share-card").
    expect(capturedRefWidths).toEqual([360]);
    await waitFor(() =>
      expect(mockShareAsync).toHaveBeenCalledWith(
        'file:///mock-cache/share-card.png',
        expect.anything(),
      ),
    );
    // O marcador é consumido — não sobrevive para o próximo foco reexecutar o compartilhamento.
    expect(useSheetReturnStore.getState().shareChoice).toBeNull();
  });

  it('CERCA (b): SALVAR vai do reveal até o arquivo na galeria no FORMATO escolhido, sem conta', async () => {
    const reveal = await renderRevealAnonimo();
    const saveCta = await reveal.findByTestId('reveal-save');
    await act(async () => {
      fireEvent.press(saveCta);
    });

    expect(routerPushes).toEqual([
      { pathname: '/share-format', params: expect.objectContaining({ intent: 'save' }) },
    ]);

    await act(async () => {
      useSheetReturnStore.getState().completeShareChoice({ format: 'stories', intent: 'save' });
    });

    await waitFor(() =>
      expect(mockSaveToLibraryAsync).toHaveBeenCalledWith('file:///mock-cache/share-card.png'),
    );
    // stories é 270×480 (9:16) — prova que o formato SALVO é o que voltou do sheet, não um fixo.
    expect(capturedRefWidths).toEqual([270]);
    expect(reveal.getByTestId('reveal-save-success')).toBeTruthy();
  });

  // #385 · cerca ESTRUTURAL do "nenhum controle sobre a arte". O gate do Paulo (2026-07-22)
  // reprovou o painel de ações flutuando sobre o cartoon; a spec-01 §2/§4 pedia exatamente o
  // contrário, então foi emendada junto. Sem esta cerca, a próxima leitura da spec — ou um rebase
  // que ressuscite o bloco antigo — devolve o botão pra cima do retrato sem quebrar nada.
  //
  // Por que ela mede CONTINÊNCIA e não classe: `className` sem `absolute` passaria com o painel
  // renderizado em cima do retrato por qualquer outro meio (posicionamento no pai, transform,
  // z-index). O que o Paulo reprovou é o painel estar DENTRO do herói — é isso que se mede.
  it('o painel de ações vive fora do herói — nenhum controle sobre o cartoon (#385)', async () => {
    const { findByTestId, getByTestId } = await renderRevealAnonimo();
    await findByTestId('reveal-share');

    const hero = within(getByTestId('reveal-hero'));

    // CONTROLE POSITIVO — sem ele a cerca passaria por vacuidade. Um `within` que não enxerga
    // descendente nenhum (testID renomeado, herói desmontado, árvore achatada) devolveria `null`
    // para tudo e o teste ficaria verde com o botão de volta em cima da arte. `reveal-image` É
    // descendente do herói por construção: se esta linha cair, as três de baixo não valem nada.
    expect(hero.queryByTestId('reveal-image')).not.toBeNull();

    // ainda existe, e ainda a um toque do reveal
    expect(getByTestId('reveal-actions-panel')).toBeTruthy();
    // ...mas não como descendente do herói (`reveal-hero` = a Animated.View do cutout)
    expect(hero.queryByTestId('reveal-actions-panel')).toBeNull();
    expect(hero.queryByTestId('reveal-share')).toBeNull();
    expect(hero.queryByTestId('reveal-save')).toBeNull();
  });

  // #385 · a outra metade: CONTINÊNCIA e TRATAMENTO são ortogonais, e cerca de uma só deixa a
  // outra livre. Com só o teste acima, a barra podia voltar a ser pílula escura com scrim — ou um
  // FloatingSurface posto abaixo do herói — e tudo ficaria verde. A §2c da spec-01 tornou o
  // tratamento NORMATIVO ("secondary: borda + branco, texto grafite"), então ele se mede.
  //
  // O `not.toContain('bg-night')` não é decoração: é o caminho de regressão concreto (o scrim que
  // este PR removeu), e é o que distingue "mudou de estilo" de "voltou pro tratamento de mídia".
  //
  // #470: `border-border` (o valor original desta asserção) mede 1.23:1 sobre o papel — abaixo do
  // piso 3:1 do WCAG 1.4.11. `border-ink-mute` é o conserto app-inteiro (cerca aritmética em
  // button-classes.test.ts); esta asserção segue o mesmo tratamento, não a cor antiga.
  it('a barra de ações usa tratamento secondary sobre o papel, sem scrim (#385, spec-01 §2c)', async () => {
    const { findByTestId, getByTestId } = await renderRevealAnonimo();
    await findByTestId('reveal-share');

    for (const testID of ['reveal-share', 'reveal-save']) {
      const className = getByTestId(testID).props.className as string;
      expect(className).toContain('bg-secondary');
      expect(className).toContain('border-ink-mute');
      expect(className).not.toContain('bg-night');
    }
  });
});
