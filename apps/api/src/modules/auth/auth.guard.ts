import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { IS_PUBLIC, type AuthUser } from '../../common/decorators.js';
import { ProblemException } from '../../common/problem.js';
import { UsersService } from '../users/users.service.js';
import { AuthService } from './auth.service.js';

/**
 * AD-2: globális guard. Minden végpont hitelesítést kér, kivéve a @Public() jelölésűeket.
 * A felhasználót minden kérésnél betölti, így a jelszócsere azonnal hat.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
    private readonly users: UsersService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    const unauthorized = new ProblemException(HttpStatus.UNAUTHORIZED, 'Bejelentkezés szükséges');
    if (scheme !== 'Bearer' || !token) throw unauthorized;

    let payload;
    try {
      payload = await this.auth.verifyAccessToken(token);
    } catch {
      throw unauthorized;
    }
    const user = await this.users.findById(payload.sub);
    if (!user || user.tokenVersion !== payload.tv) throw unauthorized;
    req.user = { id: user.id as string };
    return true;
  }
}
