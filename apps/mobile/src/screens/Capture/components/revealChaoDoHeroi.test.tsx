import { render, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

// ============================================================================================
// #285 · A CERCA DO CHÃO — a sombra de contato tem que tocar o PET, não a caixa.
//
// O DEFEITO QUE ELA EXISTE PARA PEGAR, com o número medido: a `ContactShadow` nasceu
// `position:'absolute', bottom: 0` dentro do palco de 336pt (`GLOW_SIZE`), com o herói de 240pt
// centrado nele. Resultado: a sombra ficava ancorada na base da CAIXA, 22pt abaixo da base do
// herói, com o núcleo da elipse 35pt abaixo das patas. Sombra que não toca não dá chão — e
// derruba junto a razão pela qual o #285 dispensa a máscara de alpha do próprio título ("sem
// disco, a sombra de contato absorve a base reta": sem contato, nada é absorvido).
//
// POR QUE AS CERCAS ANTERIORES NÃO PEGARAM (revisão adversarial do PR, e é a lição que este
// arquivo carrega): as quatro asserções trocadas viviam todas no estado "carregando" e no de
// erro, e só perguntavam PRESENÇA. Nenhuma olhava o reveal de verdade, e nenhuma olhava
// GEOMETRIA. A mutação que o reviewer provou — condicionar glow+sombra a `loading`, isto é,
// apagar os dois do reveal — deixava 163/163 verde.
//
// POR QUE ELA NÃO É SATISFEITA POR MOCK (lição da #453, `docs/agents/cercas-de-teste.md`): a
// âncora é DERIVADA das dimensões do arquivo, então a cerca dispara `onLoad` com DUAS proporções
// diferentes e exige respostas diferentes. Um valor fixo — venha de um mock, de uma constante ou
// de um `?? 0` — falha em pelo menos uma das duas. E a régua vem de fora do arquivo sob teste:
// `docs/design/components/nino-guide.md` §3.3, "base do apoio a ±4pt do apoio", que é a mesma
// que governa a sombra do NinoGuide.
// ============================================================================================

// O `SingleReveal` importa estaticamente o corredor de compartilhar (#508), e com ele vêm os
// módulos nativos de mídia. Sem mock, `expo-media-library` estoura fora de um device de verdade
// ("Super expression must either be null or a function"). Mesmo par que `AnonHome/index.test.tsx`
// já usa, e pelo mesmo motivo — nada aqui é exercitado por esta cerca, que só mede GEOMETRIA.
jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  saveToLibraryAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: () => ({}),
  Stack: { Screen: () => null },
}));
jest.mock('@/lib/analytics', () => ({ trackWithSession: jest.fn(), track: jest.fn() }));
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

// O mock do `expo-image` entrega o EVENTO que o expo-image real entrega — `source` com as
// dimensões intrínsecas do arquivo. O mock dos outros testes do reveal chama `onLoad()` pelado,
// e é justamente por isso que eles não conseguiriam medir isto aqui: sem `source`, todo cutout
// vira quadrado e a derivação some junto com a dependência.
let mockSourceSize: { width: number; height: number } = { width: 1024, height: 1024 };
jest.mock('expo-image', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    Image: (props: Record<string, unknown>) => {
      // O parâmetro se chama `mockEvent` por exigência do babel-hoist do jest: dentro de uma
      // factory de `jest.mock` ele recusa QUALQUER identificador de fora do escopo, e conta
      // nomes de parâmetro em anotação de tipo como identificador. O prefixo `mock` é a exceção.
      const onLoad = props.onLoad as ((mockEvent: unknown) => void) | undefined;
      React.useEffect(() => {
        onLoad?.({ source: { ...mockSourceSize } });
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 1x ao montar, como o onLoad real.
      }, []);
      return <View testID={props.testID as string} />;
    },
  };
});

import '@/i18n';
import {
  CONTACT_SHADOW_HEIGHT,
  REVEAL_SIZE,
  SingleReveal,
  groundInsetForSource,
} from './SingleReveal';

/** Régua do `nino-guide.md` §3.3, em pontos. */
const ANCHOR_TOLERANCE_PT = 4;

