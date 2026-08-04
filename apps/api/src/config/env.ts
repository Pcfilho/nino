import { z } from 'zod';

import { CHAT_MODEL_IDS } from '../modules/chat/chat-provider.registry';

export { copyResolvedEnvironment, MANAGED_SECRET_ENV_NAMES, resolveSecretReferences } from './secrets';
export type { SecretManagerPort } from './secrets';

export const DEFAULT_GENERATION_VISION_MODEL = 'gemini-3-flash-preview';
export const DEFAULT_DRPET_MODEL = 'gemini-3-flash-preview';

// #491: teto de UMA tentativa de rede paga (Gemini vision/retrato + Recraft cutout). 45s é ~2x a
// latência de ponta a ponta MEDIDA em produção pra uma geração completa (foto→reveal ≈ 61s
// cobrindo vision+imagem+cutout em série, bug bash #506 de 2026-07-25) — generoso pra UMA chamada
// individual, e longe o bastante do default do undici (300s) que hoje deixa o pior caso do retry
// da #488 chegar a ~20min com um fetch pendurado.
export const DEFAULT_GENERATION_HTTP_TIMEOUT_MS = 45_000;
// #506: teto pra um job `processing` sem NENHUM sinal de vida (nem troca de estágio, nem
// conclusão — os dois tocam `updated_at`) virar `failed` no poll, em vez de girar pra sempre
// quando a instância do Cloud Run que o processava morre no meio do trabalho. Calculado com margem
// sobre o pior caso plausível JÁ COM os tetos da #491 no lugar: um cutout que esgota as 4
// tentativas fica preso ~4×45s + 9s de backoff ≈ 3min, e o retry de QC (`generation.service.ts`)
// pode rodar o pipeline inteiro DUAS vezes — ≈ 6-7min no total. 10min garante que só um job
// REALMENTE morto (instância reciclada, deploy no meio do processamento) cruza a linha.
export const DEFAULT_GENERATION_STALL_TIMEOUT_MS = 10 * 60_000;

// Definição ÚNICA do campo, consumida em dois lugares: pelo `envSchema` (boot do servidor) e pelo
// `drpetModelEnvSchema` abaixo. Duas declarações separadas divergiriam em silêncio — e o eval
// avaliaria um modelo diferente do que produção usa, que é exatamente o que ele existe para evitar.
const DRPET_MODEL_FIELD = z.enum(CHAT_MODEL_IDS).default(DEFAULT_DRPET_MODEL);

// Recorte mínimo para quem só precisa saber QUAL modelo o Dr. Pet usa, sem subir o servidor: o
// gerador do eval clínico (`eval/generate-drpet-prompt.ts`). Ele usava o `envSchema` inteiro e por
// isso exigia `FIREBASE_PROJECT_ID`, `DATABASE_URL` e o resto do ambiente de boot — o eval nunca
// conseguiu rodar (#477). Aqui não há `superRefine`: nenhuma regra cruzada de App Check, Clerk,
// storage ou produção tem relação com montar um prompt de avaliação.
export const drpetModelEnvSchema = z.object({ DRPET_MODEL: DRPET_MODEL_FIELD });

