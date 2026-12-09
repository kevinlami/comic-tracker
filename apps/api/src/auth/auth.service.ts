import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { decode } from '@auth/core/jwt';
import type { JWTPayload } from 'jose';
import { PrismaService } from '../prisma/prisma.service.js';
import type { RequestUser } from './request-user.js';

/**
 * Nomes dos cookies de sessão do Auth.js (são o "salt" usado na derivação
 * da chave de decriptação): o primeiro em http (dev local), o segundo em
 * https (produção).
 */
const SESSION_COOKIE_SALTS = [
  'authjs.session-token',
  '__Secure-authjs.session-token',
];

type GoogleClaims = {
  email?: unknown;
  name?: unknown;
  picture?: unknown;
};

@Injectable()
export class AuthService {
  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Valida o token JWE da sessão emitida pelo NextAuth (web) — mesma
   * chave derivada do `AUTH_SECRET` compartilhado — e devolve o usuário
   * do banco, criando-o (upsert por e-mail) na primeira vez: o `id` uuid
   * do banco é o dono dos dados.
   */
  async validateToken(bearer: string): Promise<RequestUser> {
    const secret = this.config.getOrThrow<string>('AUTH_SECRET');

    let payload: JWTPayload | null = null;
    for (const salt of SESSION_COOKIE_SALTS) {
      try {
        payload = await decode({ token: bearer, secret, salt });
        break;
      } catch {
        // tenta o próximo salt (ambientes http/https)
      }
    }
    if (!payload) {
      throw new UnauthorizedException('Invalid or expired token');
    }

    const claims = payload as JWTPayload & GoogleClaims;
    const email = claims.email;
    if (typeof email !== 'string' || email.length === 0) {
      throw new UnauthorizedException('Token does not contain a valid email');
    }

    const name = typeof claims.name === 'string' ? claims.name : null;
    const avatar = typeof claims.picture === 'string' ? claims.picture : null;

    const user = await this.prisma.user.upsert({
      where: { email },
      update: { name, avatar },
      create: { email, name, avatar },
    });

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      avatar: user.avatar,
    };
  }
}
