import { Logger } from '@nestjs/common';

import { OnboardingController } from './onboarding.controller';
import type { UsersRepository } from './users.repository';
import type { GenerationService } from '../generation/generation.service';

function make(users: unknown, generation: unknown): OnboardingController {
  return new OnboardingController(
    users as UsersRepository,
    generation as GenerationService,
  );
}

/**
 * Fake do lado de geração. Existe para que um método NOVO no port não deixe testes antigos
 * "passando" por acidente: quando `hasPetEligibleForSignupMiniSet` nasceu (#495), todo mock inline
 * ficou sem ele, e a chamada virava TypeError engolido pelo `catch` da compensação — verde pelo
 * motivo errado. Com um fake único, o port cresce em um lugar só.
 */
/**
 * `enqueueSignupMiniSets` devolve `{ jobs, skipReason }` desde a #494. O default do fake usa
 * `no_eligible_pet` — o motivo mais comum medido em produção — mas isso só importa quando `jobs`
 * está vazio; com `jobs` não-vazio o controller descarta o campo (ver `signupMiniSet`).
 */
function enqueueResult(
  jobs: Array<Record<string, unknown>>,
  skipReason: string | null = jobs.length === 0 ? 'no_eligible_pet' : null,
) {
  return { jobs, skipReason };
}

function makeGeneration(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    hasPetEligibleForSignupMiniSet: jest.fn().mockResolvedValue(true),
    enqueueSignupMiniSets: jest.fn().mockResolvedValue(enqueueResult([])),
    reclaimAnonymousSession: jest.fn().mockResolvedValue(0),
    adoptAnonymousPortrait: jest.fn().mockResolvedValue(null),
    ...overrides,
  };
}

/**
 * Fake COM ESTADO do marcador one-shot, em vez de mock de valor fixo (#457).
 *
 * O que está sob teste aqui é uma máquina de estados: consumir só quando o marcador está livre,
 * devolver só o que ESTA chamada gravou. Um `mockResolvedValue(true)` apaga justamente essa
 * semântica — a cerca ficaria verde com um controller que consome duas vezes, ou que devolve o
 * marcador de outra chamada. O fake replica as duas condições do SQL (`IS NULL` no consume,
 * igualdade do timestamp no release), então a sequência "primeira chamada sem pet → segunda com
 * pet" pode ser exercida de verdade.
 */
function makeUsers(): {
  marker: () => Date | null;
  consumeSignupMiniSetEvaluation: jest.Mock;
  releaseSignupMiniSetEvaluation: jest.Mock;
} {
  let marker: Date | null = null;
  let tick = 0;
  return {
    marker: () => marker,
    consumeSignupMiniSetEvaluation: jest.fn(async () => {
      if (marker) return null; // `WHERE signup_mini_set_evaluated_at IS NULL`
      marker = new Date(1_700_000_000_000 + tick++);
      return marker;
    }),
    releaseSignupMiniSetEvaluation: jest.fn(async (_userId: string, evaluatedAt: Date) => {
      if (marker?.getTime() !== evaluatedAt.getTime()) return false; // só desfaz a PRÓPRIA escrita
      marker = null;
      return true;
    }),
  };
}

