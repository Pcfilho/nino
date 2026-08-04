import { NotFoundException } from '@nestjs/common';

import type { AccountDeletionService } from './account-deletion.service';
import { AccountController } from './account.controller';

describe('AccountController', () => {
  it('expõe a exclusão autenticada da conta com resposta vazia', async () => {
    const deletion = { remove: jest.fn().mockResolvedValue(true) };
    const controller = new AccountController(deletion as unknown as AccountDeletionService);

    await expect(controller.remove('user-1')).resolves.toBeUndefined();
    expect(deletion.remove).toHaveBeenCalledWith('user-1');
  });

  it('não confirma exclusão de uma conta inexistente', async () => {
    const deletion = { remove: jest.fn().mockResolvedValue(false) };
    const controller = new AccountController(deletion as unknown as AccountDeletionService);

    await expect(controller.remove('user-1')).rejects.toThrow(NotFoundException);
  });
});
