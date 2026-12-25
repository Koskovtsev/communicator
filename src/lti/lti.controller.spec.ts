import { HttpException } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { LtiController } from './lti.controller.js';
import { LtiService } from './lti.service.js';
import { SessionService } from '../session/session.service.js';

describe('LtiController', () => {
  let controller: LtiController;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          isGlobal: true,
          load: [
            () => ({
              MOODLE_ISSUER: 'https://moodle.test',
              MOODLE_CLIENT_ID: 'cid',
              SESSION_SECRET: 'test-secret',
            }),
          ],
        }),
      ],
      controllers: [LtiController],
      providers: [LtiService, SessionService],
    }).compile();
    controller = module.get(LtiController);
  });

  describe('login', () => {
    it('400, якщо немає iss', () => {
      const req: any = { query: {}, body: {} };
      expect(() => controller.login(req, {} as any)).toThrow(HttpException);
    });

    it('403 для невідомої платформи', () => {
      const req: any = { query: { iss: 'https://evil.test' }, body: {} };
      expect(() => controller.login(req, {} as any)).toThrow(HttpException);
    });

    it('ставить 2 cookie і редіректить в Moodle', () => {
      const req: any = {
        query: { iss: 'https://moodle.test', login_hint: '123' },
        body: {},
      };
      let cookies = 0;
      let status = 0;
      let url = '';
      const res: any = {
        cookie: () => cookies++,
        redirect: (s: number, u: string) => ((status = s), (url = u)),
      };
      controller.login(req, res);
      expect(cookies).toBe(2);
      expect(status).toBe(302);
      expect(url).toContain('https://moodle.test/mod/lti/auth.php');
    });
  });

  describe('launch', () => {
    it('помилка, якщо state не збігається з cookie', async () => {
      const req: any = {
        body: { id_token: 'a.b.c', state: 's1' },
        cookies: { lti_state: 's2' },
      };
      await expect(controller.launch(req, {} as any)).rejects.toThrow(
        HttpException,
      );
    });

    it('помилка, якщо немає id_token', async () => {
      const req: any = { body: { state: 's1' }, cookies: { lti_state: 's1' } };
      await expect(controller.launch(req, {} as any)).rejects.toThrow(
        HttpException,
      );
    });

    it('403, якщо токен від невідомої платформи', async () => {
      const forged =
        Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url') +
        '.' +
        Buffer.from(JSON.stringify({ iss: 'https://evil.test' })).toString(
          'base64url',
        ) +
        '.x';
      const req: any = {
        body: { id_token: forged, state: 's1' },
        cookies: { lti_state: 's1' },
      };
      await expect(controller.launch(req, {} as any)).rejects.toThrow(
        HttpException,
      );
    });
  });
});
