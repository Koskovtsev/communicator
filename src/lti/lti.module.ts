import { Module } from '@nestjs/common';
import { LtiController } from './lti.controller.js';
import { LtiDevController } from './lti-dev.controller.js';
import { LtiService } from './lti.service.js';

@Module({
  controllers: [LtiController, LtiDevController],
  providers: [LtiService],
})
export class LtiModule {}