// Env validado por Zod (substitui o serverEnv() do POC). Falha rápido no boot.
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(8080),
  // Origem PÚBLICA do serviço. O default só vale fora de produção: ele vira o link que o tutor
  // recebe da carteira de saúde, e em produção `localhost` significa link morto na mão de alguém
  // (ver o `superRefine` e o `pet-health-export.service.ts`).
  PUBLIC_API_ORIGIN: z.url().default('http://localhost:8080'),
  DATABASE_URL: z.string().default('postgres://nino:nino@localhost:5432/nino'),
  // Geração: 'stub' (default, sem custo) | 'real' (pipeline genai/Recraft — API paga).
  GENERATION_MODE: z.enum(['stub', 'real']).default('stub'),
  APP_CHECK_ENABLED: z.stringbool().default(true),
  FIREBASE_PROJECT_ID: z.string().min(1).optional(),
  // Token local explícito. Nunca configurar em produção.
  APP_CHECK_DEV_BYPASS_TOKEN: z.string().min(32).optional(),
  GENERATION_THROTTLE_TTL_MS: z.coerce.number().int().positive().default(60_000),
  GENERATION_THROTTLE_LIMIT: z.coerce.number().int().positive().default(3),
  GENERATION_DAILY_SESSION_LIMIT: z.coerce.number().int().positive().default(3),
  GENERATION_DAILY_GLOBAL_LIMIT: z.coerce.number().int().positive().default(25),
  GENERATION_DAILY_ACQUISITION_RESERVE: z.coerce.number().int().positive().default(15),
  GENERATION_DAILY_REGENERATION_LIMIT: z.coerce.number().int().positive().default(10),
  // Teto do set completo Pro (#111), balde PRÓPRIO (`pro_full`) — nunca `regeneration`. O número
  // aqui é só metade da conta: `effectiveProFullLimit` (generation-budget.ts) SEMPRE reserva
  // `GENERATION_DAILY_ACQUISITION_RESERVE + GENERATION_DAILY_REGENERATION_LIMIT` do teto global
  // antes de deixar o lote pago consumir o resto — com os defaults de hoje (25/15/10) isso já
  // deixa ZERO de headroom em `GENERATION_MODE=real`, então subir este número sozinho não basta:
  // é preciso subir `GENERATION_DAILY_GLOBAL_LIMIT` junto, de propósito, para nunca herdar o
  // orçamento do hook viral em silêncio (achado do Sherlock na #111).
  GENERATION_DAILY_PRO_FULL_LIMIT: z.coerce.number().int().positive().default(20),
  // #510: atalho de teste pra forçar cada um dos três 429 do funil (burst/sessão/cota diária)
  // sem esgotar cota nem gastar geração paga — hoje a ÚNICA forma de ver o estado degradado era
  // sorte (esgotar cota de verdade e torcer pra bater no muro certo). Default `false`; o
  // `superRefine` abaixo recusa o boot se vier `true` em produção, e o próprio guard
  // (`generation-force-throttle.guard.ts`) ignora o header por completo enquanto ela está
  // desligada — as duas metades da trava, não só uma.
  GENERATION_TEST_HOOKS_ENABLED: z.stringbool().default(false),
  // Cache da campanha de geração (#399) no caminho de admissão. Curto de propósito: é o atraso
  // máximo entre abrir/fechar campanha e a mudança valer em cada instância viva do Cloud Run, e
  // também o quanto o gasto pode passar do teto duro antes da campanha virar inerte.
  GENERATION_CAMPAIGN_TTL_MS: z.coerce.number().int().positive().default(30_000),
  GENERATION_QC_MIN_DIMENSION: z.coerce.number().int().positive().default(256),
  GENERATION_QC_RETRY_BACKOFF_MS: z.coerce.number().int().nonnegative().default(1_000),
  // Ver o comentário de `DEFAULT_GENERATION_HTTP_TIMEOUT_MS` acima pro racional do valor.
  GENERATION_HTTP_TIMEOUT_MS: z.coerce.number().int().positive().default(DEFAULT_GENERATION_HTTP_TIMEOUT_MS),
  // Ver o comentário de `DEFAULT_GENERATION_STALL_TIMEOUT_MS` acima pro racional do valor.
  GENERATION_STALL_TIMEOUT_MS: z.coerce.number().int().positive().default(DEFAULT_GENERATION_STALL_TIMEOUT_MS),
  // Retenção da geração ANÔNIMA do funil (#392). Ela nasce antes do signup, então não há conta
  // para excluir nem titular que possa pedir eliminação — o prazo é a única proteção que existe.
  ANONYMOUS_GENERATION_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
  // Teto para reprocessar uma falha. Passado ele, a foto ORIGINAL não tem por que existir.
  GENERATION_INPUT_RETENTION_DAYS: z.coerce.number().int().positive().default(7),
  // Saldo da Recraft (#357). O piso é em CRÉDITOS: o background removal custa 10 por chamada,
  // então 200 ≈ 20 recortes de folga — tempo de alguém recarregar antes de virar falha de usuário.
  RECRAFT_LOW_BALANCE_THRESHOLD: z.coerce.number().int().positive().default(200),
  RECRAFT_BALANCE_TTL_MS: z.coerce.number().int().positive().default(15 * 60_000),
  STORAGE_SWEEP_BATCH_SIZE: z.coerce.number().int().positive().default(200),
  STORAGE_SWEEP_EXPIRY_BATCH_SIZE: z.coerce.number().int().positive().default(50),
  STORAGE_SWEEP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  GENERATION_VISION_MODEL: z.string().min(1).default(DEFAULT_GENERATION_VISION_MODEL),
  GOOGLE_API_KEY: z.string().optional(), // Gemini (AI Studio dev / Vertex prod) — só p/ GENERATION_MODE=real
  RECRAFT_API_KEY: z.string().optional(), // cutout — só p/ GENERATION_MODE=real
  ANTHROPIC_API_KEY: z.string().min(1).optional(), // fallback opt-in do Dr. Pet; server-only
  REVENUECAT_WEBHOOK_AUTHORIZATION: z.string().min(16).optional(),
  // Gemini paid tier only: the free tier may train on pet-health data and is forbidden in production.
  // Amarrado à allowlist do registry: antes qualquer string passava, então um ID inexistente subia
  // o serviço normalmente e só aparecia como 503 quando um tutor perguntasse algo ao Dr. Pet. Erro
  // de configuração tem que matar o boot, não a conversa de alguém (#360).
  DRPET_MODEL: DRPET_MODEL_FIELD,
  DRPET_THROTTLE_TTL_MS: z.coerce.number().int().positive().default(60_000),
  DRPET_THROTTLE_LIMIT: z.coerce.number().int().positive().default(6),
  DRPET_DAILY_MESSAGE_LIMIT_FREE: z.coerce.number().int().positive().default(3),
  DRPET_DAILY_MESSAGE_LIMIT_PRO: z.coerce.number().int().positive().default(30),
  DRPET_DAILY_GLOBAL_LIMIT: z.coerce.number().int().positive().default(100),
  // Botão operacional: true interrompe novas admissões antes de qualquer chamada ao provider.
  DRPET_KILL_SWITCH: z.stringbool().default(false),
  DRPET_INPUT_COST_USD_PER_MILLION: z.coerce.number().nonnegative().default(0.5),
  DRPET_CACHED_INPUT_COST_USD_PER_MILLION: z.coerce.number().nonnegative().default(0.05),
  DRPET_OUTPUT_COST_USD_PER_MILLION: z.coerce.number().nonnegative().default(3),
  // fake-gcs (dev); ausente mantém o SDK GCS no endpoint real. `protocol` exigido porque `z.url()`
  // sozinho aceita `localhost:4443` (lê "localhost:" como protocolo) e adiaria a falha do boot
  // para a primeira request contra um endpoint inválido.
  STORAGE_EMULATOR_HOST: z.url({ protocol: /^https?$/ }).optional(),
  GCS_BUCKET: z.string().default('nino-assets'),
  GCS_SIGNED_URL_TTL_SECONDS: z.coerce.number().int().positive().max(604_800).default(3600),
  STORAGE_DRIVER: z.enum(['memory', 'fake-gcs', 'gcs']).default('memory'),
  POSTHOG_API_KEY: z.string().optional(), // analytics server-authoritative; nunca EXPO_PUBLIC_
  POSTHOG_HOST: z.url().default('https://us.i.posthog.com'),
  GENERATION_VISION_COST_USD: z.coerce.number().nonnegative().default(0.002),
  GENERATION_VISION_INPUT_USD_PER_MILLION: z.coerce.number().nonnegative().default(0.30),
  GENERATION_VISION_OUTPUT_USD_PER_MILLION: z.coerce.number().nonnegative().default(2.50),
  GENERATION_IMAGE_PRO_COST_USD: z.coerce.number().nonnegative().default(0.134),
  GENERATION_IMAGE_FLASH_COST_USD: z.coerce.number().nonnegative().default(0.039),
  GENERATION_CUTOUT_COST_USD: z.coerce.number().nonnegative().default(0.04),
  CLERK_JWT_KEY: z.string().min(1).optional(), // PEM público; preferido, verificação networkless
  CLERK_SECRET_KEY: z.string().min(1).optional(), // fallback: SDK busca/cacheia JWKS do Clerk
  CLERK_AUTHORIZED_PARTIES: z.string().min(1).optional(), // CSV de origens `azp` aceitas
  CLERK_AUTH_DEV_BYPASS_TOKEN: z.string().min(32).optional(),
  CLERK_AUTH_DEV_USER_ID: z.string().min(1).optional(),
}).superRefine((env, ctx) => {
  if (env.APP_CHECK_ENABLED && !env.FIREBASE_PROJECT_ID) {
    ctx.addIssue({
      code: 'custom',
      path: ['FIREBASE_PROJECT_ID'],
      message:
        'FIREBASE_PROJECT_ID is required when APP_CHECK_ENABLED=true so App Check tokens can be verified',
    });
  }
  if (env.NODE_ENV === 'production' && !env.APP_CHECK_ENABLED) {
    ctx.addIssue({ code: 'custom', path: ['APP_CHECK_ENABLED'], message: 'App Check is mandatory in production' });
  }
  if (env.NODE_ENV === 'production' && env.APP_CHECK_DEV_BYPASS_TOKEN) {
    ctx.addIssue({ code: 'custom', path: ['APP_CHECK_DEV_BYPASS_TOKEN'], message: 'dev bypass is forbidden in production' });
  }
  if (env.GENERATION_MODE === 'real' && !env.APP_CHECK_ENABLED) {
    ctx.addIssue({ code: 'custom', path: ['GENERATION_MODE'], message: 'real generation requires App Check' });
  }
  if (env.GENERATION_DAILY_ACQUISITION_RESERVE > env.GENERATION_DAILY_GLOBAL_LIMIT) {
    ctx.addIssue({
      code: 'custom',
      path: ['GENERATION_DAILY_ACQUISITION_RESERVE'],
      message: 'acquisition reserve must not exceed global limit',
    });
  }
  if (
    env.GENERATION_DAILY_REGENERATION_LIMIT >
    env.GENERATION_DAILY_GLOBAL_LIMIT - env.GENERATION_DAILY_ACQUISITION_RESERVE
  ) {
    ctx.addIssue({
      code: 'custom',
      path: ['GENERATION_DAILY_REGENERATION_LIMIT'],
      message: 'regeneration limit must not exceed global limit minus acquisition reserve',
    });
  }
  // Tirar o default do schema fecha o vazamento acidental; esta regra fecha o deliberado. O SDK
  // do GCS fareja `STORAGE_EMULATOR_HOST` no construtor e troca o endpoint autenticado pelo
  // emulador — setar a var em produção reproduz o mesmo sequestro silencioso, agora de propósito.
  // O mesmo defeito do #402, em outra variável: default de desenvolvimento vazando para produção e
  // matando em silêncio. `PUBLIC_API_ORIGIN` tem UM consumidor — o link público da carteira de
  // saúde do pet — e a var NÃO estava setada no Cloud Run (medido em 2026-07-25), então todo link
  // gerado em produção nascia apontando para `http://localhost:8080`: o tutor recebia um QR que
  // nunca abriria, e o app tratava a falha do download como erro genérico. A feature estava morta
  // desde que nasceu, com teste verde por cima — o spec injeta uma origem que não existe em deploy
  // nenhum, o que prova que o código FUNCIONARIA, não que funciona.
  //
  // Falhar o boot é o remédio certo, o mesmo do #402: serviço de produção sem origem pública está
  // quebrado de qualquer forma, e gritar na subida é melhor que entregar link morto para o tutor.
  if (env.NODE_ENV === 'production') {
    const origin = new URL(env.PUBLIC_API_ORIGIN);
    const isLoopback = ['localhost', '127.0.0.1', '0.0.0.0', '::1', '[::1]'].includes(origin.hostname);
    if (isLoopback) {
      ctx.addIssue({
        code: 'custom',
        path: ['PUBLIC_API_ORIGIN'],
        message:
          'PUBLIC_API_ORIGIN must be the public origin in production (localhost would ship dead links to tutors)',
      });
    }
    // O token do link viaja NA URL. Em http ele vaza para qualquer intermediário — e ele dá acesso
    // à carteira de saúde do pet sem autenticação, que é o ponto do compartilhamento.
    if (origin.protocol !== 'https:') {
      ctx.addIssue({
        code: 'custom',
        path: ['PUBLIC_API_ORIGIN'],
        message: 'PUBLIC_API_ORIGIN must use https in production (the share token travels in the URL)',
      });
    }
  }
  if (env.NODE_ENV === 'production' && env.STORAGE_EMULATOR_HOST) {
    ctx.addIssue({
      code: 'custom',
      path: ['STORAGE_EMULATOR_HOST'],
      message: 'storage emulator is forbidden in production',
    });
  }
  // #510: um gatilho de 429 sob controle do cliente é, por definição, um vetor de negação de
  // serviço — a trava importa mais que o atalho. Mesmo padrão dos outros bypasses de dev acima:
  // falhar o BOOT, não confiar em ninguém lembrar de desligar a env no deploy.
  if (env.NODE_ENV === 'production' && env.GENERATION_TEST_HOOKS_ENABLED) {
    ctx.addIssue({
      code: 'custom',
      path: ['GENERATION_TEST_HOOKS_ENABLED'],
      message: 'generation test hooks are forbidden in production',
    });
  }
  if (env.NODE_ENV === 'production' && (env.CLERK_AUTH_DEV_BYPASS_TOKEN || env.CLERK_AUTH_DEV_USER_ID)) {
    ctx.addIssue({ code: 'custom', path: ['CLERK_AUTH_DEV_BYPASS_TOKEN'], message: 'Clerk dev bypass is forbidden in production' });
  }
  if (Boolean(env.CLERK_AUTH_DEV_BYPASS_TOKEN) !== Boolean(env.CLERK_AUTH_DEV_USER_ID)) {
    ctx.addIssue({ code: 'custom', path: ['CLERK_AUTH_DEV_BYPASS_TOKEN'], message: 'Clerk dev bypass token and user id must be configured together' });
  }
  if (env.NODE_ENV === 'production' && !env.CLERK_JWT_KEY && !env.CLERK_SECRET_KEY) {
    ctx.addIssue({ code: 'custom', path: ['CLERK_JWT_KEY'], message: 'Clerk JWT key or secret key is required in production' });
  }
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  return envSchema.parse(config);
}
