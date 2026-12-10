import {
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes, timingSafeEqual } from 'crypto';

@Injectable()
export class AdminAuthService {
  private readonly tokenLifetime = 12 * 60 * 60 * 1000;

  private readonly sessions = new Map<string, number>();

  private getPassword(): string {
    const password = process.env.UFC_ADMIN_PASSWORD;

    if (!password) {
      throw new InternalServerErrorException(
        'Admin password is not configured.',
      );
    }

    return password;
  }

  async login(password: string) {
    const configuredPassword = Buffer.from(this.getPassword());
    const suppliedPassword = Buffer.from(password ?? '');

    if (
      configuredPassword.length !== suppliedPassword.length ||
      !timingSafeEqual(configuredPassword, suppliedPassword)
    ) {
      throw new UnauthorizedException('Incorrect admin password.');
    }

    const now = Date.now();

    // Remove expired sessions.
    for (const [token, expiry] of this.sessions) {
      if (expiry <= now) {
        this.sessions.delete(token);
      }
    }

    // Generate an unpredictable temporary session token.
    const accessToken = randomBytes(32).toString('base64url');

    this.sessions.set(
      accessToken,
      now + this.tokenLifetime,
    );

    return {
      accessToken,
      expiresIn: this.tokenLifetime / 1000,
    };
  }

  verifyToken(token: string): boolean {
    const expiry = this.sessions.get(token);

    if (!expiry) {
      return false;
    }

    if (expiry <= Date.now()) {
      this.sessions.delete(token);
      return false;
    }

    return true;
  }
}