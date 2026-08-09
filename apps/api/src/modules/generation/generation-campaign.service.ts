import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { SpendRepository } from '../spend/spend.repository';
import type { GenerationBudgetLimits, GenerationQuotaWindow } from './generation-budget';
import { GenerationCampaignRepository } from './generation-campaign.repository';

export interface ActiveCampaign {
  id: string;
  label: string;
  endsAt: Date;
  countsFrom: Date | null;
  dailyGlobalLimit: number;
  dailyRegenerationLimit: number | null;
  hardCapUsd: number;
  spentUsd: number;
  exhausted: boolean;
}

export interface ResolvedQuotaWindow extends GenerationQuotaWindow {
  campaign: ActiveCampaign | null;
}

// O cap conta a janela inteira: o budget de US$132/mês (#359) não distingue imagem de chat.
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

  async resolve(base: GenerationBudgetLimits): Promise<ResolvedQuotaWindow> {
    const now = new Date();
    const ttlMs = this.config.get<number>('GENERATION_CAMPAIGN_TTL_MS', 30_000);
    if (!this.cached || now.getTime() - this.cached.at >= ttlMs) {
      this.cached = { at: now.getTime(), campaign: await this.read(now) };
    }
    return applyCampaign(base, this.cached.campaign, now);
  }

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
      this.logger.error(
        { err: error },
        'não foi possível ler a campanha de geração; valendo os tetos base da env',
      );
      if (!failSafe) throw error;
      return null;
    }
  }

  private report(campaign: ActiveCampaign): void {
    const state = `${campaign.id}:${campaign.exhausted}`;
    if (this.lastReported === state) return;
    this.lastReported = state;
    if (campaign.exhausted) {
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
  const inert = !campaign || campaign.exhausted || campaign.endsAt <= now;
  if (inert) return { limits: base, since: startOfDay, campaign };
  return {
    campaign,
    limits: {
      global: Math.max(base.global, campaign.dailyGlobalLimit),
      acquisitionReserve: base.acquisitionReserve,
      regeneration: Math.max(base.regeneration, campaign.dailyRegenerationLimit ?? 0),
      proFull: base.proFull,
    },
    since:
      campaign.countsFrom && campaign.countsFrom > startOfDay && campaign.countsFrom <= now
        ? campaign.countsFrom
        : startOfDay,
  };
}
