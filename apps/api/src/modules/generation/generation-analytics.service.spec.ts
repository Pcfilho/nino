import { ConfigService } from '@nestjs/config';

import { GenerationAnalyticsService } from './generation-analytics.service';

const capture = jest.fn();
const shutdown = jest.fn();

jest.mock('posthog-node', () => ({
  PostHog: jest.fn().mockImplementation(() => ({ capture, shutdown })),
}));

function service(key?: string) {
  return new GenerationAnalyticsService({
    get: jest.fn((name: string) => (name === 'POSTHOG_API_KEY' ? key : 'https://example.test')),
  } as unknown as ConfigService);
}

describe('GenerationAnalyticsService', () => {
  beforeEach(() => jest.clearAllMocks());

  it('correlaciona usuário e sessão sem confundir os identificadores', () => {
    service('ph_test').track(
      { userId: 'user-1', anonSessionId: 'anon-1' },
      'generation_completed',
      { generation_job_id: 'job-1' },
    );

    expect(capture).toHaveBeenCalledWith({
      distinctId: 'user-1',
      event: 'generation_completed',
      properties: {
        generation_job_id: 'job-1',
        user_id: 'user-1',
        anon_session_id: 'anon-1',
      },
    });
  });

  it('é no-op sem chave e não propaga falha do SDK', () => {
    service(undefined).track({ anonSessionId: 'anon-1' }, 'generation_started');
    expect(capture).not.toHaveBeenCalled();

    capture.mockImplementationOnce(() => {
      throw new Error('sdk indisponível');
    });
    expect(() => service('ph_test').track({ anonSessionId: 'anon-1' }, 'generation_started')).not.toThrow();
  });
});
