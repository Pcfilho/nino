import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'nino:isPublic';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
