import type { CreatePetProfile, UpdatePetProfile } from '@nino/shared';

import type { PetRow } from '../../db/schema/pets';
import { GcsStorage } from '../generation/cloud-storage';
import type { GenerationService } from '../generation/generation.service';
import { InMemoryStorage, type StoragePort } from '../generation/storage.port';
import type { StorageDeletionRepository } from '../storage-retention/storage-deletion.repository';
import { PetsService } from './pets.service';
import type { PetDeletionOutcome, PetsRepositoryPort } from './pets.repository.port';

class FakePetsRepository {
  pets = new Map<string, PetRow>();
  memberships = new Map<string, Set<string>>();
  /** Injetado pelos testes de exclusão (#423) para simular o que a transação real decidiria. */
  deletionOutcome: PetDeletionOutcome | null | undefined;

  async create(pet: PetRow, userId: string) {
    const stored = {
      ...pet,
      createdAt: pet.createdAt ?? new Date('2026-07-19T12:00:00.000Z'),
      updatedAt: pet.updatedAt ?? new Date('2026-07-19T12:00:00.000Z'),
      deletedAt: pet.deletedAt ?? null,
    };
    this.pets.set(pet.id, stored);
    this.memberships.set(pet.id, new Set([userId]));
    return stored;
  }

  async listForUser(userId: string) {
    return [...this.pets.values()].filter(
      (pet) => !pet.deletedAt && this.memberships.get(pet.id)?.has(userId)
    );
  }

  async findForUser(id: string, userId: string) {
    const pet = this.pets.get(id);
    return pet && !pet.deletedAt && this.memberships.get(id)?.has(userId) ? pet : null;
  }

  async update(id: string, userId: string, patch: Partial<PetRow>) {
    const pet = await this.findForUser(id, userId);
    if (!pet) return null;
    const updated = { ...pet, ...patch };
    this.pets.set(id, updated);
    return updated;
  }

  /**
   * Dublê da transação real de `PetsRepository.deletePet` (#423): quando o teste não plantou um
   * resultado explícito (`deletionOutcome`), imita a decisão padrão — exclusivo apaga de verdade
   * (`deletedAt`) sem refs de storage; membro a mais é tratado como o teste mandar.
   */
  async deletePet(id: string, userId: string): Promise<PetDeletionOutcome | null> {
    const pet = await this.findForUser(id, userId);
    if (!pet) return null;
    if (this.deletionOutcome !== undefined) {
      if (this.deletionOutcome?.shared) {
        this.memberships.get(id)?.delete(userId);
      } else {
        await this.update(id, userId, { deletedAt: new Date() });
      }
      return this.deletionOutcome;
    }
    await this.update(id, userId, { deletedAt: new Date() });
    return { storageRefs: [], shared: false };
  }
}

const ownerId = '018f47e2-7d9a-7f21-a506-4b6be6f27abc';
const strangerId = '018f47e2-7d9a-7f21-a506-4b6be6f27abd';
const createInput: CreatePetProfile = {
  name: 'Nina',
  species: 'cat',
  sizeCategory: 'small',
  breed: 'SRD',
  baseColor: 'preta',
  birthdate: '2022-04-10',
  birthdateIsEstimated: true,
  sex: 'f',
  neutered: true,
  photoUri: null,
  avatarUri: null,
};

/**
 * Storage REAL (`GcsStorage`), não um dublê que devolve string fixa: são `owns`, `canonicalRef` e
 * `deliveryUrl` de verdade que decidem o que é referência durável e o que é URL de entrega, e é
 * exatamente essa distinção que a #522 quebrou. Só o cliente HTTP é falso — a assinatura imita a
 * do GCS (mesmo host, mesmo caminho, query volátil) para que `canonicalRef` tenha o que desfazer.
 */
