import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  genId,
  coreVaccinationWalletSchema,
  immunizationStatusAt,
  type CoreVaccinationWallet,
  type CreateImmunization,
  type Immunization,
  type ImmunizationCareEvent,
  type UpdateImmunization,
} from '@nino/shared';

import type { ImmunizationRow } from '../../db/schema/immunizations';
import { PetsService } from '../pets/pets.service';
import {
  coreVaccinesForSpecies,
  isCoreVaccineForSpecies,
} from './core-immunization-defaults';
import {
  IMMUNIZATIONS_REPOSITORY,
  type ImmunizationsRepositoryPort,
} from './immunizations.repository.port';

export const IMMUNIZATION_CLOCK = Symbol('IMMUNIZATION_CLOCK');

@Injectable()
export class ImmunizationsService {
  constructor(
    @Inject(IMMUNIZATIONS_REPOSITORY) private readonly repo: ImmunizationsRepositoryPort,
    @Inject(IMMUNIZATION_CLOCK) private readonly now: () => Date,
    private readonly petsService: PetsService
  ) {}

  private view(row: ImmunizationRow): Immunization {
    return {
      id: row.id,
      petId: row.petId,
      kind: row.kind,
      coreVaccineKey: row.coreVaccineKey,
      name: row.name,
      product: row.product,
      administeredAt: row.administeredAt,
      nextDueAt: row.nextDueAt,
      reminderDaysBefore: row.reminderDaysBefore,
      notes: row.notes,
      status: immunizationStatusAt(row.nextDueAt, row.reminderDaysBefore, this.now()),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async create(
    petId: string,
    userId: string,
    input: CreateImmunization
  ): Promise<{ immunization: Immunization; careEvent: ImmunizationCareEvent } | null> {
    if (input.coreVaccineKey) {
      const pet = await this.petsService.get(petId, userId);
      if (!pet) return null;
      if (input.kind !== 'vaccine' || !isCoreVaccineForSpecies(pet.species, input.coreVaccineKey)) {
        throw new BadRequestException(
          'core vaccine key requires vaccine kind and matching pet species'
        );
      }
    }

    const created = await this.repo.create(
      { id: genId(), petId, createdBy: userId, ...input },
      userId
    );
    if (!created) return null;
    const immunization = this.view(created);
    return {
      immunization,
      careEvent: {
        type: 'immunization_logged',
        petId,
        immunizationId: created.id,
        occurredAt: created.createdAt.toISOString(),
      },
    };
  }

  async list(petId: string, userId: string): Promise<Immunization[] | null> {
    const rows = await this.repo.list(petId, userId);
    return rows?.map((row) => this.view(row)) ?? null;
  }

  async coreWallet(petId: string, userId: string): Promise<CoreVaccinationWallet | null> {
    const pet = await this.petsService.get(petId, userId);
    if (!pet) return null;

    const rows = await this.repo.list(petId, userId);
    if (!rows) return null;

    return coreVaccinationWalletSchema.parse({
      petId,
      species: pet.species,
      source: 'wsava_vgg_2024',
      items: coreVaccinesForSpecies(pet.species).map((item) => {
        const latest = rows.find((row) => row.coreVaccineKey === item.key);
        return {
          ...item,
          status: latest
            ? immunizationStatusAt(latest.nextDueAt, latest.reminderDaysBefore, this.now())
            : 'not_registered',
          latestImmunization: latest ? this.view(latest) : null,
        };
      }),
    });
  }

  async get(id: string, petId: string, userId: string): Promise<Immunization | null> {
    const row = await this.repo.find(id, petId, userId);
    return row ? this.view(row) : null;
  }

  async update(
    id: string,
    petId: string,
    userId: string,
    input: UpdateImmunization
  ): Promise<Immunization | null> {
    if (input.kind !== undefined || input.coreVaccineKey !== undefined) {
      const current = await this.repo.find(id, petId, userId);
      if (!current) return null;
      const kind = input.kind ?? current.kind;
      const coreVaccineKey =
        input.coreVaccineKey === undefined ? current.coreVaccineKey : input.coreVaccineKey;
      if (coreVaccineKey) {
        const pet = await this.petsService.get(petId, userId);
        if (!pet) return null;
        if (kind !== 'vaccine' || !isCoreVaccineForSpecies(pet.species, coreVaccineKey)) {
          throw new BadRequestException(
            'core vaccine key requires vaccine kind and matching pet species'
          );
        }
      }
    }

    const row = await this.repo.update(id, petId, userId, input);
    return row ? this.view(row) : null;
  }

  async remove(id: string, petId: string, userId: string): Promise<boolean> {
    return (await this.repo.softDelete(id, petId, userId)) != null;
  }
}
