import { BadRequestException, Body, Controller, HttpCode, Logger, Post, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  signupMiniSetRequestSchema,
  type SignupMiniSetRequest,
  type SignupMiniSetResponse,
} from '@nino/shared';

import { GenerationService } from '../generation/generation.service';
import { CurrentUserId } from '../../auth/current-user.decorator';
import { UsersRepository } from './users.repository';

/** Explicit first-login hook. Kept outside the global auth guard's hot path. */
@Controller('onboarding')
export class OnboardingController {
  private readonly logger = new Logger(OnboardingController.name);
  constructor(
    private readonly users: UsersRepository,
    private readonly generation: GenerationService,
  ) {}

  @Post('signup-mini-set')
  @HttpCode(202)
  // Desde o reclaim (#366) cada chamada executa um UPDATE com um `anonSessionId` escolhido pelo
  // cliente. Antes, repetir a chamada parava no marcador one-shot e não escrevia nada; agora é
  // escrita sem teto por token válido. O teto não atrapalha o uso real: esta rota roda uma vez.
  @UseGuards(ThrottlerGuard)
  @Throttle({ public: { limit: 10, ttl: 60_000 } })
  async signupMiniSet(
    @Body() body: SignupMiniSetRequest | undefined,
    @CurrentUserId() userId?: string,
  ): Promise<SignupMiniSetResponse> {
    // This controller is not @Public(); the global Clerk guard provides the local user id.
    if (!userId) return { enqueued: 0, alreadyEvaluated: true, reclaimed: 0 };
    // `safeParse`: um `ZodError` cru aqui não é `HttpException`, e não há filtro global de exceção
    // nesta rota — ele viraria 500 no caminho do signup, que é o pior lugar possível para um erro
    // ilegível. Corpo inválido é culpa do cliente: 400.
    const parsed = signupMiniSetRequestSchema.safeParse(body ?? {});
    if (!parsed.success) throw new BadRequestException('corpo inválido para signup-mini-set');
    const { anonSessionId } = parsed.data;

    // O reclaim vem ANTES da cerca de "já avaliado": amarrar a geração à conta é o que dá ao
    // titular o direito de pedir a exclusão dela, e isso não pode depender de o mini-set ter ou
    // não sobrado no orçamento do dia. Chamadas repetidas são inofensivas — o reclaim só alcança
    // sessão ainda não reclamada.
    const reclaimed = anonSessionId
      ? await this.generation.reclaimAnonymousSession(userId, anonSessionId)
      : 0;

    // O retrato vem logo depois do reclaim, e ANTES da cerca de "já avaliado" — porque é ele que
    // torna o pet elegível ao presente (#522/#499). Amarrar o job à conta sem dar o retrato ao pet
    // deixava o tutor exatamente onde a #522 o encontrou: com conta, com cartoon no servidor, e um
    // RG PET mostrando o mascote. E como a elegibilidade do mini-set é `avatar_uri is not null`,
    // adotar aqui é o que faz a avaliação logo abaixo enxergar um pet elegível em vez de nenhum.
    //
    // Falhar aqui NÃO derruba a rota: o reclaim já aconteceu e vale por si (é ele que dá ao titular
    // o direito de exclusão). O retrato é recuperável na próxima passagem — a adoção é idempotente
    // e `POST /pets` também a chama.
    try {
      await this.generation.adoptAnonymousPortrait(userId);
    } catch (error) {
      this.logger.warn(
        { err: error, userId },
        'adoção do retrato anônimo falhou: o pet segue sem avatar até a próxima passagem',
      );
    }

    // O consumo continua vindo ANTES do enfileiramento, e atômico: é ele que impede duas chamadas
    // concorrentes de ganharem o presente duas vezes. O que mudou (#457) é que ele deixou de ser
    // irreversível — se a avaliação não render job nenhum, o marcador VOLTA.
    const evaluatedAt = await this.users.consumeSignupMiniSetEvaluation(userId);
    if (!evaluatedAt) {
      return { enqueued: 0, alreadyEvaluated: true, reclaimed };
    }

    let jobs: Awaited<ReturnType<GenerationService['enqueueSignupMiniSets']>>['jobs'];
    let skipReason: Awaited<ReturnType<GenerationService['enqueueSignupMiniSets']>>['skipReason'] = null;
    // Tudo que roda DEPOIS do consume e pode explodir vive dentro deste `try`. Quem escolhe
    // consumir o marcador antes de saber o desfecho assume a obrigação de devolvê-lo em toda saída
    // por erro — a checagem barata do #495 não é exceção, e deixá-la de fora reintroduziria a perda
    // silenciosa do presente que a #457 acabou de consertar, só que por uma porta nova.
    try {
      // Curto-circuito barato (#495). `enqueueSignupMiniSets` abre uma transação que toma o
      // `pg_advisory_xact_lock(117)` — o MESMO lock global do caminho de geração PAGA — e roda 4
      // agregações sobre `generation_jobs`. Desde que o marcador deixou de ser irreversível (#457),
      // esse peso passou a rodar em toda repetição da rota feita por tutor recém-convertido, que
      // pela #439 é justamente quem ainda não tem pet. Um `SELECT ... LIMIT 1` mata o caso
      // dominante antes de encostar no lock.
      //
      // Este atalho só sabe dizer "não há NENHUM pet elegível". Os outros zeros continuam pagando o
      // caminho pesado, e são três, não dois: cota do dia estourada, consentimento ausente, e —
      // o dominante depois do onboarding — o tutor que JÁ recebeu o mini-set, cuja dedupe por pet
      // só acontece dentro da transação. Quem for medir contenção de novo tem que saber disso.
      if (!(await this.generation.hasPetEligibleForSignupMiniSet(userId))) {
        await this.releaseQuietly(userId, evaluatedAt);
        // #494: este é o zero mais comum (medido), e o único que o curto-circuito do #495 já
        // sabe explicar sem abrir a transação pesada — os outros três motivos só existem lá dentro.
        return { enqueued: 0, alreadyEvaluated: false, reclaimed, reason: 'no_eligible_pet' };
      }

      const result = await this.generation.enqueueSignupMiniSets(userId);
      jobs = result.jobs;
      skipReason = result.skipReason;
    } catch (error) {
      // A transação do enfileiramento faz rollback, então não há job para pagar duas vezes; e
      // ainda que ela tivesse commitado antes do erro, a dedupe por pet impede um segundo set.
      // Manter o marcador aqui perderia o presente por um deadlock — o mesmo defeito, outra porta.
      await this.releaseQuietly(userId, evaluatedAt);
      throw error;
    }

    if (jobs.length === 0) {
      // O caso da #439: a rota é chamada no instante em que o tutor ainda não tem pet com avatar.
      // Gastar a avaliação aqui apagava o presente para sempre, em silêncio.
      await this.releaseQuietly(userId, evaluatedAt);
    }
    // `reason` só viaja quando há zero PARA EXPLICAR (#494): com `enqueued > 0` os outros dois
    // campos já contam a história inteira, e um motivo ali seria ruído indistinguível de sinal.
    return {
      enqueued: jobs.length,
      alreadyEvaluated: false,
      reclaimed,
      ...(jobs.length === 0 && skipReason ? { reason: skipReason } : {}),
    };
  }

  /** Compensação best-effort: se ela própria falhar, quem manda é o erro que a motivou. */
  private async releaseQuietly(userId: string, evaluatedAt: Date): Promise<void> {
    try {
      if (!(await this.users.releaseSignupMiniSetEvaluation(userId, evaluatedAt))) {
        // Zero linhas: alguém mexeu no marcador entre o consume e agora (conta apagada, ou uma
        // chamada concorrente). O tutor fica sem o presente — e o modo de falha da #457 era
        // justamente perder o presente SEM RASTRO. Com rastro, dá para descobrir.
        this.logger.warn(
          { userId },
          'devolução do marcador de mini-set não casou nenhuma linha: presente de signup perdido',
        );
      }
    } catch (error) {
      // O marcador fica consumido: o tutor perde o presente, mas ninguém paga duas vezes nem
      // recebe um 500 que esconde a causa real. O que NÃO pode é isto acontecer em silêncio —
      // presente perdido sem rastro foi exatamente o defeito da #457.
      this.logger.error(
        { err: error, userId },
        'devolução do marcador de mini-set falhou: presente de signup perdido para este tutor',
      );
    }
  }
}
