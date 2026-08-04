import type { Database } from '../../db/drizzle.module';
import type { MedicalRecordRow } from '../../db/schema/medical-records';
import type { StorageDeletionRepository } from '../storage-retention/storage-deletion.repository';
import { MedicalRecordsRepository } from './medical-records.repository';

const PET_ID = '018f47e2-7d9a-7f21-a506-4b6be6f27abe';
const USER_ID = '018f47e2-7d9a-7f21-a506-4b6be6f27abc';
const RECORD_ID = '018f47e2-7d9a-7f21-a506-4b6be6f27a11';

function attachmentRow(url: string) {
  return { id: 'a1', name: 'laudo.pdf', mimeType: 'application/pdf', url };
}

function recordRowFixture(overrides: Partial<MedicalRecordRow> = {}): MedicalRecordRow {
  return {
    id: RECORD_ID,
    petId: PET_ID,
    type: 'exam',
    title: 'Hemograma',
    occurredAt: '2026-07-18',
    notes: null,
    attachments: [attachmentRow('memory://medical/antigo.pdf')],
    createdBy: USER_ID,
    createdAt: new Date('2026-07-19T12:00:00Z'),
    updatedAt: new Date('2026-07-19T12:00:00Z'),
    deletedAt: null,
    ...overrides,
  };
}

/**
 * Fake mínimo de uma transação Drizzle. As subconsultas de `exists(...)` usadas no WHERE nunca
 * são executadas por este mock (só entram na árvore de SQL que o Postgres real avaliaria) — só
 * precisam existir o bastante para `and`/`exists` do drizzle-orm conseguirem compor a expressão
 * sem lançar. O que importa medir aqui é qual `tx` cada chamada recebeu, não o SQL resultante.
 */
function fakeTx(returningRow: MedicalRecordRow | null) {
  const subquery: { from: () => unknown; where: () => unknown; limit: () => unknown } = {
    from: () => subquery,
    where: () => subquery,
    limit: () => subquery,
  };
  const updateChain: { set: jest.Mock; where: jest.Mock; returning: jest.Mock } = {
    set: jest.fn(() => updateChain),
    where: jest.fn(() => updateChain),
    returning: jest.fn().mockResolvedValue(returningRow ? [returningRow] : []),
  };
  const deleteChain = { where: jest.fn().mockResolvedValue(undefined) };
  const tx = {
    select: jest.fn(() => subquery),
    update: jest.fn(() => updateChain),
    delete: jest.fn(() => deleteChain),
  };
  return { tx, updateChain, deleteChain };
}

/** `db.transaction` real: se o callback rejeita, a promise de `transaction()` também rejeita —
 * é essa propagação que faz o Postgres real dar ROLLBACK. Nenhum try/catch aqui a esconde. */
function fakeDb(tx: unknown) {
  return { transaction: jest.fn((operation: (tx: unknown) => unknown) => operation(tx)) } as unknown as Database;
}

function fakeStorageDeletions() {
  return { schedule: jest.fn().mockResolvedValue(0) } as unknown as StorageDeletionRepository & {
    schedule: jest.Mock;
  };
}

describe('MedicalRecordsRepository — transação do outbox de exclusão (#392)', () => {
  it('softDelete agenda os anexos usando a MESMA tx do UPDATE, não uma conexão separada', async () => {
    const row = recordRowFixture();
    const { tx } = fakeTx(row);
    const db = fakeDb(tx);
    const storageDeletions = fakeStorageDeletions();
    const repo = new MedicalRecordsRepository(db, storageDeletions);

    const deleted = await repo.softDelete(RECORD_ID, PET_ID, USER_ID);

    expect(deleted).toEqual(row);
    expect(storageDeletions.schedule).toHaveBeenCalledWith(
      row.attachments.map((a) => a.url),
      'medical_record_deleted',
      tx
    );
  });

  it('DEFEITO 1 (regressão): se o agendamento falhar, softDelete rejeita — nada fica commitado sozinho', async () => {
    const row = recordRowFixture();
    const { tx } = fakeTx(row);
    const db = fakeDb(tx);
    const storageDeletions = fakeStorageDeletions();
    storageDeletions.schedule.mockRejectedValueOnce(new Error('outbox indisponível'));
    const repo = new MedicalRecordsRepository(db, storageDeletions);

    // Antes da correção, o UPDATE de `deletedAt` e o INSERT no outbox eram duas transações
    // separadas: a primeira commitava sozinha mesmo com a segunda falhando, e um retry do DELETE
    // já não encontrava a linha (softDelete filtra isNull(deletedAt)) — o anexo nunca era
    // agendado em tentativa nenhuma. Agora as duas escritas vivem na mesma `db.transaction`, e o
    // callback que lança faz a chamada inteira rejeitar: é essa rejeição que aciona o ROLLBACK
    // real do Postgres e desfaz o `deletedAt` junto, para que um retry encontre a linha viva.
    await expect(repo.softDelete(RECORD_ID, PET_ID, USER_ID)).rejects.toThrow('outbox indisponível');
    expect(db.transaction).toHaveBeenCalledTimes(1);
  });

  it('update agenda os anexos substituídos usando a MESMA tx do UPDATE', async () => {
    const row = recordRowFixture({ title: 'Hemograma revisado' });
    const { tx } = fakeTx(row);
    const db = fakeDb(tx);
    const storageDeletions = fakeStorageDeletions();
    const repo = new MedicalRecordsRepository(db, storageDeletions);
    const replaced = ['memory://medical/antigo.pdf'];

    const updated = await repo.update(RECORD_ID, PET_ID, USER_ID, { title: 'Hemograma revisado' }, replaced);

    expect(updated).toEqual(row);
    expect(storageDeletions.schedule).toHaveBeenCalledWith(replaced, 'medical_record_deleted', tx);
  });

  it('DEFEITO 1 (regressão): se o agendamento falhar, update rejeita — nada fica commitado sozinho', async () => {
    const row = recordRowFixture({ title: 'Hemograma revisado' });
    const { tx } = fakeTx(row);
    const db = fakeDb(tx);
    const storageDeletions = fakeStorageDeletions();
    storageDeletions.schedule.mockRejectedValueOnce(new Error('outbox indisponível'));
    const repo = new MedicalRecordsRepository(db, storageDeletions);

    await expect(
      repo.update(RECORD_ID, PET_ID, USER_ID, { title: 'Hemograma revisado' }, ['memory://medical/antigo.pdf'])
    ).rejects.toThrow('outbox indisponível');
    expect(db.transaction).toHaveBeenCalledTimes(1);
  });

  it('update sem UPDATE efetivo (linha não encontrada) não agenda nada', async () => {
    const { tx } = fakeTx(null);
    const db = fakeDb(tx);
    const storageDeletions = fakeStorageDeletions();
    const repo = new MedicalRecordsRepository(db, storageDeletions);

    const updated = await repo.update(RECORD_ID, PET_ID, USER_ID, { title: 'x' }, [
      'memory://medical/antigo.pdf',
    ]);

    expect(updated).toBeNull();
    expect(storageDeletions.schedule).not.toHaveBeenCalled();
  });
});
