import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { SpendRepository } from '../spend/spend.repository';
import type { GenerationBudgetLimits, GenerationQuotaWindow } from './generation-budget';
import { GenerationCampaignRepository } from './generation-campaign.repository';

export interface ActiveCampaign {
  id: string;
  label: string;
  endsAt: Date;
  /** Quando a contagem do dia foi adiantada à mão. `null` = contagem normal (00:00 UTC). */
  countsFrom: Date | null;
  dailyGlobalLimit: number;
  dailyRegenerationLimit: number | null;
  hardCapUsd: number;
  /** Gasto TOTAL da conta (imagem + chat) desde o início da campanha. */
  spentUsd: number;
  /** Teto de gasto atingido: a campanha continua na tabela, mas não vale mais nada. */
  exhausted: boolean;
}

export interface ResolvedQuotaWindow extends GenerationQuotaWindow {
  campaign: ActiveCampaign | null;
}

/**
 * A alavanca operacional do #399: elevar o teto de geração (e zerar o contador do dia) sem deploy.
 *
 * Três decisões que valem estar escritas:
 *
 * 1. **A campanha só SOBE o teto.** `Math.max` contra a env, nunca substituição para baixo. Uma
 *    alavanca que também aperta é um jeito de derrubar o funil às 3h da manhã com um comando
 *    digitado errado; apertar continua sendo decisão de env/deploy, que passa por revisão.
 * 2. **O teto de gasto conta o gasto TOTAL da janela, não só o da campanha.** Imagem e chat gastam
 *    da mesma conta Google desde a decisão Gemini-first (#359), e o budget de US$132/mês que a
 *    campanha precisa respeitar também não distingue os dois. Um cap que só olhasse a geração
 *    deixaria o chat furar a fatura por baixo.
 * 3. **Cap atingido não fecha a campanha, deixa ela inerte.** A linha continua lá para o operador
 *    ver o que aconteceu — e os tetos base voltam a valer sozinhos, sem ninguém precisar acordar.
 *
 * O cache tem TTL curto (`GENERATION_CAMPAIGN_TTL_MS`, 30s) porque isto entra no caminho de
 * admissão de TODA geração: sem ele seriam duas queries a mais por request. O preço é a latência
 * de propagação — abrir ou fechar campanha leva até um TTL para valer em cada instância viva, e
 * o gasto pode passar do cap por até um TTL de gerações (~US$0,7 no ritmo atual). Está barato
 * perto de somar gasto dentro da transação de admissão, que é o caminho quente do dinheiro.
 */
