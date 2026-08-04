import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'nino:isPublic';

/** Rota sem sessão obrigatória. Se houver Bearer, o guard ainda valida e expõe a identidade. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