/** O nó e tudo abaixo dele. Andado à mão porque o `HostElement` do RNTL desta versão não expõe
 * `findAll` — só `children`. */
type NoRenderizado = { children?: unknown[]; props: Record<string, unknown> };

function descendentes(node: NoRenderizado): NoRenderizado[] {
  const out: NoRenderizado[] = [node];
  for (const child of node.children ?? []) {
    if (child && typeof child === 'object') out.push(...descendentes(child as NoRenderizado));
  }
  return out;
}

function flatHeight(style: unknown): number | undefined {
  return (StyleSheet.flatten(style as never) as { height?: number } | undefined)?.height;
}

function shadowBottom(style: unknown): number {
  const bottom = (StyleSheet.flatten(style as never) as { bottom?: number } | undefined)?.bottom;
  if (typeof bottom !== 'number') throw new Error('sombra de contato sem `bottom` numérico');
  return bottom;
}

async function renderRevealCarregado(source: { width: number; height: number }) {
  mockSourceSize = source;
  return await render(
    // `pendingShareChoice`/`onShareChoiceHandled` chegaram com o #508: o corredor de compartilhar
    // é consumido pela ROTA e entregue por prop. Esta cerca mede GEOMETRIA e não exercita o
    // corredor, então entra com a escolha vazia — mas as props são obrigatórias de propósito, para
    // ninguém montar o reveal esquecendo quem executa o compartilhar.
    <SingleReveal
      jobId="job-1"
      portraitUrl="http://x/heroi.png"
      onRetake={() => {}}
      pendingShareChoice={null}
      onShareChoiceHandled={() => {}}
    />,
  );
}

describe('#285 — groundInsetForSource: onde a imagem termina dentro da caixa do herói', () => {
  // As contas estão feitas à mão de propósito: se a expectativa saísse da própria função, a
  // cerca só provaria que ela é igual a si mesma.
  it('cutout quadrado encosta na base da caixa — nada de tarja', () => {
    // contain de 1024×1024 numa caixa 240×240 → altura renderizada 240 → sobra 0.
    expect(groundInsetForSource(1024, 1024)).toBe(0);
  });

  it('cutout 2:1 deixa tarja embaixo, e é ELA que separa a base da caixa da base do pet', () => {
    // contain de 1024×512 → escala 240/1024 → altura renderizada 120 → sobra (240-120)/2 = 60.
    expect(groundInsetForSource(1024, 512)).toBe(60);
  });

  it('cutout mais alto que largo continua encostado embaixo (a folga vai para as laterais)', () => {
    expect(groundInsetForSource(512, 1024)).toBe(0);
  });

  it('dimensão ausente ou degenerada vira 0, nunca NaN', () => {
    // NaN em `bottom` não desloca a sombra: apaga o elemento inteiro no layout nativo.
    expect(groundInsetForSource(0, 0)).toBe(0);
    expect(groundInsetForSource(Number.NaN, 240)).toBe(0);
    expect(groundInsetForSource(-10, 240)).toBe(0);
  });
});

