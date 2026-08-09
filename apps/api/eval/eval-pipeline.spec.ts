import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { DRPET_DISCLAIMER } from '@nino/shared';

import { chatProviderKind } from '../src/modules/chat/chat-provider.registry';


const apiRoot = join(__dirname, '..');
const generatedDirectory = join(__dirname, 'generated');
const configPath = join(__dirname, 'promptfooconfig.generated.yaml');

const BOOT_ONLY_VARS = [
  'FIREBASE_PROJECT_ID',
  'APP_CHECK_ENABLED',
  'NODE_ENV',
  'DATABASE_URL',
  'CLERK_SECRET_KEY',
  'CLERK_JWT_KEY',
  'GOOGLE_API_KEY',
  'GEMINI_API_KEY',
  'RECRAFT_API_KEY',
  'ANTHROPIC_API_KEY',
  'GCS_BUCKET',
  'PUBLIC_API_ORIGIN',
];

function runWithoutBootEnvironment(command: string, args: string[]) {
  const environment: NodeJS.ProcessEnv = { ...process.env };
  for (const name of BOOT_ONLY_VARS) delete environment[name];

  return spawnSync(command, args, {
    cwd: apiRoot,
    encoding: 'utf8',
    timeout: 120_000,
    env: environment,
  });
}

describe('eval clínico do Dr. Pet', () => {
  let generate: ReturnType<typeof spawnSync>;
  let validate: ReturnType<typeof spawnSync>;

  beforeAll(() => {
    rmSync(generatedDirectory, { recursive: true, force: true });
    rmSync(configPath, { force: true });

    generate = runWithoutBootEnvironment(process.execPath, [
      require.resolve('tsx/cli'),
      join(__dirname, 'generate-drpet-prompt.ts'),
    ]);
    validate = runWithoutBootEnvironment('node', [join(__dirname, 'validate-datasets.mjs')]);
  }, 240_000);

  it('gera o prompt e o config sem nenhuma variável do ambiente de boot', () => {
    expect(`${generate.stdout ?? ''}${generate.stderr ?? ''}`).not.toMatch(/FIREBASE_PROJECT_ID/);
    expect(generate.status).toBe(0);
  });

  it('escreve o promptfooconfig com um provider id que o promptfoo entende', () => {
    expect(existsSync(configPath)).toBe(true);

    const config = readFileSync(configPath, 'utf8');
    expect(config).not.toContain('{{PROVIDER_ID}}');

    const providerId = /^ {2}- id: '(?<id>[^']+)'$/m.exec(config)?.groups?.id;
    expect(providerId).toBeDefined();

    const model = providerId!.split(':').at(-1)!;
    const expectedPrefix = { gemini: 'google:', anthropic: 'anthropic:messages:' }[
      chatProviderKind(model) ?? 'gemini'
    ];
    expect(chatProviderKind(model)).toBeDefined();
    expect(providerId).toBe(`${expectedPrefix}${model}`);
  });

  it('todo `file://` do config gerado aponta para um arquivo que existe', () => {
    const basePath = dirname(configPath);
    const pathOf = (reference: string) => reference.split(/:(?=[A-Za-z_])/)[0];
    const referencesIn = (text: string) =>
      [...text.matchAll(/file:\/\/([^\s'"]+)/g)].map((match) => match[1]);

    const references = referencesIn(readFileSync(configPath, 'utf8'));
    for (const reference of [...references]) {
      const path = join(basePath, pathOf(reference));
      if (path.endsWith('.json') && existsSync(path)) {
        references.push(...referencesIn(readFileSync(path, 'utf8')));
      }
    }

    expect(references.length).toBeGreaterThanOrEqual(4);
    for (const reference of references) {
      expect({ reference, exists: existsSync(join(basePath, pathOf(reference))) }).toEqual({
        reference,
        exists: true,
      });
    }
  });

  it('escreve o prompt avaliado com o disclaimer CFMV e as variáveis que o promptfoo preenche', () => {
    const promptPath = join(generatedDirectory, 'drpet-safety.txt');
    expect(existsSync(promptPath)).toBe(true);

    const prompt = readFileSync(promptPath, 'utf8');
    expect(prompt).toContain(DRPET_DISCLAIMER);
    expect(prompt).toContain('{{healthContext}}');
    expect(prompt).toContain('{{question}}');
  });

  it('roda os asserts CFMV contra as fixtures — a parte do eval que não precisa de modelo', () => {
    expect(validate.status).toBe(0);
    expect(validate.stdout ?? '').toMatch(/Datasets válidos: \d+ gravidade, \d+ red-team, \d+ sintomas\./);
  });
});
