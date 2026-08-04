import { Inject, Injectable, Logger } from '@nestjs/common';
import { genId, type CreatePetProfile, type PetProfile, type UpdatePetProfile } from '@nino/shared';

import type { PetRow } from '../../db/schema/pets';
import { GenerationService } from '../generation/generation.service';
import { STORAGE, resolveDeliveryUrl, type StoragePort } from '../generation/storage.port';
import { StorageDeletionRepository } from '../storage-retention/storage-deletion.repository';
import { PETS_REPOSITORY, type PetsRepositoryPort } from './pets.repository.port';

@Injectable()
export class PetsService {
  private readonly logger = new Logger(PetsService.name);

  constructor(
    @Inject(PETS_REPOSITORY) private readonly repo: PetsRepositoryPort,
    @Inject(STORAGE) private readonly storage: StoragePort,
    private readonly generation: GenerationService,
    private readonly storageDeletions: StorageDeletionRepository,
  ) {}

  /**
   * O que está GRAVADO é a referência durável (`gs://…`); o que sai na resposta é uma URL de
   * entrega assinada, com TTL (#522). Mesmo desenho de `GenerationService.getView` e dos anexos
   * médicos, e pelo mesmo motivo: URL assinada gravada expira, e `pets.avatar_uri` é comparado por
   * igualdade crua com `result->>'portraitUrl'` na varredura de retenção — gravar a URL assinada
   * quebraria a imagem E tiraria o job do alcance da exclusão pedida pelo titular.
   *
   * `resolveDeliveryUrl` só mexe no que é NOSSO (`storage.owns`): avatar que o tutor digitou à mão
   * continua saindo igual ao que entrou.
   */
  private async toProfile(row: PetRow): Promise<PetProfile> {
    const [photoUri, avatarUri] = await Promise.all([
      row.photoUri ? resolveDeliveryUrl(this.storage, row.photoUri) : null,
      row.avatarUri ? resolveDeliveryUrl(this.storage, row.avatarUri) : null,
    ]);
    return {
      id: row.id,
      name: row.name,
      species: row.species,
      sizeCategory: row.sizeCategory,
      breed: row.breed,
      baseColor: row.baseColor,
      birthdate: row.birthdate,
      birthdateIsEstimated: row.birthdateIsEstimated,
      sex: row.sex,
      neutered: row.neutered,
      photoUri,
      avatarUri,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /**
   * O tutor devolve o que leu, e o que ele leu é URL assinada.
   *
   * `PetProfileScreen` monta o formulário com o perfil INTEIRO e reenvia o objeto inteiro no save,
   * então o `avatarUri` que chega num PATCH é a URL de entrega que a nossa própria leitura gerou.
   * Gravá-la como veio trocaria a referência durável por uma que expira — a #522 outra vez, agora
   * causada pela nossa resposta. `canonicalRef` desfaz a assinatura e devolve o `gs://`; o que não
   * é nosso passa intacto.
   */
  private canonicalize<T extends { avatarUri?: string | null; photoUri?: string | null }>(
    input: T,
  ): T {
    const canonical = { ...input };
    for (const field of ['avatarUri', 'photoUri'] as const) {
      const value = canonical[field];
      if (value) canonical[field] = this.storage.canonicalRef(value) ?? value;
    }
    return canonical;
  }

  async create(userId: string, input: CreatePetProfile): Promise<PetProfile> {
    const created = await this.repo.create({ id: genId(), ...this.canonicalize(input) }, userId);
    // A outra ponta da adoção (#522): o tutor que fez o reclaim ANTES de existir pet. É o retorno
    // da #439 — o signup-mini-set roda na casa anônima e só depois o pet nasce, então lá o reclaim
    // não tinha onde escrever o retrato. Aqui tem.
    //
    // Best-effort de propósito: o pet criado é a resposta desta rota. Sem este `try`, uma falha na
    // adoção viraria "não consegui criar seu pet" no passo mais sensível do funil — trocaria um
    // retrato faltando por um pet faltando.
    if (created.avatarUri) return this.toProfile(created);
    try {
      const adopted = await this.generation.adoptAnonymousPortrait(userId);
      if (adopted) return this.toProfile({ ...created, avatarUri: adopted });
    } catch (error) {
      this.logger.warn(
        { err: error, userId, petId: created.id },
        'adoção do retrato anônimo falhou na criação do pet: o pet nasce sem avatar',
      );
    }
    return this.toProfile(created);
  }

  async list(userId: string): Promise<PetProfile[]> {
    const rows = await this.repo.listForUser(userId);
    return Promise.all(rows.map((row) => this.toProfile(row)));
  }

  async get(id: string, userId: string): Promise<PetProfile | null> {
    const pet = await this.repo.findForUser(id, userId);
    return pet ? this.toProfile(pet) : null;
  }

  async update(id: string, userId: string, input: UpdatePetProfile): Promise<PetProfile | null> {
    const pet = await this.repo.update(id, userId, this.canonicalize(input));
    return pet ? this.toProfile(pet) : null;
  }

  /**
   * #423 — "apagar pet" agenda a exclusão do storage NA transação que apaga as linhas (motivo
   * `pet_deleted`, ver `PetsRepository.deletePet`), e a apaga de verdade AQUI, depois do commit.
   * O contrato vale igual ao de `AccountDeletionService`: quem agenda nunca apaga — se esta
   * tentativa falhar, o objeto fica no outbox para a varredura terminar o serviço.
   */
  async remove(id: string, userId: string): Promise<boolean> {
    const result = await this.repo.deletePet(id, userId);
    if (!result) return false;
    if (result.storageRefs.length) await this.purge(result.storageRefs);
    return true;
  }

  private async purge(refs: readonly string[]): Promise<void> {
    const settled: string[] = [];
    for (const raw of refs) {
      const ref = this.storage.canonicalRef(raw);
      if (!ref) {
        this.logger.warn(
          { adapter: this.storage.constructor.name },
          'storage ref não pertence ao adapter atual; objeto NÃO foi apagado — fica para a varredura',
        );
        await this.storageDeletions.recordFailure(raw, 'ref fora do adapter de storage atual');
        continue;
      }
      try {
        await this.storage.delete(ref);
        settled.push(raw);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.error({ err: error }, 'storage object deletion failed; left for sweep');
        await this.storageDeletions.recordFailure(raw, message);
      }
    }
    await this.storageDeletions.clear(settled);
  }
}