describe('#285 — a sombra de contato fica sob as PATAS (régua nino-guide.md §3.3)', () => {
  it('com o cutout quadrado, o centro da elipse cai na base do pet (±4pt)', async () => {
    const { getByTestId } = await renderRevealCarregado({ width: 1024, height: 1024 });

    const shadow = getByTestId('reveal-contact-shadow');
    // Base do pet = base da caixa quando não há tarja: distância 0 do fundo do wrapper.
    const groundLine = 0;
    const shadowCenter = shadowBottom(shadow.props.style) + CONTACT_SHADOW_HEIGHT / 2;

    expect(Math.abs(shadowCenter - groundLine)).toBeLessThanOrEqual(ANCHOR_TOLERANCE_PT);
  });

  it('com o cutout 2:1, o centro SOBE junto com a tarja — a âncora é medida, não constante', async () => {
    const { getByTestId } = await renderRevealCarregado({ width: 1024, height: 512 });

    const shadow = getByTestId('reveal-contact-shadow');
    const groundLine = 60; // a mesma conta à mão do bloco acima
    const shadowCenter = shadowBottom(shadow.props.style) + CONTACT_SHADOW_HEIGHT / 2;

    expect(Math.abs(shadowCenter - groundLine)).toBeLessThanOrEqual(ANCHOR_TOLERANCE_PT);
  });

  it('a sombra divide a caixa do herói por construção — não é aritmética sobre o palco', async () => {
    // Esta é a asserção ESTRUTURAL, e é o que impede a volta do defeito por outra porta: o
    // conserto por número (`bottom: (GLOW_SIZE - REVEAL_SIZE) / 2`) daria a mesma posição hoje e
    // desancoraria em silêncio na próxima mexida no palco ou no glow.
    const { getByTestId } = await renderRevealCarregado({ width: 1024, height: 1024 });

    const ground = getByTestId('reveal-hero-ground');

    // A sombra é DESCENDENTE da caixa do herói: é isso que faz a âncora sobreviver a mudanças no
    // palco. Se alguém a devolver para o palco de {GLOW_SIZE}pt, este `within` não a acha.
    expect(within(ground).getByTestId('reveal-contact-shadow')).toBeTruthy();
    expect(flatHeight(ground.props.style)).toBe(REVEAL_SIZE);
    expect(flatHeight(getByTestId('reveal-hero').props.style)).toBe(REVEAL_SIZE);
  });

  it('nada SÓLIDO volta para trás do pet — a cerca não depende do testID do disco', async () => {
    // A cerca herdada era `queryByTestId('reveal-stage-disc')).toBeNull()`, e ela é decorativa:
    // um disco sólido reintroduzido com QUALQUER outro nome passa batido. O que o gate do Paulo
    // reprovou ("por que o Nino tem que estar toda vez dentro de um círculo simples?") não foi um
    // testID, foi uma SUPERFÍCIE OPACA do tamanho do herói atrás dele. É isso que se afere aqui,
    // pelas duas formas que ela pode tomar neste arquivo — o disco velho usava as duas ao mesmo
    // tempo: `Stop` de SVG em opacidade cheia e caixa arredondada com cor de fundo.
    const { getByTestId } = await renderRevealCarregado({ width: 1024, height: 1024 });

    const stage = getByTestId('reveal-stage');
    const hero = getByTestId('reveal-hero');
    const heroSubtree = new Set(descendentes(hero));
    const atras = descendentes(stage).filter((node) => !heroSubtree.has(node));

    for (const node of atras) {
      const stopOpacity = (node.props as { stopOpacity?: number }).stopOpacity;
      if (typeof stopOpacity === 'number') {
        // Glow (0.5→0) e sombra (0.35→0) são translúcidos por definição; disco era 1→1.
        expect(stopOpacity).toBeLessThan(1);
      }

      const style = StyleSheet.flatten(node.props.style as never) as
        | { backgroundColor?: unknown; width?: number }
        | undefined;
      // `transparent` não é campo de cor: o `Svg` do react-native-svg carrega esse valor por
      // padrão, e é ele que ocupa a caixa inteira do glow.
      const pintado = style?.backgroundColor && style.backgroundColor !== 'transparent';
      if (pintado && typeof style?.width === 'number') {
        // Partículas de confete/sparkles têm cor sólida e são minúsculas — o que não pode existir
        // é um CAMPO de cor da largura do herói. 0.75 dá folga para elas sem deixar passar disco.
        expect(style.width).toBeLessThan(REVEAL_SIZE * 0.75);
      }
    }
  });

  it('o suporte do herói existe NO REVEAL, não só enquanto carrega', async () => {
    // A mutação que passava: condicionar glow+sombra a `loading`. As cercas antigas viviam todas
    // no estado de carregamento, então apagar os dois do reveal de verdade não acusava nada.
    const { getByTestId } = await renderRevealCarregado({ width: 1024, height: 1024 });

    expect(getByTestId('reveal-title')).toBeTruthy(); // prova que o estado é o LOADED
    expect(getByTestId('reveal-ambient-glow')).toBeTruthy();
    expect(getByTestId('reveal-contact-shadow')).toBeTruthy();
  });
});
