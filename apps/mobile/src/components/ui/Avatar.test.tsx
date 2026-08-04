import { render } from '@testing-library/react-native';

import '@/i18n';

import { Avatar } from './Avatar';

function flattenStyle(style: unknown): Record<string, unknown> {
  return Object.assign({}, ...(Array.isArray(style) ? style.flat(Infinity) : [style]));
}

describe('Avatar', () => {
  it('usa o retrato do pet quando há uri', async () => {
    const { getByTestId, queryByTestId } = await render(
      <Avatar testID="avatar" uri="https://example.com/thor.png" />,
    );

    expect(getByTestId('avatar-image').props.source).toEqual([
      { uri: 'https://example.com/thor.png' },
    ]);
    expect(queryByTestId('avatar-fallback')).toBeNull();
  });

  // Doutrina "nunca vazio" (spec-03) num slot de 48pt: sem retrato entra o Arquétipo — nunca
  // uma silhueta cinza nem um círculo vazio.
  it('cai no mascote de marca quando não há uri', async () => {
    const { getByTestId, queryByTestId } = await render(<Avatar testID="avatar" />);

    expect(getByTestId('avatar-fallback')).toBeTruthy();
    expect(queryByTestId('avatar-image')).toBeNull();
  });

  it('trata uri nula como ausência de retrato', async () => {
    const { getByTestId } = await render(<Avatar testID="avatar" uri={null} />);

    expect(getByTestId('avatar-fallback')).toBeTruthy();
  });

  // Duas asserções e não uma: `props.source` existir não prova nada (uma chave errada no mapa
  // de poses devolve `undefined` em silêncio — defeito real do #515). O que prova é a fonte
  // MUDAR entre duas poses.
  it('respeita a pose de fallback pedida', async () => {
    const { getByTestId, rerender } = await render(
      <Avatar testID="avatar" fallbackPose="resting" />,
    );
    const resting = JSON.stringify(getByTestId('avatar-fallback').props.source);
    expect(resting).toBeTruthy();

    await rerender(<Avatar testID="avatar" fallbackPose="sleeping" />);

    expect(JSON.stringify(getByTestId('avatar-fallback').props.source)).not.toBe(resting);
  });

  it('é circular e dimensionado pelo size (default 48)', async () => {
    const { getByTestId, rerender } = await render(<Avatar testID="avatar" />);

    expect(getByTestId('avatar').props.className).toContain('rounded-full');
    expect(flattenStyle(getByTestId('avatar').props.style)).toMatchObject({
      width: 48,
      height: 48,
    });

    await rerender(<Avatar testID="avatar" size={96} />);
    expect(flattenStyle(getByTestId('avatar').props.style)).toMatchObject({
      width: 96,
      height: 96,
    });
  });

  it('o retrato acompanha o size, sem estourar o círculo', async () => {
    const { getByTestId } = await render(
      <Avatar testID="avatar" size={96} uri="https://example.com/thor.png" />,
    );

    expect(flattenStyle(getByTestId('avatar-image').props.style)).toMatchObject({
      width: 96,
      height: 96,
    });
    expect(getByTestId('avatar').props.className).toContain('overflow-hidden');
  });
});
