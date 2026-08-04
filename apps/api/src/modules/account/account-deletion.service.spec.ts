import { InMemoryStorage, type StoragePort } from '../generation/storage.port';
import type {
  AccountDeletionResult,
  AccountDeletionRepositoryPort,
} from './account-deletion.repository.port';
import { AccountDeletionService } from './account-deletion.service';

class FakeAccountDeletionRepository implements AccountDeletionRepositoryPort {
  cleared: string[] = [];
  failures: Array<{ ref: string; error: string }> = [];
  calls = 0;

  constructor(private readonly result: AccountDeletionResult | null) {}

  async deleteAccount(): Promise<AccountDeletionResult | null> {
    this.calls += 1;
    return this.result;
  }

  async clearStorageDeletions(refs: readonly string[]) {
    this.cleared.push(...refs);
  }

  async recordStorageDeletionFailure(ref: string, error: string) {
    this.failures.push({ ref, error });
  }
}

function resultWith(storageRefs: string[]): AccountDeletionResult {
  return { storageRefs, petsDeleted: 1, medicalRecordsDeleted: 1, generationJobsDeleted: 1 };
}

describe('AccountDeletionService', () => {
  it('apaga os objetos do bucket depois que a exclusão no banco concluiu', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const cartoon = await storage.put('jobs/a/heroi.png', Buffer.from('cartoon'), 'image/png');
    const exam = await storage.put('medical-records/pet/r/exam.pdf', Buffer.from('exam'), 'application/pdf');
    const repo = new FakeAccountDeletionRepository(resultWith([cartoon, exam]));

    await expect(new AccountDeletionService(repo, storage).remove('user-1')).resolves.toBe(true);

    await expect(storage.read(cartoon)).rejects.toThrow('storage object not found');
    await expect(storage.read(exam)).rejects.toThrow('storage object not found');
    expect(repo.cleared).toEqual([cartoon, exam]);
  });

  it('não apaga objeto nenhum quando não há conta ativa para excluir', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const ref = await storage.put('jobs/a/input', Buffer.from('foto'), 'image/jpeg');
    const repo = new FakeAccountDeletionRepository(null);

    await expect(new AccountDeletionService(repo, storage).remove('user-1')).resolves.toBe(false);

    await expect(storage.read(ref)).resolves.toBeDefined();
    expect(repo.cleared).toEqual([]);
  });

  /**
   * A REGRESSÃO QUE ORIGINOU ESTE DESENHO. Antes, os objetos eram apagados DENTRO da transação,
   * antes das escritas no banco: qualquer falha depois disso destruía o dado de um usuário cuja
   * conta continuava existindo. O contrato agora é o inverso — o banco decide primeiro, e o
   * bucket só é tocado depois. Se este teste cair, o defeito voltou.
   */
  it('a falha no banco NÃO pode destruir objeto: nada sai do bucket sem exclusão concluída', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const cartoon = await storage.put('jobs/a/heroi.png', Buffer.from('cartoon'), 'image/png');
    const exploding: AccountDeletionRepositoryPort = {
      deleteAccount: () => Promise.reject(new Error('deadlock detected')),
      clearStorageDeletions: async () => {},
      recordStorageDeletionFailure: async () => {},
    };

    await expect(new AccountDeletionService(exploding, storage).remove('user-1')).rejects.toThrow(
      'deadlock detected',
    );

    // O objeto tem de continuar lá: a conta não foi excluída, então o dado não podia sumir.
    await expect(storage.read(cartoon)).resolves.toBeDefined();
  });

  it('objeto que falha ao ser apagado fica no outbox para a varredura, com o erro registrado', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const ok = await storage.put('jobs/a/heroi.png', Buffer.from('cartoon'), 'image/png');
    const stubborn = await storage.put('jobs/a/input', Buffer.from('foto'), 'image/jpeg');
    const failing: StoragePort = {
      ...storage,
      canonicalRef: (ref: string) => storage.canonicalRef(ref),
      delete: async (ref: string) => {
        if (ref === stubborn) throw new Error('503 do bucket');
        await storage.delete(ref);
      },
    } as StoragePort;
    const repo = new FakeAccountDeletionRepository(resultWith([ok, stubborn]));

    await expect(new AccountDeletionService(repo, failing).remove('user-1')).resolves.toBe(true);

    // O que saiu é limpo do outbox; o que resistiu permanece lá, com o motivo.
    expect(repo.cleared).toEqual([ok]);
    expect(repo.failures).toEqual([{ ref: stubborn, error: '503 do bucket' }]);
  });

  /**
   * Ref que o adapter não endereça significa objeto VIVO no bucket. Tirá-la do outbox apagaria o
   * último rastro de algo que deveria ter morrido — numa rota de compliance, o número diria que
   * sumiu enquanto o arquivo continua lá. Fica registrada para a varredura escalar.
   */
  it('referência fora do adapter NÃO sai do outbox — fica registrada para a varredura', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const alheia = 'https://outro-bucket/imagem.png';
    const repo = new FakeAccountDeletionRepository(resultWith([alheia]));

    await expect(new AccountDeletionService(repo, storage).remove('user-1')).resolves.toBe(true);

    expect(repo.cleared).toEqual([]);
    expect(repo.failures).toEqual([
      { ref: alheia, error: 'ref fora do adapter de storage atual' },
    ]);
  });
});
