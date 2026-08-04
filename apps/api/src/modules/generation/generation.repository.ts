import { HttpException, HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { and, desc, eq, exists, gte, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import { FULL_SET_EXPRESSIONS, genId, type SignupMiniSetSkipReason } from '@nino/shared';

import { DRIZZLE, type Database } from '../../db/drizzle.module';
import { generationJobs, generationStageMetrics, type GenerationJobRow, type NewGenerationJob, type NewGenerationStageMetric } from '../../db/schema/generation-jobs';
import { generationRatings, generationSetRatings } from '../../db/schema/generation-ratings';
import { petMembers, pets } from '../../db/schema/pets';
import { users } from '../../db/schema/users';
import { STORAGE, type StoragePort } from './storage.port';
import {
  classifyGenerationBucket,
  generationBudgetExhaustion,
  isProFullBudgetExhausted,
  type GenerationQuotaWindow,
} from './generation-budget';

/**
 * Motivos de `enqueued: 0` no set completo Pro (#111) — mesma forma que a #494 já validou pro
 * mini-set: "tenta depois" (`daily_quota`) e "nunca vai sair por este pet" não podem chegar iguais
 * a quem decide se tenta de novo.
 */
export type FullExpressionSetSkipReason =
  | 'no_eligible_pet'
  | 'no_consented_source'
  | 'daily_quota'
  | 'already_delivered';

@Injectable()
export class GenerationRepository {
  private readonly logger = new Logger(GenerationRepository.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(STORAGE) private readonly storage: StoragePort,
  ) {}

  /**
   * Falha que NÃO custou dinheiro não queima cota (#399).
   *
   * O Paulo bateu em "Limite de gerações atingido" na primeira geração de teste do build 14 — as
   * tentativas anteriores tinham FALHADO, e mesmo assim consumiram o teto que existe para proteger
   * gasto. Proteger o orçamento contra dinheiro que nunca saiu é proteger nada, e o preço disso é
   * testabilidade, que é o recurso mais escasso aqui.
   *
   * A linha do "a partir daqui já gastou" é o CUSTO REGISTRADO, não um estágio do pipeline. Isso
   * é deliberado: uma geração que já pagou a chamada do Gemini (~US$0,13) e quebrou depois, no
   * recorte ou no storage, custou de verdade e tem que contar. Quem decide é `total_cost_usd`, que
   * o pipeline já preenche por estágio — assim a regra não precisa ser reescrita toda vez que o
   * pipeline ganhar um passo.
   *
   * Só exclui `failed`: job `queued`/`processing` tem custo zero porque ainda não rodou, e precisa
   * continuar reservando a cota — senão o teto vira ficção sob concorrência.
   */
  private static readonly BILLABLE = sql`not (${generationJobs.status} = 'failed' and ${generationJobs.totalCostUsd} = 0)`;

  async create(row: NewGenerationJob): Promise<void> {
    await this.db.insert(generationJobs).values(row);
  }

  /**
   * Reclaim pós-signup (#366): amarra ao novo usuário a geração que ele mesmo fez ANTES de ter
   * conta. É o passo que o índice `generation_jobs_anon_session_idx` já antecipava e que o ADR
   * 0003 promete; sem ele, `requested_by` nunca era preenchido numa linha existente e o job do
   * funil ficava órfão para sempre — o mini-set do signup não saía, por `continue`, sem erro e
   * sem log, e a varredura de retenção tratava o job de um usuário convertido como anônimo.
   *
   * Duas cercas, porque possuir o `anonSessionId` não pode virar roubo de geração alheia:
   *
   * 1. `requested_by IS NULL` — uma sessão só é reclamada UMA vez. Se outra conta já reclamou,
   *    repetir o mesmo id não move nada. Sem isso, quem obtivesse o id de outra pessoa puxaria a
   *    geração dela para a própria conta.
   * 2. Janela de tempo — o reclaim só alcança job recente. O id vive no dispositivo do dono e a
   *    conversão acontece minutos depois da geração; aceitar um id de meses atrás só amplia a
   *    superfície sem servir a ninguém.
   *
   * Não toca em `pet_id`: quando o reclaim chega antes do pet, não há o que amarrar. Quem amarra
   * job a pet, nas duas ordens possíveis, é `adoptAnonymousPortrait` (#522).
   */
  async reclaimAnonymousJobs(
    userId: string,
    anonSessionId: string,
    withinDays: number,
  ): Promise<{ claimed: number; matched: number }> {
    const notBefore = new Date(Date.now() - withinDays * 24 * 60 * 60 * 1000);
    return this.db.transaction(async (transaction) => {
      const tx = transaction as Database;
      // Quantos jobs a sessão tem, INDEPENDENTE de dono. Sem este número, `claimed: 0` significa
      // ao mesmo tempo "não havia nada" e "outra conta já levou" — e a segunda hipótese é a que
      // precisa ser vista. Comparar os dois é o que torna observável tanto um reclaim disputado
      // quanto um erro de janela.
      const [total] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(generationJobs)
        .where(eq(generationJobs.anonSessionId, anonSessionId));
      const claimed = await tx
        .update(generationJobs)
        .set({ requestedBy: userId, updatedAt: new Date() })
        .where(
          and(
            eq(generationJobs.anonSessionId, anonSessionId),
            isNull(generationJobs.requestedBy),
            gte(generationJobs.createdAt, notBefore),
          ),
        )
        .returning({ id: generationJobs.id });
      return { claimed: claimed.length, matched: total?.count ?? 0 };
    });
  }

  /**
   * Dá ao pet o retrato que o tutor gerou ANTES de ter conta (#522).
   *
   * O que grava é a REFERÊNCIA DURÁVEL (`gs://…`), nunca a URL de entrega: a URL assinada expira,
   * e `pets.avatar_uri` é comparado por igualdade crua com `result->>'portraitUrl'` na varredura de
   * retenção (`storage-deletion.repository.ts`). Avatar gravado como URL assinada quebraria a
   * imagem E tiraria o job do alcance da exclusão pedida pelo titular. Quem transforma a referência
   * em URL exibível é a LEITURA (`PetsService`), como já fazem `getView` e os anexos médicos.
   *
   * Idempotente e sem ordem exigida, de propósito: o pet nasce em `POST /pets` (cliente) e o
   * reclaim mora no signup-mini-set, e NADA no contrato garante quem chega primeiro. Por isso os
   * dois caminhos chamam este mesmo método, e ele é escrito para não fazer nada quando não há o que
   * fazer. Fazer a adoção depender da ordem seria reintroduzir o defeito por uma porta nova.
   *
   * Três decisões que não são óbvias:
   *
   * 1. **Só pet sem avatar** (`avatar_uri is null`, e de novo no `UPDATE`). A guarda repetida no
   *    UPDATE não é redundância: entre o SELECT e ele cabe uma chamada concorrente, e sobrescrever
   *    avatar é apagar escolha do tutor.
   * 2. **O job MAIS RECENTE.** Quem gerou duas vezes antes de criar conta vê o ÚLTIMO cartoon na
   *    tela quando o app pede a conta, e é dele que o app fala ("guardei o cartoon aqui"). É também
   *    a mesma escolha que o funil já faz para a espécie — `capture.tsx` invalida a identidade
   *    anterior a cada job novo —, então o retrato e a espécie do pet saem do MESMO job.
   * 3. **Só job de sessão anônima** (`anon_session_id is not null`). É essa a população que esta
   *    correção resgata. Geração feita já com conta carrega `pet_id` desde o enqueue e não passa
   *    por aqui — sem isso, um segundo pet sem avatar poderia herdar o cartoon do primeiro.
   */
  async adoptAnonymousPortrait(
    userId: string,
  ): Promise<{ petId: string; portraitRef: string } | null> {
    return this.db.transaction(async (transaction) => {
      const tx = transaction as Database;
      // Serializa por tutor: `POST /pets` e o signup-mini-set podem estar em voo ao mesmo tempo,
      // e sem isto os dois leem "pet sem avatar" e adotam jobs diferentes no mesmo pet.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${userId}))`);

      const [pet] = await tx
        .select({ id: pets.id })
        .from(pets)
        .innerJoin(petMembers, GenerationRepository.petMembershipOf(userId))
        .where(and(isNull(pets.deletedAt), isNull(pets.avatarUri)))
        .orderBy(desc(pets.createdAt))
        .limit(1);
      if (!pet) return null;

      const [job] = await tx
        .select({
          id: generationJobs.id,
          portraitUrl: sql<string | null>`${generationJobs.result}->>'portraitUrl'`,
        })
        .from(generationJobs)
        .where(
          and(
            eq(generationJobs.requestedBy, userId),
            isNull(generationJobs.petId),
            isNotNull(generationJobs.anonSessionId),
            eq(generationJobs.status, 'done'),
            eq(generationJobs.mode, 'single'),
            sql`${generationJobs.result}->>'portraitUrl' is not null`,
          ),
        )
        .orderBy(desc(generationJobs.createdAt))
        .limit(1);
      if (!job?.portraitUrl) return null;

      // O job guarda a referência durável, mas `canonicalRef` é barato e fecha o caso de um
      // resultado gravado como URL de entrega por algum caminho antigo.
      const portraitRef = this.storage.canonicalRef(job.portraitUrl) ?? job.portraitUrl;

      const [adopted] = await tx
        .update(pets)
        .set({ avatarUri: portraitRef, updatedAt: new Date() })
        .where(and(eq(pets.id, pet.id), isNull(pets.avatarUri)))
        .returning({ id: pets.id });
      if (!adopted) return null;

      // Amarrar o job ao pet é o que tira este cartoon da varredura que apaga geração anônima
      // vencida — a mesma varredura que hoje apagaria, em 30 dias, justamente o cartoon que o app
      // prometeu guardar. A igualdade por URL em `storage-deletion` é a segunda cerca, não a
      // primeira, e ela não sobrevive ao tutor que reenvia o perfil inteiro num PATCH.
      await tx
        .update(generationJobs)
        .set({ petId: pet.id, updatedAt: new Date() })
        .where(and(eq(generationJobs.id, job.id), isNull(generationJobs.petId)));

      return { petId: adopted.id, portraitRef };
    });
  }

  /**
   * A isenção da segunda tentativa guiada (#361), decidida INTEIRAMENTE no servidor.
   *
   * Duas condições, e as duas são consultas ao que já está gravado — nada vem do cliente. Se a
   * isenção pudesse ser pedida no corpo da requisição, bastaria mandar a flag para regerar de
   * graça para sempre; o teto de regeração deixaria de existir na prática.
   *
   * 1. Existe rating NEGATIVO desta identidade. Vale tanto o rating por expressão
   *    (`verdict = 'ruim'`) quanto o do set (`same_pet = false`) — os dois querem dizer "não
   *    parece meu pet", que é exatamente o caso em que o erro foi nosso.
   * 2. Esta identidade ainda NÃO gastou a isenção. Sem isto, todo rating negativo abriria uma
   *    regeração grátis, e bastaria continuar avaliando mal para nunca pagar cota.
   */
  private async deservesGuidedRetry(
    tx: Database,
    identityFilter: SQL<unknown> | undefined,
  ): Promise<boolean> {
    const [row] = await tx
      .select({
        negatives: sql<number>`count(*) filter (where ${generationRatings.id} is not null or ${generationSetRatings.id} is not null)::int`,
        exemptions: sql<number>`count(*) filter (where ${generationJobs.budgetBucket} = 'exempt')::int`,
      })
      .from(generationJobs)
      .leftJoin(
        generationRatings,
        and(eq(generationRatings.jobId, generationJobs.id), eq(generationRatings.verdict, 'ruim')),
      )
      .leftJoin(
        generationSetRatings,
        and(eq(generationSetRatings.jobId, generationJobs.id), eq(generationSetRatings.samePet, false)),
      )
      .where(identityFilter);
    return (row?.negatives ?? 0) > 0 && (row?.exemptions ?? 0) === 0;
  }

  async createWithinDailyLimits(
    row: NewGenerationJob & { generationUnits: number },
    sessionLimit: number,
    { limits, since }: GenerationQuotaWindow,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      // Serializa apenas a admissão de gerações; impede ultrapassar o cap por concorrência.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(117)`);
      // Quota de sessão, do mais confiável para o menos (#126). O tutor autenticado é
      // autoritativo; depois vem a instalação VERIFICADA pelo App Check; `anonSessionId` só entra
      // quando não há nenhum dos dois, porque ele vem do CORPO da requisição — rotacioná-lo a cada
      // chamada zerava o contador e deixava um único ator queimar o orçamento do dia inteiro.
      const identityFilter = row.requestedBy
        ? eq(generationJobs.requestedBy, row.requestedBy)
        : row.appInstanceId
          ? eq(generationJobs.appInstanceId, row.appInstanceId)
          : eq(generationJobs.anonSessionId, row.anonSessionId!);
      // A classificação considera todas as identidades conhecidas para ligar a geração
      // anônima AHA-first à primeira regeração depois do cadastro.
      const previousIdentityFilter = row.requestedBy && row.anonSessionId
        ? or(
          eq(generationJobs.requestedBy, row.requestedBy),
          eq(generationJobs.anonSessionId, row.anonSessionId),
        )!
        : identityFilter;
      const previous = await tx.select({ count: sql<number>`count(*)::int` }).from(generationJobs)
        .where(previousIdentityFilter);
      const hasPrevious = (previous[0]?.count ?? 0) > 0;
      const budgetBucket = classifyGenerationBucket(
        hasPrevious,
        // Só consulta quando pode importar: sem geração anterior o balde é `acquisition` de todo
        // jeito, e a pergunta "houve rating negativo" não muda nada.
        hasPrevious ? await this.deservesGuidedRetry(tx, previousIdentityFilter) : false,
      );
      // Sequencial, não `Promise.all`: uma transação do `pg` é UM client, e disparar N queries nele
      // "em paralelo" não ganha latência nenhuma — o driver serializa de qualquer jeito. É
      // exatamente o padrão que o `pg` avisa que remove em pg@9 (`client.query() enquanto já
      // executa outra query`), e o "paralelismo" do `Promise.all` aqui nunca existiu (#507).
      const global = await tx.select({ units: sql<number>`coalesce(sum(${generationJobs.generationUnits}), 0)::int` }).from(generationJobs)
        .where(and(gte(generationJobs.createdAt, since), GenerationRepository.BILLABLE));
      const bucket = await tx.select({ units: sql<number>`coalesce(sum(${generationJobs.generationUnits}), 0)::int` }).from(generationJobs)
        .where(and(
          gte(generationJobs.createdAt, since),
          GenerationRepository.BILLABLE,
          // `exempt` não tem balde próprio: ele responde só ao teto global, então esta soma é
          // irrelevante para ele e o valor é descartado abaixo.
          budgetBucket === 'acquisition'
            ? eq(generationJobs.budgetBucket, 'acquisition')
            : or(eq(generationJobs.budgetBucket, 'regeneration'), isNull(generationJobs.budgetBucket)),
        ));
      const session = await tx.select({ count: sql<number>`count(*)::int` }).from(generationJobs)
        .where(and(
          gte(generationJobs.createdAt, since),
          identityFilter,
          GenerationRepository.BILLABLE,
        ));
      const exhaustion = generationBudgetExhaustion(
        budgetBucket,
        {
          global: global[0]?.units ?? 0,
          acquisition: budgetBucket === 'acquisition' ? (bucket[0]?.units ?? 0) : 0,
          regeneration: budgetBucket === 'regeneration' ? (bucket[0]?.units ?? 0) : 0,
        },
        row.generationUnits,
        limits,
      );
      if (exhaustion) {
        throw new HttpException({
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          error: 'Too Many Requests',
          ...exhaustion,
        }, HttpStatus.TOO_MANY_REQUESTS);
      }
      if ((session[0]?.count ?? 0) >= sessionLimit) {
        throw new HttpException({
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          error: 'Too Many Requests',
          code: 'generation_session_quota_exhausted',
          bucket: 'session',
          limit: sessionLimit,
        }, HttpStatus.TOO_MANY_REQUESTS);
      }
      await tx.insert(generationJobs).values({ ...row, budgetBucket });
    });
  }

  /**
   * Predicado de "pet que pode receber um set de expressões", em UM lugar só (#495) — compartilhado
   * pelo mini-set gratuito E pelo set completo Pro (#111): os dois exigem exatamente a mesma coisa,
   * um avatar para ancorar a identidade.
   *
   * Usado por dois caminhos no mini-set: a checagem barata que decide se vale abrir a transação
   * pesada, e a própria transação. Escrevê-lo duas vezes trocaria um problema de contenção por uma
   * divergência silenciosa — a checagem barata mais estrita que a real faria o presente parar de
   * sair, e ninguém descobriria porque o sintoma ("mini-set não veio") fica longe da causa.
   */
  private static readonly ELIGIBLE_FOR_EXPRESSION_SET = and(isNull(pets.deletedAt), isNotNull(pets.avatarUri));

  private static petMembershipOf(userId: string): SQL | undefined {
    return and(eq(petMembers.petId, pets.id), eq(petMembers.userId, userId));
  }

  /**
   * O tutor tem ALGUM pet que poderia receber mini-set? `SELECT ... LIMIT 1`, sem lock e sem
   * agregação — existe só para evitar abrir `createSignupMiniSetsWithinDailyLimits` à toa (#495).
   *
   * Responde só "não há NENHUM pet elegível". Cota e consentimento continuam sendo decididos lá
   * dentro, onde precisam da transação.
   */
  async hasPetEligibleForSignupMiniSet(userId: string): Promise<boolean> {
    const [found] = await this.db
      .select({ id: pets.id })
      .from(pets)
      .innerJoin(petMembers, GenerationRepository.petMembershipOf(userId))
      .where(GenerationRepository.ELIGIBLE_FOR_EXPRESSION_SET)
      .limit(1);
    return Boolean(found);
  }

  async createSignupMiniSetsWithinDailyLimits(
    userId: string,
    sessionLimit: number,
    { limits, since }: GenerationQuotaWindow,
  ): Promise<{ jobs: GenerationJobRow[]; skipReason: SignupMiniSetSkipReason | null }> {
    return this.db.transaction(async (tx) => {
      // Primeiro deduplica o tutor; depois serializa a soma global compartilhada. Este fluxo
      // roda uma única vez no onboarding e não fica no caminho quente do guard de autenticação.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${userId}))`);
      await tx.execute(sql`SELECT pg_advisory_xact_lock(117)`);
      // Sequencial, não `Promise.all` (#507): a transação usa UM client só, então o "paralelismo"
      // do `Promise.all` aqui nunca existiu — o `pg` já serializava por trás, e agora avisa que vai
      // deixar de aceitar o padrão em pg@9. A ORDEM abaixo é a mesma que já existia.
      const global = await tx.select({ units: sql<number>`coalesce(sum(${generationJobs.generationUnits}), 0)::int` })
        .from(generationJobs)
        .where(and(gte(generationJobs.createdAt, since), GenerationRepository.BILLABLE));
      const regeneration = await tx.select({ units: sql<number>`coalesce(sum(${generationJobs.generationUnits}), 0)::int` })
        .from(generationJobs).where(and(
          gte(generationJobs.createdAt, since),
          GenerationRepository.BILLABLE,
          or(eq(generationJobs.budgetBucket, 'regeneration'), isNull(generationJobs.budgetBucket)),
        ));
      // NÃO conta a geração de AQUISIÇÃO do funil. Desde o reclaim (#366), o job que a pessoa
      // fez antes de ter conta passa a ter `requested_by` — e contá-lo aqui faria exatamente o
      // que esta issue existe para consertar: quem usou as tentativas do dia e ENTÃO criou
      // conta (o usuário mais engajado) bateria `sessionCount >= sessionLimit` e sairia com
      // zero mini-set, por `break`, sem erro e sem log. O mini-set é presente de signup; o teto
      // de sessão existe para conter regeração, não para punir quem gerou antes de assinar.
      const session = await tx.select({ count: sql<number>`count(*)::int` }).from(generationJobs)
        .where(and(
          gte(generationJobs.createdAt, since),
          eq(generationJobs.requestedBy, userId),
          or(eq(generationJobs.budgetBucket, 'regeneration'), isNull(generationJobs.budgetBucket)),
        ));
      const eligiblePets = await tx.select({ id: pets.id, avatarUri: pets.avatarUri }).from(pets)
        .innerJoin(petMembers, GenerationRepository.petMembershipOf(userId))
        .where(GenerationRepository.ELIGIBLE_FOR_EXPRESSION_SET);
      let globalUnits = global[0]?.units ?? 0;
      let regenerationUnits = regeneration[0]?.units ?? 0;
      let sessionCount = session[0]?.count ?? 0;
      const created: GenerationJobRow[] = [];
      // #494: por que NENHUM pet elegível ganhou set, para o cliente distinguir "tenta depois" de
      // "nunca vai sair" em vez de receber `enqueued: 0` mudo. Flags, não um valor sobrescrito a
      // cada iteração: com vários pets, o QUE ACONTECEU POR ÚLTIMO não é necessariamente o motivo
      // mais útil ao cliente — quota vence sempre que ocorre, porque ela é a única das quatro
      // saídas em que "espera e tenta de novo" ainda funciona (amanhã, UTC); as outras três são
      // definitivas para o pet em questão.
      let sawQuotaExhausted = false;
      let sawNoConsentedSource = false;
      let sawExisting = false;

      for (const pet of eligiblePets) {
        const [existing] = await tx.select({ id: generationJobs.id }).from(generationJobs).where(and(
          eq(generationJobs.petId, pet.id), eq(generationJobs.mode, 'set'), eq(generationJobs.generationUnits, 3),
        )).limit(1);
        if (existing) {
          sawExisting = true;
          continue;
        }
        const exhausted = sessionCount >= sessionLimit || generationBudgetExhaustion(
          'regeneration',
          { global: globalUnits, acquisition: 0, regeneration: regenerationUnits },
          3,
          limits,
        );
        if (exhausted) {
          sawQuotaExhausted = true;
          // Sair daqui em silêncio era indistinguível de "não havia nada a fazer" — e foi
          // justamente uma saída muda dessas que deixou o defeito da #366 viver sem ninguém ver.
          this.logger.warn(
            { userId, sessionCount, sessionLimit, globalUnits, regenerationUnits },
            'signup mini-set interrompido por teto de cota: pets elegíveis ficaram sem set',
          );
          break;
        }
        const source = await this.findConsentedSourcePortrait(tx, userId, pet);
        if (!source) {
          sawNoConsentedSource = true;
          continue;
        }

        const [job] = await tx.insert(generationJobs).values({
          id: genId(), status: 'queued', style: source.style, mode: 'set', generationUnits: 3,
          budgetBucket: 'regeneration',
          inputPhotoRef: source.sourceRef, petId: pet.id, requestedBy: userId, anonSessionId: null,
          consentAcceptedAt: source.consentAcceptedAt, consentPolicyVersion: source.consentPolicyVersion,
        }).returning();
        if (job) created.push(job);
        globalUnits += 3;
        regenerationUnits += 3;
        sessionCount += 1;
      }
      const skipReason: SignupMiniSetSkipReason | null = created.length > 0
        ? null
        : eligiblePets.length === 0
          ? 'no_eligible_pet'
          : sawQuotaExhausted
            ? 'daily_quota'
            : sawNoConsentedSource
              ? 'no_consented_source'
              // `sawExisting` cai por último: com pelo menos um pet elegível e nenhum dos motivos
              // acima, só sobra "todo pet elegível já tinha set" — mas o fallback (`no_eligible_pet`)
              // cobre a impossibilidade teórica de nenhuma flag ter sido marcada, sem estourar.
              : sawExisting
                ? 'already_delivered'
                : 'no_eligible_pet';
      return { jobs: created, skipReason };
    });
  }

  /**
   * A foto-fonte que ANCORA a identidade de um set novo — extraído do mini-set (#111) porque o set
   * completo Pro precisa exatamente da mesma busca. Repetir os dois lugares divergiria em silêncio
   * no primeiro ajuste; aqui um ajuste vale para os dois tiers.
   *
   * Devolve `null` em qualquer um dos três jeitos de não haver fonte válida — o pet sem avatar, sem
   * job de origem CONSENTIDO, ou com referência que o storage não reconhece. O chamador não precisa
   * saber qual dos três: os três significam a mesma coisa, "não há de onde partir".
   */
  private async findConsentedSourcePortrait(
    tx: Database,
    userId: string,
    pet: { id: string; avatarUri: string | null },
  ): Promise<{
    style: string;
    sourceRef: string;
    consentAcceptedAt: Date;
    consentPolicyVersion: string;
  } | null> {
    const avatarRef = pet.avatarUri ? this.storage.canonicalRef(pet.avatarUri) : null;
    if (!avatarRef) return null;

    const [source] = await tx.select({
      style: generationJobs.style,
      portraitUrl: sql<string>`${generationJobs.result}->>'portraitUrl'`,
      consentAcceptedAt: generationJobs.consentAcceptedAt,
      consentPolicyVersion: generationJobs.consentPolicyVersion,
    }).from(generationJobs).where(and(
      // `avatarUri` é editável pelo tutor; igualdade de URL só reforça a busca quando o
      // job também pertence a ele. O vínculo direto ao pet é seguro pela membership do chamador.
      or(
        eq(generationJobs.petId, pet.id),
        and(
          eq(generationJobs.requestedBy, userId),
          sql`${generationJobs.result}->>'portraitUrl' = ${avatarRef}`,
        ),
      ),
      eq(generationJobs.status, 'done'), eq(generationJobs.mode, 'single'),
      isNotNull(generationJobs.consentAcceptedAt), isNotNull(generationJobs.consentPolicyVersion),
    )).orderBy(desc(generationJobs.createdAt)).limit(1);
    if (!source?.consentAcceptedAt || !source.consentPolicyVersion || !source.portraitUrl) return null;

    const sourceRef = this.storage.canonicalRef(source.portraitUrl);
    if (!sourceRef) return null;

    return {
      style: source.style,
      sourceRef,
      consentAcceptedAt: source.consentAcceptedAt,
      consentPolicyVersion: source.consentPolicyVersion,
    };
  }

  /**
   * Set completo Pro (#111). Disparado pelo evento server-authoritative de entitlement
   * (`EntitlementService.applyRevenueCatEvent`), NUNCA por requisição do cliente — por isso não há
   * `sessionLimit` aqui: quem pede é o servidor, uma vez por evento, e o número de pets do tutor já
   * é o teto natural do lote.
   *
   * Duas diferenças deliberadas em relação ao mini-set:
   *
   * 1. **Balde PRÓPRIO** (`pro_full`), nunca `regeneration`. O mini-set de signup e a regeração do
   *    funil gratuito vivem em `regeneration`; um lote pago de N pets não pode competir por aquele
   *    pool — é exatamente o penhasco de disponibilidade que o Sherlock mediu na #111 (dois
   *    assinantes num dia zerariam o orçamento do hook viral). `isProFullBudgetExhausted` já reserva
   *    `acquisitionReserve + regeneration` do teto global antes de deixar o lote pago consumir o
   *    resto — ver `effectiveProFullLimit` (`generation-budget.ts`).
   * 2. **Dedupe por pet** com a MESMA forma do mini-set (`petId` + `mode='set'` + `generationUnits`
   *    do tier), o que faz esta função ser idempotente: o mesmo tutor virando Pro de novo (renovação,
   *    reativação) nunca gera um segundo set para um pet que já tem um.
   */
  async createFullExpressionSetsWithinDailyLimits(
    userId: string,
    { limits, since }: GenerationQuotaWindow,
  ): Promise<{ jobs: GenerationJobRow[]; skipReason: FullExpressionSetSkipReason | null }> {
    const units = FULL_SET_EXPRESSIONS.length;
    return this.db.transaction(async (transaction) => {
      const tx = transaction as Database;
      // Mesmo par de locks do mini-set: dedup por tutor primeiro, depois a soma global
      // compartilhada — este fluxo roda uma vez por evento de billing, não no caminho quente.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${userId}))`);
      await tx.execute(sql`SELECT pg_advisory_xact_lock(117)`);
      const global = await tx.select({ units: sql<number>`coalesce(sum(${generationJobs.generationUnits}), 0)::int` })
        .from(generationJobs)
        .where(and(gte(generationJobs.createdAt, since), GenerationRepository.BILLABLE));
      const proFull = await tx.select({ units: sql<number>`coalesce(sum(${generationJobs.generationUnits}), 0)::int` })
        .from(generationJobs).where(and(
          gte(generationJobs.createdAt, since),
          GenerationRepository.BILLABLE,
          eq(generationJobs.budgetBucket, 'pro_full'),
        ));
      const eligiblePets = await tx.select({ id: pets.id, avatarUri: pets.avatarUri }).from(pets)
        .innerJoin(petMembers, GenerationRepository.petMembershipOf(userId))
        .where(GenerationRepository.ELIGIBLE_FOR_EXPRESSION_SET);

      let globalUnits = global[0]?.units ?? 0;
      let proFullUnits = proFull[0]?.units ?? 0;
      const created: GenerationJobRow[] = [];
      // Mesma forma da #494: flags, não um valor sobrescrito a cada pet — `daily_quota` vence
      // porque é o único motivo em que "espera e tenta de novo" ainda funciona (amanhã, UTC).
      let sawQuotaExhausted = false;
      let sawNoConsentedSource = false;
      let sawExisting = false;

      for (const pet of eligiblePets) {
        const [existing] = await tx.select({ id: generationJobs.id }).from(generationJobs).where(and(
          eq(generationJobs.petId, pet.id), eq(generationJobs.mode, 'set'), eq(generationJobs.generationUnits, units),
        )).limit(1);
        if (existing) {
          sawExisting = true;
          continue;
        }

        if (isProFullBudgetExhausted({ global: globalUnits, proFull: proFullUnits }, units, limits)) {
          sawQuotaExhausted = true;
          this.logger.warn(
            { userId, globalUnits, proFullUnits, limits },
            'set completo Pro interrompido por teto de orçamento: pets elegíveis ficaram sem set (#111)',
          );
          break;
        }

        const source = await this.findConsentedSourcePortrait(tx, userId, pet);
        if (!source) {
          sawNoConsentedSource = true;
          continue;
        }

        const [job] = await tx.insert(generationJobs).values({
          id: genId(), status: 'queued', style: source.style, mode: 'set', generationUnits: units,
          budgetBucket: 'pro_full',
          inputPhotoRef: source.sourceRef, petId: pet.id, requestedBy: userId, anonSessionId: null,
          consentAcceptedAt: source.consentAcceptedAt, consentPolicyVersion: source.consentPolicyVersion,
        }).returning();
        if (job) created.push(job);
        globalUnits += units;
        proFullUnits += units;
      }

      const skipReason: FullExpressionSetSkipReason | null = created.length > 0
        ? null
        : eligiblePets.length === 0
          ? 'no_eligible_pet'
          : sawQuotaExhausted
            ? 'daily_quota'
            : sawNoConsentedSource
              ? 'no_consented_source'
              : sawExisting
                ? 'already_delivered'
                : 'no_eligible_pet';
      return { jobs: created, skipReason };
    });
  }

  async get(id: string): Promise<GenerationJobRow | null> {
    const rows = await this.db.select().from(generationJobs).where(eq(generationJobs.id, id)).limit(1);
    return rows[0] ?? null;
  }

  /** Reserva custo adicional antes de um retry pago. A mesma trava da admissão impede que
   * workers concorrentes atravessem o teto; a unidade fica contabilizada mesmo se o retry falhar. */
  async reserveRetryUnits(
    id: string,
    units: number,
    { limits, since }: GenerationQuotaWindow,
  ): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(117)`);
      const [job] = await tx.select({ budgetBucket: generationJobs.budgetBucket })
        .from(generationJobs).where(eq(generationJobs.id, id)).limit(1);
      if (!job) return false;
      const global = await tx.select({ units: sql<number>`coalesce(sum(${generationJobs.generationUnits}), 0)::int` })
        .from(generationJobs)
        .where(and(gte(generationJobs.createdAt, since), GenerationRepository.BILLABLE));
      const globalUnits = global[0]?.units ?? 0;

      // Set completo Pro (#111): retry do lote pago mora no PRÓPRIO balde, nunca no fallback de
      // aquisição/regeração abaixo — cair nele checaria o QC do lote Pro contra a régua ERRADA
      // (e, pior, deixaria a reserva de aquisição do funil gratuito absorver o retry de outro
      // tutor).
      if (job.budgetBucket === 'pro_full') {
        const proFull = await tx.select({ units: sql<number>`coalesce(sum(${generationJobs.generationUnits}), 0)::int` })
          .from(generationJobs).where(and(
            gte(generationJobs.createdAt, since),
            GenerationRepository.BILLABLE,
            eq(generationJobs.budgetBucket, 'pro_full'),
          ));
        if (isProFullBudgetExhausted({ global: globalUnits, proFull: proFull[0]?.units ?? 0 }, units, limits)) {
          return false;
        }
        await tx.update(generationJobs).set({
          generationUnits: sql`${generationJobs.generationUnits} + ${units}`,
          updatedAt: new Date(),
        }).where(eq(generationJobs.id, id));
        return true;
      }

      // Jobs anteriores à migration não têm balde; regeração é o fallback conservador,
      // pois jamais permite que um retry legado invada a reserva de aquisição.
      const budgetBucket = job.budgetBucket ?? 'regeneration';
      const bucket = await tx.select({ units: sql<number>`coalesce(sum(${generationJobs.generationUnits}), 0)::int` })
        .from(generationJobs).where(and(
          gte(generationJobs.createdAt, since),
          GenerationRepository.BILLABLE,
          budgetBucket === 'regeneration'
            ? or(eq(generationJobs.budgetBucket, 'regeneration'), isNull(generationJobs.budgetBucket))
            : eq(generationJobs.budgetBucket, 'acquisition'),
        ));
      if (generationBudgetExhaustion(
        budgetBucket,
        {
          global: globalUnits,
          acquisition: budgetBucket === 'acquisition' ? (bucket[0]?.units ?? 0) : 0,
          regeneration: budgetBucket === 'regeneration' ? (bucket[0]?.units ?? 0) : 0,
        },
        units,
        limits,
      )) return false;

      await tx.update(generationJobs).set({
        generationUnits: sql`${generationJobs.generationUnits} + ${units}`,
        updatedAt: new Date(),
      }).where(eq(generationJobs.id, id));
      return true;
    });
  }

  /** Claim atômico: pega 1 job `queued` e marca `processing` (FOR UPDATE SKIP LOCKED) — idempotência do ADR 0005.
   * RETURNING id (não *) + get(): o `sql` raw devolveria colunas snake_case; o get() do Drizzle mapeia camelCase. */
  async takeNextQueued(): Promise<GenerationJobRow | null> {
    const res = await this.db.execute<{ id: string }>(sql`
      UPDATE generation_jobs SET status = 'processing', updated_at = now()
      WHERE id = (
        SELECT id FROM generation_jobs
        WHERE status = 'queued'
        ORDER BY created_at ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      )
      RETURNING id`);
    const id = res.rows[0]?.id;
    return id ? this.get(id) : null;
  }

  async update(id: string, patch: Partial<GenerationJobRow>): Promise<GenerationJobRow | null> {
    await this.db
      .update(generationJobs)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(generationJobs.id, id));
    return this.get(id);
  }

  /**
   * #506: fecha um job travado em `processing` como `failed`, SE ele ainda estiver `processing` —
   * a mesma guarda condicional de `takeNextQueued`, sem precisar do claim atômico via Cloud Tasks
   * da #509. Ela existe pela corrida ESTREITA entre o poll ler "está processando há tempo demais" e
   * esta escrita: se o processor real desta MESMA instância terminar o job nesse meio-tempo, o
   * `WHERE status = 'processing'` faz esta escrita virar no-op (0 linhas) em vez de sobrescrever um
   * resultado que acabou de chegar. `GenerationService.healIfStalled` decide QUANDO chamar isto.
   */
  async markStalledAsFailed(id: string, failureRequestId: string): Promise<GenerationJobRow | null> {
    const updated = await this.db
      .update(generationJobs)
      .set({
        status: 'failed',
        stage: null,
        error: 'generation_stalled',
        failureRequestId,
        updatedAt: new Date(),
      })
      .where(and(eq(generationJobs.id, id), eq(generationJobs.status, 'processing')))
      .returning({ id: generationJobs.id });
    return updated[0] ? this.get(updated[0].id) : null;
  }

  async withResultPersistenceLock<T>(
    job: Pick<GenerationJobRow, 'petId' | 'requestedBy'>,
    persist: () => Promise<T>,
  ): Promise<{ allowed: false } | { allowed: true; value: T }> {
    return this.db.transaction(async (tx) => {
      if (job.petId) {
        const [activePet] = await tx
          .select({ id: pets.id })
          .from(pets)
          .where(and(
            eq(pets.id, job.petId),
            isNull(pets.deletedAt),
            exists(tx.select({ petId: petMembers.petId }).from(petMembers)
              .where(eq(petMembers.petId, job.petId))),
          ))
          .for('key share')
          .limit(1);
        if (!activePet) return { allowed: false };
      } else if (job.requestedBy) {
        const [activeUser] = await tx
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.id, job.requestedBy), isNull(users.deletedAt)))
          .for('key share')
          .limit(1);
        if (!activeUser) return { allowed: false };
      }

      // A exclusão de conta usa a mesma trava depois de estabilizar as linhas de ownership.
      // Mantê-la durante upload + update impede que o plano seja materializado entre o gate
      // e a persistência do resultado de um job que já estava em processamento.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(117)`);
      return { allowed: true, value: await persist() };
    });
  }

  async recordStage(metric: NewGenerationStageMetric): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.insert(generationStageMetrics).values(metric);
      await tx.update(generationJobs).set({
        totalCostUsd: sql`${generationJobs.totalCostUsd} + ${metric.costUsd}`,
        updatedAt: new Date(),
      }).where(eq(generationJobs.id, metric.jobId));
    });
  }

  async belongsToSession(id: string, anonSessionId: string): Promise<boolean> {
    const rows = await this.db.select({ id: generationJobs.id }).from(generationJobs)
      .where(and(eq(generationJobs.id, id), eq(generationJobs.anonSessionId, anonSessionId))).limit(1);
    return rows.length === 1;
  }

  async belongsToUser(id: string, userId: string): Promise<boolean> {
    const rows = await this.db.select({ id: generationJobs.id }).from(generationJobs)
      .where(and(eq(generationJobs.id, id), eq(generationJobs.requestedBy, userId))).limit(1);
    return rows.length === 1;
  }

  async experimentSummary(): Promise<{ averageCostUsd: number; likenessPassRate: number | null }> {
    const result = await this.db.execute<{ average_cost_usd: string | null; likeness_pass_rate: string | null }>(sql`
      WITH costs AS (
        SELECT job_id, SUM(cost_usd) AS total_cost_usd
        FROM generation_stage_metrics GROUP BY job_id
      ), cost_summary AS (
        SELECT AVG(costs.total_cost_usd) AS average_cost_usd
        FROM generation_jobs LEFT JOIN costs ON costs.job_id = generation_jobs.id
        WHERE generation_jobs.status = 'done'
      ), rating_summary AS (
        SELECT AVG(CASE WHEN generation_ratings.verdict = 'legal' THEN 1.0 ELSE 0.0 END)
          AS likeness_pass_rate
        FROM generation_ratings
        INNER JOIN generation_jobs ON generation_jobs.id = generation_ratings.job_id
        WHERE generation_jobs.status = 'done'
      )
      SELECT cost_summary.average_cost_usd::text AS average_cost_usd,
        rating_summary.likeness_pass_rate::text AS likeness_pass_rate
      FROM cost_summary CROSS JOIN rating_summary
    `);
    const row = result.rows[0];
    return {
      averageCostUsd: Number(row?.average_cost_usd ?? 0),
      likenessPassRate: row?.likeness_pass_rate == null ? null : Number(row.likeness_pass_rate),
    };
  }
}