@Injectable()
export class GenerationCampaignService {
  private readonly logger = new Logger(GenerationCampaignService.name);
  private cached: { at: number; campaign: ActiveCampaign | null } | null = null;
  private lastReported: string | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly campaigns: GenerationCampaignRepository,
    private readonly spend: SpendRepository,
  ) {}

  /** Os tetos e a janela de contagem que valem AGORA, com a campanha aplicada quando houver. */
  async resolve(base: GenerationBudgetLimits): Promise<ResolvedQuotaWindow> {
    const now = new Date();
    const ttlMs = this.config.get<number>('GENERATION_CAMPAIGN_TTL_MS', 30_000);
    if (!this.cached || now.getTime() - this.cached.at >= ttlMs) {
      this.cached = { at: now.getTime(), campaign: await this.read(now) };
    }
    return applyCampaign(base, this.cached.campaign, now);
  }

  /**
   * Leitura FRESCA, sem cache — para o operador ver o estado real, não o de 30s atrás.
   *
   * Aqui a falha SOBE, ao contrário do `resolve`. No caminho de admissão, banco fora do ar tem que
   * degradar para os tetos base e deixar o app funcionando; na mão do operador, "não consegui ler"
   * mostrado como "nenhuma campanha aberta" seria mentira — e ele decidiria gasto em cima dela.
   */
  async describe(base: GenerationBudgetLimits, now = new Date()): Promise<ResolvedQuotaWindow> {
    return applyCampaign(base, await this.read(now, { failSafe: false }), now);
  }

  private async read(now: Date, { failSafe } = { failSafe: true }): Promise<ActiveCampaign | null> {
    try {
      const row = await this.campaigns.active(now);
      if (!row) {
        this.lastReported = null;
        return null;
      }
      const hardCapUsd = Number(row.hardCapUsd);
      const spentUsd = (await this.spend.byPurpose(row.startsAt, now)).totalUsd;
      const campaign: ActiveCampaign = {
        id: row.id,
        label: row.label,
        endsAt: row.endsAt,
        countsFrom: row.countsFrom,
        dailyGlobalLimit: row.dailyGlobalLimit,
        dailyRegenerationLimit: row.dailyRegenerationLimit,
        hardCapUsd,
        spentUsd,
        exhausted: spentUsd >= hardCapUsd,
      };
      this.report(campaign);
      return campaign;
    } catch (error) {
      // Falha ao ler a campanha volta para os tetos da env — o lado seguro. Deixar a geração
      // passar sem teto porque o banco tossiu seria o inverso exato do que a alavanca protege.
      this.logger.error(
        { err: error },
        'não foi possível ler a campanha de geração; valendo os tetos base da env',
      );
      if (!failSafe) throw error;
      return null;
    }
  }

  /** Um log por transição de estado, não um a cada TTL. */
  private report(campaign: ActiveCampaign): void {
    const state = `${campaign.id}:${campaign.exhausted}`;
    if (this.lastReported === state) return;
    this.lastReported = state;
    if (campaign.exhausted) {
      // `error` porque isto precisa virar alerta: a campanha que o operador acha que está no ar
      // parou de valer, e quem só olhar a tabela vai ver uma linha aberta.
      this.logger.error(
        { campaignId: campaign.id, label: campaign.label, spentUsd: campaign.spentUsd, hardCapUsd: campaign.hardCapUsd },
        'campanha de geração atingiu o teto de gasto: tetos base voltaram a valer',
      );
      return;
    }
    this.logger.log(
      { campaignId: campaign.id, label: campaign.label, dailyGlobalLimit: campaign.dailyGlobalLimit, hardCapUsd: campaign.hardCapUsd },
      'campanha de geração em vigor',
    );
  }
}

export function startOfUtcDay(now: Date): Date {
  const start = new Date(now);
  start.setUTCHours(0, 0, 0, 0);
  return start;
}

export function applyCampaign(
  base: GenerationBudgetLimits,
  campaign: ActiveCampaign | null,
  now: Date,
): ResolvedQuotaWindow {
  const startOfDay = startOfUtcDay(now);
  // `endsAt` é reconferido AQUI, e não só na query: a leitura fica em cache por até um TTL, e sem
  // esta linha uma campanha vencida continuaria elevando o teto por mais 30s depois de expirar.
  const inert = !campaign || campaign.exhausted || campaign.endsAt <= now;
  if (inert) return { limits: base, since: startOfDay, campaign };
  return {
    campaign,
    limits: {
      // Só sobe. Em `GENERATION_MODE=stub` o global base já é MAX_SAFE_INTEGER (#126), então a
      // campanha simplesmente não muda nada — como deve ser, porque lá não há dinheiro em jogo.
      global: Math.max(base.global, campaign.dailyGlobalLimit),
      // A reserva de aquisição NÃO é campanhável: como o teto efetivo de regeração é
      // `min(regeneração, global − reserva)`, subir a reserva APERTARIA a regeração — a alavanca
      // virando freio. Ver `generation-campaigns.ts`.
      acquisitionReserve: base.acquisitionReserve,
      regeneration: Math.max(base.regeneration, campaign.dailyRegenerationLimit ?? 0),
      // `proFull` (#111) também NÃO é campanhável — a campanha de marketing não tem alavanca para
      // o lote Pro, e um objeto reconstruído SEM este campo o dropava em silêncio: toda campanha
      // ativa desligava o set completo Pro por omissão (`?? 0` em `effectiveProFullLimit`), sem
      // ninguém pedir isso. Carregar o valor base é o que evita a feature sumir quando marketing
      // liga uma campanha.
      proFull: base.proFull,
    },
    // O reset vale só para o dia em que foi emitido (amanhã 00:00 UTC já é mais tarde que ele) e
    // nunca aponta para o futuro — `since` adiante de `now` faria toda soma do dia dar zero, isto
    // é, teto diário desligado. O CHECK da tabela cobre o mesmo caso na escrita; aqui é a cerca
    // de leitura, para linha inserida à mão ou relógio torto.
    since:
      campaign.countsFrom && campaign.countsFrom > startOfDay && campaign.countsFrom <= now
        ? campaign.countsFrom
        : startOfDay,
  };
}
