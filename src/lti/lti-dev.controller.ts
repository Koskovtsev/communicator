import {
  All,
  CanActivate,
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import * as crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { LtiService } from './lti.service.js';
import { autoPostForm, renderDevPage } from './lti-dev.page.js';
import {
  DEV_CLIENT_ID,
  LTI_CLAIM_CONTEXT,
  LTI_CLAIM_ROLES,
} from './lti.types.js';
import { getPublicOrigin, pick } from './lti.utils.js';

/** Без LTI_DEV_MODE=true усі маршрути /lti-dev відповідають 404. */
@Injectable()
export class DevOnlyGuard implements CanActivate {
  constructor(private readonly lti: LtiService) {}
  canActivate(): boolean {
    if (!this.lti.isDevMode()) throw new NotFoundException();
    return true;
  }
}

const INSTRUCTOR = 'http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor';
const LEARNER = 'http://purl.imsglobal.org/vocab/lis/v2/membership#Learner';

/**
 * Fake-Moodle для локальних тестів. Повторює шляхи справжнього Moodle
 * (/mod/lti/auth.php, /mod/lti/certs.php), тому /lti/login та /lti/launch
 * проходять рівно той самий код, що й у проді.
 */
@Controller('lti-dev')
@UseGuards(DevOnlyGuard)
export class LtiDevController {
  private keys?: { privatePem: string; jwk: crypto.JsonWebKey; kid: string };

  /** Ключі генеруються при першому зверненні й живуть до перезапуску. */
  private getKeys() {
    if (!this.keys) {
      const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
      });
      this.keys = {
        privatePem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
        jwk: publicKey.export({ format: 'jwk' }),
        // новий kid при кожному запуску, щоб не впертись у кеш старих ключів
        kid: `dev-${crypto.randomBytes(4).toString('hex')}`,
      };
    }
    return this.keys;
  }

  /** Сторінка з двома кнопками. */
  @Get()
  page(@Req() req: Request, @Res() res: Response) {
    const origin = getPublicOrigin(req);
    res.type('html').send(renderDevPage(`${origin}/lti-dev`, origin));
  }

  /** Аналог Moodle /mod/lti/auth.php: видає підписаний id_token. */
  @All('mod/lti/auth.php')
  auth(@Req() req: Request, @Res() res: Response) {
    const origin = getPublicOrigin(req);
    const state = pick(req, 'state');
    const nonce = pick(req, 'nonce');
    const redirectUri = pick(req, 'redirect_uri');
    const hint = pick(req, 'login_hint');
    if (!state || !nonce || !redirectUri || !hint) {
      throw new HttpException('Missing parameters', HttpStatus.BAD_REQUEST);
    }

    // токен можна відправити лише на наш власний /lti/launch
    let target: URL;
    try {
      target = new URL(redirectUri);
    } catch {
      throw new HttpException('Bad redirect_uri', HttpStatus.BAD_REQUEST);
    }
    if (target.origin !== origin || target.pathname !== '/lti/launch') {
      throw new HttpException(
        'redirect_uri must point to this server /lti/launch (приберіть LTI_REDIRECT_URI з локального .env)',
        HttpStatus.BAD_REQUEST,
      );
    }

    let who: { sub?: string; name?: string; role?: string; room?: string };
    try {
      who = JSON.parse(Buffer.from(hint, 'base64url').toString('utf8'));
    } catch {
      throw new HttpException('Bad login_hint', HttpStatus.BAD_REQUEST);
    }

    const { privatePem, kid } = this.getKeys();
    const room = String(who.room || 'room-1').slice(0, 100);
    const idToken = jwt.sign(
      {
        iss: `${origin}/lti-dev`,
        aud: DEV_CLIENT_ID,
        sub: String(who.sub || 'dev-user').slice(0, 100),
        name: String(who.name || 'Dev User').slice(0, 100),
        nonce,
        [LTI_CLAIM_ROLES]: [who.role === 'mentor' ? INSTRUCTOR : LEARNER],
        [LTI_CLAIM_CONTEXT]: { id: `dev-${room}`, label: room, title: room },
      },
      privatePem,
      { algorithm: 'RS256', keyid: kid, expiresIn: '5m' },
    );

    // Moodle теж відповідає саморобною формою, що POST-ить на redirect_uri
    res.type('html').send(autoPostForm(redirectUri, { id_token: idToken, state }));
  }

  /** Аналог Moodle /mod/lti/certs.php: публічні ключі для перевірки підпису. */
  @Get('mod/lti/certs.php')
  certs() {
    const { jwk, kid } = this.getKeys();
    return { keys: [{ ...jwk, kid, alg: 'RS256', use: 'sig' }] };
  }
}
