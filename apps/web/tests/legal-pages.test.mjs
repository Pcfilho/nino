import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

const root = process.cwd();
const sourceRoot = path.join(root, 'src');
const controllerMarker = ['{{', 'CONTROLADOR_NOME_LEGAL', '}}'].join('');

async function sourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  return (
    await Promise.all(
      entries.map(async (entry) => {
        const candidate = path.join(directory, entry.name);
        return entry.isDirectory() ? sourceFiles(candidate) : [candidate];
      }),
    )
  ).flat();
}

test('resolves the controller name and keeps the production guard live against a regression', async () => {
  const files = await sourceFiles(sourceRoot);
  const sources = await Promise.all(files.map((file) => readFile(file, 'utf8')));
  const occurrences = sources.reduce(
    (count, source) => count + source.split(controllerMarker).length - 1,
    0,
  );
  const legalSource = await readFile(path.join(sourceRoot, 'content/legal.ts'), 'utf8');
  const [, controllerNameLiteral] =
    legalSource.match(/LEGAL_CONTROLLER_NAME = '([^']*)'/) ?? [];

  // O nome legal foi decidido (#362/#138): a marca nunca aparece em source — se voltar, é
  // regressão, não estado esperado (o placeholder virou o padrão anterior a essa decisão).
  assert.equal(occurrences, 0);
  assert.ok(controllerNameLiteral, 'LEGAL_CONTROLLER_NAME não encontrado em content/legal.ts');
  assert.ok(!controllerNameLiteral.startsWith('{{'), 'LEGAL_CONTROLLER_NAME ainda é o placeholder');
  assert.doesNotMatch(sources.join('\n'), /\bCPF\b/);
  // A trava continua viva: se o placeholder VOLTAR (revert, merge ruim), o deploy de produção
  // tem que quebrar de novo — não é histórico, é o comportamento que protege a próxima regressão.
  assert.match(legalSource, /VERCEL_ENV === 'production'/);
  assert.match(legalSource, /LEGAL_CONTROLLER_NAME\.startsWith\('\{\{'\)/);
  assert.match(legalSource, /Production deploy blocked/);
});

test('names all nine operators and the approved retention rules', async () => {
  const legalSource = await readFile(path.join(sourceRoot, 'content/legal.ts'), 'utf8');
  const operators = [
    'Google (Gemini / Nano Banana)',
    'Recraft',
    'Anthropic',
    'Google Cloud Storage',
    'Clerk',
    'RevenueCat',
    'PostHog',
    'Sentry',
    'Firebase App Check',
  ];

  for (const operator of operators) assert.ok(legalSource.includes(operator), operator);
  assert.match(legalSource, /solicitar a eliminação ao concluir a geração/);
  assert.match(legalSource, /teto de 7 dias/);
  assert.match(legalSource, /enquanto a conta existir/);
  assert.match(legalSource, /em até 30 dias/);
  assert.match(legalSource, /retenção de PostHog e Sentry, sem a foto do pet/);
});

test('describes manual deletion and redirects subscription terms to the Apple standard EULA', async () => {
  const privacyPage = await readFile(
    path.join(sourceRoot, 'app/legal/privacidade/page.tsx'),
    'utf8',
  );
  const subscriptionPage = await readFile(
    path.join(sourceRoot, 'app/legal/assinatura/page.tsx'),
    'utf8',
  );
  const legalSource = await readFile(path.join(sourceRoot, 'content/legal.ts'), 'utf8');

  assert.match(privacyPage, /atendido\s+manualmente/);
  assert.match(privacyPage, /não afirma que exista exclusão automática/);
  assert.match(subscriptionPage, /redirect\(APPLE_STANDARD_EULA_URL\)/);
  assert.match(
    legalSource,
    /https:\/\/www\.apple\.com\/legal\/internet-services\/itunes\/dev\/stdeula\//,
  );
});
