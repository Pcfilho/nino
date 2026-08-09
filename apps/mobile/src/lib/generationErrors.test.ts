import {
  GENERATION_FORCED_THROTTLE_BODIES,
  GENERATION_FORCE_THROTTLE_KINDS,
  classifyGenerationTooManyRequests,
} from '@nino/shared';

import { resources } from '@/i18n/resources';

import {
  GENERATION_DEGRADED_KINDS,
  RatingRequestError,
  classifyGenerationDegradedState,
  classifyGenerationError,
  classifyGenerationErrorPresentation,
  classifyRatingDegradedState,
  generationDegradedCopyKeys,
  ratingDegradedCopyKeys,
  ratingFailureStatus,
  type GenerationFailure,
} from './generationErrors';

const failure = (
  stage: GenerationFailure['stage'],
  status: number | null,
  detail: Partial<GenerationFailure> = {},
): GenerationFailure => ({
  stage,
  status,
  requestId: null,
  message: 'raw detail that must not reach the UI',
  tooManyRequests: null,
  retryAfterSeconds: null,
  jobErrorCode: null,
  jobStage: null,
  ...detail,
});

const quota = (bucket: 'acquisition' | 'regeneration' | 'session') =>
  classifyGenerationTooManyRequests({
    statusCode: 429,
    error: 'Too Many Requests',
    code: `generation_${bucket}_quota_exhausted`,
    bucket,
    limit: bucket === 'acquisition' ? 15 : 10,
    requestId: 'req-quota',
  });

const rateLimit = classifyGenerationTooManyRequests({
  statusCode: 429,
  message: 'ThrottlerException: Too Many Requests',
  requestId: 'req-burst',
});

describe('classifyGenerationError (#293)', () => {
  it.each([
    [401, 'generation.error.unauthorized'],
    [403, 'generation.error.unauthorized'],
    [400, 'generation.error.invalidPhoto'],
    [500, 'generation.error.server'],
    [418, 'generation.error.server'],
    [null, 'generation.error.network'],
  ] as const)('mapeia status %s para copy acionável', (status, key) => {
    expect(classifyGenerationError(failure('enqueue', status))).toBe(key);
  });

  it('separa falha do pipeline das falhas de transporte', () => {
    expect(classifyGenerationError(failure('job', null))).toBe('generation.error.job');
  });
});

describe('classifyGenerationErrorPresentation (#308)', () => {
  it.each([
    ['enqueue', null, 'banner'],
    ['poll', null, 'banner'],
    ['enqueue', 401, 'system'],
    ['poll', 403, 'system'],
    ['enqueue', 400, 'mascot'],
    ['poll', 500, 'mascot'],
    ['enqueue', 418, 'mascot'],
    ['job', null, 'mascot'],
  ] as const)('classifica %s/%s como %s', (stage, status, presentation) => {
    expect(classifyGenerationErrorPresentation(failure(stage, status))).toBe(presentation);
  });

  it('tira o 429 da fronteira fria de sistema: cota/burst são fala do Nino (#344)', () => {
    expect(
      classifyGenerationErrorPresentation(failure('enqueue', 429, { tooManyRequests: rateLimit })),
    ).toBe('mascot');
  });
});

describe('classifyGenerationDegradedState — os cinco 429 (#344)', () => {
  it.each([
    ['acquisition', quota('acquisition'), 'quota-acquisition', 'generation.error.quotaAcquisition'],
    ['regeneration', quota('regeneration'), 'quota-regeneration', 'generation.error.quotaRegeneration'],
    ['session', quota('session'), 'quota-session', 'generation.error.quotaSession'],
    ['burst (sem code)', rateLimit, 'rate-limit', 'generation.error.rateLimited'],
  ] as const)('%s vira estado próprio', (_label, tooManyRequests, kind, bodyKey) => {
    expect(tooManyRequests).not.toBeNull();
    const state = classifyGenerationDegradedState(failure('enqueue', 429, { tooManyRequests }));
    expect(state.kind).toBe(kind);
    expect(state.bodyKey).toBe(bodyKey);
    expect(state.titleKey).not.toBeNull();
  });

  it('429 de formato desconhecido (classify devolveu null) ainda é estado desenhado', () => {
    const state = classifyGenerationDegradedState(failure('enqueue', 429, { tooManyRequests: null }));
    expect(state.kind).toBe('too-many-requests');
    expect(state.bodyKey).toBe('generation.error.tooManyRequests');
    expect(state.titleKey).toBe('generation.error.tooManyRequestsTitle');
  });

  it('só o burst oferece retry — esperar não fura cota diária (janela UTC)', () => {
    expect(
      classifyGenerationDegradedState(failure('enqueue', 429, { tooManyRequests: rateLimit }))
        .primaryAction,
    ).toBe('retry');
    for (const bucket of ['acquisition', 'regeneration', 'session'] as const) {
      const state = classifyGenerationDegradedState(
        failure('enqueue', 429, { tooManyRequests: quota(bucket) }),
      );
      expect(state.primaryAction).toBe('back');
    }
    expect(
      classifyGenerationDegradedState(failure('enqueue', 429)).primaryAction,
    ).toBe('back');
  });

  it('os cinco estados de 429 são distintos entre si', () => {
    const kinds = [quota('acquisition'), quota('regeneration'), quota('session'), rateLimit, null].map(
      (tooManyRequests) =>
        classifyGenerationDegradedState(failure('enqueue', 429, { tooManyRequests })).kind,
    );
    expect(new Set(kinds).size).toBe(5);
  });
});