describe('OnboardingController', () => {
  it('only evaluates the authenticated user once', async () => {
    const users = makeUsers();
    const generation = makeGeneration({
      enqueueSignupMiniSets: jest.fn().mockResolvedValue(enqueueResult([{ id: 'job-1' }])),
      reclaimAnonymousSession: jest.fn().mockResolvedValue(0),
    });
    const controller = make(users, generation);

    await expect(controller.signupMiniSet({}, 'user-1')).resolves.toEqual({
      enqueued: 1,
      alreadyEvaluated: false,
      reclaimed: 0,
    });
    expect(generation.enqueueSignupMiniSets).toHaveBeenCalledWith('user-1');
  });

  it('does not touch generation after the marker was consumed', async () => {
    const users = makeUsers();
    await users.consumeSignupMiniSetEvaluation();
    const generation = makeGeneration({ enqueueSignupMiniSets: jest.fn(), reclaimAnonymousSession: jest.fn() });
    const controller = make(users, generation);

    await expect(controller.signupMiniSet({}, 'user-1')).resolves.toEqual({
      enqueued: 0,
      alreadyEvaluated: true,
      reclaimed: 0,
    });
    expect(generation.enqueueSignupMiniSets).not.toHaveBeenCalled();
  });

  it('reclama a sessão anônima quando o cliente manda o anonSessionId', async () => {
    const users = makeUsers();
    const generation = makeGeneration({
      enqueueSignupMiniSets: jest.fn().mockResolvedValue(enqueueResult([])),
      reclaimAnonymousSession: jest.fn().mockResolvedValue(1),
    });
    const controller = make(users, generation);

    const res = await controller.signupMiniSet({ anonSessionId: 'sess-abc' }, 'user-1');

    expect(generation.reclaimAnonymousSession).toHaveBeenCalledWith('user-1', 'sess-abc');
    expect(res.reclaimed).toBe(1);
  });

  /**
   * O reclaim é o que dá ao titular o direito de pedir a exclusão daquela geração. Amarrá-lo à
   * sobra de orçamento do mini-set faria esse direito depender do teto diário — quem chegasse com
   * a cota estourada ficaria com a própria foto órfã no sistema.
   */
  it('reclama mesmo quando o mini-set já foi avaliado e nada é enfileirado', async () => {
    const users = makeUsers();
    await users.consumeSignupMiniSetEvaluation();
    const generation = makeGeneration({
      enqueueSignupMiniSets: jest.fn(),
      reclaimAnonymousSession: jest.fn().mockResolvedValue(2),
    });
    const controller = make(users, generation);

    const res = await controller.signupMiniSet({ anonSessionId: 'sess-abc' }, 'user-1');

    expect(res).toEqual({ enqueued: 0, alreadyEvaluated: true, reclaimed: 2 });
    expect(generation.reclaimAnonymousSession).toHaveBeenCalledWith('user-1', 'sess-abc');
  });

  it('sem anonSessionId não chama o reclaim (quem já tinha conta não tem sessão anônima)', async () => {
    const users = makeUsers();
    const generation = makeGeneration({
      enqueueSignupMiniSets: jest.fn().mockResolvedValue(enqueueResult([])),
      reclaimAnonymousSession: jest.fn(),
    });
    const controller = make(users, generation);

    const res = await controller.signupMiniSet(undefined, 'user-1');

    expect(generation.reclaimAnonymousSession).not.toHaveBeenCalled();
    expect(res.reclaimed).toBe(0);
  });

  /**
   * #457, achado no review adversarial da #439. A #439 passou a chamar esta rota no ÚNICO instante
   * em que o tutor provadamente não tem pet: o pet nasce depois, no mesmo passo, e nasce com
   * `avatarUri: null` — e `enqueueSignupMiniSets` só gera para pet com avatar. O marcador one-shot
   * era consumido mesmo assim, então o presente de signup sumia PARA SEMPRE, em silêncio, com
   * `alreadyEvaluated: false` na resposta. Regra nova: nada enfileirado, nada consumido.
   */
  describe('presente de signup quando nada é enfileirado (#457)', () => {
    // O nome diz "havia pet": quem cobre a ausência de pet é a cerca do curto-circuito (#495), logo
    // abaixo — lá o enqueue nem chega a ser chamado. Aqui o pet EXISTE e mesmo assim nada foi
    // enfileirado (cota do dia estourada, consentimento negado), que é o outro zero possível.
    it('devolve o marcador quando havia pet elegível mas nada foi enfileirado', async () => {
      const users = makeUsers();
      const generation = makeGeneration({
        hasPetEligibleForSignupMiniSet: jest.fn().mockResolvedValue(true),
        // Pet EXISTE (diferente da cerca do #495 logo abaixo) e mesmo assim nada saiu — cota do
        // dia estourada é um dos dois motivos reais dessa combinação (#494; o outro é
        // `no_consented_source`). Qualquer um dos dois prova o mesmo ponto aqui: o campo chega.
        enqueueSignupMiniSets: jest.fn().mockResolvedValue(enqueueResult([], 'daily_quota')),
        reclaimAnonymousSession: jest.fn().mockResolvedValue(0),
      });
      const controller = make(users, generation);

      await expect(controller.signupMiniSet({}, 'user-1')).resolves.toEqual({
        enqueued: 0,
        alreadyEvaluated: false,
        reclaimed: 0,
        reason: 'daily_quota',
      });
      expect(users.marker()).toBeNull();
      // O marcador é POR TUTOR: sem esta asserção, um controller que devolvesse o marcador do
      // usuário errado passaria verde — o fake ignora o id, como o SQL não ignora.
      expect(users.releaseSignupMiniSetEvaluation).toHaveBeenCalledWith('user-1', expect.any(Date));
    });

    it('sem pet elegível, nem chega a abrir a transação pesada (#495)', async () => {
      // A regressão que a #457 criou: o marcador deixou de ser curto-circuito, então TODO tutor
      // recém-convertido (que, pela #439, é exatamente quem não tem pet ainda) passava a rodar
      // `createSignupMiniSetsWithinDailyLimits` a cada repetição da rota — e essa transação toma o
      // `pg_advisory_xact_lock(117)`, o MESMO lock global do caminho de geração PAGA.
      const users = makeUsers();
      const generation = makeGeneration({
        hasPetEligibleForSignupMiniSet: jest.fn().mockResolvedValue(false),
        // `mockResolvedValue(enqueueResult([]))`, e não `jest.fn()` pelado: se o curto-circuito for
        // removido, esta cerca tem que falhar na ASSERÇÃO de "não foi chamado", não em um
        // `TypeError` lá no controller — erro ilegível esconde qual invariante quebrou.
        enqueueSignupMiniSets: jest.fn().mockResolvedValue(enqueueResult([])),
        reclaimAnonymousSession: jest.fn().mockResolvedValue(0),
      });
      const controller = make(users, generation);

      await expect(controller.signupMiniSet({}, 'user-1')).resolves.toEqual({
        enqueued: 0,
        alreadyEvaluated: false,
        reclaimed: 0,
        // O curto-circuito NUNCA abre a transação pesada, então o único motivo que ele sabe
        // explicar é o próprio: não há pet elegível (#494/#495).
        reason: 'no_eligible_pet',
      });
      expect(generation.enqueueSignupMiniSets).not.toHaveBeenCalled();
      // E o presente continua de pé: o curto-circuito não pode desfazer o conserto da #457.
      expect(users.marker()).toBeNull();
    });

    it('com pet elegível, o curto-circuito sai da frente e o presente é entregue', async () => {
      const users = makeUsers();
      const generation = makeGeneration({
        hasPetEligibleForSignupMiniSet: jest.fn().mockResolvedValue(true),
        enqueueSignupMiniSets: jest.fn().mockResolvedValue(enqueueResult([{ id: 'job-1' }])),
        reclaimAnonymousSession: jest.fn().mockResolvedValue(0),
      });
      const controller = make(users, generation);

      await expect(controller.signupMiniSet({}, 'user-1')).resolves.toEqual({
        enqueued: 1,
        alreadyEvaluated: false,
        reclaimed: 0,
      });
      expect(users.marker()).not.toBeNull();
    });

    it('marcador já gasto: nem a checagem barata roda — a resposta já é terminal', async () => {
      const users = makeUsers();
      await users.consumeSignupMiniSetEvaluation();
      const generation = makeGeneration({
        hasPetEligibleForSignupMiniSet: jest.fn(),
        enqueueSignupMiniSets: jest.fn(),
        reclaimAnonymousSession: jest.fn().mockResolvedValue(0),
      });
      const controller = make(users, generation);

      await controller.signupMiniSet({}, 'user-1');

      expect(generation.hasPetEligibleForSignupMiniSet).not.toHaveBeenCalled();
    });

    it('registra quando a devolução não casa linha nenhuma, em vez de perder o presente calado', async () => {
      // Conta apagada entre o consume e o release, ou chamada concorrente: o UPDATE casa zero
      // linhas. O tutor fica sem o presente de qualquer jeito — o que não pode é isso ser
      // invisível, porque perder o presente EM SILÊNCIO é literalmente o defeito da #457.
      const users = makeUsers();
      users.releaseSignupMiniSetEvaluation.mockResolvedValue(false);
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const generation = makeGeneration({
        enqueueSignupMiniSets: jest.fn().mockResolvedValue(enqueueResult([])),
        reclaimAnonymousSession: jest.fn().mockResolvedValue(0),
      });
      const controller = make(users, generation);

      await controller.signupMiniSet({}, 'user-1');

      expect(warn).toHaveBeenCalledWith(
        { userId: 'user-1' },
        expect.stringContaining('presente de signup perdido'),
      );
      warn.mockRestore();
    });

    it('o tutor recebe o mini-set na chamada seguinte, quando o pet ganha avatar', async () => {
      // O critério de aceite que importa: não basta o marcador voltar, tem que RENDER presente.
      //
      // A sequência é a REAL da #439, e desde o curto-circuito (#495) ela mora na elegibilidade,
      // não no retorno do enqueue: no signup o pet ainda nem existe (`false`, e o enqueue nem é
      // chamado), e só depois ele nasce com avatar (`true`). Fixar isso no enqueue com fila
      // posicional deixaria a cerca verde exercitando outro cenário — o do tutor que JÁ tem pet e
      // esbarrou na cota.
      const users = makeUsers();
      const generation = makeGeneration({
        hasPetEligibleForSignupMiniSet: jest.fn()
          .mockResolvedValueOnce(false) // signup: o pet ainda nem existe
          .mockResolvedValueOnce(true), // depois: pet com avatar
        enqueueSignupMiniSets: jest.fn().mockResolvedValue(enqueueResult([{ id: 'job-1' }])),
        reclaimAnonymousSession: jest.fn().mockResolvedValue(0),
      });
      const controller = make(users, generation);

      await controller.signupMiniSet({}, 'user-1');
      const segunda = await controller.signupMiniSet({}, 'user-1');

      expect(segunda).toEqual({ enqueued: 1, alreadyEvaluated: false, reclaimed: 0 });
      expect(users.marker()).not.toBeNull(); // agora sim: presente entregue, marcador gasto
      // A 1ª chamada não pode ter encostado na transação pesada — é o ponto todo da #495.
      expect(generation.enqueueSignupMiniSets).toHaveBeenCalledTimes(1);
    });

    it('NÃO devolve o marcador quando enfileirou — o presente é one-shot, não recorrente', async () => {
      // A borda oposta, e ela custa dinheiro: devolver o marcador depois de enfileirar faria cada
      // pet novo render outro mini-set de graça, para sempre.
      const users = makeUsers();
      const generation = makeGeneration({
        enqueueSignupMiniSets: jest.fn().mockResolvedValue(enqueueResult([{ id: 'job-1' }])),
        reclaimAnonymousSession: jest.fn().mockResolvedValue(0),
      });
      const controller = make(users, generation);

      await controller.signupMiniSet({}, 'user-1');
      const segunda = await controller.signupMiniSet({}, 'user-1');

      expect(users.releaseSignupMiniSetEvaluation).not.toHaveBeenCalled();
      expect(segunda).toEqual({ enqueued: 0, alreadyEvaluated: true, reclaimed: 0 });
      expect(generation.enqueueSignupMiniSets).toHaveBeenCalledTimes(1);
    });

    it('não tenta devolver um marcador que esta chamada nem consumiu', async () => {
      const users = makeUsers();
      await users.consumeSignupMiniSetEvaluation(); // alguém já gastou antes
      const generation = makeGeneration({
        enqueueSignupMiniSets: jest.fn(),
        reclaimAnonymousSession: jest.fn().mockResolvedValue(0),
      });
      const controller = make(users, generation);

      await controller.signupMiniSet({}, 'user-1');

      expect(users.releaseSignupMiniSetEvaluation).not.toHaveBeenCalled();
      expect(users.marker()).not.toBeNull();
    });

    it('devolve o marcador quando o enfileiramento FALHA, e deixa o erro subir', async () => {
      // A transação de `createSignupMiniSetsWithinDailyLimits` faz rollback, então nada foi criado;
      // e mesmo se ela tivesse commitado antes do erro, a dedupe por pet (`mode='set'`,
      // `generationUnits=3`) impede que a retentativa gere um segundo set. Manter o marcador aqui
      // perderia o presente por um erro transitório de banco — o mesmo defeito, por outra porta.
      const users = makeUsers();
      const generation = makeGeneration({
        enqueueSignupMiniSets: jest.fn().mockRejectedValue(new Error('deadlock detected')),
        reclaimAnonymousSession: jest.fn().mockResolvedValue(0),
      });
      const controller = make(users, generation);

      await expect(controller.signupMiniSet({}, 'user-1')).rejects.toThrow('deadlock detected');
      expect(users.marker()).toBeNull();
    });

    it('a CHECAGEM BARATA que explode também devolve o marcador (#495)', async () => {
      // Achado do review adversarial deste PR: a checagem do curto-circuito nasceu FORA do `try`,
      // e ela é um SELECT — falha por pool esgotado, statement timeout ou conexão derrubada,
      // exatamente a classe de erro transitório que a cerca acima existe para cobrir. Fora do
      // `try`, o marcador ficava consumido e ninguém compensava: presente perdido para sempre, em
      // silêncio. É o defeito da #457 de novo, por uma porta que este PR abriu.
      const users = makeUsers();
      const generation = makeGeneration({
        hasPetEligibleForSignupMiniSet: jest.fn().mockRejectedValue(new Error('connection terminated')),
        reclaimAnonymousSession: jest.fn().mockResolvedValue(0),
      });
      const controller = make(users, generation);

      await expect(controller.signupMiniSet({}, 'user-1')).rejects.toThrow('connection terminated');
      expect(users.marker()).toBeNull();
      // E o presente segue disponível: a chamada seguinte volta a poder consumir o marcador.
      expect(users.releaseSignupMiniSetEvaluation).toHaveBeenCalledWith('user-1', expect.any(Date));
    });

    it('um release que falha não mascara o erro original do enfileiramento', async () => {
      const users = makeUsers();
      users.releaseSignupMiniSetEvaluation.mockRejectedValue(new Error('banco fora do ar'));
      const generation = makeGeneration({
        enqueueSignupMiniSets: jest.fn().mockRejectedValue(new Error('deadlock detected')),
        reclaimAnonymousSession: jest.fn().mockResolvedValue(0),
      });
      const controller = make(users, generation);

      // O erro que sobe tem que ser o que EXPLICA a falha, não o da compensação que veio depois.
      await expect(controller.signupMiniSet({}, 'user-1')).rejects.toThrow('deadlock detected');
    });
  });

  it('sem usuário autenticado não reclama nada', async () => {
    const users = makeUsers();
    const generation = makeGeneration({ enqueueSignupMiniSets: jest.fn(), reclaimAnonymousSession: jest.fn() });
    const controller = make(users, generation);

    await expect(
      controller.signupMiniSet({ anonSessionId: 'sess-abc' }, undefined),
    ).resolves.toEqual({ enqueued: 0, alreadyEvaluated: true, reclaimed: 0 });
    expect(generation.reclaimAnonymousSession).not.toHaveBeenCalled();
  });
});

