import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import cookieParser from 'cookie-parser';
import express from 'express';

describe('Communicator App (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.use(cookieParser());
    app.use(express.urlencoded({ extended: true }));
    app.use(express.json());
    await app.init();
  });

  it('/health (GET)', () => {
    return request(app.getHttpServer())
      .get('/health')
      .expect(200)
      .expect((res) => {
        expect(res.text).toContain('Communicator Backend');
      });
  });

  it('/api/token (GET)', () => {
    return request(app.getHttpServer())
      .get('/api/token?room=room-1&username=Mentor%20Anton')
      .expect(200)
      .expect((res) => {
        expect(res.body).toHaveProperty('token');
        expect(res.body).toHaveProperty('url');
        expect(res.body.room).toContain('room-1');
      });
  });

  it('/lti/login (GET)', () => {
    return request(app.getHttpServer())
      .get('/lti/login?iss=https://portaccommunicatortest.moodlecloud.com&login_hint=123')
      .expect(302)
      .expect((res) => {
        expect(res.headers['location']).toContain('auth.php');
        expect(res.headers['set-cookie']).toBeDefined();
      });
  });

  it('/api/chat/history & /api/chat/message (GET & POST)', async () => {
    const roomName = 'room-1';
    
    // Post message
    await request(app.getHttpServer())
      .post('/api/chat/message')
      .send({ room: roomName, sender: 'Mentor Anton', text: 'Hello class!' })
      .expect(201);

    // Get history
    const res = await request(app.getHttpServer())
      .get(`/api/chat/history?room=${roomName}`)
      .expect(200);

    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
    expect(res.body[res.body.length - 1].text).toBe('Hello class!');
    expect(res.body[res.body.length - 1].sender).toBe('Mentor Anton');
  });

  afterEach(async () => {
    await app.close();
  });
});

