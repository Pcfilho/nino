import { render, fireEvent } from '@testing-library/react-native';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

import '@/i18n';
import { PhotoConfirm } from './PhotoConfirm';

jest.mock('@/components/ui/NinoMascot', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    NinoMascot: ({ pose }: { pose: string }) =>
      React.createElement(View, { testID: `nino-mascot-${pose}` }),
  };
});

describe('PhotoConfirm', () => {
  it('renderiza a prévia com o dataUrl recebido', async () => {
    const { getByTestId } = await render(
      <PhotoConfirm dataUrl="data:image/jpeg;base64,QUFB" source="camera" onConfirm={jest.fn()} onRetake={jest.fn()} />,
    );

    expect(getByTestId('photo-confirm-preview').props.source).toEqual([
      { uri: 'data:image/jpeg;base64,QUFB' },
    ]);
  });

  it('usa o NinoGuide inline com reaction de dúvida e a fala canônica acima da prévia', async () => {
    const { getByTestId, getByText, queryByText } = await render(
      <PhotoConfirm dataUrl="data:x" source="camera" onConfirm={jest.fn()} onRetake={jest.fn()} />,
    );

    expect(getByTestId('photo-confirm-guide')).toBeTruthy();
    expect(getByTestId('nino-mascot-duvida', { includeHiddenElements: true })).toBeTruthy();
    expect(getByText('Essa mesma? Dá pra ver bem o focinho?')).toBeTruthy();
    expect(queryByText('É essa a foto?')).toBeNull();
  });

  it('chama onConfirm ao tocar em "Usar essa foto"', async () => {
    const onConfirm = jest.fn();
    const { getByTestId } = await render(
      <PhotoConfirm dataUrl="data:x" source="camera" onConfirm={onConfirm} onRetake={jest.fn()} />,
    );

    fireEvent.press(getByTestId('photo-confirm-use'));

    expect(onConfirm).toHaveBeenCalled();
  });

  it('chama onRetake ao tocar no CTA secundário', async () => {
    const onRetake = jest.fn();
    const { getByTestId } = await render(
      <PhotoConfirm dataUrl="data:x" source="library" onConfirm={jest.fn()} onRetake={onRetake} />,
    );

    fireEvent.press(getByTestId('photo-confirm-retake'));

    expect(onRetake).toHaveBeenCalled();
  });

  it('CTA secundário troca de copy conforme a origem (câmera vs. galeria)', async () => {
    const { getByTestId, rerender } = await render(
      <PhotoConfirm dataUrl="data:x" source="camera" onConfirm={jest.fn()} onRetake={jest.fn()} />,
    );
    const cameraLabel = getByTestId('photo-confirm-retake').props.children;

    await rerender(
      <PhotoConfirm dataUrl="data:x" source="library" onConfirm={jest.fn()} onRetake={jest.fn()} />,
    );
    const libraryLabel = getByTestId('photo-confirm-retake').props.children;

    expect(cameraLabel).not.toEqual(libraryLabel);
  });
});
