import { render } from '@testing-library/react-native';

import { Text } from './Text';

import { BottomSheet } from './BottomSheet';

describe('BottomSheet (#186, stacking acima de headers nativos)', () => {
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
