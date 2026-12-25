import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { ConfigModule } from '@nestjs/config';
import { LtiController } from './lti/lti.controller.js';
import { LtiService } from './lti/lti.service.js';
import { SessionService } from './session/session.service.js';
import { LtiDevController } from './lti/lti-dev.controller.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
  ],
  controllers: [AppController, LtiController, LtiDevController],
  providers: [LtiService, SessionService],
})
export class AppModule {}
