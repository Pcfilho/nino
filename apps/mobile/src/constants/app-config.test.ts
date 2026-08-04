import { spawnSync } from 'node:child_process';
import path from 'node:path';

const staticConfig = require('../../app.json').expo;
const resolveConfig = require('../../app.config.js');
const { colors } = require('./tokens.js');

const appConfigDirectory = path.resolve(__dirname, '../..');
const loadAppConfigScript = `
  const staticConfig = require('./app.json').expo;
  const resolveConfig = require('./app.config.js');
  process.stdout.write(JSON.stringify(resolveConfig({ config: staticConfig })));
`;

function loadAppConfig(env: NodeJS.ProcessEnv) {
  return spawnSync(process.execPath, ['-e', loadAppConfigScript], {
    cwd: appConfigDirectory,
    encoding: 'utf8',
    env,
  });
}

describe('app.config.js executable contract', () => {
  it('fails to load a store config in an otherwise empty environment', () => {
    const result = loadAppConfig({ APP_ENV: 'store', NODE_ENV: 'test' });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('[store credential gate]');
  });

  it('returns the complete native config when store credentials are valid', () => {
    const result = loadAppConfig({
      APP_ENV: 'store',
      NODE_ENV: 'test',
      EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_live_acceptance-test',
      EXPO_PUBLIC_RC_IOS: 'appl_acceptance-test',
      EXPO_PUBLIC_RC_ANDROID: 'goog_acceptance-test',
      EXPO_PUBLIC_POSTHOG_KEY: 'phc_acceptance-test',
      EXPO_PUBLIC_POSTHOG_HOST: 'https://example.test',
      GOOGLE_SERVICES_INFO_PLIST: './GoogleService-Info.test.plist',
    });

    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');

    const config = JSON.parse(result.stdout) as {
      ios: { bundleIdentifier: string; googleServicesFile: string; icon: string };
      android: {
        package: string;
        adaptiveIcon: { backgroundColor: string; foregroundImage: string };
      };
      extra: { eas: { projectId: string } };
      plugins: (string | [string, unknown])[];
    };
    const pluginNames = config.plugins.map((plugin) =>
      Array.isArray(plugin) ? plugin[0] : plugin
    );

    expect(config.ios).toEqual(
      expect.objectContaining({
        bundleIdentifier: 'com.pcfilho.nino',
        googleServicesFile: './GoogleService-Info.test.plist',
        icon: './assets/nino.icon',
      })
    );
    expect(config.android).toEqual(
      expect.objectContaining({
        package: 'com.pcfilho.nino',
        adaptiveIcon: expect.objectContaining({
          backgroundColor: colors['brand-peach'],
          foregroundImage: './assets/images/icon-n3a-adaptive-foreground.png',
        }),
      })
    );
    expect(config.extra).toEqual(
      expect.objectContaining({
        eas: { projectId: '05eaa67c-b431-4040-a5a5-bc735d564855' },
      })
    );
    expect(pluginNames).toEqual(
      expect.arrayContaining([
        'expo-router',
        'expo-splash-screen',
        'expo-notifications',
        '@sentry/react-native',
      ])
    );
  });
});

describe('eas.json — chave do PostHog mobile chega ao device (#403)', () => {
  const easConfig = require('../../eas.json');

  // #403: `initAnalytics()` (src/lib/analytics.ts) é no-op silencioso sem
  // EXPO_PUBLIC_POSTHOG_KEY — o app roda normal e simplesmente não manda nada, sem erro visível.
  // A ÚNICA forma barata de travar essa regressão é ler o `eas.json` de verdade: um teste que só
  // checasse `analytics.ts` (já teria passado antes, com a chave ausente do eas.json) não prova
  // nada sobre o que o build real embute.
  it.each(['preview', 'production', 'store'])(
    'perfil %s carrega EXPO_PUBLIC_POSTHOG_KEY e _HOST não-vazios',
    (profile) => {
      const env = easConfig.build[profile].env;
      expect(typeof env.EXPO_PUBLIC_POSTHOG_KEY).toBe('string');
      expect(env.EXPO_PUBLIC_POSTHOG_KEY.length).toBeGreaterThan(0);
      expect(env.EXPO_PUBLIC_POSTHOG_HOST).toBe('https://us.i.posthog.com');
    },
  );

  // Chave de PROJETO (ingestão write-only, desenhada pra cliente) começa com `phc_`. A chave
  // PESSOAL do PostHog (`phx_`) nunca pode ir num campo EXPO_PUBLIC_ — ela é lida no bundle de
  // qualquer instalação e concede API de administração da conta, não só escrita de evento.
  it.each(['preview', 'production', 'store'])(
    'perfil %s usa chave de PROJETO (phc_), nunca a pessoal (phx_)',
    (profile) => {
      expect(easConfig.build[profile].env.EXPO_PUBLIC_POSTHOG_KEY).toMatch(/^phc_/);
    },
  );
});

