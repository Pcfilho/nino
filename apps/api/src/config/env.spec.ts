import { validateEnv } from './env';

describe('validateEnv App Check configuration', () => {
  it('accepts startup when App Check is enabled with FIREBASE_PROJECT_ID', () => {
    expect(
      validateEnv({ APP_CHECK_ENABLED: 'true', FIREBASE_PROJECT_ID: 'nino-production' }),
    ).toMatchObject({
      APP_CHECK_ENABLED: true,
      FIREBASE_PROJECT_ID: 'nino-production',
    });
  });

  it('rejects startup when App Check is enabled without FIREBASE_PROJECT_ID', () => {
    expect(() => validateEnv({ APP_CHECK_ENABLED: 'true' })).toThrow(
      'FIREBASE_PROJECT_ID is required when APP_CHECK_ENABLED=true',
    );
  });

  it('accepts startup when App Check is disabled without FIREBASE_PROJECT_ID', () => {
    expect(validateEnv({ APP_CHECK_ENABLED: 'false' })).toMatchObject({
      APP_CHECK_ENABLED: false,
    });
  });
});

describe('generation budget env', () => {
  it('aplica os defaults decididos preservando o teto global e a sessão', () => {
    const env = validateEnv({ APP_CHECK_ENABLED: 'false' });

    expect({
      global: env.GENERATION_DAILY_GLOBAL_LIMIT,
      acquisitionReserve: env.GENERATION_DAILY_ACQUISITION_RESERVE,
      regeneration: env.GENERATION_DAILY_REGENERATION_LIMIT,
      session: env.GENERATION_DAILY_SESSION_LIMIT,
    }).toEqual({ global: 25, acquisitionReserve: 15, regeneration: 10, session: 3 });
  });

  it('aceita uma política arbitrária por env sem depender dos valores default', () => {
    const env = validateEnv({
      APP_CHECK_ENABLED: 'false',
      GENERATION_DAILY_GLOBAL_LIMIT: '10',
      GENERATION_DAILY_ACQUISITION_RESERVE: '6',
      GENERATION_DAILY_REGENERATION_LIMIT: '4',
    });

    expect({
      global: env.GENERATION_DAILY_GLOBAL_LIMIT,
      acquisitionReserve: env.GENERATION_DAILY_ACQUISITION_RESERVE,
      regeneration: env.GENERATION_DAILY_REGENERATION_LIMIT,
    }).toEqual({ global: 10, acquisitionReserve: 6, regeneration: 4 });
  });

  it('rejeita configuração que deixa regeração invadir a reserva de aquisição', () => {
    expect(() => validateEnv({
      APP_CHECK_ENABLED: 'false',
      GENERATION_DAILY_GLOBAL_LIMIT: '10',
      GENERATION_DAILY_ACQUISITION_RESERVE: '6',
      GENERATION_DAILY_REGENERATION_LIMIT: '5',
    })).toThrow('must not exceed global limit minus acquisition reserve');
  });

  // #111: o default do balde Pro (20) NÃO abre headroom sozinho — com os defaults de
  // acquisitionReserve/regeneration (15/10) e o global default (25), a conta dá zero. Subir só
  // este número não muda nada em produção até o global subir junto (comentário no schema).
  it('define o teto do set completo Pro sem herdar o global por omissão', () => {
    const env = validateEnv({ APP_CHECK_ENABLED: 'false' });
    expect(env.GENERATION_DAILY_PRO_FULL_LIMIT).toBe(20);
  });
});

describe('validateEnv GENERATION_TEST_HOOKS_ENABLED (#510)', () => {
  // O atalho de teste que força cada 429 do funil só pode existir fora de produção — é um
  // gatilho de negação de serviço sob controle do cliente. Este bloco prova a metade que o
  // `generation-force-throttle.guard.spec.ts` NÃO consegue provar sozinho: que o boot inteiro
  // recusa a combinação perigosa, e não só que o guard se comporta bem quando alguém lembra de
  // configurar certo.
  it('default é false e o boot aceita normalmente', () => {
    expect(validateEnv({ APP_CHECK_ENABLED: 'false' }).GENERATION_TEST_HOOKS_ENABLED).toBe(false);
  });

  it('aceita ligado fora de produção (dev/test, onde o atalho existe pra valer)', () => {
    expect(
      validateEnv({ APP_CHECK_ENABLED: 'false', GENERATION_TEST_HOOKS_ENABLED: 'true' })
        .GENERATION_TEST_HOOKS_ENABLED,
    ).toBe(true);
  });

  it('recusa o boot em produção quando ligado — a trava importa mais que o atalho', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        APP_CHECK_ENABLED: 'true',
        FIREBASE_PROJECT_ID: 'nino-production',
        CLERK_JWT_KEY: 'test-public-key',
        PUBLIC_API_ORIGIN: 'https://api.nino.app',
        GENERATION_TEST_HOOKS_ENABLED: 'true',
      }),
    ).toThrow('generation test hooks are forbidden in production');
  });

  it('produção sem a env (o caminho real do Cloud Run hoje) continua subindo normalmente', () => {
    expect(
      validateEnv({
        NODE_ENV: 'production',
        APP_CHECK_ENABLED: 'true',
        FIREBASE_PROJECT_ID: 'nino-production',
        CLERK_JWT_KEY: 'test-public-key',
        PUBLIC_API_ORIGIN: 'https://api.nino.app',
      }).GENERATION_TEST_HOOKS_ENABLED,
    ).toBe(false);
  });
});

