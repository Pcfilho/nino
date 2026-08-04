import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { fetchRecraftCredits } from '../../lib/recraft';

export interface RecraftBalance {
  /** Créditos restantes na última leitura bem-sucedida. `null` = nunca conseguimos ler. */
  credits: number | null;
  /** Quando essa leitura aconteceu. */
  checkedAt: Date | null;
  /** Abaixo do piso configurado — alguém precisa recarregar antes de virar falha de usuário. */
  low: boolean;
  /** Por que a última tentativa falhou, quando falhou. */
  error: string | null;
}

/**
 * Vigia do saldo da Recraft (#357).
 *
 * O budget de Cloud Billing cobre só o lado Google. A Recraft é fornecedor externo, não passa por
 * aquela billing account, e não expõe alerta de saldo baixo — nem e-mail, nem webhook. Então o
 * sinal precisa ser PUXADO, e é isso que esta classe faz.
 *
 * Duas decisões que valem explicação:
 *
 * 1. **Não entra no `GET /health`.** Aquela rota é `@Public()` e batida por load balancer e uptime
 *    check a cada poucos segundos; chamar um terceiro no caminho quente custa dinheiro e latência,
 *    e transformaria a instabilidade da Recraft em `/health` vermelho — derrubando o serviço
 *    inteiro por causa do recorte de imagem.
 * 2. **A leitura é oportunista e cacheada.** Enquanto não existir agendador (#422), o momento
 *    confiável de checar é quando o pipeline está sendo usado — que é justamente quando saldo
 *    baixo importa. O TTL evita uma chamada por geração.
 */
@Injectable()
export class RecraftBalanceService {
  private readonly logger = new Logger(RecraftBalanceService.name);
  private last: RecraftBalance = { credits: null, checkedAt: null, low: false, error: null };
  private inFlight: Promise<RecraftBalance> | null = null;

  constructor(private readonly config: ConfigService) {}

  /** Último estado conhecido, sem tocar na rede. */
  snapshot(): RecraftBalance {
    return { ...this.last };
  }

  /**
   * Checa se o cache venceu. Nunca lança: saldo é observabilidade, e derrubar uma geração por
   * causa da rota de diagnóstico inverteria a prioridade.
   */
  async refreshIfStale(): Promise<RecraftBalance> {
    // Em `stub` não existe chave nem gasto: checar saldo só produziria ruído de erro em dev.
    if (this.config.get<string>('GENERATION_MODE') !== 'real') return this.snapshot();
    const ttlMs = this.config.get<number>('RECRAFT_BALANCE_TTL_MS', 15 * 60_000);
    const fresh = this.last.checkedAt && Date.now() - this.last.checkedAt.getTime() < ttlMs;
    if (fresh) return this.snapshot();
    // Uma leitura por vez: várias gerações concorrentes não devem virar várias chamadas.
    this.inFlight ??= this.read().finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  private async read(): Promise<RecraftBalance> {
    const threshold = this.config.get<number>('RECRAFT_LOW_BALANCE_THRESHOLD', 200);
    try {
      const credits = await fetchRecraftCredits();
      const low = credits < threshold;
      this.last = { credits, checkedAt: new Date(), low, error: null };
      if (low) {
        // `error` e não `warn`: é o sinal que precisa virar alert policy no Cloud Logging, do
        // mesmo jeito que o budget do Cloud Billing virou alerta do lado Google.
        this.logger.error(
          { credits, threshold },
          'saldo da Recraft abaixo do piso — recarregue antes que o cutout comece a falhar',
        );
      } else {
        this.logger.log({ credits }, 'saldo da Recraft verificado');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      // Preserva o último saldo conhecido: perder a leitura não é o mesmo que saldo zerado, e
      // sobrescrever com `null` apagaria a única pista de quem for investigar.
      this.last = { ...this.last, error: message };
      this.logger.warn({ err: error }, 'não foi possível ler o saldo da Recraft');
    }
    return this.snapshot();
  }
}
