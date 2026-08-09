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
      if (marker) return null;
      marker = new Date(1_700_000_000_000 + tick++);
      return marker;
    }),
    releaseSignupMiniSetEvaluation: jest.fn(async (_userId: string, evaluatedAt: Date) => {
      if (marker?.getTime() !== evaluatedAt.getTime()) return false;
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

  describe('presente de signup quando nada é enfileirado (#457)', () => {
    it('devolve o marcador quando havia pet elegível mas nada foi enfileirado', async () => {
      const users = makeUsers();
      const generation = makeGeneration({
        hasPetEligibleForSignupMiniSet: jest.fn().mockResolvedValue(true),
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
      expect(users.releaseSignupMiniSetEvaluation).toHaveBeenCalledWith('user-1', expect.any(Date));
    });

    it('sem pet elegível, nem chega a abrir a transação pesada (#495)', async () => {
      const users = makeUsers();
      const generation = makeGeneration({
        hasPetEligibleForSignupMiniSet: jest.fn().mockResolvedValue(false),
        enqueueSignupMiniSets: jest.fn().mockResolvedValue(enqueueResult([])),
        reclaimAnonymousSession: jest.fn().mockResolvedValue(0),
      });
      const controller = make(users, generation);

      await expect(controller.signupMiniSet({}, 'user-1')).resolves.toEqual({
        enqueued: 0,
        alreadyEvaluated: false,
        reclaimed: 0,
        reason: 'no_eligible_pet',
      });
      expect(generation.enqueueSignupMiniSets).not.toHaveBeenCalled();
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
      const users = makeUsers();
      const generation = makeGeneration({
        hasPetEligibleForSignupMiniSet: jest.fn()
          .mockResolvedValueOnce(false)
          .mockResolvedValueOnce(true),
        enqueueSignupMiniSets: jest.fn().mockResolvedValue(enqueueResult([{ id: 'job-1' }])),
        reclaimAnonymousSession: jest.fn().mockResolvedValue(0),
      });
      const controller = make(users, generation);

      await controller.signupMiniSet({}, 'user-1');
      const segunda = await controller.signupMiniSet({}, 'user-1');

      expect(segunda).toEqual({ enqueued: 1, alreadyEvaluated: false, reclaimed: 0 });
      expect(users.marker()).not.toBeNull();
      expect(generation.enqueueSignupMiniSets).toHaveBeenCalledTimes(1);
    });

    it('NÃO devolve o marcador quando enfileirou — o presente é one-shot, não recorrente', async () => {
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
      await users.consumeSignupMiniSetEvaluation();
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
      const users = makeUsers();
      const generation = makeGeneration({
        hasPetEligibleForSignupMiniSet: jest.fn().mockRejectedValue(new Error('connection terminated')),
        reclaimAnonymousSession: jest.fn().mockResolvedValue(0),
      });
      const controller = make(users, generation);

      await expect(controller.signupMiniSet({}, 'user-1')).rejects.toThrow('connection terminated');
      expect(users.marker()).toBeNull();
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

    const resposta = await make(users, generation).signupMiniSet({ anonSessionId: 'sess-abc' }, USER);

    expect(resposta.reclaimed).toBe(2);
    expect(users.marker()).toBeNull();
  });

  it('sem anonSessionId não há reclaim, mas a adoção continua valendo', async () => {
    const users = makeUsers();
    const generation = makeGeneration();

    await make(users, generation).signupMiniSet({}, USER);

    expect(generation.reclaimAnonymousSession).not.toHaveBeenCalled();
    expect(generation.adoptAnonymousPortrait).toHaveBeenCalledWith(USER);
  });
});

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