describe('Dr. Pet monetization defaults', () => {
  it('mantém os tiers do canon: Free 3/dia e Pro 30/dia', () => {
    const env = validateEnv({ APP_CHECK_ENABLED: 'false' });

    expect({
      free: env.DRPET_DAILY_MESSAGE_LIMIT_FREE,
      pro: env.DRPET_DAILY_MESSAGE_LIMIT_PRO,
    }).toEqual({ free: 3, pro: 30 });
  });
});

describe('storage emulator env', () => {
  // O default vazado (env.ts) sequestrava o GCS autenticado; a ausência do default fecha o
  // acidente, e estas regras fecham o deliberado — o SDK lê a var no construtor.
  const productionBase = {
    NODE_ENV: 'production',
    APP_CHECK_ENABLED: 'true',
    FIREBASE_PROJECT_ID: 'nino-production',
    CLERK_JWT_KEY: 'test-public-key',
    STORAGE_DRIVER: 'gcs',
    // Obrigatória em produção desde que se mediu o link de carteira nascendo em `localhost`.
    PUBLIC_API_ORIGIN: 'https://api.nino.app',
  };

  it('não materializa endpoint de emulador quando a var não é configurada', () => {
    expect(validateEnv({ ...productionBase }).STORAGE_EMULATOR_HOST).toBeUndefined();
  });

  it('rejeita o emulador em produção mesmo quando setado de propósito', () => {
    expect(() =>
      validateEnv({ ...productionBase, STORAGE_EMULATOR_HOST: 'http://localhost:4443' }),
    ).toThrow('storage emulator is forbidden in production');
  });

  it('aceita o emulador fora de produção, inclusive com host de serviço docker', () => {
    expect(
      validateEnv({ APP_CHECK_ENABLED: 'false', STORAGE_EMULATOR_HOST: 'http://fake-gcs:4443' })
        .STORAGE_EMULATOR_HOST,
    ).toBe('http://fake-gcs:4443');
  });

  it('rejeita endpoint sem esquema, que falharia só na primeira request', () => {
    expect(() =>
      validateEnv({ APP_CHECK_ENABLED: 'false', STORAGE_EMULATOR_HOST: 'localhost:4443' }),
    ).toThrow();
  });
});

describe('validateEnv DRPET_MODEL', () => {
  /**
   * Antes, `DRPET_MODEL` era `z.string()`: qualquer valor passava, o serviço subia inteiro e o
   * defeito só aparecia como 503 na primeira pergunta de um tutor ao Dr. Pet — lido como falha da
   * IA, não como configuração errada. Erro de config tem que matar o boot (#360).
   */
  it('recusa o boot com um ID que não está na allowlist do registry', () => {
    expect(() => validateEnv({ DRPET_MODEL: 'gemini-3.1-pro' })).toThrow();
  });

  it('aceita o default e mantém o rollback Anthropic disponível', () => {
    // APP_CHECK_ENABLED=false só para isolar este eixo: ligado, ele exige FIREBASE_PROJECT_ID.
    expect(validateEnv({ APP_CHECK_ENABLED: 'false' })).toMatchObject({
      DRPET_MODEL: 'gemini-3-flash-preview',
    });
    expect(
      validateEnv({ APP_CHECK_ENABLED: 'false', DRPET_MODEL: 'claude-haiku-4-5' }),
    ).toMatchObject({ DRPET_MODEL: 'claude-haiku-4-5' });
  });
});

describe('validateEnv PUBLIC_API_ORIGIN', () => {
  // O consumidor é UM: o link público da carteira de saúde do pet. Em produção a var não estava
  // setada no Cloud Run (medido em 2026-07-25) e o default de desenvolvimento vazava para o link
  // que o tutor recebe — QR apontando para `http://localhost:8080`, que nunca abriria. Mesmo
  // defeito do #402: default de dev que mata em silêncio quando chega em produção.
  const productionBase = {
    NODE_ENV: 'production',
    APP_CHECK_ENABLED: 'true',
    FIREBASE_PROJECT_ID: 'nino-production',
    CLERK_JWT_KEY: 'test-public-key',
  };

  it('recusa o boot em produção quando a var não é configurada (o default é localhost)', () => {
    expect(() => validateEnv({ ...productionBase })).toThrow(/PUBLIC_API_ORIGIN/);
  });

  it('recusa localhost em produção mesmo setado de propósito, em qualquer forma de loopback', () => {
    for (const origin of ['http://localhost:8080', 'https://127.0.0.1', 'https://0.0.0.0:8080']) {
      expect(() => validateEnv({ ...productionBase, PUBLIC_API_ORIGIN: origin })).toThrow(
        /PUBLIC_API_ORIGIN/,
      );
    }
  });

  it('exige https em produção: o token de compartilhamento viaja NA URL', () => {
    expect(() =>
      validateEnv({ ...productionBase, PUBLIC_API_ORIGIN: 'http://api.nino.app' }),
    ).toThrow('PUBLIC_API_ORIGIN must use https in production (the share token travels in the URL)');
  });

  it('aceita a origem pública de produção', () => {
    expect(
      validateEnv({ ...productionBase, PUBLIC_API_ORIGIN: 'https://nino-api-42b3z7n7mq-rj.a.run.app' })
        .PUBLIC_API_ORIGIN,
    ).toBe('https://nino-api-42b3z7n7mq-rj.a.run.app');
  });

  it('fora de produção o default continua valendo — dev não precisa de origem pública', () => {
    expect(validateEnv({ APP_CHECK_ENABLED: 'false' }).PUBLIC_API_ORIGIN).toBe('http://localhost:8080');
  });
});
