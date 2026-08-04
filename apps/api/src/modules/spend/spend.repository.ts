import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gte, lt, sql } from 'drizzle-orm';

import { DRIZZLE, type Database } from '../../db/drizzle.module';
import { chatMessages } from '../../db/schema/chat';
import { generationStageMetrics } from '../../db/schema/generation-jobs';

export interface SpendByPurpose {
  /** Pipeline de imagem: vision + guard + retrato + cutout. É o motor de aquisição. */
  imageUsd: number;
  /** Dr. Pet. Gasta da MESMA conta Google desde a decisão Gemini-first. */
  chatUsd: number;
  totalUsd: number;
  /** Quanto do gasto vem de estimativa em vez de número devolvido pelo provider. */
  estimatedUsd: number;
  /** Chamadas contabilizadas de cada lado — contexto para custo por unidade. */
  imageCalls: number;
  chatMessages: number;
}

/**
 * Atribuição de gasto por finalidade (#359).
 *
 * O budget de Cloud Billing é um teto ÚNICO para imagem e chat, porque desde a decisão Gemini-first
 * os dois gastam da mesma conta. O defeito que o #335 corrigiu na camada de requisição — aquisição
 * e regeração disputando um pool único — continua vivo na camada de dinheiro: um pico de chat pode
 * consumir a verba do hook, e apareceria como "o cartoon parou de funcionar" sem ninguém relacionar
 * ao chat.
 *
 * Partir o orçamento entre os dois foi DESCARTADO (#359, 26/07/2026) justamente por causa deste
 * número: uma mensagem de chat precisaria de ~59 mil tokens de saída para custar o mesmo que UMA
 * geração. Ele continua valendo para reavaliar `DRPET_DAILY_GLOBAL_LIMIT` com custo medido, e para
 * a auditoria de fatura contra o budget de US$132/mês.
 */
@Injectable()
export class SpendRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async byPurpose(since: Date, until: Date): Promise<SpendByPurpose> {
    const [image, chat] = await Promise.all([
      this.db
        .select({
          usd: sql<string>`coalesce(sum(${generationStageMetrics.costUsd}), 0)`,
          calls: sql<number>`count(*)::int`,
          estimated: sql<string>`coalesce(sum(${generationStageMetrics.costUsd}) filter (where ${generationStageMetrics.costKind} = 'estimated'), 0)`,
        })
        .from(generationStageMetrics)
        .where(
          and(
            gte(generationStageMetrics.createdAt, since),
            lt(generationStageMetrics.createdAt, until),
          ),
        ),
      this.db
        .select({
          usd: sql<string>`coalesce(sum(${chatMessages.totalCostUsd}), 0)`,
          messages: sql<number>`count(*)::int`,
        })
        .from(chatMessages)
        // Só a resposta do assistente carrega custo; contar a mensagem do usuário dobraria o
        // denominador do custo por mensagem sem mudar o numerador.
        .where(
          and(
            eq(chatMessages.role, 'assistant'),
            gte(chatMessages.createdAt, since),
            lt(chatMessages.createdAt, until),
          ),
        ),
    ]);

    const imageUsd = Number(image[0]?.usd ?? 0);
    const chatUsd = Number(chat[0]?.usd ?? 0);
    return {
      imageUsd,
      chatUsd,
      totalUsd: imageUsd + chatUsd,
      // O custo do chat vem de tokens reportados pelo provider; o do cutout é sempre estimado
      // (a Recraft não devolve usage por request).
      estimatedUsd: Number(image[0]?.estimated ?? 0),
      imageCalls: image[0]?.calls ?? 0,
      chatMessages: chat[0]?.messages ?? 0,
    };
  }
}
