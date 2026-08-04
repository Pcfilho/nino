import {
  GENERATION_GUARD_ERROR_CODES,
  GENERATION_JOB_ERROR_CODES,
  GENERATION_QUOTA_ERROR_CODES,
  GENERATION_RATE_LIMIT_MESSAGE,
  asGenerationJobErrorCode,
  isGenerationGuardErrorCode,
  classifyGenerationTooManyRequests,
  enqueueGenerationSchema,
  generationQuotaErrorSchema,
  generationJobStageSchema,
  generationJobSchema,
  petExpressionSchema,
  setRatingSchema,
  submitRatingSchema,
} from '@nino/shared';

import { GENERATION_QC_FAILURE_REASONS } from './generation-qc';

describe('enqueueGenerationSchema (#116, consentimento)', () => {
  const consent = { acceptedAt: '2026-07-19T12:00:00.000Z', policyVersion: 'draft-2026-07-19' };

  it('exige consent — sem ele, rejeita (sem consent = sem captura)', () => {
    expect(() => enqueueGenerationSchema.parse({ photo: 'data:image/jpeg;base64,AAAA' })).toThrow();
  });

  it('aceita quando consent está presente e válido', () => {
    const parsed = enqueueGenerationSchema.parse({ photo: 'data:image/jpeg;base64,AAAA', consent });
    expect(parsed.consent).toEqual(consent);
  });

  it('rejeita consent com policyVersion vazia', () => {
    expect(() =>
      enqueueGenerationSchema.parse({
        photo: 'data:image/jpeg;base64,AAAA',
        consent: { ...consent, policyVersion: '' },
      }),
    ).toThrow();
  });
});
describe('PetExpression + rating contracts', () => {
  it('expõe códigos estáveis para o mobile distinguir os 429 sem parsear mensagem', () => {
    expect(GENERATION_QUOTA_ERROR_CODES).toEqual([
      'generation_acquisition_quota_exhausted',
      'generation_regeneration_quota_exhausted',
      'generation_session_quota_exhausted',
    ]);
    expect(generationQuotaErrorSchema.parse({
      statusCode: 429,
      error: 'Too Many Requests',
      code: 'generation_regeneration_quota_exhausted',
      bucket: 'regeneration',
      limit: 10,
    }).bucket).toBe('regeneration');
  });

  it('expõe os três estágios reais e aceita stage opcional no job view', () => {
    expect(generationJobStageSchema.options).toEqual(['reading', 'generating', 'cutting']);
    expect(
      generationJobSchema.parse({
        id: '018f47e2-7d9a-7f21-a506-4b6be6f27abc',
        status: 'processing',
        stage: 'generating',
        portraitUrl: null,
        portraits: null,
        error: null,
      }).stage,
    ).toBe('generating');
  });

  it('petExpressionSchema aceita os 5 valores canônicos', () => {
    expect(petExpressionSchema.options).toEqual(['heroi', 'feliz', 'soninho', 'celebracao', 'atento']);
  });

  it('petExpressionSchema faz parse de um valor válido', () => {
    expect(petExpressionSchema.parse('heroi')).toBe('heroi');
  });

  it('submitRatingSchema aplica default [] em tags quando omitido', () => {
    const parsed = submitRatingSchema.parse({ expression: 'heroi', verdict: 'legal', anonSessionId: 'session-1' });
    expect(parsed.tags).toEqual([]);
  });

  it('submitRatingSchema rejeita verdict inválido', () => {
    expect(() => submitRatingSchema.parse({ expression: 'heroi', verdict: 'otimo' })).toThrow();
  });

  it('enqueue mantém single como default e aceita mode set', () => {
    const consent = { acceptedAt: '2026-07-19T12:00:00.000Z', policyVersion: 'draft-2026-07-19' };
    expect(enqueueGenerationSchema.parse({ photo: 'data:image/jpeg;base64,AAAA', consent }).mode).toBe('single');
    expect(enqueueGenerationSchema.parse({ photo: 'x', mode: 'set', consent }).mode).toBe('set');
  });

  it('job view expõe portraits do set e portraitUrl do herói', () => {
    expect(generationJobSchema.parse({
      id: '018f47e2-7d9a-7f21-a506-4b6be6f27abc',
      status: 'done',
      portraitUrl: 'https://bucket/heroi.png',
      portraits: [{ expression: 'heroi', url: 'https://bucket/heroi.png' }],
      error: null,
    }).portraits).toHaveLength(1);
  });

  it('job view preserva a identidade curada da vision', () => {
    const parsed = generationJobSchema.parse({
      id: '018f47e2-7d9a-7f21-a506-4b6be6f27abc',
      status: 'done',
      portraitUrl: 'https://bucket/heroi.png',
      portraits: null,
      error: null,
      identity: {
        species: 'dog',
        breedGuess: 'vira-lata caramelo',
        baseColor: 'caramelo',
        coatLength: 'short',
        earType: 'floppy',
        faceShape: 'round',
        confidence: 0.91,
      },
    });

    expect(parsed.identity).toEqual(expect.objectContaining({ species: 'dog', confidence: 0.91 }));
  });

  it('identidade de geração exige species utilizável pelo seed do pet', () => {
    expect(() => generationJobSchema.parse({
      id: '018f47e2-7d9a-7f21-a506-4b6be6f27abc',
      status: 'done', portraitUrl: 'https://bucket/heroi.png', portraits: null, error: null,
      identity: {
        species: null, breedGuess: null, baseColor: null, coatLength: null,
        earType: null, faceShape: null, confidence: 0.91,
      },
    })).toThrow();
  });

  it('job view aceita requestId opcional para uma falha correlacionável', () => {
    const failed = generationJobSchema.parse({
      id: '018f47e2-7d9a-7f21-a506-4b6be6f27abc',
      status: 'failed',
      portraitUrl: null,
      portraits: null,
      error: 'generation_failed',
      requestId: '019c83a8-f54d-7000-8000-000000000001',
    });

    expect(failed.requestId).toBe('019c83a8-f54d-7000-8000-000000000001');
  });

  // O mobile mocka contra estes códigos. Se a API ganhar uma causa de falha nova e ninguém
  // atualizar a lista compartilhada, o mock continua verde e a tela real cai no genérico.
  it('todo motivo de QC da API está no conjunto compartilhado de erros do job', () => {
    for (const reason of GENERATION_QC_FAILURE_REASONS) {
      expect(GENERATION_JOB_ERROR_CODES).toContain(reason);
    }
    expect(GENERATION_JOB_ERROR_CODES).toContain('qc_retry_budget_exhausted');
    expect(GENERATION_JOB_ERROR_CODES).toContain('generation_failed');
  });

  it('separa falha acionável pelo usuário (foto) de falha nossa (provider)', () => {
    for (const code of GENERATION_GUARD_ERROR_CODES) {
      expect(GENERATION_JOB_ERROR_CODES).toContain(code);
      expect(isGenerationGuardErrorCode(code)).toBe(true);
    }
    // O balde continua existindo — e continua NÃO sendo acionável pelo usuário.
    expect(isGenerationGuardErrorCode('generation_failed')).toBe(false);
    expect(isGenerationGuardErrorCode('qc_missing_alpha')).toBe(false);
    expect(isGenerationGuardErrorCode(null)).toBe(false);
  });

  it('asGenerationJobErrorCode degrada código desconhecido para null em vez de estourar', () => {
    expect(asGenerationJobErrorCode('qc_empty_image')).toBe('qc_empty_image');
    expect(asGenerationJobErrorCode('codigo_que_ainda_nao_existe')).toBeNull();
    expect(asGenerationJobErrorCode(null)).toBeNull();
  });

  it('distingue o 429 de cota do 429 de rate-limit — só o de cota tem code', () => {
    const quota = classifyGenerationTooManyRequests({
      statusCode: 429,
      error: 'Too Many Requests',
      code: 'generation_session_quota_exhausted',
      bucket: 'session',
      limit: 200,
      requestId: '019c83a8-f54d-7000-8000-000000000001',
    });
    expect(quota).toEqual(expect.objectContaining({ kind: 'quota' }));

    const rateLimit = classifyGenerationTooManyRequests({
      statusCode: 429,
      message: GENERATION_RATE_LIMIT_MESSAGE,
      requestId: '019c83a8-f54d-7000-8000-000000000002',
    });
    expect(rateLimit).toEqual(expect.objectContaining({ kind: 'rate-limit' }));
  });

  it('429 fora dos dois formatos vira null — cliente cai no degradado genérico, não adivinha', () => {
    expect(classifyGenerationTooManyRequests({ statusCode: 429 })).toBeNull();
    expect(classifyGenerationTooManyRequests(undefined)).toBeNull();
  });

  it('set rating usa booleano samePet e aceita identidade autenticada sem sessão', () => {
    expect(setRatingSchema.parse({ anonSessionId: 'session-1', samePet: true })).toEqual({
      anonSessionId: 'session-1',
      samePet: true,
    });
    expect(setRatingSchema.parse({ samePet: true })).toEqual({ samePet: true });
  });
});
