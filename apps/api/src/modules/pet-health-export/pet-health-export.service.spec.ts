import type { PublicPetHealthSummary } from '@nino/shared';
import type { ConfigService } from '@nestjs/config';

import { GcsStorage } from '../generation/cloud-storage';
import type { PetsService } from '../pets/pets.service';
import type { PetHealthExportRepositoryPort } from './pet-health-export.repository.port';
import { renderPetCardHtml, renderPetCardPdf } from './pet-health-export.presenter';
import { PetHealthExportService } from './pet-health-export.service';

const PET_ID = '018f47e2-7d9a-7f21-a506-4b6be6f27abe';
const NOW = new Date('2026-07-20T12:00:00.000Z');

/**
 * Storage REAL: são `owns` e `deliveryUrl` de verdade que decidem o que é referência durável e o
 * que vira URL assinada. Desde a #522 o avatar do pet é `gs://…`, e entregar isso cru no cartão
 * público seria publicar link para imagem que não carrega.
 */
function storageFake() {
  return new GcsStorage('nino-assets', 3600, {
    save: jest.fn(),
    download: jest.fn(),
    delete: jest.fn(),
    signedReadUrl: async (bucket: string, key: string) =>
      `https://storage.googleapis.com/${bucket}/${key}?X-Goog-Signature=deadbeef`,
  });
}

const summary: PublicPetHealthSummary = {
  pet: {
    id: PET_ID,
    name: '<Nino & Cia>',
    species: 'dog',
    sizeCategory: null,
    breed: null,
    baseColor: null,
    birthdate: null,
    birthdateIsEstimated: false,
    sex: null,
    neutered: null,
    photoUri: null,
    avatarUri: null,
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
  },
  immunizations: [],
  medications: [],
  weights: [],
  diets: [],
  generatedAt: NOW.toISOString(),
};

describe('PetHealthExportService', () => {
  it('autoriza o pet, persiste só o hash e cria URLs temporárias', async () => {
    const repo = { createLink: jest.fn(), revokeLink: jest.fn(), findSummary: jest.fn() };
    const pets = { get: jest.fn().mockResolvedValue(summary.pet) };
    const config = { get: jest.fn().mockReturnValue('https://api.nino.app/') };
    const service = new PetHealthExportService(
      repo as unknown as PetHealthExportRepositoryPort,
      pets as unknown as PetsService,
      config as unknown as ConfigService,
      storageFake(),
      () => NOW
    );

    const link = await service.create(PET_ID, 'user-id', { expiresInDays: 7 });

    expect(link?.publicUrl).toMatch(/^https:\/\/api\.nino\.app\/pet-card\/[A-Za-z0-9_-]{43}$/);
    expect(link?.pdfUrl).toBe(`${link?.publicUrl}.pdf`);
    expect(link?.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(repo.createLink).toHaveBeenCalledWith(
      expect.objectContaining({ petId: PET_ID, tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/) })
    );
    expect(JSON.stringify(repo.createLink.mock.calls)).not.toContain(
      link?.publicUrl.split('/').at(-1)
    );
  });

  it('rejeita tokens fora do formato sem consultar o banco', async () => {
    const repo = { createLink: jest.fn(), revokeLink: jest.fn(), findSummary: jest.fn() };
    const service = new PetHealthExportService(
      repo as unknown as PetHealthExportRepositoryPort,
      {} as PetsService,
      { get: jest.fn() } as unknown as ConfigService,
      storageFake(),
      () => NOW
    );
    await expect(service.resolve('curto')).resolves.toBeNull();
    expect(repo.findSummary).not.toHaveBeenCalled();
  });

  it('revoga um link somente para o dono do pet', async () => {
    const repo = { createLink: jest.fn(), revokeLink: jest.fn().mockResolvedValue(true), findSummary: jest.fn() };
    const pets = { get: jest.fn().mockResolvedValue(summary.pet) };
    const service = new PetHealthExportService(
      repo as unknown as PetHealthExportRepositoryPort,
      pets as unknown as PetsService,
      { get: jest.fn() } as unknown as ConfigService,
      storageFake(),
      () => NOW
    );

    await expect(service.revoke(PET_ID, '018f47e2-7d9a-7f21-a506-4b6be6f27abf', 'user-id')).resolves.toBe(true);
    expect(repo.revokeLink).toHaveBeenCalledWith(
      '018f47e2-7d9a-7f21-a506-4b6be6f27abf',
      PET_ID,
      NOW
    );
  });

  it('não tenta revogar quando o pet não pertence ao usuário', async () => {
    const repo = { createLink: jest.fn(), revokeLink: jest.fn(), findSummary: jest.fn() };
    const service = new PetHealthExportService(
      repo as unknown as PetHealthExportRepositoryPort,
      { get: jest.fn().mockResolvedValue(null) } as unknown as PetsService,
      { get: jest.fn() } as unknown as ConfigService,
      storageFake(),
      () => NOW
    );

    await expect(service.revoke(PET_ID, '018f47e2-7d9a-7f21-a506-4b6be6f27abf', 'user-id')).resolves.toBe(false);
    expect(repo.revokeLink).not.toHaveBeenCalled();
  });
});

describe('pet health export presenters', () => {
  it('escapa dados do pet na página pública', () => {
    const html = renderPetCardHtml(summary);
    expect(html).toContain('&lt;Nino &amp; Cia&gt;');
    expect(html).not.toContain('<Nino & Cia>');
  });

  it('gera um documento PDF real', async () => {
    const pdf = await renderPetCardPdf(summary);
    expect(Buffer.from(pdf).subarray(0, 4).toString()).toBe('%PDF');
  });
});
