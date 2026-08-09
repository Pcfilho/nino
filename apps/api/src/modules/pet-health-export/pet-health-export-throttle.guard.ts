import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

@Injectable()
export class PetHealthExportThrottleGuard extends ThrottlerGuard {}
