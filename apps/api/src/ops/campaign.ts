/**
 * A alavanca operacional de geração (#399), em linha de comando.
 *
 * O pedido do Paulo, textual: *"reseta o limite diário, essa operação inclusive tem que ser fácil
 * de realizar do nosso lado, caso eu queira realizar estratégias de marketing no futuro."* Hoje
 * os tetos são env var do Cloud Run — mudá-los cria revisão nova, que é deploy com outro nome, e
 * exige alguém acordado com acesso ao console. Este script move a decisão para o banco.
 *
 * Sem rota HTTP, pelo mesmo critério do `spend:report`: isto move dinheiro real, e a proteção dele
 * é o acesso ao banco (Cloud SQL), não um token novo pendurado numa rota nova que ninguém vigia.
 *
 * Uso:
 *   pnpm api campaign status
 *   pnpm api campaign open --label "fim de semana de lançamento" --limit 200 --cap-usd 20 --hours 48
 *   pnpm api campaign open --label "teste do build 15" --limit 25 --cap-usd 3 --hours 2 --reset
 *   pnpm api campaign close [--reason "acabou a campanha"]
 *
 * Flags de `open`:
 *   --label       obrigatório. Como você reconhece a campanha depois.
 *   --limit       obrigatório. Teto GLOBAL de unidades/dia durante a janela (inteiro > 0). Só sobe:
 *                 valor abaixo do teto base é ignorado pelo servidor (apertar continua sendo
 *                 decisão de env, que passa por revisão).
 *   --cap-usd     obrigatório. Teto DURO de gasto da janela, em USD (mínimo 0,01). Atingido, a
 *                 campanha vira inerte sozinha e os tetos base voltam. Sem ele não há campanha:
 *                 alavanca de generosidade sem freio de custo é como a issue diz que ela nasce
 *                 errada.
 *   --hours       duração da janela (default 24, máximo 168 = 7 dias). Campanha sem fim é o teto
 *                 novo virando o normal.
 *   --reset       zera o contador do dia AGORA (não apaga job nenhum; adianta o início da
 *                 contagem). Vale só para hoje — amanhã 00:00 UTC a contagem volta ao normal.
 *   --regeracao   teto de regeração durante a janela (default: o da env). Também só sobe.
 *
 * NÃO existe `--reserva`: o teto efetivo de regeração é `min(regeração, global − reserva)`, então
 * subir a reserva APERTARIA a regeração — alavanca virando freio.
 *
 * Código de saída: 0 sucesso · 1 erro de uso, campanha já aberta, ou falha.
 *
 * PROPAGAÇÃO: cada instância viva do Cloud Run relê a campanha a cada
 * `GENERATION_CAMPAIGN_TTL_MS` (30s). Abrir ou fechar vale em no máximo um TTL — não é instantâneo.
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { INestApplicationContext } from '@nestjs/common';

import { effectiveRegenerationLimit } from '../modules/generation/generation-budget';

type Flags = Record<string, string | boolean>;

const MAX_HOURS = 168;
const MIN_CAP_USD = 0.01;

class UsageError extends Error {}

function parseFlags(argv: string[]): Flags {
  const flags: Flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]!;
    if (!token.startsWith('--')) continue;
    const name = token.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) {
      flags[name] = true;
    } else {
      flags[name] = next;
      i += 1;
    }
  }
  return flags;
}

function out(line = ''): void {
  process.stdout.write(`${line}\n`);
}

function usd(value: number): string {
  return `US$ ${value.toFixed(4)}`;
}

/** Flag que veio sem valor (`--limit --reset`) é erro de digitação, não flag booleana. */
function readNumber(flags: Flags, name: string, options: { min: number; max?: number; integer?: boolean }): number {
  const raw = flags[name];
  if (raw === true) throw new UsageError(`--${name} veio sem valor`);
  if (typeof raw !== 'string') throw new UsageError(`--${name} é obrigatório`);
  const value = Number(raw);
  if (!Number.isFinite(value)) throw new UsageError(`--${name} precisa ser um número`);
  if (options.integer && !Number.isInteger(value)) {
    throw new UsageError(`--${name} precisa ser inteiro (recebi ${raw})`);
  }
  if (value < options.min) throw new UsageError(`--${name} precisa ser >= ${options.min}`);
  if (options.max !== undefined && value > options.max) {
    throw new UsageError(`--${name} precisa ser <= ${options.max}`);
  }
  return value;
}