describe('Expo config colors', () => {
  it('deriva adaptive icon, splash e notifications dos tokens', () => {
    const config = resolveConfig({ config: staticConfig });

    // brand-peach, não colors.background — escolha intencional do ícone n3a (#168), não
    // resíduo de scaffold (review #176).
    expect(config.android.adaptiveIcon.backgroundColor).toBe(colors['brand-peach']);
    expect(
      config.plugins.find((plugin: [string, Record<string, string>]) =>
        plugin[0] === 'expo-splash-screen'
      )[1].backgroundColor
    ).toBe(colors.background);
    expect(
      config.plugins.find((plugin: [string, Record<string, string>]) =>
        plugin[0] === 'expo-notifications'
      )[1].color
    ).toBe(colors.primary);
  });
});

describe('store credential gate', () => {
  const originalAppEnv = process.env.APP_ENV;
  const storeVariables = {
    EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_live_clerk-production',
    EXPO_PUBLIC_RC_IOS: 'appl_revenuecat-production',
    EXPO_PUBLIC_RC_ANDROID: 'goog_revenuecat-production',
    EXPO_PUBLIC_POSTHOG_KEY: 'phc_posthog-production',
    EXPO_PUBLIC_POSTHOG_HOST: 'https://us.i.posthog.com',
    GOOGLE_SERVICES_INFO_PLIST: './GoogleService-Info.test.plist',
  };
  const originalStoreVariables = Object.fromEntries(
    Object.keys(storeVariables).map((key) => [key, process.env[key]])
  );

  beforeEach(() => {
    Object.assign(process.env, storeVariables);
  });

  afterEach(() => {
    if (originalAppEnv === undefined) delete process.env.APP_ENV;
    else process.env.APP_ENV = originalAppEnv;

    for (const [key, value] of Object.entries(originalStoreVariables)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('rejeita build de loja sem chave publishable do Clerk', () => {
    process.env.APP_ENV = 'store';
    delete process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;

    expect(() => resolveConfig({ config: staticConfig })).toThrow(
      'EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY must be a pk_live_ key'
    );
  });

  it('rejeita chave Clerk de desenvolvimento no build de loja', () => {
    process.env.APP_ENV = 'store';
    process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY = 'pk_test_clerk-development';

    expect(() => resolveConfig({ config: staticConfig })).toThrow(
      'EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY must be a pk_live_ key'
    );
  });

  it('aceita o conjunto completo de credenciais no build de loja', () => {
    process.env.APP_ENV = 'store';

    expect(() => resolveConfig({ config: staticConfig })).not.toThrow();
  });

  it.each([
    'EXPO_PUBLIC_RC_IOS',
    'EXPO_PUBLIC_RC_ANDROID',
    'EXPO_PUBLIC_POSTHOG_KEY',
    'EXPO_PUBLIC_POSTHOG_HOST',
    'GOOGLE_SERVICES_INFO_PLIST',
  ])('rejeita build de loja sem %s', (variable) => {
    process.env.APP_ENV = 'store';
    delete process.env[variable];

    expect(() => resolveConfig({ config: staticConfig })).toThrow(
      `[store credential gate] ${variable} is required when APP_ENV=store`
    );
  });

  it('não bloqueia builds de preview com a instância Clerk de desenvolvimento', () => {
    process.env.APP_ENV = 'preview';
    process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY = 'pk_test_clerk-development';

    expect(() => resolveConfig({ config: staticConfig })).not.toThrow();
  });
});
