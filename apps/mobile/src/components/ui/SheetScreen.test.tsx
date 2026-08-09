import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

const INSETS = { top: 47, right: 0, bottom: 34, left: 0 };
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    useSafeAreaInsets: () => INSETS,
    SafeAreaView: (props: Record<string, unknown>) => (
      <View testID="safe-area-do-sheet">{props.children as React.ReactNode}</View>
    ),
  };
});

import { SheetScreen } from './SheetScreen';
import { Text } from './Text';

function testIDsInOrder(tree: unknown, found: string[] = []): string[] {
  const nodes = Array.isArray(tree) ? tree : [tree];
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const candidate = node as { props?: Record<string, unknown>; children?: unknown };
    const testID = candidate.props?.testID;
    if (typeof testID === 'string') found.push(testID);
    if (candidate.children) testIDsInOrder(candidate.children, found);
  }
  return found;
}

describe('SheetScreen — o conteúdo do sheet (§3.1)', () => {
  it('entrega o conteúdo e encaminha o testID', async () => {
    const screen = await render(
      <SheetScreen testID="sheet">
        <Text testID="sheet-body">conteúdo</Text>
      </SheetScreen>
    );

    expect(screen.getByTestId('sheet')).toBeTruthy();
    expect(screen.getByTestId('sheet-body')).toBeTruthy();
  });

  it('põe o rodapé DEPOIS do conteúdo, no fim do empilhamento', async () => {
    const screen = await render(
      <SheetScreen testID="sheet" footer={<Text testID="sheet-footer">Continuar</Text>}>
        <Text testID="sheet-body">conteúdo</Text>
      </SheetScreen>
    );

    const ordem = testIDsInOrder(screen.toJSON());
    expect(ordem.indexOf('sheet-body')).toBeGreaterThanOrEqual(0);
    expect(ordem.indexOf('sheet-footer')).toBeGreaterThan(ordem.indexOf('sheet-body'));
  });

  it('sem `footer`, não monta a faixa de rodapé', async () => {
    const screen = await render(
      <SheetScreen testID="sheet">
        <Text testID="sheet-body">conteúdo</Text>
      </SheetScreen>
    );

    expect(screen.queryByTestId('sheet-footer')).toBeNull();
  });

  it('`className` soma ao container de conteúdo em vez de substituí-lo', async () => {
    const screen = await render(
      <SheetScreen testID="sheet" className="flex-1">
        <Text testID="sheet-body">conteúdo</Text>
      </SheetScreen>
    );

    const classes = screen.getByTestId('sheet').props.className as string;
    expect(classes).toContain('px-6');
    expect(classes).toContain('flex-1');
  });
});

describe('SheetScreen — o topo é do sheet nativo, o rodapé é do inset (§3.1, #574)', () => {
  it('não monta SafeAreaView nenhuma', async () => {
    const screen = await render(
      <SheetScreen testID="sheet">
        <Text testID="sheet-body">conteúdo</Text>
      </SheetScreen>
    );

    expect(screen.queryByTestId('safe-area-do-sheet')).toBeNull();
  });

  it('não empurra o conteúdo pelo inset de topo', async () => {
    const screen = await render(
      <SheetScreen testID="sheet">
        <Text testID="sheet-body">conteúdo</Text>
      </SheetScreen>
    );

    const style = StyleSheet.flatten(screen.getByTestId('sheet').props.style) ?? {};
    expect(style.paddingTop ?? 0).toBeLessThan(INSETS.top);
  });

  it('soma o inset inferior ao respiro do rodapé, em vez de ignorá-lo', async () => {
    const screen = await render(
      <SheetScreen testID="sheet">
        <Text testID="sheet-body">conteúdo</Text>
      </SheetScreen>
    );

    const style = StyleSheet.flatten(screen.getByTestId('sheet').props.style);
    expect(style.paddingBottom).toBeGreaterThan(INSETS.bottom);
  });
});
