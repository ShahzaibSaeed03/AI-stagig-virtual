import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { devMailbox } from '../src/mail/mailer';
import { createTestApp, resetDatabase } from './app';

describe('auth', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    devMailbox.length = 0;
    await resetDatabase(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('registers, verifies email, logs in, rotates refresh tokens, and logs out', async () => {
    const email = 'ada@example.com';
    const password = 'StageRoom1';
    const registered = await request(app.getHttpServer()).post('/api/v1/auth/register').send({
      email,
      password,
      firstName: 'Ada',
      lastName: 'Lovelace',
    });
    expect(registered.status).toBe(201);
    expect(registered.body.success).toBe(true);
    expect(registered.body.data.user.emailVerified).toBe(false);
    expect(registered.body.data.tokens.accessToken).toBeTruthy();

    const duplicate = await request(app.getHttpServer()).post('/api/v1/auth/register').send({
      email,
      password,
      firstName: 'Ada',
      lastName: 'Lovelace',
    });
    expect(duplicate.status).toBe(409);

    const verifyMail = devMailbox.find((mail) => mail.subject.includes('Verify'));
    expect(verifyMail?.text).toContain('Token:');
    const verifyToken = verifyMail?.text.match(/Token: (\S+)/)?.[1];
    const verified = await request(app.getHttpServer()).post('/api/v1/auth/verify-email').send({ token: verifyToken });
    expect(verified.status).toBe(201);
    expect(verified.body.data.verified).toBe(true);

    const login = await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email, password: 'wrong-password1' });
    expect(login.status).toBe(401);

    const session = await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email, password });
    expect(session.status).toBe(201);
    const access = session.body.data.tokens.accessToken as string;
    const refresh = session.body.data.tokens.refreshToken as string;

    const me = await request(app.getHttpServer()).get('/api/v1/users/me').set('Authorization', `Bearer ${access}`);
    expect(me.status).toBe(200);
    expect(me.body.data.email).toBe(email);
    expect(me.body.data.emailVerified).toBe(true);

    const rotated = await request(app.getHttpServer()).post('/api/v1/auth/refresh').send({ refreshToken: refresh });
    expect(rotated.status).toBe(201);
    const nextRefresh = rotated.body.data.tokens.refreshToken as string;
    expect(nextRefresh).not.toBe(refresh);

    const reused = await request(app.getHttpServer()).post('/api/v1/auth/refresh').send({ refreshToken: refresh });
    expect(reused.status).toBe(401);

    const familyRevoked = await request(app.getHttpServer()).post('/api/v1/auth/refresh').send({ refreshToken: nextRefresh });
    expect(familyRevoked.status).toBe(401);

    const relogin = await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email, password });
    const logout = await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .send({ refreshToken: relogin.body.data.tokens.refreshToken });
    expect(logout.body.data.loggedOut).toBe(true);
    const afterLogout = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: relogin.body.data.tokens.refreshToken });
    expect(afterLogout.status).toBe(401);
  });

  it('resets a password from the mailed token and blocks non-admins from admin routes', async () => {
    const email = 'agent@example.com';
    await request(app.getHttpServer()).post('/api/v1/auth/register').send({
      email,
      password: 'StageRoom1',
      firstName: 'Agent',
      lastName: 'Smith',
    });
    devMailbox.length = 0;
    const forgot = await request(app.getHttpServer()).post('/api/v1/auth/forgot-password').send({ email });
    expect(forgot.status).toBe(201);
    const unknown = await request(app.getHttpServer()).post('/api/v1/auth/forgot-password').send({ email: 'missing@example.com' });
    expect(unknown.status).toBe(201);
    const token = devMailbox.find((mail) => mail.subject.includes('Reset'))?.text.match(/Token: (\S+)/)?.[1];
    const reset = await request(app.getHttpServer()).post('/api/v1/auth/reset-password').send({
      token,
      password: 'NewRoom22',
    });
    expect(reset.status).toBe(201);
    const oldLogin = await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email, password: 'StageRoom1' });
    expect(oldLogin.status).toBe(401);
    const newLogin = await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email, password: 'NewRoom22' });
    expect(newLogin.status).toBe(201);

    const forbidden = await request(app.getHttpServer())
      .get('/api/v1/admin/analytics')
      .set('Authorization', `Bearer ${newLogin.body.data.tokens.accessToken}`);
    expect(forbidden.status).toBe(403);
  });
});