function optionalNumber(
  flags: Flags,
  name: string,
  options: { min: number; max?: number; integer?: boolean },
): number | null {
  return flags[name] === undefined ? null : readNumber(flags, name, options);
}

function limitLabel(value: number): string {
  return value === Number.MAX_SAFE_INTEGER ? 'sem teto (stub)' : String(value);
}

/**
 * De qual banco vieram estes números. O script roda da máquina do operador contra o Cloud SQL, e
 * confundir o banco local com produção é o erro mais fácil de cometer aqui.
 */
function databaseLabel(config: ConfigService): string {
  const url = config.get<string>('DATABASE_URL', '');
  try {
    const parsed = new URL(url);
    return `${parsed.host}${parsed.pathname}`;
  } catch {
    return '(DATABASE_URL ilegível)';
  }
}

async function printState(app: INestApplicationContext): Promise<void> {
  const { GenerationService } = await import('../modules/generation/generation.service');
  const state = await app.get(GenerationService).describeQuota();
  const config = app.get(ConfigService);
  const mode = config.get<string>('GENERATION_MODE');
  out();
  out(`Tetos de geração — banco ${databaseLabel(config)}`);
  // Os tetos BASE saem da env deste processo, não do banco: rodando da máquina do operador, eles
  // podem não ser os do Cloud Run. Dizer isso em voz alta é mais barato que uma decisão de gasto
  // tomada em cima do `.env` local.
  out(`  ⚠ os tetos BASE e GENERATION_MODE=${mode} vêm da env DESTA máquina; a campanha vem do banco.`);
  out(`  contagem do dia começa em: ${state.since.toISOString()}`);
  out(`  global:      base ${limitLabel(state.base.global)}  →  valendo ${limitLabel(state.limits.global)}`);
  out(`  aquisição:   reserva ${state.base.acquisitionReserve} (não muda por campanha)`);
  out(
    `  regeração:   base ${effectiveRegenerationLimit(state.base)}  →  ` +
      `valendo ${effectiveRegenerationLimit(state.limits)}  (já com min(regeração, global − reserva))`,
  );
  out();
  if (!state.campaign) {
    out('  Nenhuma campanha aberta — valem os tetos da env.');
    out();
    return;
  }
  const c = state.campaign;
  out(`  Campanha: ${c.label} (${c.id})`);
  out(`    termina em:      ${c.endsAt.toISOString()}`);
  out(`    reset emitido:   ${c.countsFrom ? c.countsFrom.toISOString() : '—'}`);
  out(`    gasto na janela: ${usd(c.spentUsd)} de ${usd(c.hardCapUsd)}  (imagem + chat, a conta inteira)`);
  if (c.exhausted) {
    out('    ⚠ TETO DE GASTO ATINGIDO — a campanha está inerte e os tetos base já voltaram a valer.');
  }
  out();
  if (mode !== 'real' && !c.exhausted) {
    out('  ⚠ Em GENERATION_MODE=stub o teto global já é infinito (#126): a campanha não muda nada aqui.');
    out();
  }
}

/**
 * O gasto do MÊS, ao lado do gasto da janela. O cap da campanha protege a janela; o budget de
 * US$132/mês (#359) é mensal, e fechar uma campanha para abrir outra zera o acumulador dela — sem
 * este número, a sequência de campanhas fura o orçamento sem nenhum alarme local.
 */
async function printSpend(app: INestApplicationContext, now: Date): Promise<void> {
  const { SpendRepository } = await import('../modules/spend/spend.repository');
  const spend = app.get(SpendRepository);
  const today = new Date(now);
  today.setUTCHours(0, 0, 0, 0);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const [dia, mes] = await Promise.all([spend.byPurpose(today, now), spend.byPurpose(monthStart, now)]);
  out(`  Gasto hoje (UTC):  ${usd(dia.totalUsd)}  — imagem ${usd(dia.imageUsd)} · chat ${usd(dia.chatUsd)}`);
  out(
    `  Gasto no mês:      ${usd(mes.totalUsd)}  — imagem ${usd(mes.imageUsd)} · chat ${usd(mes.chatUsd)}` +
      '   (budget declarado: US$132/mês ≈ R$720)',
  );
  out();
}

