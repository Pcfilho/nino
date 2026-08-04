import { render } from '@testing-library/react-native';

import { Text } from './Text';

import { BottomSheet } from './BottomSheet';

describe('BottomSheet (#186, stacking acima de headers nativos)', () => {
  // #411 — este `beforeAll` não afirma nada: ele existe só para tirar o carregamento do grafo
  // de módulos de dentro do orçamento de 5 000 ms dos testes.
  //
  // Causa-raiz do flake: `react-native/index.js` exporta `Modal` (e `Pressable`) por *getter
  // preguiçoso*. A subárvore de módulos do `Modal` — mais os módulos que o `GestureDetector`
  // exige em tempo de render — só é requerida (e transpilada pelo babel, com o cache do jest
  // frio) quando o elemento é criado pela primeira vez. Como o primeiro teste renderiza
  // `visible={false}` e o componente retorna `null` antes de tocar no `Modal`, essa transpilação
  // de centenas de arquivos de `node_modules` era cobrada do *corpo* do segundo teste. Nada no
  // componente nem nas asserções é lento: com o cache quente o mesmo render custa ~3 ms.
  //
  // Medido (`--maxWorkers=1`, cache do jest limpo): corpo do teste 737 ms → 3 ms; com 9 processos
  // disputando CPU, 981 ms → 8 ms. Era esse número que estourava os 5 000 ms quando o gate roda
  // mobile + api em paralelo — sem nenhuma regressão real. O timeout generoso vale só para este
  // warm-up; as asserções seguem no teto padrão de 5 000 ms.
  beforeAll(async () => {
    const { unmount } = await render(
      <BottomSheet visible onClose={() => {}}>
        <Text>warm-up</Text>
      </BottomSheet>,
    );
    await unmount();
  }, 60_000);

  it('não renderiza nada quando visible=false', async () => {
    const { queryByTestId } = await render(
      <BottomSheet visible={false} onClose={() => {}}>
        <Text>conteúdo</Text>
      </BottomSheet>,
    );

    expect(queryByTestId('bottom-sheet-modal')).toBeNull();
  });

  it('renderiza dentro de um Modal nativo quando visible — um header nativo (react-native-screens/headerLargeTitle) nunca sobrepõe um Modal, diferente da View absoluta anterior (#186)', async () => {
    const { toJSON, getByText } = await render(
      <BottomSheet visible onClose={() => {}}>
        <Text>conteúdo do sheet</Text>
      </BottomSheet>,
    );

    const tree = toJSON() as { type: string; props: Record<string, unknown> };
    expect(tree.type).toBe('Modal');
    expect(tree.props.visible).toBe(true);
    expect(tree.props.transparent).toBe(true);
    expect(getByText('conteúdo do sheet')).toBeTruthy();
  });
});
