import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Marca um handler como público: dispensa o token JWT. Por padrão todo
 * endpoint exige autenticação (guard global) — a exceção fica explícita
 * junto ao handler (ex.: health check).
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
