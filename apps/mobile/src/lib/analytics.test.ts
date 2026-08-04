const mockCapture = jest.fn();
const mockIdentify = jest.fn();
jest.mock('posthog-react-native', () =>
  jest.fn().mockImplementation(() => ({ capture: mockCapture, identify: mockIdentify, reset: jest.fn() }))
);

const mockGetAnonSessionId = jest.fn(async () => 'anon-session-test');
jest.mock('./anonSession', () => ({
  getAnonSessionId: () => mockGetAnonSessionId(),
}));

describe('analytics', () => {
  beforeEach(() => {
    jest.resetModules();
    mockCapture.mockClear();
    mockGetAnonSessionId.mockClear();
    delete process.env.EXPO_PUBLIC_POSTHOG_KEY;
  });

  it('no-op sem chave (não lança, não captura)', () => {
    const { initAnalytics, track } = require('./analytics');
    initAnalytics();
    expect(() => track('app_opened')).not.toThrow();
    expect(mockCapture).not.toHaveBeenCalled();
  });

  it('captura quando há chave', () => {
    process.env.EXPO_PUBLIC_POSTHOG_KEY = 'phc_test';
    const { initAnalytics, track } = require('./analytics');
    initAnalytics();
    track('ai_generation', { length: 3 });
    expect(mockCapture).toHaveBeenCalledWith('ai_generation', { length: 3 });
  });

  it('não propaga falha síncrona do SDK', () => {
    process.env.EXPO_PUBLIC_POSTHOG_KEY = 'phc_test';
    const { initAnalytics, track } = require('./analytics');
    initAnalytics();
    mockCapture.mockImplementationOnce(() => {
      throw new Error('sdk indisponível');
    });
    expect(() => track('app_opened')).not.toThrow();
  });

  describe('trackWithSession', () => {
    // trackWithSession é fire-and-forget (não retorna a promise interna — ver comentário na
    // implementação) — os testes disparam a chamada e dão um tick pro microtask queue
    // (getAnonSessionId resolve → track roda) antes de checar o mock.
    function flushMicrotasks() {
      return new Promise((resolve) => setImmediate(() => resolve(undefined)));
    }

    it('resolve o anonSessionId e o mescla nas properties antes de capturar', async () => {
      process.env.EXPO_PUBLIC_POSTHOG_KEY = 'phc_test';
      const { identifyWithSession, initAnalytics, trackWithSession } = require('./analytics');
      initAnalytics();

      trackWithSession('portrait_revealed', { foo: 'bar' });
      await flushMicrotasks();

      expect(mockCapture).toHaveBeenCalledWith('portrait_revealed', {
        foo: 'bar',
        anon_session_id: 'anon-session-test',
      });

      identifyWithSession('user-1');
      await flushMicrotasks();
      expect(mockIdentify).toHaveBeenCalledWith('user-1', {
        user_id: 'user-1',
        anon_session_id: 'anon-session-test',
      });
    });

    it('falha em silêncio quando getAnonSessionId rejeita (#114) — não lança, não captura', async () => {
      process.env.EXPO_PUBLIC_POSTHOG_KEY = 'phc_test';
      mockGetAnonSessionId.mockRejectedValueOnce(new Error('secure store indisponível'));
      const { initAnalytics, trackWithSession } = require('./analytics');
      initAnalytics();

      expect(() => trackWithSession('portrait_revealed')).not.toThrow();
      await flushMicrotasks();

      expect(mockCapture).not.toHaveBeenCalled();
    });
  });
});
