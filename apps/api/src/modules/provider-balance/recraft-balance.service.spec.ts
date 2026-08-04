import type { ConfigService } from '@nestjs/config';

import { RecraftBalanceService } from './recraft-balance.service';
import * as recraft from '../../lib/recraft';

function config(values: Record<string, unknown> = {}): ConfigService {
  return {
    get: (key: string, def?: unknown) => (key in values ? values[key] : def),
  } as unknown as ConfigService;
}

const REAL = { GENERATION_MODE: 'real' };

describe('RecraftBalanceService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('lê o saldo e não acusa nada quando está acima do piso', async () => {
    jest.spyOn(recraft, 'fetchRecraftCredits').mockResolvedValue(1000);
    const service = new RecraftBalanceService(
      config({ ...REAL, RECRAFT_LOW_BALANCE_THRESHOLD: 200 }),
    );

    const balance = await service.refreshIfStale();

    expect(balance).toMatchObject({ credits: 1000, low: false, error: null });
  });

  /**
   * O critério de pronto da #357 é "existe um sinal automático que chega a alguém ANTES do saldo
   * acabar". `low` é esse sinal; o `logger.error` que o acompanha é o que uma alert policy do
   * Cloud Logging consegue observar, do mesmo jeito que o budget cobre o lado Google.
   */
  it('marca low quando cruza o piso', async () => {
    jest.spyOn(recraft, 'fetchRecraftCredits').mockResolvedValue(50);
    const service = new RecraftBalanceService(
      config({ ...REAL, RECRAFT_LOW_BALANCE_THRESHOLD: 200 }),
    );

    await expect(service.refreshIfStale()).resolves.toMatchObject({ credits: 50, low: true });
  });

  it('cacheia dentro do TTL: várias chamadas viram UMA leitura', async () => {
    const fetchSpy = jest.spyOn(recraft, 'fetchRecraftCredits').mockResolvedValue(1000);
    const service = new RecraftBalanceService(config({ ...REAL, RECRAFT_BALANCE_TTL_MS: 60_000 }));

    await Promise.all([
      service.refreshIfStale(),
      service.refreshIfStale(),
      service.refreshIfStale(),
    ]);
    await service.refreshIfStale();

    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  /**
   * Perder a leitura não é o mesmo que saldo zerado. Sobrescrever com `null` apagaria a única
   * pista de quem for investigar — e um `credits: null` seria lido como "acabou".
   */
  it('falha de leitura registra o erro mas PRESERVA o último saldo conhecido', async () => {
    const fetchSpy = jest.spyOn(recraft, 'fetchRecraftCredits').mockResolvedValueOnce(800);
    const service = new RecraftBalanceService(config({ ...REAL, RECRAFT_BALANCE_TTL_MS: 0 }));
    await service.refreshIfStale();

    fetchSpy.mockRejectedValueOnce(new Error('Recraft users/me falhou (503)'));
    const depois = await service.refreshIfStale();

    expect(depois.credits).toBe(800);
    expect(depois.error).toContain('503');
  });

  it('nunca propaga exceção — saldo é observabilidade, não pode derrubar geração', async () => {
    jest.spyOn(recraft, 'fetchRecraftCredits').mockRejectedValue(new Error('rede caiu'));
    const service = new RecraftBalanceService(config(REAL));

    await expect(service.refreshIfStale()).resolves.toMatchObject({ credits: null });
  });

  it('em GENERATION_MODE=stub não toca na rede (não há chave nem gasto)', async () => {
    const fetchSpy = jest.spyOn(recraft, 'fetchRecraftCredits').mockResolvedValue(1000);
    const service = new RecraftBalanceService(config({ GENERATION_MODE: 'stub' }));

    await expect(service.refreshIfStale()).resolves.toMatchObject({ credits: null });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