describe('atalho de teste força cada 429 e o mobile classifica no balde certo (#510)', () => {
  it.each([
    ['burst', 'rate-limit', 'generation.error.rateLimited'],
    ['session', 'quota-session', 'generation.error.quotaSession'],
    ['acquisition', 'quota-acquisition', 'generation.error.quotaAcquisition'],
    ['regeneration', 'quota-regeneration', 'generation.error.quotaRegeneration'],
  ] as const)('corpo forçado "%s" vira o estado "%s"', (forcedKind, expectedKind, expectedBodyKey) => {
    const forcedBody = GENERATION_FORCED_THROTTLE_BODIES[forcedKind];
    const tooManyRequests = classifyGenerationTooManyRequests(forcedBody);
    expect(tooManyRequests).not.toBeNull();

    const state = classifyGenerationDegradedState(failure('enqueue', 429, { tooManyRequests }));
    expect(state.kind).toBe(expectedKind);
    expect(state.bodyKey).toBe(expectedBodyKey);
  });

  it('os quatro corpos forçados produzem quatro baldes DISTINTOS — nenhum colapsa no genérico', () => {
    const kinds = GENERATION_FORCE_THROTTLE_KINDS.map((forcedKind) => {
      const tooManyRequests = classifyGenerationTooManyRequests(
        GENERATION_FORCED_THROTTLE_BODIES[forcedKind],
      );
      return classifyGenerationDegradedState(failure('enqueue', 429, { tooManyRequests })).kind;
    });

    expect(kinds).not.toContain('too-many-requests');
    expect(new Set(kinds).size).toBe(4);
  });
});

describe('classifyGenerationDegradedState — falha de pipeline e da foto (#344)', () => {
  it.each([
    ['guard_no_pet', 'no-pet', 'generation.error.guard.noPet'],
    ['guard_human_subject', 'human-subject', 'generation.error.guard.humanSubject'],
    ['guard_multiple_pets', 'multiple-pets', 'generation.error.guard.multiplePets'],
    ['guard_pet_not_identifiable', 'not-identifiable', 'generation.error.guard.notIdentifiable'],
  ] as const)(
    '%s vira estado da foto com fala própria e saída "manda outra"',
    (jobErrorCode, reason, bodyKey) => {
      const state = classifyGenerationDegradedState(failure('job', null, { jobErrorCode }));
      expect(state.kind).toBe('job-photo');
      expect(state.guidedRetryReason).toBe(reason);
      expect(state.bodyKey).toBe(bodyKey);
      expect(state.primaryAction).toBe('choose-photo');
    },
  );

  it.each(['generation_failed', 'qc_missing_alpha', 'qc_retry_budget_exhausted'] as const)(
    '%s vira contratempo do pipeline, com retry',
    (jobErrorCode) => {
      const state = classifyGenerationDegradedState(failure('job', null, { jobErrorCode }));
      expect(state.kind).toBe('job-pipeline');
      expect(state.primaryAction).toBe('retry');
      expect(state.guidedRetryReason).toBeNull();
      expect(state.bodyKey).toBe('generation.error.job');
    },
  );

  it('código de job desconhecido (cliente publicado, código novo) degrada sem quebrar', () => {
    const state = classifyGenerationDegradedState(failure('job', null, { jobErrorCode: null }));
    expect(state.kind).toBe('job-pipeline');
  });

  it('timeout/queda de rede no poll continua sendo estado desenhado em banner', () => {
    const state = classifyGenerationDegradedState(failure('poll', null));
    expect(state.kind).toBe('network');
    expect(state.presentation).toBe('banner');
    expect(state.bodyKey).toBe('generation.error.network');
  });
});

