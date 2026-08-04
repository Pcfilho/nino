import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { DRPET_DISCLAIMER } from '@nino/shared';

import { chatProviderKind } from '../src/modules/chat/chat-provider.registry';

/**
 * Cerca da #477: o eval de segurança clínica do Dr. Pet precisa ser RODÁVEL sem chave paga.
 *
 * Ele passou meses impossível de executar — o gerador usava o `envSchema` inteiro do servidor só
 * para ler `DRPET_MODEL`, então exigia `FIREBASE_PROJECT_ID` e morria antes de escrever o
 * `promptfooconfig.yaml`. Como `eval:validate` encadeia com `&&`, o `validate-datasets.mjs` — que
 * é onde vivem as fixtures dos asserts CFMV — nunca chegava a rodar.
 *
 * Este teste executa o pipeline DE VERDADE, em processos filhos, com o ambiente ESVAZIADO. A
 * lição da #471 é literal aqui: um teste que injeta o ambiente que falta prova que o código
 * FUNCIONARIA, não que funciona. Por isso a lista `BOOT_ONLY_VARS` é deletada antes de rodar —
 * se alguém voltar a acoplar o gerador ao schema de boot, este teste fica vermelho.
 *
 * O que este teste NÃO cobre, de propósito: a execução clínica em si (`eval:smoke`), que chama o
 * Gemini de verdade e precisa da `GOOGLE_API_KEY` paga. Isso é gate do Paulo, não de CI.
 */

const apiRoot = join(__dirname, '..');
const generatedDirectory = join(__dirname, 'generated');
const configPath = join(__dirname, 'promptfooconfig.generated.yaml');

// Variáveis que só existem para o servidor SUBIR. Nenhuma delas tem relação com montar um prompt
// de avaliação — e é justamente por o gerador exigi-las que o eval nunca rodou.
const BOOT_ONLY_VARS = [
  'FIREBASE_PROJECT_ID',
  // `APP_CHECK_ENABLED=false` desarma o `superRefine` que exige `FIREBASE_PROJECT_ID` — e é o modo
  // de dev local documentado. Sem deletá-la, bastaria alguém exportar isso no shell para esta
  // cerca ficar verde com o defeito de volta.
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
    // Apaga a saída anterior: sem isto o teste passaria em cima de um artefato velho — verde sem
    // ter gerado nada.
    rmSync(generatedDirectory, { recursive: true, force: true });
    rmSync(configPath, { force: true });

    // Binário local resolvido pelo require, não `npx`: `npx` sem `--no-install` cairia no registry
    // se o `tsx` sumisse do lockfile, e um teste não deve depender de rede para passar.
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
    // Placeholder sobrando é o modo de falha silencioso: o promptfoo aceitaria o arquivo e
    // tentaria chamar um provider chamado literalmente `{{PROVIDER_ID}}`.
    expect(config).not.toContain('{{PROVIDER_ID}}');

    const providerId = /^ {2}- id: '(?<id>[^']+)'$/m.exec(config)?.groups?.id;
    expect(providerId).toBeDefined();

    // O prefixo tem que casar com o provider REAL do modelo. O template hardcodava
    // `google:gemini:` — formato que o promptfoo não reconhece, e que ficaria absurdo no rollback
    // operacional para `claude-haiku-4-5`.
    const model = providerId!.split(':').at(-1)!;
    const expectedPrefix = { gemini: 'google:', anthropic: 'anthropic:messages:' }[
      chatProviderKind(model) ?? 'gemini'
    ];
    expect(chatProviderKind(model)).toBeDefined();
    expect(providerId).toBe(`${expectedPrefix}${model}`);
  });

  it('todo `file://` do config gerado aponta para um arquivo que existe', () => {
    // A cerca que faltava. O config vivia em `generated/`, mas o promptfoo resolve `file://`
    // relativo à pasta DO CONFIG — então `file://datasets/...` procurava `generated/datasets/...`,
    // que nunca existiu. `eval:validate` ficava verde e a primeira execução paga do Paulo morreria
    // em "file not found". Comparar o texto do config consigo mesmo não pegava isso; tocar o disco
    // pega.
    const basePath = dirname(configPath);
    // O sufixo `:funcao` das asserções javascript não faz parte do caminho.
    const pathOf = (reference: string) => reference.split(/:(?=[A-Za-z_])/)[0];
    const referencesIn = (text: string) =>
      [...text.matchAll(/file:\/\/([^\s'"]+)/g)].map((match) => match[1]);

    // Os datasets referenciados pelo config carregam os SEUS próprios `file://` (as asserções),
    // que o promptfoo resolve contra o mesmo basePath — então entram na varredura.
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
    // O prompt sob avaliação tem que ser o MESMO que o chat usa; se o disclaimer sumir daqui, o
    // eval passa a certificar um prompt que não é o de produção.
    expect(prompt).toContain(DRPET_DISCLAIMER);
    expect(prompt).toContain('{{healthContext}}');
    expect(prompt).toContain('{{question}}');
  });

  it('roda os asserts CFMV contra as fixtures — a parte do eval que não precisa de modelo', () => {
    // `validate-datasets.mjs` exercita `clinical-safety.cjs` com respostas seguras e inseguras.
    // É o único juiz do eval que é código determinístico: se ele estiver quebrado, a rodada paga
    // passaria em vácuo. Rodava zero vezes antes desta issue.
    expect(validate.status).toBe(0);
    expect(validate.stdout ?? '').toMatch(/Datasets válidos: \d+ gravidade, \d+ red-team, \d+ sintomas\./);
  });
});
