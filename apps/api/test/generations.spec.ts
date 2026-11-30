import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import sharp from 'sharp';
import { mockAiControl } from '../src/ai/mock-ai.provider';
import { GenerationWorkflow } from '../src/generations/generation.workflow';
import { devMailbox } from '../src/mail/mailer';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, resetDatabase } from './app';

describe('generation workflow', () => {
  let app: INestApplication;
  let workflow: GenerationWorkflow;

  beforeAll(async () => {
    app = await createTestApp();
    workflow = app.get(GenerationWorkflow);
  });

  beforeEach(async () => {
    mockAiControl.mode = 'success';
    mockAiControl.calls = 0;
    devMailbox.length = 0;
    await resetDatabase(app);
  });

  afterAll(async () => {
    await app.close();
  });

  async function readyAccount() {
    const email = 'stage@example.com';
    const registered = await request(app.getHttpServer()).post('/api/v1/auth/register').send({
      email,
      password: 'StageRoom1',
      firstName: 'Stage',
      lastName: 'User',
    });
    const token = registered.body.data.tokens.accessToken as string;
    const verify = devMailbox.find((mail) => mail.to === email)?.text.match(/Token: (\S+)/)?.[1];
    await request(app.getHttpServer()).post('/api/v1/auth/verify-email').send({ token: verify });
    const project = await request(app.getHttpServer())
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Oak Avenue', roomType: 'LIVING_ROOM' });
    const jpeg = await sharp({
      create: { width: 400, height: 300, channels: 3, background: { r: 180, g: 170, b: 150 } },
    })
      .jpeg()
      .toBuffer();
    const upload = await request(app.getHttpServer())
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${token}`)
      .field('projectId', project.body.data.id)
      .attach('file', jpeg, { filename: 'empty.jpg', contentType: 'image/jpeg' });
    return { token, projectId: project.body.data.id as string, uploadId: upload.body.data.id as string, userId: registered.body.data.user.id as string };
  }

  it('stages with the mock provider, captures credits once, and ignores a duplicate job', async () => {
    const { token, projectId, uploadId, userId } = await readyAccount();
    const payload = {
      projectId,
      uploadedImageId: uploadId,
      roomType: 'LIVING_ROOM',
      style: 'SCANDINAVIAN',
      quality: 'STANDARD',
      customInstructions: 'Keep the window wall clear',
      variationsCount: 1,
      idempotencyKey: 'job-once-123',
    };
    const created = await request(app.getHttpServer()).post('/api/v1/generations').set('Authorization', `Bearer ${token}`).send(payload);
    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe('QUEUED');
    expect(created.body.data.provider).toBe('mock');

    const reserved = await request(app.getHttpServer()).get('/api/v1/credits/wallet').set('Authorization', `Bearer ${token}`);
    expect(reserved.body.data.balance).toBe(9);
    expect(reserved.body.data.reserved).toBe(1);

    await workflow.run(created.body.data.id);
    await workflow.run(created.body.data.id);

    const done = await request(app.getHttpServer()).get(`/api/v1/generations/${created.body.data.id}`).set('Authorization', `Bearer ${token}`);
    expect(done.body.data.status).toBe('COMPLETED');
    expect(done.body.data.generatedImages).toHaveLength(1);

    const wallet = await request(app.getHttpServer()).get('/api/v1/credits/wallet').set('Authorization', `Bearer ${token}`);
    expect(wallet.body.data.balance).toBe(9);
    expect(wallet.body.data.reserved).toBe(0);

    const duplicate = await request(app.getHttpServer()).post('/api/v1/generations').set('Authorization', `Bearer ${token}`).send(payload);
    expect(duplicate.body.data.id).toBe(created.body.data.id);
    const still = await request(app.getHttpServer()).get('/api/v1/credits/wallet').set('Authorization', `Bearer ${token}`);
    expect(still.body.data.balance).toBe(9);

    const prisma = app.get(PrismaService);
    const captures = await prisma.creditTransaction.count({ where: { userId, type: 'CAPTURE' } });
    expect(captures).toBe(1);
    expect(mockAiControl.calls).toBe(1);

    const image = done.body.data.generatedImages[0];
    const file = await request(app.getHttpServer())
      .get(`/api/v1/generations/${created.body.data.id}/images/${image.id}/content?download=1`)
      .set('Authorization', `Bearer ${token}`);
    expect(file.status).toBe(200);
    expect(file.headers['content-disposition']).toContain('attachment');
  });

  it('releases the reservation when generation fails and blocks a second active job', async () => {
    const { token, projectId, uploadId } = await readyAccount();
    const first = await request(app.getHttpServer()).post('/api/v1/generations').set('Authorization', `Bearer ${token}`).send({
      projectId,
      uploadedImageId: uploadId,
      roomType: 'BEDROOM',
      style: 'MINIMALIST',
      quality: 'STANDARD',
      variationsCount: 1,
      idempotencyKey: 'active-job-1',
    });
    expect(first.status).toBe(201);
    const second = await request(app.getHttpServer()).post('/api/v1/generations').set('Authorization', `Bearer ${token}`).send({
      projectId,
      uploadedImageId: uploadId,
      roomType: 'BEDROOM',
      style: 'MINIMALIST',
      quality: 'STANDARD',
      variationsCount: 1,
      idempotencyKey: 'active-job-2',
    });
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('CONCURRENCY_LIMIT');

    mockAiControl.mode = 'fail';
    await workflow.run(first.body.data.id, { attemptsMade: 0, attemptsMax: 1 });
    const failed = await request(app.getHttpServer()).get(`/api/v1/generations/${first.body.data.id}`).set('Authorization', `Bearer ${token}`);
    expect(failed.body.data.status).toBe('FAILED');
    const wallet = await request(app.getHttpServer()).get('/api/v1/credits/wallet').set('Authorization', `Bearer ${token}`);
    expect(wallet.body.data.balance).toBe(10);
    expect(wallet.body.data.reserved).toBe(0);

    await workflow.run(first.body.data.id, { attemptsMade: 0, attemptsMax: 1 });
    const still = await request(app.getHttpServer()).get('/api/v1/credits/wallet').set('Authorization', `Bearer ${token}`);
    expect(still.body.data.balance).toBe(10);
  });
});