describe('classifyRatingDegradedState — o 429 do rating (#344)', () => {
  it('extrai o status do RatingRequestError, e só dele', () => {
    expect(ratingFailureStatus(new RatingRequestError(429, 'rating falhou (429)'))).toBe(429);
    expect(ratingFailureStatus(new Error('Network request failed'))).toBeNull();
    expect(ratingFailureStatus(undefined)).toBeNull();
  });

  it('429 no rating lê como o mesmo tipo de coisa que 429 na geração', () => {
    const state = classifyRatingDegradedState(429);
    expect(state.kind).toBe('too-many-requests');
    expect(state.bodyKey).toBe('rating.error.tooFast');
  });

  it.each([
    [401, 'unauthorized', 'generation.error.unauthorized'],
    [403, 'unauthorized', 'generation.error.unauthorized'],
    [400, 'invalid-photo', 'rating.error.generic'],
    [404, 'server', 'generation.error.server'],
    [500, 'server', 'generation.error.server'],
    [null, 'network', 'generation.error.network'],
  ] as const)('status %s vira estado desenhado, nunca string com status', (status, kind, bodyKey) => {
    const state = classifyRatingDegradedState(status);
    expect(state.kind).toBe(kind);
    expect(state.bodyKey).toBe(bodyKey);
  });

  it('todo status possível resolve pra uma chave de copy que existe nos dois locales', () => {
    for (const status of [null, 400, 401, 403, 404, 418, 429, 500, 503]) {
      const { bodyKey } = classifyRatingDegradedState(status);
      expect(typeof copyAt('pt', bodyKey)).toBe('string');
      expect(typeof copyAt('en', bodyKey)).toBe('string');
    }
  });
});

function copyAt(locale: 'pt' | 'en', key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined,
      resources[locale].translation,
    );
}

describe('cercas de copy do degradado (#344)', () => {
  const keys = [...generationDegradedCopyKeys(), ...ratingDegradedCopyKeys()];

  it('cobre todos os estados degradados declarados', () => {
    expect(GENERATION_DEGRADED_KINDS.length).toBe(11);
    expect(keys.length).toBeGreaterThanOrEqual(GENERATION_DEGRADED_KINDS.length);
  });

  it.each(['pt', 'en'] as const)('toda chave do degradado resolve em %s', (locale) => {
    for (const key of keys) {
      expect(typeof copyAt(locale, key)).toBe('string');
    }
  });

  const promisedTimeInDigits = /\d+\s*(s\b|seg|min|hor|hour|day|dia)/i;

  const promisedTimeInWords =
    /(manh[ãa]|morning|tomorrow|tonight|hoje à noite|madrugada|meia[- ]?noite|midnight|meia[- ]hora|half an hour|minutinho|segundinho|instantinho|\bum minuto\b|\buma hora\b|\bum dia\b|\buma semana\b|\ba minute\b|\ban hour\b|\ba day\b|\ba week\b|next week|pr[óo]xima semana)/i;

  it('nenhuma fala do degradado promete tempo de retorno (spec-06 §10.4, lei 2)', () => {
    for (const locale of ['pt', 'en'] as const) {
      for (const key of keys) {
        const copy = String(copyAt(locale, key));
        expect(copy).not.toMatch(promisedTimeInDigits);
        expect(copy).not.toMatch(promisedTimeInWords);
      }
    }
  });

  it('a cerca de tempo pega promessa em palavras, e deixa passar o hedge vago que já publicamos', () => {
    for (const promise of [
      'Volta amanhã cedo, em meia hora eu tô de volta.',
      'Come back tomorrow, I need half an hour.',
      'Só um minutinho e eu volto.',
    ]) {
      expect(promise).not.toMatch(promisedTimeInDigits);
      expect(promise).toMatch(promisedTimeInWords);
    }
    for (const hedge of [
      'Volta daqui a pouco que eu tento de novo.',
      'Volta mais tarde que eu faço o teu.',
      'Tenta de novo em instantes.',
      'Espera um pouquinho e toca de novo.',
      "Come back in a bit and I'll try again.",
      "I drew so much the ink ran out. Come back later and I'll do yours.",
    ]) {
      expect(hedge).not.toMatch(promisedTimeInDigits);
      expect(hedge).not.toMatch(promisedTimeInWords);
    }
  });

  it('nenhuma fala do degradado vaza vocabulário cru do wire', () => {
    const rawWire = /statusCode|ThrottlerException|Too Many Requests|_quota_exhausted|guard_|429/i;
    for (const locale of ['pt', 'en'] as const) {
      for (const key of keys) {
        expect(String(copyAt(locale, key))).not.toMatch(rawWire);
      }
    }
  });
});
