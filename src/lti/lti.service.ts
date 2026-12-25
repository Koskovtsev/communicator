import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import jwt from 'jsonwebtoken';
import jwksRsa from 'jwks-rsa';
import {
  DEV_CLIENT_ID,
  LTI_CLAIM_CONTEXT,
  LTI_CLAIM_ROLES,
  type LoginParams,
  type LtiPlatform,
  type LtiUser,
} from './lti.types.js';
import { trimSlash } from './lti.utils.js';

const INSTRUCTOR_ROLE = /instructor|administrator|mentor|contentdeveloper/i;

@Injectable()
export class LtiService {
  private readonly logger = new Logger(LtiService.name);
  private readonly jwksClients = new Map<string, ReturnType<typeof jwksRsa>>();

  constructor(private readonly config: ConfigService) {
    if (this.isDevMode()) {
      this.logger.warn(
        // Logger warn (constructor):
        'LTI_DEV_MODE is enabled: fake-Moodle is available at /lti-dev. Do not enable this in production!',
      );
    }
  }

  isDevMode(): boolean {
    return (
      this.config.get('LTI_DEV_MODE') === 'true' &&
      this.config.get('NODE_ENV') !== 'production'
    );
  }

  /**
   * Returns the platform ONLY if the issuer is in our trusted list.
   * Otherwise, anyone could spin up "their own Moodle" with their own keys
   * and grant themselves the mentor role.
   */
  findPlatform(iss: string, origin: string): LtiPlatform | null {
    const issuer = trimSlash(iss);

    if (this.isDevMode() && issuer === `${origin}/lti-dev`) {
      return {
        issuer,
        clientId: DEV_CLIENT_ID,
        authUrl: `${issuer}/mod/lti/auth.php`,
        jwksUrl: `${issuer}/mod/lti/certs.php`,
      };
    }

    const trusted = this.config.get<string>('MOODLE_ISSUER');
    if (trusted && issuer === trimSlash(trusted)) {
      return {
        issuer,
        clientId: this.config.getOrThrow<string>('MOODLE_CLIENT_ID'),
        authUrl:
          this.config.get<string>('MOODLE_AUTH_URL') ??
          `${issuer}/mod/lti/auth.php`,
        jwksUrl:
          this.config.get<string>('MOODLE_JWKS_URL') ??
          `${issuer}/mod/lti/certs.php`,
      };
    }

    return null;
  }

  /** URL to redirect the browser to for authorization in Moodle (step 1 of 2). */
  buildAuthUrl(
    platform: LtiPlatform,
    params: LoginParams,
    redirectUri: string,
    state: string,
    nonce: string,
  ): string {
    const query = new URLSearchParams({
      response_type: 'id_token',
      response_mode: 'form_post',
      scope: 'openid',
      client_id: platform.clientId,
      redirect_uri: redirectUri,
      state,
      nonce,
    });
    if (params.login_hint) query.append('login_hint', params.login_hint);
    if (params.lti_message_hint)
      query.append('lti_message_hint', params.lti_message_hint);
    if (params.target_link_uri)
      query.append('target_link_uri', params.target_link_uri);
    return `${platform.authUrl}?${query.toString()}`;
  }

  /** Verifies the signature, issuer, audience, and expiration of id_token (step 2 of 2). */
  verifyIdToken(
    idToken: string,
    platform: LtiPlatform,
  ): Promise<jwt.JwtPayload> {
    const client = this.getJwksClient(platform.jwksUrl);
    const getKey: jwt.GetPublicKeyOrSecret = (header, cb) => {
      if (!header.kid) {
        return cb(new Error('Missing kid in JWT header'));
      }
      client.getSigningKey(header.kid, (err, key) =>
        cb(err as Error | null, key?.getPublicKey()),
      );
    };

    return new Promise((resolve, reject) => {
      jwt.verify(
        idToken,
        getKey,
        {
          algorithms: ['RS256'],
          issuer: platform.issuer,
          audience: platform.clientId,
          clockTolerance: 5,
        },
        (err, payload) => {
          if (err || !payload || typeof payload === 'string') {
            this.logger.warn(`id_token не пройшов перевірку: ${err?.message}`);
            return reject(
              new HttpException('Invalid id_token', HttpStatus.UNAUTHORIZED),
            );
          }
          resolve(payload);
        },
      );
    });
  }

  /** Transforms claims from Moodle into our user object. */
  extractUser(payload: jwt.JwtPayload): LtiUser {
    if (!payload.sub) {
      throw new HttpException('id_token without sub', HttpStatus.BAD_REQUEST);
    }
    const roles: string[] = payload[LTI_CLAIM_ROLES] ?? [];
    const context = payload[LTI_CLAIM_CONTEXT];

    const name =
      payload.name ||
      `${payload.given_name ?? ''} ${payload.family_name ?? ''}`.trim() ||
      payload.email ||
      payload.sub;

    return {
      userId: String(payload.sub),
      name: String(name),
      role: roles.some((r) => INSTRUCTOR_ROLE.test(r)) ? 'mentor' : 'student',
      // TODO: course title is not unique; better to use context.id later
      room: context?.title || context?.label || 'room-1',
    };
  }

  private getJwksClient(jwksUri: string) {
    let client = this.jwksClients.get(jwksUri);
    if (!client) {
      client = jwksRsa({
        jwksUri,
        rateLimit: true,
        jwksRequestsPerMinute: 5,
        cache: true,
        cacheMaxAge: 600_000,
      });
      this.jwksClients.set(jwksUri, client);
    }
    return client;
  }
}
