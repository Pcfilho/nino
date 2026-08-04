import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { genId, type CreatePetHealthExport, type PetHealthExportLink } from '@nino/shared';
import { createHash, randomBytes } from 'node:crypto';

import { STORAGE, resolveDeliveryUrl, type StoragePort } from '../generation/storage.port';
import { PetsService } from '../pets/pets.service';
import {
  PET_HEALTH_EXPORT_REPOSITORY,
  type PetHealthExportRepositoryPort,
} from './pet-health-export.repository.port';

export const PET_HEALTH_EXPORT_CLOCK = Symbol('PET_HEALTH_EXPORT_CLOCK');

export function hashShareToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class PetHealthExportService {
  constructor(
    @Inject(PET_HEALTH_EXPORT_REPOSITORY) private readonly repo: PetHealthExportRepositoryPort,
    private readonly pets: PetsService,
    private readonly config: ConfigService,
    @Inject(STORAGE) private readonly storage: StoragePort,
    @Inject(PET_HEALTH_EXPORT_CLOCK) private readonly now: () => Date
  ) {}

  async create(
    petId: string,
    userId: string,
    input: CreatePetHealthExport
  ): Promise<PetHealthExportLink | null> {
    if (!(await this.pets.get(petId, userId))) return null;
    const token = randomBytes(32).toString('base64url');
    const linkId = genId();
    const expiresAt = new Date(this.now().getTime() + input.expiresInDays * 86_400_000);
    await this.repo.createLink({ id: linkId, petId, tokenHash: hashShareToken(token), expiresAt });
    const origin = this.config.get<string>('PUBLIC_API_ORIGIN')!.replace(/\/$/, '');
    const publicUrl = `${origin}/pet-card/${token}`;
    return { id: linkId, publicUrl, pdfUrl: `${publicUrl}.pdf`, expiresAt: expiresAt.toISOString() };
  }

  async revoke(petId: string, linkId: string, userId: string): Promise<boolean> {
    if (!(await this.pets.get(petId, userId))) return false;
    return this.repo.revokeLink(linkId, petId, this.now());
  }

  async resolve(token: string) {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const summary = await this.repo.findSummary(hashShareToken(token), this.now());
    if (!summary) return summary;
    // Desde a #522 o avatar do pet é uma referência durável (`gs://…`), não uma URL. Quem abre o
    // cartão compartilhado não tem como resolvê-la — entregar o `gs://` cru aqui seria publicar um
    // link para uma imagem que não carrega. Mesma resolução que `PetsService` faz na leitura.
    const [photoUri, avatarUri] = await Promise.all([
      summary.pet.photoUri ? resolveDeliveryUrl(this.storage, summary.pet.photoUri) : null,
      summary.pet.avatarUri ? resolveDeliveryUrl(this.storage, summary.pet.avatarUri) : null,
    ]);
    return { ...summary, pet: { ...summary.pet, photoUri, avatarUri } };
  }
}
