import {
  All,
  Controller,
  HttpException,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import * as crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { LtiService } from './lti.service.js';
import { renderLobbyPage } from './lti-page.js';
import { getPublicOrigin, pick } from './lti.utils.js';
import { SessionService } from '../session/session.service.js';

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  maxAge: 5 * 60 * 1000,
};

const randomHex = () => crypto.randomBytes(16).toString('hex');

/**
 * LTI 1.3 launch in two steps:
 *  1. Moodle  → POST /lti/login   → we redirect back to Moodle
 *  2. Moodle  → POST /lti/launch  (with signed id_token) → we serve the page
 */
@Controller('lti')
export class LtiController {
  constructor(
    private readonly lti: LtiService,
    private readonly sessions: SessionService,
    private readonly config: ConfigService,
  ) {}

  @All('login')
  login(@Req() req: Request, @Res() res: Response) {
    const iss = pick(req, 'iss');
    if (!iss) {
      throw new HttpException('Missing iss parameter', HttpStatus.BAD_REQUEST);
    }

    const origin = getPublicOrigin(req);
    const platform = this.lti.findPlatform(iss, origin);
    if (!platform) {
      throw new HttpException('Unknown LTI platform', HttpStatus.FORBIDDEN);
    }

    const state = randomHex();
    const nonce = randomHex();
    res.cookie('lti_state', state, COOKIE_OPTIONS);
    res.cookie('lti_nonce', nonce, COOKIE_OPTIONS);

    const redirectUri =
      this.config.get<string>('LTI_REDIRECT_URI') ?? `${origin}/lti/launch`;

    const authUrl = this.lti.buildAuthUrl(
      platform,
      {
        login_hint: pick(req, 'login_hint'),
        lti_message_hint: pick(req, 'lti_message_hint'),
        target_link_uri: pick(req, 'target_link_uri'),
      },
      redirectUri,
      state,
      nonce,
    );
    return res.redirect(302, authUrl);
  }

  @Post('launch')
  async launch(@Req() req: Request, @Res() res: Response) {
    const { id_token: idToken, state } = req.body ?? {};

    // 1. state from the form must match the state from the cookie (CSRF protection)
    const cookieState = req.cookies?.lti_state;
    const cookieNonce = req.cookies?.lti_nonce;
    res.clearCookie('lti_state', COOKIE_OPTIONS);
    res.clearCookie('lti_nonce', COOKIE_OPTIONS);
    if (!state || !cookieState || state !== cookieState) {
      throw new HttpException(
        'Invalid state parameter',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (!idToken) {
      throw new HttpException('Missing id_token', HttpStatus.BAD_REQUEST);
    }

    // 2. determine which platform the token is from and verify that we trust it
    const decoded = jwt.decode(idToken);
    const iss = typeof decoded === 'object' ? decoded?.iss : undefined;
    const platform = iss
      ? this.lti.findPlatform(iss, getPublicOrigin(req))
      : null;
    if (!platform) {
      throw new HttpException('Unknown LTI platform', HttpStatus.FORBIDDEN);
    }

    // 3. verify the signature and nonce
    const payload = await this.lti.verifyIdToken(idToken, platform);
    if (!cookieNonce || !payload.nonce || payload.nonce !== cookieNonce) {
      throw new HttpException('Invalid nonce', HttpStatus.UNAUTHORIZED);
    }

    // 4. who this is and what role they have — from verified data, not from the browser
    const user = this.lti.extractUser(payload);
    const sessionToken = this.sessions.sign(user);

    res.type('html').send(await renderLobbyPage(user, sessionToken));
  }
}
