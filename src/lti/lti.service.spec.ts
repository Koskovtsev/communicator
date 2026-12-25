import { ConfigService } from '@nestjs/config';
import { HttpException } from '@nestjs/common';
import { LtiService } from './lti.service.js';
import { LTI_CLAIM_ROLES } from './lti.types.js';

const make = (env: Record<string, string> = {}) =>
  new LtiService(
    new ConfigService({
      MOODLE_ISSUER: 'https://moodle.test',
      MOODLE_CLIENT_ID: 'cid',
      ...env,
    }),
  );

describe('LtiService', () => {
  describe('findPlatform', () => {
    it('повертає платформу для довіреного issuer (з/без слеша)', () => {
      const p = make().findPlatform('https://moodle.test/', 'http://x');
      expect(p?.authUrl).toBe('https://moodle.test/mod/lti/auth.php');
      expect(p?.jwksUrl).toBe('https://moodle.test/mod/lti/certs.php');
      expect(p?.clientId).toBe('cid');
    });

    it('відхиляє невідомий issuer', () => {
      expect(make().findPlatform('https://evil.test', 'http://x')).toBeNull();
    });

    it('fake-Moodle доступний тільки в dev-режимі', () => {
      const iss = 'http://localhost:3000/lti-dev';
      expect(make().findPlatform(iss, 'http://localhost:3000')).toBeNull();
      const dev = make({ LTI_DEV_MODE: 'true' });
      expect(dev.findPlatform(iss, 'http://localhost:3000')?.clientId).toBe(
        'dev-client',
      );
    });
  });

  describe('extractUser', () => {
    const role = (r: string) => ({
      sub: '1',
      name: 'Anna',
      [LTI_CLAIM_ROLES]: [r],
    });

    it('Instructor → mentor', () => {
      const u = make().extractUser(
        role('http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor'),
      );
      expect(u.role).toBe('mentor');
    });

    it('Learner → student', () => {
      const u = make().extractUser(
        role('http://purl.imsglobal.org/vocab/lis/v2/membership#Learner'),
      );
      expect(u.role).toBe('student');
    });

    it('без sub — помилка', () => {
      expect(() => make().extractUser({ name: 'x' })).toThrow(HttpException);
    });
  });

  it('buildAuthUrl містить state, nonce і client_id', () => {
    const svc = make();
    const platform = svc.findPlatform('https://moodle.test', 'http://x')!;
    const url = svc.buildAuthUrl(
      platform,
      { login_hint: 'h' },
      'http://x/lti/launch',
      's1',
      'n1',
    );
    expect(url).toContain('https://moodle.test/mod/lti/auth.php?');
    expect(url).toContain('state=s1');
    expect(url).toContain('nonce=n1');
    expect(url).toContain('client_id=cid');
    expect(url).toContain('login_hint=h');
  });
});