/**
 * A adoção do retrato dentro do signup-mini-set (#522/#499).
 *
 * Os dois defeitos que a Soleira mediu no device têm a MESMA causa — ninguém preenchia
 * `pets.avatar_uri` com o retrato do job reclamado:
 *
 * 1. o pet nasce na conta sem retrato (o RG PET mostra o mascote);
 * 2. o presente de signup não roda para NINGUÉM que veio pelo funil, porque a elegibilidade do
 *    mini-set é `avatar_uri is not null` e todo pet do funil nascia com `null`.
 *
 * Por isso a adoção mora ANTES da avaliação do presente nesta rota: é ela que torna o pet elegível.
 */
describe('OnboardingController · o retrato atravessa o signup (#522)', () => {
  const USER = 'user-1';

  it('adota o retrato logo depois do reclaim', async () => {
    const users = makeUsers();
    const generation = makeGeneration({ reclaimAnonymousSession: jest.fn().mockResolvedValue(1) });

    await make(users, generation).signupMiniSet({ anonSessionId: 'sess-abc' }, USER);

    expect(generation.adoptAnonymousPortrait).toHaveBeenCalledWith(USER);
  });

  it('a adoção é o que torna o pet elegível ao presente — e o presente enfileira', async () => {
    const users = makeUsers();
    // Fake COM ESTADO, não valor fixo: o pet só passa a ser elegível DEPOIS da adoção, que é
    // exatamente a transição que o defeito impedia. Com `mockResolvedValue(true)` esta cerca
    // ficaria verde mesmo com a adoção removida — o defeito #2 voltaria sem ninguém ver.
    let temAvatar = false;
    const generation = makeGeneration({
      reclaimAnonymousSession: jest.fn().mockResolvedValue(1),
      adoptAnonymousPortrait: jest.fn(async () => {
        temAvatar = true;
        return 'gs://nino-assets/jobs/abc/portrait.png';
      }),
      hasPetEligibleForSignupMiniSet: jest.fn(async () => temAvatar),
      enqueueSignupMiniSets: jest.fn().mockResolvedValue(enqueueResult([{ id: 'job-set-1', petId: 'pet-1' }])),
    });

    const resposta = await make(users, generation).signupMiniSet({ anonSessionId: 'sess-abc' }, USER);

    expect(resposta).toEqual({ enqueued: 1, alreadyEvaluated: false, reclaimed: 1 });
    expect(generation.enqueueSignupMiniSets).toHaveBeenCalledWith(USER);
  });

  it('adoção que explode não derruba a rota nem perde o reclaim', async () => {
    const users = makeUsers();
    const generation = makeGeneration({
      reclaimAnonymousSession: jest.fn().mockResolvedValue(2),
      adoptAnonymousPortrait: jest.fn().mockRejectedValue(new Error('banco caiu')),
      hasPetEligibleForSignupMiniSet: jest.fn().mockResolvedValue(false),
    });
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    // O reclaim já aconteceu e vale por si — é ele que dá ao titular o direito de exclusão. O
    // retrato é recuperável: a adoção é idempotente e `POST /pets` também a chama.
    const resposta = await make(users, generation).signupMiniSet({ anonSessionId: 'sess-abc' }, USER);

    expect(resposta.reclaimed).toBe(2);
    // O marcador do presente VOLTA: quem não enfileirou nada não gastou a avaliação (#457).
    expect(users.marker()).toBeNull();
  });

  it('sem anonSessionId não há reclaim, mas a adoção continua valendo', async () => {
    const users = makeUsers();
    const generation = makeGeneration();

    // O tutor que criou conta numa sessão de retorno pode ter job JÁ reclamado de uma passagem
    // anterior e um pet que nasceu depois. Pular a adoção aqui o deixaria sem retrato para sempre.
    await make(users, generation).signupMiniSet({}, USER);

    expect(generation.reclaimAnonymousSession).not.toHaveBeenCalled();
    expect(generation.adoptAnonymousPortrait).toHaveBeenCalledWith(USER);
  });
});

