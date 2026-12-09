import {
  createParamDecorator,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import type { RequestUser } from './request-user.js';

/**
 * Injeta o usuário autenticado (adicionado pelo `AuthGuard`) no handler.
 * Sem `req.user` a requisição não passou pelo guard — 401.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): RequestUser => {
    const user = ctx.switchToHttp().getRequest<Request>().user;
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }
    return user;
  },
);
