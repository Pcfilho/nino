import { RatingService } from './rating.service';
import type { RatingRepository } from './rating.repository';
import type { GenerationAnalyticsService } from './generation-analytics.service';

function makeService() {
  const repo = {
    create: jest.fn(),
    upsertSet: jest.fn(async (row: { id: string; samePet: boolean }) => row),
  };
  const analytics = { track: jest.fn() };
  const svc = new RatingService(
    repo as unknown as RatingRepository,
    analytics as unknown as GenerationAnalyticsService,
  );
  return { svc, repo, analytics };
}

describe('RatingService', () => {
  it('submit persiste a avaliação via repo e retorna a view', async () => {
    const { svc, repo } = makeService();
    const view = await svc.submit('job-1', {
      expression: 'heroi',
      verdict: 'legal',
      tags: [],
      anonSessionId: 'session-1',
    });

    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: 'job-1', verdict: 'legal', expression: 'heroi' }),
    );
    expect(view.verdict).toBe('legal');
    expect(view.jobId).toBe('job-1');
  });

  it('emite rating_submitted após persistir a avaliação', async () => {
    const { svc, analytics } = makeService();
    await svc.submit('job-1', {
      expression: 'heroi',
      verdict: 'ruim',
      tags: ['cor-errada'],
      anonSessionId: 'session-1',
    });

    expect(analytics.track).toHaveBeenCalledWith(
      { userId: undefined, anonSessionId: 'session-1' },
      'rating_submitted',
      {
      generation_job_id: 'job-1',
      expression: 'heroi',
      verdict: 'ruim',
      likeness_passed: false,
      },
    );
  });

  it('submitSet persiste a resposta nível-set de forma idempotente', async () => {
    const { svc, repo } = makeService();
    const view = await svc.submitSet('job-1', { anonSessionId: 'session-1', samePet: true });

    expect(repo.upsertSet).toHaveBeenCalledWith(expect.objectContaining({
      jobId: 'job-1',
      anonSessionId: 'session-1',
      samePet: true,
    }));
    expect(view).toMatchObject({ jobId: 'job-1', samePet: true });
  });

  it('correlaciona set rating autenticado mesmo sem sessão anônima', async () => {
    const { svc, analytics } = makeService();
    await svc.submitSet('job-1', { samePet: true }, 'user-1');

    expect(analytics.track).toHaveBeenCalledWith(
      { userId: 'user-1', anonSessionId: undefined },
      'set_rating_submitted',
      { generation_job_id: 'job-1', same_pet: true },
    );
  });
});