/**
 * O CONTRATO da #494, no seam do controller — não basta a resposta "ter um campo motivo": cada
 * combinação tem que produzir um valor DISTINTO e RASTREÁVEL até a fonte que o gerou (o
 * curto-circuito do #495, ou o `skipReason` que `enqueueSignupMiniSets` devolveu), e o campo tem
 * que SUMIR (não `null` — ausente) nas duas combinações em que ele não faz sentido.
 */
describe('OnboardingController · reason no zero (#494)', () => {
  it.each(['no_consented_source', 'daily_quota', 'already_delivered'] as const)(
    'repassa o skipReason "%s" que veio do enqueue pesado, sem reescrever',
    async (reason) => {
      const users = makeUsers();
      const generation = makeGeneration({
        enqueueSignupMiniSets: jest.fn().mockResolvedValue(enqueueResult([], reason)),
      });
      const controller = make(users, generation);

      const res = await controller.signupMiniSet({}, 'user-1');

      expect(res).toEqual({ enqueued: 0, alreadyEvaluated: false, reclaimed: 0, reason });
    },
  );

  it('o curto-circuito do #495 responde no_eligible_pet por conta própria, sem abrir o enqueue pesado', async () => {
    const users = makeUsers();
    const generation = makeGeneration({
      hasPetEligibleForSignupMiniSet: jest.fn().mockResolvedValue(false),
      enqueueSignupMiniSets: jest.fn(),
    });
    const controller = make(users, generation);

    const res = await controller.signupMiniSet({}, 'user-1');

    expect(res).toEqual({ enqueued: 0, alreadyEvaluated: false, reclaimed: 0, reason: 'no_eligible_pet' });
    expect(generation.enqueueSignupMiniSets).not.toHaveBeenCalled();
  });

  it('presente entregue não carrega reason nenhum — enqueued>0 já conta a história', async () => {
    const users = makeUsers();
    const generation = makeGeneration({
      enqueueSignupMiniSets: jest.fn().mockResolvedValue(enqueueResult([{ id: 'job-1' }])),
    });
    const controller = make(users, generation);

    const res = await controller.signupMiniSet({}, 'user-1');

    expect(res).toEqual({ enqueued: 1, alreadyEvaluated: false, reclaimed: 0 });
    // `toEqual` sozinho não pega uma chave EXTRA com valor `undefined` em todo motor de asserção
    // — `in` fecha essa brecha: a chave não pode nem EXISTIR.
    expect('reason' in res).toBe(false);
  });

  it('marcador já gasto encerra sem reason — o campo só existe para "ainda de pé"', async () => {
    const users = makeUsers();
    await users.consumeSignupMiniSetEvaluation();
    const generation = makeGeneration({ enqueueSignupMiniSets: jest.fn() });
    const controller = make(users, generation);

    const res = await controller.signupMiniSet({}, 'user-1');

    expect(res).toEqual({ enqueued: 0, alreadyEvaluated: true, reclaimed: 0 });
    expect('reason' in res).toBe(false);
  });
});
