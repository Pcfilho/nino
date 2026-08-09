jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

const mockCaptureException = jest.fn();
jest.mock('@sentry/react-native', () => ({
  captureException: (...args: unknown[]) => mockCaptureException(...args),
  init: jest.fn(),
}));

import { fireEvent, render } from '@testing-library/react-native';

import '@/i18n';

import { ErrorBoundary } from '@/screens/ErrorBoundary';

describe('ErrorBoundary raiz (#277)', () => {
  beforeEach(() => {
    mockCaptureException.mockClear();
  });

  it('captura o erro no Sentry ao montar', async () => {
    const error = new Error('boom');
    await render(<ErrorBoundary error={error} retry={jest.fn()} />);

    expect(mockCaptureException).toHaveBeenCalledWith(error);
  });

  it('mostra copy gentil (ADR 0007) e chama retry ao tocar no botão', async () => {
    const retry = jest.fn(async () => undefined);
    const { getByTestId, getByText } = await render(
      <ErrorBoundary error={new Error('boom')} retry={retry} />
    );

    expect(getByText('Não consegui abrir esta tela')).toBeTruthy();
    expect(getByText('Não consegui continuar. Tenta de novo?')).toBeTruthy();

    fireEvent.press(getByTestId('error-boundary-retry'));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
