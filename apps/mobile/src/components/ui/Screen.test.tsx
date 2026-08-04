import { render, within } from '@testing-library/react-native';
import { processColor } from 'react-native';

import { colors } from '@/constants/tokens';

import { Screen, type ScreenVariant } from './Screen';
import { Text } from './Text';

const VARIANTS: ScreenVariant[] = ['scroll', 'list', 'form', 'plain', 'stage'];

// Conta nós de um tipo nativo na árvore de `toJSON()` — o RNTL v14 removeu UNSAFE_queryAllByType
// (mesmo helper de `PetProfile/index.test.tsx` e `WeightCurve/index.test.tsx`, duplicado por não
// haver test-utils no repo).
function countNodes(tree: unknown, type: string): number {
  const nodes = Array.isArray(tree) ? tree : [tree];
  let total = 0;
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const candidate = node as { type?: string; children?: unknown };
    if (candidate.type === type) total += 1;
    if (candidate.children) total += countNodes(candidate.children, type);
  }
  return total;
}

/** Profundidade do nó com este `testID` a partir da raiz (-1 se não existir na árvore). */
function depthOfTestID(tree: unknown, testID: string, depth = 0): number {
  const nodes = Array.isArray(tree) ? tree : [tree];
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const candidate = node as { props?: Record<string, unknown>; children?: unknown };
    if (candidate.props?.testID === testID) return depth;
    if (candidate.children) {
      const found = depthOfTestID(candidate.children, testID, depth + 1);
      if (found !== -1) return found;
    }
  }
  return -1;
}

describe('Screen — as cinco variantes montam a tela (§3)', () => {
  it.each(VARIANTS)('a variante %s entrega o conteúdo', async (variant) => {
    const screen = await render(
      <Screen variant={variant} testID="screen">
        <Text testID="screen-body">conteúdo</Text>
      </Screen>
    );

    expect(screen.getByTestId('screen')).toBeTruthy();
    expect(screen.getByTestId('screen-body')).toBeTruthy();
  });

  // §3: `plain` existe justamente para a tela que gerencia a PRÓPRIA rolagem (chat com scroll
  // invertido, câmera). Um ScrollView do shell por baixo do scroll da tela é o defeito, não o
  // conforto — e `stage` é palco, não corredor.
  it.each(['plain', 'stage'] as const)('a variante %s não monta ScrollView nenhum', async (variant) => {
    const screen = await render(
      <Screen variant={variant} scrollTestID="screen-scroll">
        <Text testID="screen-body">conteúdo</Text>
      </Screen>
    );

    expect(countNodes(screen.toJSON(), 'RCTScrollView')).toBe(0);
    expect(screen.queryByTestId('screen-scroll')).toBeNull();
  });
});

// A régua do §2 é o coração do doc: uma tela de conteúdo respira por BLOCO (`gap-5`, `py-6`), uma
// lista respira por ITEM (`gap-3`, `py-4`), e o padding horizontal é um só. Sem cerca aqui, o shell
// não impede nada — as 3 versões de padding e 4 de gap medidas no §1 voltam por dentro dele.
describe('Screen — a régua de espaço (§2)', () => {
  it.each([
    ['scroll', 'gap-5 px-6 py-6'],
    ['list', 'gap-3 px-6 py-4'],
    ['form', 'gap-5 px-6 py-6'],
  ] as const)('a variante %s aplica o ritmo %s no container de conteúdo', async (variant, esperado) => {
    const screen = await render(
      <Screen variant={variant} scrollTestID="screen-scroll">
        <Text testID="screen-body">conteúdo</Text>
      </Screen>
    );

    expect(screen.getByTestId('screen-scroll').props.contentContainerClassName).toBe(esperado);
  });

  it('`className` soma ao container de conteúdo em vez de substituí-lo', async () => {
    const screen = await render(
      <Screen scrollTestID="screen-scroll" className="pb-24">
        <Text testID="screen-body">conteúdo</Text>
      </Screen>
    );

    const classes = screen.getByTestId('screen-scroll').props.contentContainerClassName as string;
    expect(classes).toContain('px-6');
    expect(classes).toContain('pb-24');
  });
});

// #404 (regra 4 do formulário canônico): "salvar" tem que continuar alcançável com o teclado
// aberto — nas 6 telas ele rolava junto com o resto. A prova não é "o rodapé existe" (isso
// sobrevive a um `<Button>` dentro do `ScrollView`); é que ele fica FORA da área rolável.
describe('Screen — o rodapé fixo (#404)', () => {
  it('renderiza o rodapé FORA do ScrollView, e o conteúdo dentro', async () => {
    const screen = await render(
      <Screen variant="form" scrollTestID="screen-scroll" footer={<Text testID="screen-footer">Salvar</Text>}>
        <Text testID="screen-body">campo</Text>
      </Screen>
    );

    expect(screen.getByTestId('screen-footer')).toBeTruthy();
    const scroll = within(screen.getByTestId('screen-scroll'));
    expect(scroll.getByTestId('screen-body')).toBeTruthy();
    expect(scroll.queryByTestId('screen-footer')).toBeNull();
  });

  it('sem `footer`, não monta a faixa de rodapé', async () => {
    const screen = await render(
      <Screen variant="form" scrollTestID="screen-scroll">
        <Text testID="screen-body">campo</Text>
      </Screen>
    );

    expect(screen.queryByTestId('screen-footer')).toBeNull();
  });

  // O rodapé nasceu para escapar do scroll, então ele vale em toda variante que TEM scroll — a
  // lista com uma ação fixa é o mesmo problema com outro nome.
  it('a lista também mantém o rodapé fora da área rolável', async () => {
    const screen = await render(
      <Screen variant="list" scrollTestID="screen-scroll" footer={<Text testID="screen-footer">Adicionar</Text>}>
        <Text testID="screen-body">item</Text>
      </Screen>
    );

    const scroll = within(screen.getByTestId('screen-scroll'));
    expect(scroll.queryByTestId('screen-footer')).toBeNull();
    expect(screen.getByTestId('screen-footer')).toBeTruthy();
  });
});

