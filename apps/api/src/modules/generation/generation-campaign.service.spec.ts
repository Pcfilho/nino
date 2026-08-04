import { ConfigService } from '@nestjs/config';

import {
  effectiveRegenerationLimit,
  generationBudgetExhaustion,
  type GenerationBudgetLimits,
} from './generation-budget';
import { GenerationCampaignService } from './generation-campaign.service';
import type { GenerationCampaignRepository } from './generation-campaign.repository';
import type { SpendRepository } from '../spend/spend.repository';
import type { GenerationCampaignRow } from '../../db/schema/generation-campaigns';

const BASE: GenerationBudgetLimits = { global: 25, acquisitionReserve: 15, regeneration: 10 };

function campaignRow(overrides: Partial<GenerationCampaignRow> = {}): GenerationCampaignRow {
  const startsAt = new Date('2026-07-25T09:00:00Z');
  return {
    id: '018f47e2-7d9a-7f21-a506-4b6be6f27abe',
    label: 'fim de semana de lançamento',
    startsAt,
    endsAt: new Date('2026-07-27T09:00:00Z'),
    dailyGlobalLimit: 200,
    dailyRegenerationLimit: null,
    hardCapUsd: '20.000000',
    countsFrom: null,
    closedAt: null,
    closedReason: null,
    createdAt: startsAt,
    updatedAt: startsAt,
    ...overrides,
  };
}

function makeService(options: {
  row?: GenerationCampaignRow | null;
  spentUsd?: number;
  ttlMs?: number;
  activeError?: Error;
}) {
  const active = jest.fn(async () => {
    if (options.activeError) throw options.activeError;
    return options.row ?? null;
  });
  const byPurpose = jest.fn(async () => ({
    imageUsd: options.spentUsd ?? 0,
    chatUsd: 0,
    totalUsd: options.spentUsd ?? 0,
    estimatedUsd: 0,
    imageCalls: 0,
    chatMessages: 0,
  }));
  const config = { get: (_key: string, fallback: number) => options.ttlMs ?? fallback } as unknown as ConfigService;
  const service = new GenerationCampaignService(
    config,
    { active } as unknown as GenerationCampaignRepository,
    { byPurpose } as unknown as SpendRepository,
  );
  return { service, active, byPurpose };
}

// O relógio fica PARADO neste arquivo. Não é conveniência: `applyCampaign` compara `endsAt` e
// `countsFrom` com o AGORA real, então com relógio livre estas cercas mudam de cor conforme a hora
// da máquina. Duas provas: a cerca do reset ficava vermelha entre 00:00 e 12:00 UTC (o `countsFrom`
// de hoje às 12:00 nasce no FUTURO, e o serviço corretamente o recusa), e o `endsAt` da fixture
// (2026-07-27T09:00Z) tornaria toda cerca de campanha vermelha sozinha ao passar dessa data. Cerca
// que muda de cor com o relógio treina o time a ignorar vermelho.
//
// Só o `Date` é falsificado — fingir timers penduraria o `await` do serviço.
const AGORA_CONGELADO = new Date('2026-07-25T18:00:00Z');

beforeAll(() => {
  jest.useFakeTimers({
    now: AGORA_CONGELADO,
    doNotFake: [
      'hrtime',
      'nextTick',
      'performance',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
    ],
  });
});

afterAll(() => {
  jest.useRealTimers();
});