async function main(): Promise<number> {
  const [command, ...rest] = process.argv.slice(2);
  if (command && !['status', 'open', 'close'].includes(command)) {
    throw new UsageError(`comando desconhecido: ${command} (use status | open | close)`);
  }
  const flags = parseFlags(rest);
  // Importado aqui dentro, e não no topo: carregar o AppModule valida a env, e uma env incompleta
  // explodia como stack de ZodError antes de qualquer tratamento.
  const { AppModule } = await import('../app.module');
  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    const { GenerationCampaignRepository } = await import(
      '../modules/generation/generation-campaign.repository'
    );
    const campaigns = app.get(GenerationCampaignRepository);
    const now = new Date();

    if (!command || command === 'status') {
      await printState(app);
      await printSpend(app, now);
      return 0;
    }

    if (command === 'open') {
      const label = flags.label;
      if (typeof label !== 'string' || !label.trim()) throw new UsageError('--label é obrigatório');
      const dailyGlobalLimit = readNumber(flags, 'limit', { min: 1, integer: true });
      const hardCapUsd = readNumber(flags, 'cap-usd', { min: MIN_CAP_USD });
      const hours = flags.hours === undefined ? 24 : readNumber(flags, 'hours', { min: 1, max: MAX_HOURS });
      const regeneration = optionalNumber(flags, 'regeracao', { min: 1, integer: true });
      if (flags.reserva !== undefined) {
        throw new UsageError(
          '--reserva não existe: subir a reserva de aquisição APERTA a regeração ' +
            '(teto efetivo = min(regeração, global − reserva)). Reserva é decisão de env.',
        );
      }
      const campaign = await campaigns.open(
        {
          label: label.trim(),
          endsAt: new Date(now.getTime() + hours * 60 * 60 * 1000),
          dailyGlobalLimit,
          dailyRegenerationLimit: regeneration,
          hardCapUsd,
          // O reset não apaga job: adianta o início da contagem do dia para AGORA.
          countsFrom: flags.reset === true ? now : null,
        },
        now,
      );
      out(`\n✅ campanha ABERTA no banco: ${campaign.label} (${campaign.id}) — até ${campaign.endsAt.toISOString()}`);
      out('   (se qualquer coisa abaixo falhar, a campanha JÁ ESTÁ aberta: use `campaign close`)');
      await printState(app);
      await printSpend(app, now);
      out('  Lembre: cada instância viva leva até GENERATION_CAMPAIGN_TTL_MS (30s) para aplicar.');
      out();
      return 0;
    }

    const reason = typeof flags.reason === 'string' ? flags.reason : 'fechada à mão';
    const closed = await campaigns.close(now, reason);
    if (!closed) {
      out('\nNenhuma campanha aberta para fechar.\n');
      return 0;
    }
    out(`\n✅ campanha fechada: ${closed.label} (${closed.id})`);
    await printState(app);
    return 0;
  } finally {
    await app.close();
  }
}

// Só executa quando ESTE arquivo é o entrypoint (#459) — ver o mesmo guarda em `storage-sweep.ts`.
if (require.main === module) {
  main()
    .then((code) => process.exit(code))
    .catch(async (error: unknown) => {
      if (error instanceof UsageError) {
        process.stderr.write(`\nUSO INVÁLIDO\n  ${error.message}\n  veja o cabeçalho de src/ops/campaign.ts\n`);
        process.exit(1);
      }
      const { CampaignAlreadyOpenError } = await import(
        '../modules/generation/generation-campaign.repository'
      );
      if (error instanceof CampaignAlreadyOpenError) {
        process.stderr.write(
          `\nJÁ EXISTE CAMPANHA ABERTA\n  ${error.current.label} (${error.current.id}), até ${error.current.endsAt.toISOString()}\n` +
            '  Feche-a antes (`pnpm api campaign close`): duas campanhas ao mesmo tempo fariam o teto\n' +
            '  efetivo depender de qual linha o servidor lesse primeiro.\n',
        );
        process.exit(1);
      }
      const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
      process.stderr.write(`\nCAMPAIGN FALHOU\n  ${message}\n`);
      process.exit(1);
    });
}