// O teclado é o que separa `form` de `list` (§3): o KeyboardAvoidingView envolve rolável + rodapé
// juntos, e a lista fica de fora de propósito. As duas cercas abaixo medem os dois sinais disso.
describe('Screen — o tratamento de teclado do formulário (#404)', () => {
  it('só o formulário deixa o toque passar direto com o teclado aberto', async () => {
    const form = await render(
      <Screen variant="form" scrollTestID="screen-scroll">
        <Text testID="screen-body">campo</Text>
      </Screen>
    );
    expect(form.getByTestId('screen-scroll').props.keyboardShouldPersistTaps).toBe('handled');

    const list = await render(
      <Screen variant="list" scrollTestID="screen-scroll">
        <Text testID="screen-body">item</Text>
      </Screen>
    );
    expect(list.getByTestId('screen-scroll').props.keyboardShouldPersistTaps).toBeUndefined();
  });

  // O KeyboardAvoidingView não aparece como tipo próprio na árvore do RNTL v14 (só componentes
  // nativos aparecem), então o que se mede é a CAMADA que ele acrescenta entre a safe area e o
  // rolável. Tire-o do formulário e as duas profundidades empatam.
  it('o formulário põe uma camada a mais entre a safe area e o rolável; a lista, não', async () => {
    const form = await render(
      <Screen variant="form" scrollTestID="screen-scroll">
        <Text testID="screen-body">campo</Text>
      </Screen>
    );
    const list = await render(
      <Screen variant="list" scrollTestID="screen-scroll">
        <Text testID="screen-body">item</Text>
      </Screen>
    );

    const profundidadeLista = depthOfTestID(list.toJSON(), 'screen-scroll');
    expect(profundidadeLista).toBeGreaterThanOrEqual(0);
    expect(depthOfTestID(form.toJSON(), 'screen-scroll')).toBe(profundidadeLista + 1);
  });
});

// #186/#195: sem `contentInsetAdjustmentBehavior` (default 'never' no RN) o ScrollView não recebe o
// inset do `headerLargeTitle` e o conteúdo nasce atrás da barra — no #195 o header ainda comia o
// toque do botão principal. O shell existe para que nenhuma tela precise lembrar disso.
describe('Screen — o inset do header nativo (#186)', () => {
  it.each(['scroll', 'list', 'form'] as const)(
    'a variante %s pede o ajuste automático de inset',
    async (variant) => {
      const screen = await render(
        <Screen variant={variant} scrollTestID="screen-scroll">
          <Text testID="screen-body">conteúdo</Text>
        </Screen>
      );

      expect(screen.getByTestId('screen-scroll').props.contentInsetAdjustmentBehavior).toBe('automatic');
    }
  );
});

describe('Screen — as bordas de safe area (§3)', () => {
  it('deixa o topo de fora onde há header nativo — quem paga o inset de cima lá é o ScrollView', async () => {
    const screen = await render(
      <Screen testID="screen">
        <Text testID="screen-body">conteúdo</Text>
      </Screen>
    );

    expect(screen.getByTestId('screen').props.edges).toEqual({
      top: 'off',
      right: 'additive',
      bottom: 'additive',
      left: 'additive',
    });
  });

  it('o palco pega as quatro bordas — não há header nativo por cima dele', async () => {
    const screen = await render(
      <Screen variant="stage" testID="screen">
        <Text testID="screen-body">conteúdo</Text>
      </Screen>
    );

    expect(screen.getByTestId('screen').props.edges).toEqual({
      top: 'additive',
      right: 'additive',
      bottom: 'additive',
      left: 'additive',
    });
  });

  it('`edges` é escape hatch: vence o default da variante', async () => {
    const screen = await render(
      <Screen testID="screen" edges={['top']}>
        <Text testID="screen-body">conteúdo</Text>
      </Screen>
    );

    expect(screen.getByTestId('screen').props.edges).toEqual({
      top: 'additive',
      right: 'off',
      bottom: 'off',
      left: 'off',
    });
  });
});

// §3 + direção §3.1: o palco troca o papel chapado pelo gradiente quente de tela inteira. A cerca
// mede o gradiente RENDERIZADO (cor e eixo), não constantes escritas ao lado dele: é isso que pega
// tanto a troca silenciosa da paleta quanto a "padronização" do ângulo para a diagonal do welcome,
// que ali vem casada com um platô frio que este par de duas paradas não tem.
describe('Screen — o gradiente do palco (§3, direction-aconchego-v2 §3.1)', () => {
  it('pinta o par quente do papel, do topo para o rodapé', async () => {
    const screen = await render(
      <Screen variant="stage">
        <Text testID="screen-body">conteúdo</Text>
      </Screen>
    );

    const gradiente = screen.getByTestId('screen-stage-gradient');
    expect(gradiente.props.colors).toEqual([
      processColor(colors.background),
      processColor(colors['paper-warm']),
    ]);
    expect(gradiente.props.startPoint).toEqual([0, 0]);
    expect(gradiente.props.endPoint).toEqual([0, 1]);
  });

  it.each(['scroll', 'list', 'form', 'plain'] as const)(
    'a variante %s continua em papel chapado, sem gradiente',
    async (variant) => {
      const screen = await render(
        <Screen variant={variant}>
          <Text testID="screen-body">conteúdo</Text>
        </Screen>
      );

      expect(screen.queryByTestId('screen-stage-gradient')).toBeNull();
    }
  );
});
