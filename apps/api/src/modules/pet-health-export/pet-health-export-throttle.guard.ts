import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/** Links públicos não têm sessão. O IP é o identificador usado para limitar renderizações. */
@Injectable()
export class PetHealthExportThrottleGuard extends ThrottlerGuard {}