describe('GenerationCampaignService', () => {
  it('sem campanha aberta devolve os tetos da env e a contagem começando em 00:00 UTC', async () => {
    const { service } = makeService({ row: null });

    const resolved = await service.resolve(BASE);

    expect(resolved.limits).toEqual(BASE);
    expect(resolved.campaign).toBeNull();
    expect(resolved.since.toISOString()).toBe(
      new Date(new Date().setUTCHours(0, 0, 0, 0)).toISOString(),
    );
  });

  it('campanha aberta ELEVA o teto global', async () => {
    const { service } = makeService({ row: campaignRow(), spentUsd: 1 });

    const resolved = await service.resolve(BASE);

    expect(resolved.limits.global).toBe(200);
    expect(resolved.campaign?.label).toBe('fim de semana de lançamento');
    expect(resolved.campaign?.exhausted).toBe(false);
  });

  it('nunca ABAIXA um teto: campanha com número menor que a env é ignorada', async () => {
    // Uma alavanca que também aperta é um jeito de derrubar o funil às 3h da manhã com um comando
    // digitado errado. Apertar continua sendo decisão de env/deploy, que passa por revisão.
    const { service } = makeService({
      row: campaignRow({ dailyGlobalLimit: 5, dailyRegenerationLimit: 1 }),
      spentUsd: 0,
    });

    const resolved = await service.resolve(BASE);

    expect(resolved.limits.global).toBe(25);
    expect(resolved.limits.regeneration).toBe(10);
  });

  it('não mexe na reserva de aquisição — subir a reserva APERTARIA o teto de regeração', async () => {
    // O teto de regeração que vale é `min(regeração, global − reserva)`. Se a campanha pudesse
    // subir a reserva, ela apertaria a regeração pela porta dos fundos: com global 200 e reserva
    // 199, o teto de regeração cairia de 10 para 1 — a alavanca virando freio.
    const { service } = makeService({ row: campaignRow(), spentUsd: 0 });

    const resolved = await service.resolve(BASE);

    expect(resolved.limits.acquisitionReserve).toBe(BASE.acquisitionReserve);
    expect(effectiveRegenerationLimit(resolved.limits)).toBeGreaterThanOrEqual(
      effectiveRegenerationLimit(BASE),
    );
  });

  /**
   * #111: `applyCampaign` reconstrói `limits` campo a campo em vez de espalhar `base` — e por isso
   * um campo novo (`proFull`) nasce fora dele em silêncio se ninguém lembrar de somá-lo aqui. Sem
   * esta cerca, TODA campanha de marketing aberta desligaria o set completo Pro por omissão
   * (`effectiveProFullLimit` trata ausência como zero), sem ninguém ter pedido isso.
   */
  it('carrega o teto do set completo Pro através da campanha — não é campanhável, mas não pode sumir', async () => {
    const baseComProFull: GenerationBudgetLimits = { ...BASE, proFull: 20 };
    const { service } = makeService({ row: campaignRow(), spentUsd: 0 });

    const resolved = await service.resolve(baseComProFull);

    expect(resolved.limits.proFull).toBe(20);
  });

  it('campanha vencida para de valer mesmo se a leitura estiver em cache', async () => {
    // A janela é reconferida na aplicação, não só na query: sem isso, uma campanha que expirasse
    // no meio do TTL continuaria elevando o teto por mais 30s.
    const endsAt = new Date(Date.now() - 60_000);
    const { service } = makeService({ row: campaignRow({ endsAt }), spentUsd: 0 });

    const resolved = await service.resolve(BASE);

    expect(resolved.limits).toEqual(BASE);
  });

  it('reset apontando para o FUTURO é ignorado — ele desligaria o teto do dia inteiro', async () => {
    // `since` adiante de agora faz `created_at >= since` não casar nada: a soma do dia dá zero e o
    // teto diário deixa de existir. O CHECK da tabela cobre a escrita; isto cobre a leitura.
    const countsFrom = new Date(Date.now() + 60 * 60 * 1000);
    const { service } = makeService({ row: campaignRow({ countsFrom }), spentUsd: 0 });

    const resolved = await service.resolve(BASE);

    expect(resolved.since.toISOString()).toBe(
      new Date(new Date().setUTCHours(0, 0, 0, 0)).toISOString(),
    );
  });

  it('sob campanha, o teto de regeração efetivo SOBE e o de aquisição acompanha o global', async () => {
    // Integração com o gate real: não basta o objeto de limites parecer certo, o
    // `generationBudgetExhaustion` precisa admitir o que a campanha promete.
    const { service } = makeService({
      row: campaignRow({ dailyRegenerationLimit: 60 }),
      spentUsd: 0,
    });

    const { limits } = await service.resolve(BASE);

    // 30 regerações no dia: barrado nos tetos base (10), admitido sob a campanha (min(60, 185)).
    const usage = { global: 30, acquisition: 0, regeneration: 30 };
    expect(generationBudgetExhaustion('regeneration', usage, 1, BASE)).not.toBeNull();
    expect(generationBudgetExhaustion('regeneration', usage, 1, limits)).toBeNull();
    // E aquisição continua podendo usar o global inteiro.
    expect(generationBudgetExhaustion('acquisition', { global: 30, acquisition: 30, regeneration: 0 }, 1, limits)).toBeNull();
  });

  it('em stub (global infinito) a campanha não muda o teto global', async () => {
    const { service } = makeService({ row: campaignRow(), spentUsd: 0 });

    const resolved = await service.resolve({ ...BASE, global: Number.MAX_SAFE_INTEGER });

    expect(resolved.limits.global).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('reset emitido hoje adianta o início da contagem do dia', async () => {
    const countsFrom = new Date();
    countsFrom.setUTCHours(12, 0, 0, 0);
    const { service } = makeService({ row: campaignRow({ countsFrom }), spentUsd: 0 });

    const resolved = await service.resolve(BASE);

    expect(resolved.since.toISOString()).toBe(countsFrom.toISOString());
  });

  it('reset de ontem NÃO vale hoje: a contagem volta sozinha para 00:00 UTC', async () => {
    // O reset é para o dia em que foi pedido. Sem isto, uma campanha de vários dias com reset
    // guardaria para sempre um início de contagem no passado — e o teto diário viraria ficção.
    const countsFrom = new Date();
    countsFrom.setUTCDate(countsFrom.getUTCDate() - 1);
    const { service } = makeService({ row: campaignRow({ countsFrom }), spentUsd: 0 });

    const resolved = await service.resolve(BASE);

    expect(resolved.since.toISOString()).toBe(
      new Date(new Date().setUTCHours(0, 0, 0, 0)).toISOString(),
    );
  });

  it('teto de gasto atingido deixa a campanha inerte e devolve os tetos base', async () => {
    const { service } = makeService({ row: campaignRow(), spentUsd: 20 });

    const resolved = await service.resolve(BASE);

    expect(resolved.limits).toEqual(BASE);
    expect(resolved.campaign?.exhausted).toBe(true);
    expect(resolved.campaign?.spentUsd).toBe(20);
  });

  it('conta o gasto da CONTA INTEIRA na janela, não só o da geração', async () => {
    // Imagem e chat gastam da mesma conta Google (#359) e o budget de US$132/mês não distingue os
    // dois. Um cap que só olhasse geração deixaria o chat furar a fatura por baixo.
    const { service, byPurpose } = makeService({ row: campaignRow(), spentUsd: 0 });

    await service.resolve(BASE);

    expect(byPurpose).toHaveBeenCalledWith(campaignRow().startsAt, expect.any(Date));
  });

  it('falha ao ler a campanha cai para os tetos base em vez de deixar passar sem teto', async () => {
    const { service } = makeService({ activeError: new Error('conexão caiu') });

    const resolved = await service.resolve(BASE);

    expect(resolved.limits).toEqual(BASE);
    expect(resolved.campaign).toBeNull();
  });

  it('no caminho do operador a falha SOBE — "não consegui ler" não pode virar "não há campanha"', async () => {
    // No caminho de admissão, banco fora do ar degrada para os tetos base e o app segue. Na mão do
    // operador, a mesma degradação silenciosa faria ele decidir gasto em cima de uma mentira.
    const { service } = makeService({ activeError: new Error('conexão caiu') });

    await expect(service.describe(BASE)).rejects.toThrow('conexão caiu');
  });

  it('cacheia por TTL — a admissão de geração não paga duas queries por request', async () => {
    const { service, active } = makeService({ row: campaignRow(), spentUsd: 0, ttlMs: 60_000 });

    await service.resolve(BASE);
    await service.resolve(BASE);
    await service.resolve(BASE);

    expect(active).toHaveBeenCalledTimes(1);
  });

  it('relê depois que o TTL vence', async () => {
    const { service, active } = makeService({ row: campaignRow(), spentUsd: 0, ttlMs: 1 });

    await service.resolve(BASE);
    // Avançar o relógio, e não dormir: o que esta cerca afere é TEMPO DECORRIDO, e um `sleep` real
    // aferia a agenda do event loop numa máquina carregada.
    jest.setSystemTime(new Date(AGORA_CONGELADO.getTime() + 5));
    await service.resolve(BASE);
    jest.setSystemTime(AGORA_CONGELADO);

    expect(active).toHaveBeenCalledTimes(2);
  });

  it('describe ignora o cache: o operador vê o estado real, não o de 30s atrás', async () => {
    const { service, active } = makeService({ row: campaignRow(), spentUsd: 0, ttlMs: 60_000 });

    await service.resolve(BASE);
    await service.describe(BASE);

    expect(active).toHaveBeenCalledTimes(2);
  });
});