function makeStorage() {
  return new GcsStorage('nino-assets', 3600, {
    save: jest.fn(),
    download: jest.fn(),
    delete: jest.fn(),
    signedReadUrl: async (bucket: string, key: string) =>
      `https://storage.googleapis.com/${bucket}/${key}?X-Goog-Signature=deadbeef`,
  });
}

/**
 * Dublê com ESTADO e com o EFEITO COLATERAL do original: a adoção real não devolve uma string, ela
 * GRAVA `pets.avatar_uri` na sua própria transação (em `GenerationRepository`) e por isso o retrato
 * sobrevive à requisição. Um dublê que só devolvesse a string faria as leituras seguintes voltarem
 * `null` e ninguém veria — foi exatamente isso que estes testes pegaram na primeira execução.
 */
class FakeGeneration {
  constructor(
    private readonly repo: FakePetsRepository,
    private portraits: string[] = [],
  ) {}
  calls = 0;

  async adoptAnonymousPortrait(userId: string): Promise<string | null> {
    this.calls += 1;
    const target = [...this.repo.pets.values()]
      .filter(
        (pet) =>
          !pet.deletedAt && !pet.avatarUri && this.repo.memberships.get(pet.id)?.has(userId),
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
    if (!target) return null;
    const portrait = this.portraits.shift();
    if (!portrait) return null;
    this.repo.pets.set(target.id, { ...target, avatarUri: portrait });
    return portrait;
  }
}

/** Dublê do outbox genérico (`StorageDeletionRepository`) — registra o que `PetsService.purge`
 * chamou, sem tocar banco nenhum. */
class FakeStorageDeletions {
  cleared: string[] = [];
  failures: Array<{ ref: string; error: string }> = [];
  async schedule() {
    return 0;
  }
  async clear(refs: readonly string[]) {
    this.cleared.push(...refs);
  }
  async recordFailure(ref: string, error: string) {
    this.failures.push({ ref, error });
  }
}

function makeService(portraits: string[] = [], storage: StoragePort = makeStorage()) {
  const repo = new FakePetsRepository();
  const storageDeletions = new FakeStorageDeletions();
  const generation = new FakeGeneration(repo, portraits);
  const service = new PetsService(
    repo as PetsRepositoryPort,
    storage,
    generation as unknown as GenerationService,
    storageDeletions as unknown as StorageDeletionRepository,
  );
  return { repo, service, storage, generation, storageDeletions };
}

describe('PetsService', () => {
  it('creates a pet and grants its creator membership', async () => {
    const { service } = makeService();

    const pet = await service.create(ownerId, createInput);

    expect(pet.name).toBe('Nina');
    await expect(service.get(pet.id, ownerId)).resolves.toMatchObject({ species: 'cat' });
    await expect(service.get(pet.id, strangerId)).resolves.toBeNull();
  });

  it('lists only pets that belong to the current member', async () => {
    const { service } = makeService();
    await service.create(ownerId, createInput);
    await service.create(strangerId, { ...createInput, name: 'Bubu', species: 'dog' });

    await expect(service.list(ownerId)).resolves.toHaveLength(1);
    await expect(service.list(ownerId)).resolves.toEqual([
      expect.objectContaining({ name: 'Nina' }),
    ]);
  });

  it('updates and soft-deletes only through membership', async () => {
    const { service } = makeService();
    const pet = await service.create(ownerId, createInput);
    const update: UpdatePetProfile = { name: 'Nina Maria' };

    await expect(service.update(pet.id, strangerId, update)).resolves.toBeNull();
    await expect(service.update(pet.id, ownerId, update)).resolves.toMatchObject({
      name: 'Nina Maria',
    });
    await expect(service.remove(pet.id, ownerId)).resolves.toBe(true);
    await expect(service.get(pet.id, ownerId)).resolves.toBeNull();
  });
});

/**
 * #423 — "apagar pet" tinha DUAS perguntas que só o Paulo podia responder (reversibilidade e pet
 * compartilhado). Resolvidas pela MESMA decisão que `AccountDeletionRepository` já registra para
 * conta (2026-07-25): dado pessoal/de saúde exclusivo é ELIMINADO de verdade, sem retenção; pet
 * COMPARTILHADO sobrevive para o co-tutor. Estes testes provam as duas metades da decisão.
 */
describe('PetsService · apagar pet elimina o storage de verdade (#423)', () => {
  it('pet EXCLUSIVO: o cartoon e a foto original SAEM do storage, não só ficam invisíveis', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const cartoon = await storage.put('jobs/a/heroi.png', Buffer.from('cartoon'), 'image/png');
    const foto = await storage.put('jobs/a/input', Buffer.from('foto'), 'image/jpeg');
    const { service, repo, storageDeletions } = makeService([], storage);
    const pet = await service.create(ownerId, createInput);
    repo.deletionOutcome = { storageRefs: [cartoon, foto], shared: false };

    await expect(service.remove(pet.id, ownerId)).resolves.toBe(true);

    // A REGRESSÃO da #423: antes, nada chamava `storage.delete` — o objeto sobrevivia para
    // sempre, invisível, porque a leitura filtra por `isNull(pets.deletedAt)`.
    await expect(storage.read(cartoon)).rejects.toThrow('storage object not found');
    await expect(storage.read(foto)).rejects.toThrow('storage object not found');
    expect(storageDeletions.cleared).toEqual([cartoon, foto]);
  });

  it('pet COMPARTILHADO: só o vínculo de quem pediu sai — o co-tutor mantém pet e storage', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const cartoon = await storage.put('jobs/a/heroi.png', Buffer.from('cartoon'), 'image/png');
    const { service, repo, storageDeletions } = makeService([], storage);
    const pet = await service.create(ownerId, createInput);
    repo.memberships.get(pet.id)?.add(strangerId);
    repo.deletionOutcome = { storageRefs: [], shared: true };

    await expect(service.remove(pet.id, ownerId)).resolves.toBe(true);

    // Pergunta 2 da #423 respondida: o co-tutor não perde o pet nem o histórico por conta de quem
    // saiu, e o objeto que era dos dois continua no bucket.
    await expect(service.get(pet.id, ownerId)).resolves.toBeNull();
    await expect(service.get(pet.id, strangerId)).resolves.toMatchObject({ name: 'Nina' });
    await expect(storage.read(cartoon)).resolves.toBeDefined();
    expect(storageDeletions.cleared).toEqual([]);
  });

