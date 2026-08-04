import { Controller, Delete, HttpCode, NotFoundException } from '@nestjs/common';

import { CurrentUserId } from '../../auth/current-user.decorator';
import { AccountDeletionService } from './account-deletion.service';

@Controller('account')
export class AccountController {
  constructor(private readonly deletion: AccountDeletionService) {}

  @Delete()
  @HttpCode(204)
  async remove(@CurrentUserId() userId: string): Promise<void> {
    if (!(await this.deletion.remove(userId))) {
      throw new NotFoundException('account not found');
    }
  }
}
