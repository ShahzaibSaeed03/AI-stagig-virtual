import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import sharp from 'sharp';
import { devMailbox } from '../src/mail/mailer';
import { createTestApp, resetDatabase } from './app';

async function auth(app: INestApplication) {
  devMailbox.length = 0;
  const email = `upload-${Date.now()}@example.com`;
  const registered = await request(app.getHttpServer()).post('/api/v1/auth/register').send({
    email,
    password: 'StageRoom1',
    firstName: 'Up',
    lastName: 'Loader',
  });
  const token = devMailbox.find((mail) => mail.to === email)?.text.match(/Token: (\S+)/)?.[1];
  await request(app.getHttpServer()).post('/api/v1/auth/verify-email').send({ token });
  const project = await request(app.getHttpServer())
    .post('/api/v1/projects')
    .set('Authorization', `Bearer ${registered.body.data.tokens.accessToken}`)
    .send({ name: 'Listing' });
  return { token: registered.body.data.tokens.accessToken as string, projectId: project.body.data.id as string };
}

describe('uploads', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('accepts a real jpeg and rejects the wrong type, tiny dimensions, and an oversized file', async () => {
    const { token, projectId } = await auth(app);
    const jpeg = await sharp({
      create: { width: 480, height: 360, channels: 3, background: { r: 200, g: 190, b: 170 } },
    })
      .jpeg()
      .toBuffer();
    const ok = await request(app.getHttpServer())
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${token}`)
      .field('projectId', projectId)
      .attach('file', jpeg, { filename: 'room.jpg', contentType: 'image/jpeg' });
    expect(ok.status).toBe(201);
    expect(ok.body.data.width).toBeGreaterThanOrEqual(256);
    expect(ok.body.data.mimeType).toBe('image/jpeg');

    const content = await request(app.getHttpServer())
      .get(`/api/v1/uploads/${ok.body.data.id}/content`)
      .set('Authorization', `Bearer ${token}`);
    expect(content.status).toBe(200);
    expect(content.headers['content-type']).toContain('image/jpeg');

    const tiny = await sharp({
      create: { width: 32, height: 32, channels: 3, background: '#fff' },
    })
      .jpeg()
      .toBuffer();
    const tooSmall = await request(app.getHttpServer())
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${token}`)
      .field('projectId', projectId)
      .attach('file', tiny, { filename: 'tiny.jpg', contentType: 'image/jpeg' });
    expect(tooSmall.status).toBe(400);
    expect(tooSmall.body.error.code).toBe('IMAGE_TOO_SMALL');

    const text = await request(app.getHttpServer())
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${token}`)
      .field('projectId', projectId)
      .attach('file', Buffer.from('not an image'), { filename: 'notes.txt', contentType: 'text/plain' });
    expect(text.status).toBe(400);
    expect(text.body.error.code).toBe('UNSUPPORTED_TYPE');

    const oversized = await request(app.getHttpServer())
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${token}`)
      .field('projectId', projectId)
      .attach('file', Buffer.alloc(6 * 1024 * 1024, 1), { filename: 'big.jpg', contentType: 'image/jpeg' });
    expect(oversized.status).toBe(400);
    expect(oversized.body.error.code).toBe('FILE_TOO_LARGE');
  });
});
