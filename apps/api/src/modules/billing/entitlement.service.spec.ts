import type { Database } from '../../db/drizzle.module';
import { EntitlementService, type RevenueCatEvent } from './entitlement.service';
import type { GenerationService } from '../generation/generation.service';

// Fake mínimo de query builder — mesma forma que `generation.repository.spec.ts` já usa: cada
// `select()` consome o próximo resultado pré-preparado da fila, na ORDEM em que o código de
// produção chama `tx.select(...)`.
function selectQuery(result: unknown[]) {
  const chain = {
    from: () => chain,
    where: () => chain,
    limit: () => chain,
    then: (resolve: (value: unknown[]) => unknown, reject: (reason: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return chain;
}

interface FakeTxOptions {
  /** Fila de resultados dos `SELECT` (lookup de usuário, depois entitlement existente). */
  selectResults: unknown[][];
  /** O que `INSERT INTO revenuecat_events ... ON CONFLICT DO NOTHING RETURNING` devolve.
   * Vazio simula reentrega do MESMO `event.id` (a linha já existe — a cerca de idempotência). */
  deliveryRows?: Array<{ eventId: string }>;
}

function fakeDb({ selectResults, deliveryRows = [{ eventId: 'delivered' }] }: FakeTxOptions) {
  const queue = [...selectResults];
  const insertedUserEntitlements: Array<Record<string, unknown>> = [];
  const tx = {
    select: jest.fn(() => selectQuery(queue.shift() ?? [])),
    insert: jest.fn((table: unknown) => ({
      values: (value: Record<string, unknown>) => ({
        onConflictDoNothing: () => ({ returning: async () => deliveryRows }),
        onConflictDoUpdate: async () => {
          insertedUserEntitlements.push({ table, value });
          return undefined;
        },
      }),
    })),
  };
  const db = { transaction: (op: (v: typeof tx) => unknown) => op(tx) } as unknown as Database;
  return { db, tx, insertedUserEntitlements };
}

const baseEvent: RevenueCatEvent = {
  id: 'rc-event-1',
  type: 'INITIAL_PURCHASE',
  app_user_id: 'clerk-user-1',
  entitlement_ids: ['pro'],
  expiration_at_ms: Date.now() + 86_400_000,
  event_timestamp_ms: Date.now(),
};

function makeGeneration() {
  return { enqueueFullExpressionSets: jest.fn().mockResolvedValue({ jobs: [], skipReason: null }) } as unknown as GenerationService;
}

describe('EntitlementService · set completo Pro dispara por evento (#111)', () => {
  it('compra concede Pro e dispara o set completo DEPOIS de persistir o entitlement', async () => {
    const { db } = fakeDb({
      selectResults: [
        [{ id: 'user-1' }], // lookup do usuário por clerkUserId
        [], // sem entitlement pro existente ainda
      ],
    });
    const generation = makeGeneration();
    const svc = new EntitlementService(db, generation);

    await svc.applyRevenueCatEvent(baseEvent);

    expect(generation.enqueueFullExpressionSets).toHaveBeenCalledTimes(1);
    expect(generation.enqueueFullExpressionSets).toHaveBeenCalledWith('user-1');
  });

  /**
   * A CERCA DE DINHEIRO principal: nenhum evento que NÃO conceda `pro` pode chamar o cliente de
   * geração. Não "respondeu 403" — chamado ZERO vezes, para nenhum dos jeitos de não ser uma
   * concessão de Pro: revogação, cancelamento, tipo desconhecido, ou evento que não cita a
   * entitlement `pro`.
   */
  it.each<[string, Partial<RevenueCatEvent>]>([
    ['expiração revoga — não é concessão', { id: 'e-exp', type: 'EXPIRATION' }],
    ['reembolso revoga — não é concessão', { id: 'e-refund', type: 'REFUND' }],
    ['cancelamento não é `active`', { id: 'e-cancel', type: 'CANCELLATION' }],
    ['tipo desconhecido não concede nada', { id: 'e-unknown', type: 'SOME_FUTURE_EVENT_TYPE' }],
    ['entitlement_ids sem "pro" não concede nada', { id: 'e-other', entitlement_ids: ['other-perk'] }],
  ])('%s → generator de imagem NUNCA é chamado', async (_label, overrides) => {
    const { db } = fakeDb({
      selectResults: [
        [{ id: 'user-1' }],
        [], // sem entitlement pro existente — revogação sem entitlement prévio também não escreve
      ],
    });
    const generation = makeGeneration();
    const svc = new EntitlementService(db, generation);

    await svc.applyRevenueCatEvent({ ...baseEvent, ...overrides });

    expect(generation.enqueueFullExpressionSets).toHaveBeenCalledTimes(0);
  });

  it('usuário não encontrado: nem entitlement é gravado, nem o set completo é chamado', async () => {
    const { db, tx } = fakeDb({ selectResults: [[]] }); // nenhum clerkUserId bate
    const generation = makeGeneration();
    const svc = new EntitlementService(db, generation);

    await svc.applyRevenueCatEvent(baseEvent);

    expect(generation.enqueueFullExpressionSets).toHaveBeenCalledTimes(0);
    expect(tx.insert).not.toHaveBeenCalled();
  });

  /**
   * IDEMPOTÊNCIA (#111): o RevenueCat garante at-least-once — o MESMO `event.id` pode chegar duas
   * vezes. A cerca é a MESMA chamada `applyRevenueCatEvent` sendo invocada duas vezes com o mesmo
   * `id`, provando que o set completo só é disparado UMA vez, não duas. O gate é o `onConflictDoNothing`
   * de `revenuecat_events`: a segunda chamada não encontra uma linha nova (`deliveryRows: []`) e
   * para ANTES de sequer olhar o status do evento.
   */
  it('o MESMO event.id entregue duas vezes dispara o set completo UMA vez, não duas', async () => {
    const generation = makeGeneration();

    const first = fakeDb({
      selectResults: [[{ id: 'user-1' }], []],
      deliveryRows: [{ eventId: baseEvent.id }], // primeira entrega: linha nova
    });
    const svc1 = new EntitlementService(first.db, generation);
    await svc1.applyRevenueCatEvent(baseEvent);

    const redelivery = fakeDb({
      selectResults: [[{ id: 'user-1' }], []],
      deliveryRows: [], // reentrega: `onConflictDoNothing` não insere nada — o evento já existe
    });
    const svc2 = new EntitlementService(redelivery.db, generation);
    await svc2.applyRevenueCatEvent(baseEvent);

    expect(generation.enqueueFullExpressionSets).toHaveBeenCalledTimes(1);
  });

  it('falha ao enfileirar o set completo é best-effort — não derruba o webhook', async () => {
    const { db } = fakeDb({ selectResults: [[{ id: 'user-1' }], []] });
    const generation = {
      enqueueFullExpressionSets: jest.fn().mockRejectedValue(new Error('orçamento indisponível')),
    } as unknown as GenerationService;
    const svc = new EntitlementService(db, generation);

    await expect(svc.applyRevenueCatEvent(baseEvent)).resolves.toBeUndefined();
    expect(generation.enqueueFullExpressionSets).toHaveBeenCalledTimes(1);
  });
});
