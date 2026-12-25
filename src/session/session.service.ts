import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import jwt from 'jsonwebtoken';
import { LtiUser } from '../lti/lti.types.js';

/**
 * Підписана "перепустка" користувача. Видається після успішного LTI launch,
 * далі фронт надсилає її в заголовку Authorization: Bearer <token>.
 * Підробити її без SESSION_SECRET неможливо.
 */
@Injectable()
export class SessionService {
  private readonly secret: string;

  constructor(config: ConfigService) {
    this.secret = config.getOrThrow<string>('SESSION_SECRET');
  }

  sign(user: LtiUser): string {
    return jwt.sign({ ...user }, this.secret, {
      algorithm: 'HS256',
      expiresIn: '8h',
    });
  }

  verify(token: string | undefined): LtiUser {
    if (!token) {
      throw new HttpException('Unauthorized', HttpStatus.UNAUTHORIZED);
    }
    try {
      const p = jwt.verify(token, this.secret, {
        algorithms: ['HS256'],
      }) as jwt.JwtPayload;
      return { userId: p.userId, name: p.name, role: p.role, room: p.room };
    } catch {
      throw new HttpException('Unauthorized', HttpStatus.UNAUTHORIZED);
    }
  }

  fromRequest(req: Request): LtiUser {
    const header = req.headers?.authorization ?? '';
    return this.verify(
      header.startsWith('Bearer ') ? header.slice(7) : undefined,
    );
  }
}
