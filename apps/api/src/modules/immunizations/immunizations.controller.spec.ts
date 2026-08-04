import { NotFoundException } from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants';

import { ImmunizationsController } from './immunizations.controller';
import type { ImmunizationsService } from './immunizations.service';

const userId = '01900000-0000-7000-8000-000000000001';
const petId = '01900000-0000-7000-8000-000000000002';

describe('ImmunizationsController', () => {
  it('exposes the core wallet at the static /core route', async () => {
    const wallet = {
      petId,
      species: 'dog',
      source: 'wsava_vgg_2024',
      items: [
        {
          key: 'dog_polyvalent',
          antigens: ['cdv', 'cav', 'cpv_2'],
          status: 'not_registered',
          latestImmunization: null,
        },
        {
          key: 'rabies',
          antigens: ['rabies'],
          status: 'not_registered',
          latestImmunization: null,
        },
      ],
    };
    const service = { coreWallet: jest.fn().mockResolvedValue(wallet) };
    const controller = new ImmunizationsController(service as unknown as ImmunizationsService);

    expect(Reflect.getMetadata(PATH_METADATA, controller.coreWallet)).toBe('core');
    await expect(controller.coreWallet(userId, petId)).resolves.toBe(wallet);
    expect(service.coreWallet).toHaveBeenCalledWith(petId, userId);
  });

  it('returns 404 when membership does not expose the pet', async () => {
    const service = { coreWallet: jest.fn().mockResolvedValue(null) };
    const controller = new ImmunizationsController(service as unknown as ImmunizationsService);

    await expect(controller.coreWallet(userId, petId)).rejects.toBeInstanceOf(NotFoundException);
  });
});
