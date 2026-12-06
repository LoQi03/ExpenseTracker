import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'node:crypto';
import type {
  AuthResponse,
  ChangePasswordRequest,
  LoginRequest,
  RegisterRequest,
} from '@expensetracker/shared';
import { ProblemException } from '../../common/problem.js';
import { ENV, type Env } from '../../config/env.js';
import type { UserDocument } from '../users/user.schema.js';
import { hashPassword, toUserDto, UsersService } from '../users/users.service.js';

export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;
const MAX_SESSIONS_PER_USER = 10;

export interface AccessTokenPayload {
  sub: string;
  tv: number;
}

export interface IssuedSession extends AuthResponse {
  refreshToken: string;
  refreshExpiresAt: Date;
}

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const invalidCredentials = () =>
  new ProblemException(HttpStatus.UNAUTHORIZED, 'Hibás e-mail cím vagy jelszó');
const invalidSession = () =>
  new ProblemException(HttpStatus.UNAUTHORIZED, 'A munkamenet lejárt, jelentkezz be újra');

/**
 * AD-2 (az IOTSystem AD-8 mintájára): rövid életű JWT access token (csak memóriában a kliensen)
 * és forgatott, httpOnly cookie-ban utazó refresh token, amelynek csak a hash-e tárolódik.
 */
@Injectable()
export class AuthService {
  private dummyHash?: Promise<string>;

  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Önregisztráció: a fiók létrejön, és a felhasználó azonnal be van jelentkezve. */
  async register(input: RegisterRequest): Promise<IssuedSession> {
    const user = await this.users.create(input);
    return this.issueSession(user);
  }

  async login(input: LoginRequest): Promise<IssuedSession> {
    const user = await this.users.findByEmail(input.email);
    if (!user) {
      // Azonos válaszidő létező és nem létező fióknál.
      await argon2.verify(await this.getDummyHash(), input.password);
      throw invalidCredentials();
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new ProblemException(HttpStatus.LOCKED, 'A fiók zárolva', {
        detail: `Túl sok sikertelen próbálkozás. Próbáld újra ${LOCK_MINUTES} perc múlva.`,
      });
    }
    if (!(await argon2.verify(user.passwordHash, input.password))) {
      user.failedLogins += 1;
      if (user.failedLogins >= MAX_FAILED_LOGINS) {
        user.failedLogins = 0;
        user.lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60_000);
      }
      await user.save();
      throw invalidCredentials();
    }
    user.failedLogins = 0;
    user.lockedUntil = null;
    return this.issueSession(user);
  }

  async refresh(cookieValue: string | undefined): Promise<IssuedSession> {
    const { user, hash } = await this.resolveRefreshToken(cookieValue);
    user.refreshTokens = user.refreshTokens.filter((t) => t.hash !== hash);
    return this.issueSession(user);
  }

  async logout(cookieValue: string | undefined): Promise<void> {
    try {
      const { user, hash } = await this.resolveRefreshToken(cookieValue);
      user.refreshTokens = user.refreshTokens.filter((t) => t.hash !== hash);
      await user.save();
    } catch {
      // A kijelentkezés érvénytelen cookie-val is sikeres.
    }
  }

  async me(userId: string) {
    return toUserDto(await this.users.getById(userId));
  }

  /** Jelszócsere: a többi munkamenet megszűnik, a jelenlegi új tokent kap. */
  async changePassword(userId: string, input: ChangePasswordRequest): Promise<IssuedSession> {
    const user = await this.users.getById(userId);
    if (!(await argon2.verify(user.passwordHash, input.currentPassword))) {
      throw new ProblemException(HttpStatus.BAD_REQUEST, 'Hibás kérés', {
        errors: [{ path: 'currentPassword', message: 'A jelenlegi jelszó hibás.' }],
      });
    }
    user.passwordHash = await hashPassword(input.newPassword);
    this.users.revokeSessions(user);
    return this.issueSession(user);
  }

  async verifyAccessToken(token: string): Promise<AccessTokenPayload> {
    return this.jwt.verifyAsync<AccessTokenPayload>(token, { secret: this.env.JWT_SECRET });
  }

  private async issueSession(user: UserDocument): Promise<IssuedSession> {
    const now = Date.now();
    const secret = randomBytes(32).toString('base64url');
    const refreshExpiresAt = new Date(now + this.env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
    user.refreshTokens = [
      ...user.refreshTokens.filter((t) => t.expiresAt.getTime() > now),
      { hash: sha256(secret), expiresAt: refreshExpiresAt },
    ].slice(-MAX_SESSIONS_PER_USER);
    await user.save();

    const payload: AccessTokenPayload = { sub: user.id as string, tv: user.tokenVersion };
    const accessToken = await this.jwt.signAsync(payload, {
      secret: this.env.JWT_SECRET,
      expiresIn: this.env.ACCESS_TOKEN_TTL_SECONDS,
    });
    return {
      accessToken,
      expiresIn: this.env.ACCESS_TOKEN_TTL_SECONDS,
      user: toUserDto(user),
      refreshToken: `${user.id as string}.${secret}`,
      refreshExpiresAt,
    };
  }

  private async resolveRefreshToken(cookieValue: string | undefined) {
    const [userId, secret] = (cookieValue ?? '').split('.');
    if (!userId || !secret) throw invalidSession();
    const user = await this.users.findById(userId);
    const hash = sha256(secret);
    const stored = user?.refreshTokens.find((t) => t.hash === hash);
    if (!user || !stored || stored.expiresAt <= new Date()) {
      throw invalidSession();
    }
    return { user, hash };
  }

  private getDummyHash(): Promise<string> {
    this.dummyHash ??= hashPassword(randomBytes(16).toString('hex'));
    return this.dummyHash;
  }
}
