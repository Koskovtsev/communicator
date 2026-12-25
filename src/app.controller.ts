import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  Req,
  UploadedFile,
  UseInterceptors,
  HttpException,
  HttpStatus,
  Logger,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import type { Request } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import { AccessToken } from 'livekit-server-sdk';
import { AppService } from './app.service.js';

@Controller()
export class AppController {
  private readonly logger = new Logger(AppController.name);
  private roomChatHistory: Map<string, any[]> = new Map();

  @Get()
  root(@Res() res: Response) {
    return res.redirect(302, '/lti-dev');
  }

  @Get('health')
  getHello(): string {
    return 'Communicator Backend (LiveKit + Moodle Future-Proofing) is running!';
  }

  @Post('api/chat/message')
  async saveChatMessage(@Body() body: any) {
    const { room, sender, text, type, fileName, fileUrl, fileSize, time } =
      body;
    if (!room) {
      throw new HttpException('Missing room parameter', HttpStatus.BAD_REQUEST);
    }
    const roomKey = room.startsWith('moodle-') ? room : `moodle-room-${room}`;
    let history = this.roomChatHistory.get(roomKey);
    if (!history) {
      history = [];
      this.roomChatHistory.set(roomKey, history);
    }
    const message = {
      sender: sender || 'Participant',
      text: text || '',
      type: type || 'text',
      fileName: fileName || null,
      fileUrl: fileUrl || null,
      fileSize: fileSize || null,
      time:
        time ||
        new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
    };
    history.push(message);
    // this.logger.log(`Chat message stored for room "${roomKey}" from "${message.sender}": ${message.text || message.fileName}`);
    return { success: true, message };
  }

  @Get('api/chat/history')
  async getChatHistory(@Query('room') room: string) {
    if (!room) {
      return [];
    }
    const roomKey = room.startsWith('moodle-') ? room : `moodle-room-${room}`;
    return this.roomChatHistory.get(roomKey) || [];
  }

  @Post('api/upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (req, file, cb) => {
          const uploadDir = path.join(process.cwd(), 'public', 'uploads');
          if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
          }
          cb(null, uploadDir);
        },
        filename: (req, file, cb) => {
          const uniqueSuffix =
            Date.now() + '-' + Math.round(Math.random() * 1e9);
          const sanitizedName = Buffer.from(
            file.originalname,
            'latin1',
          ).toString('utf8');
          cb(null, `${uniqueSuffix}-${sanitizedName}`);
        },
      }),
      limits: {
        fileSize: 100 * 1024 * 1024, // 100MB
      },
    }),
  )
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Req() req: Request,
  ) {
    if (!file) {
      throw new HttpException('No file uploaded', HttpStatus.BAD_REQUEST);
    }
    const headers = req.headers || {};
    const host =
      headers['x-forwarded-host'] ||
      (typeof req.get === 'function' ? req.get('host') : headers.host) ||
      'localhost:3000';
    const proto = headers['x-forwarded-proto'] || req.protocol || 'https';
    const fileUrl = `${proto}://${host}/uploads/${file.filename}`;

    this.logger.log(
      `File uploaded successfully: ${file.originalname} (${file.size} bytes) => ${fileUrl}`,
    );

    return {
      success: true,
      filename: file.originalname,
      url: fileUrl,
      size: file.size,
    };
  }

  @Get('api/token')
  async generateToken(
    @Query('room') room: string = 'moodle-room-demo',
    @Query('username') username: string = 'Participant',
  ) {
    try {
      const apiKey = process.env.LIVEKIT_API_KEY || 'APIKEY';
      const apiSecret = process.env.LIVEKIT_API_SECRET || 'APISECRET';
      const livekitUrl = process.env.LIVEKIT_URL || 'wss://demo.livekit.cloud';

      const roomName = room.startsWith('moodle-')
        ? room
        : `moodle-room-${room}`;

      const accessToken = new AccessToken(apiKey, apiSecret, {
        identity: username,
        name: username,
      });

      accessToken.addGrant({
        roomJoin: true,
        room: roomName,
        canPublish: true,
        canSubscribe: true,
      });

      const token = await accessToken.toJwt();

      const responsePayload = {
        token,
        url: livekitUrl,
        room: roomName,
        user: username,
      };

      return responsePayload;
    } catch (err: any) {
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
