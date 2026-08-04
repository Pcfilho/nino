import { sql } from 'drizzle-orm';
import { pgTable, uuid, text, timestamp, integer, numeric, index, check } from 'drizzle-orm/pg-core';

/**
 * Campanha de geração (#399) — a alavanca operacional que eleva o teto SEM deploy.
 *
 * O pedido do Paulo (2026-07-22, depois de bater em "Limite de gerações atingido" na primeira
 * geração de teste do build 14): *"reseta o limite diário, essa operação inclusive tem que ser
 * fácil de realizar do nosso lado, caso eu queira realizar estratégias de marketing no futuro."*
 *
 * Hoje os tetos são env var do Cloud Run: mudá-los cria revisão nova, o que é deploy com outro
 * nome. Esta tabela move a decisão para o DADO — uma linha vale mais que a env enquanto a janela
 * estiver aberta, e some sozinha quando ela fecha.
 *
 * As três colunas que não são óbvias:
 *
 * - `hard_cap_usd` é OBRIGATÓRIA. Abrir a mão de geração é gastar mais no Gemini, e o pool é
 *   compartilhado com o Dr. Pet debaixo de um budget de US$132/mês (#359). Alavanca de generosidade sem
 *   freio de custo é exatamente como esta issue diz que ela nasce errada — então o freio não é
 *   opcional: sem número de teto, não há campanha.
 * - `counts_from` é o "reset" que o Paulo pediu. Não apaga job nenhum (apagar linha de
 *   `generation_jobs` destruiria o histórico de custo); só adianta o início da janela de contagem
 *   do dia. Vale apenas para o dia em que foi emitido — no dia seguinte 00:00 UTC já é mais tarde
 *   que ele, e a contagem volta ao normal sozinha.
 * - `daily_regeneration_limit` é NULLABLE: campanha que só quer mais volume mexe no teto global e
 *   deixa o resto como está.
 *
 * NÃO existe coluna para a reserva de aquisição, e isso é decisão, não esquecimento: o teto de
 * regeração efetivo é `min(regeneração, global − reserva)`, então uma campanha que subisse a
 * reserva APERTARIA a regeração — a alavanca virando freio, exatamente o que ela promete não ser.
 * Reserva continua sendo decisão de env/deploy, que passa por revisão.
 *
 * Os CHECKs existem porque a tabela é editável à mão por quem tem o banco: `counts_from` no futuro
 * zeraria a contagem do dia inteiro (`created_at >= futuro` não casa nada), e cap zero faria a
 * campanha nascer inerte sem ninguém entender por quê.
 */
export const generationCampaigns = pgTable(
  'generation_campaigns',
  {
    id: uuid('id').primaryKey(),
    /** Como o operador reconhece a campanha depois ("fim de semana de lançamento"). */
    label: text('label').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull().defaultNow(),
    /** Fim DURO da janela. Campanha sem fim é o teto novo virando o teto de sempre. */
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    dailyGlobalLimit: integer('daily_global_limit').notNull(),
    dailyRegenerationLimit: integer('daily_regeneration_limit'),
    /** Teto de GASTO da janela, em USD. Atingido, a campanha vira inerte e os tetos base voltam. */
    hardCapUsd: numeric('hard_cap_usd', { precision: 12, scale: 6 }).notNull(),
    countsFrom: timestamp('counts_from', { withTimezone: true }),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    closedReason: text('closed_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // A pergunta do caminho quente é sempre "existe campanha valendo AGORA?".
    index('generation_campaigns_window_idx').on(t.startsAt, t.endsAt),
    check('generation_campaigns_window_ck', sql`${t.endsAt} > ${t.startsAt}`),
    check('generation_campaigns_hard_cap_ck', sql`${t.hardCapUsd} > 0`),
    check('generation_campaigns_global_limit_ck', sql`${t.dailyGlobalLimit} > 0`),
    check(
      'generation_campaigns_regeneration_limit_ck',
      sql`${t.dailyRegenerationLimit} is null or ${t.dailyRegenerationLimit} > 0`,
    ),
    // Reset só olha para trás: `counts_from` no futuro faria toda soma do dia dar zero.
    check(
      'generation_campaigns_counts_from_ck',
      sql`${t.countsFrom} is null or ${t.countsFrom} <= ${t.startsAt}`,
    ),
  ],
);

export type GenerationCampaignRow = typeof generationCampaigns.$inferSelect;
export type NewGenerationCampaign = typeof generationCampaigns.$inferInsert;