  it('objeto que resiste à exclusão fica no outbox com o erro — o que saiu é limpo', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const ok = await storage.put('jobs/a/heroi.png', Buffer.from('cartoon'), 'image/png');
    const teimoso = await storage.put('jobs/a/input', Buffer.from('foto'), 'image/jpeg');
    const failing: StoragePort = {
      ...storage,
      canonicalRef: (ref: string) => storage.canonicalRef(ref),
      delete: async (ref: string) => {
        if (ref === teimoso) throw new Error('503 do bucket');
        await storage.delete(ref);
      },
    } as StoragePort;
    const { service, repo, storageDeletions } = makeService([], failing);
    const pet = await service.create(ownerId, createInput);
    repo.deletionOutcome = { storageRefs: [ok, teimoso], shared: false };

    await expect(service.remove(pet.id, ownerId)).resolves.toBe(true);

    expect(storageDeletions.cleared).toEqual([ok]);
    expect(storageDeletions.failures).toEqual([{ ref: teimoso, error: '503 do bucket' }]);
  });

  it('pet inexistente ou de outro tutor: nada é apagado, `remove` devolve false', async () => {
    const { service, storageDeletions } = makeService();

    await expect(service.remove('018f47e2-7d9a-7f21-a506-4b6be6f27a99', ownerId)).resolves.toBe(
      false,
    );

    expect(storageDeletions.cleared).toEqual([]);
    expect(storageDeletions.failures).toEqual([]);
  });
});

