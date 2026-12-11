import {
  Controller,
  Get,
  Query,
  Logger,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { AccessToken } from 'livekit-server-sdk';
import { AppService } from './app.service.js';

@Controller()
export class AppController {
  // private readonly logger = new Logger(AppController.name);

  constructor(private readonly appService: AppService) {}

  @Get('health')
  getHello(): string {
    // this.logger.log('GET / request received. Server is running healthy.');
    return 'Communicator Backend (LiveKit + Moodle Future-Proofing) is running!';
  }

  @Get('api/token')
  async generateToken(
    @Query('room') room: string = 'moodle-room-demo',
    @Query('username') username: string = 'Participant',
  ) {
    // this.logger.log(`GET /api/token request received. Query parameters -> room: "${room}", username: "${username}"`);

    try {
      const apiKey = process.env.LIVEKIT_API_KEY || 'APIKEY';
      const apiSecret = process.env.LIVEKIT_API_SECRET || 'APISECRET';
      const livekitUrl = process.env.LIVEKIT_URL || 'wss://demo.livekit.cloud';

      // this.logger.log(`Configuration loaded -> LiveKit URL: ${livekitUrl}, API Key present: ${!!apiKey}`);

      // Moodle future-proofing: ensure room name follows or maps to Moodle course/session structure
      const roomName = room.startsWith('moodle-')
        ? room
        : `moodle-room-${room}`;
      // this.logger.log(`Moodle Future-Proofing Room Mapping -> Original: "${room}" => Mapped Room: "${roomName}"`);

      const at = new AccessToken(apiKey, apiSecret, {
        identity: username,
        name: username,
      });

      at.addGrant({
        roomJoin: true,
        room: roomName,
        canPublish: true,
        canSubscribe: true,
      });

      // this.logger.log(`Generating JWT Access Token for user "${username}" in room "${roomName}"...`);
      const token = await at.toJwt();
      // this.logger.log(`Token successfully generated! Length: ${token.length} chars`);

      const responsePayload = {
        token,
        url: livekitUrl,
        room: roomName,
        user: username,
      };

      // this.logger.log(`Sending response for GET /api/token: ${JSON.stringify(responsePayload, null, 2)}`);
      return responsePayload;
    } catch (err: any) {
      // this.logger.error(`Error generating LiveKit token for room "${room}" and user "${username}":`, err.stack || err.message);
      throw new HttpException(
        {
          success: false,
          message: 'Failed to generate LiveKit token',
          error: err.message,
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