/**
 * A ponte anônimo→conta (#522). O caso medido no device: o tutor gera o cartoon sem conta, cria a
 * conta, e o pet nasce sem retrato — o RG PET mostra o mascote e a tela de cards não abre.
 */
describe('PetsService · o retrato do funil atravessa o signup', () => {
  const portraitRef = 'gs://nino-assets/jobs/018f47e2-7d9a-7f21-a506-4b6be6f27abe/portrait.png';
  const deliveredPortrait =
    'https://storage.googleapis.com/nino-assets/jobs/018f47e2-7d9a-7f21-a506-4b6be6f27abe/portrait.png?X-Goog-Signature=deadbeef';

  it('adota o retrato anônimo quando o pet nasce sem avatar', async () => {
    const { service } = makeService([portraitRef]);

    const pet = await service.create(ownerId, createInput);

    // O cliente recebe URL EXIBÍVEL: `<Image source={{ uri }}>` não renderiza `gs://`.
    expect(pet.avatarUri).toBe(deliveredPortrait);
    await expect(service.get(pet.id, ownerId)).resolves.toMatchObject({
      avatarUri: deliveredPortrait,
    });
  });

  it('grava a referência DURÁVEL, não a URL que expira', async () => {
    const { service, repo } = makeService([portraitRef]);

    const pet = await service.create(ownerId, createInput);

    // O que fica no banco é o `gs://`. Gravar a URL assinada quebraria a imagem quando o TTL
    // vencesse E tiraria o job do alcance da exclusão por titular, que casa `pets.avatar_uri`
    // com `result->>'portraitUrl'` por igualdade crua.
    expect(repo.pets.get(pet.id)?.avatarUri).toBe(portraitRef);
  });

  it('não sobrescreve avatar que o tutor já escolheu', async () => {
    const { service, generation } = makeService([portraitRef]);

    const pet = await service.create(ownerId, {
      ...createInput,
      avatarUri: 'https://exemplo.com/escolhido-pelo-tutor.png',
    });

    expect(generation.calls).toBe(0);
    expect(pet.avatarUri).toBe('https://exemplo.com/escolhido-pelo-tutor.png');
  });

  it('devolve o pet mesmo quando a adoção falha', async () => {
    const { repo, storage } = makeService();
    const explodingGeneration = {
      adoptAnonymousPortrait: async () => {
        throw new Error('banco caiu no meio da adoção');
      },
    };
    const service = new PetsService(
      repo as PetsRepositoryPort,
      storage,
      explodingGeneration as unknown as GenerationService,
      new FakeStorageDeletions() as unknown as StorageDeletionRepository,
    );

    // Trocar "retrato faltando" por "pet faltando" no passo mais sensível do funil seria pior que
    // o defeito que esta correção fecha.
    await expect(service.create(ownerId, createInput)).resolves.toMatchObject({
      name: 'Nina',
      avatarUri: null,
    });
  });

  it('o PATCH que devolve a URL assinada não apaga a referência durável', async () => {
    const { service, repo } = makeService([portraitRef]);
    const pet = await service.create(ownerId, createInput);

    // `PetProfileScreen` monta o formulário com o perfil inteiro e reenvia o objeto inteiro no
    // save — então o `avatarUri` que volta é a URL de entrega que a nossa leitura acabou de gerar.
    await service.update(pet.id, ownerId, { name: 'Bidu', avatarUri: pet.avatarUri });

    expect(repo.pets.get(pet.id)?.avatarUri).toBe(portraitRef);
  });

  it('deixa em paz o avatar que não é nosso', async () => {
    const { service, repo } = makeService();
    const pet = await service.create(ownerId, {
      ...createInput,
      avatarUri: 'https://exemplo.com/foto.png',
    });

    expect(repo.pets.get(pet.id)?.avatarUri).toBe('https://exemplo.com/foto.png');
    expect(pet.avatarUri).toBe('https://exemplo.com/foto.png');
  });
});
