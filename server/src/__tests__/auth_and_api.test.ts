process.env.NODE_ENV = 'test';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import request from 'supertest';
import * as serverModule from '../index';
import { dbHelper, closeDatabase } from '../db/connection';
import { runMigrations } from '../db/schema';
import { seedInitialData } from '../db/seed';

const app = (serverModule as any).default?.default || (serverModule as any).default || serverModule;

describe('RSM Authentication & API Security Tests', () => {
  before(async () => {
    await runMigrations();
    await seedInitialData();
    const bcrypt = await import('bcryptjs');
    const hash = await bcrypt.default.hash('Shriamsh', 10);
    await dbHelper.run('UPDATE users SET password_hash = ?, must_change_password = 1 WHERE username = ?', [hash, 'Rupandehi']);
  });

  after(async () => {
    await closeDatabase();
  });

  it('blocks unauthenticated access to protected business endpoints', async () => {
    const res = await request(app).get('/api/accounts');
    assert.strictEqual(res.status, 401);
    assert.strictEqual(res.body.success, false);
  });

  it('allows login with initial bootstrap credentials (Rupandehi / Shriamsh)', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'Rupandehi', password: 'Shriamsh' });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.token);
    assert.strictEqual(res.body.requiresPasswordChange, true);
  });

  it('rejects invalid credentials without user enumeration', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'NonExistentUser', password: 'WrongPassword123' });

    assert.strictEqual(res.status, 401);
    assert.strictEqual(res.body.error, 'Invalid username or password.');
  });

  it('allows onboarding setup flow and updates administrator status', async () => {
    // 1. Login to get setup token
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ username: 'Rupandehi', password: 'Shriamsh' });

    const token = loginRes.body.token;

    // 2. Perform onboarding
    const onbRes = await request(app)
      .post('/api/auth/onboarding')
      .set('Authorization', `Bearer ${token}`)
      .send({
        newPassword: 'RupandehiAdmin2026!',
        email: 'admin@rupandehibooks.com',
        businessName: 'New Rupandehi Books and Stationers',
        address: 'Ward No. 4, Butwal, Rupandehi, Nepal',
        phone: '9857020000',
        panNumber: '300670905',
        datePreference: 'BS',
        initialFiscalYear: '2082/83 BS'
      });

    assert.strictEqual(onbRes.status, 200);
    assert.strictEqual(onbRes.body.success, true);
    assert.strictEqual(onbRes.body.user.mustChangePassword, false);
    assert.strictEqual(onbRes.body.user.emailVerified, true);

    // 3. Login with newly set password
    const newLogin = await request(app)
      .post('/api/auth/login')
      .send({ username: 'Rupandehi', password: 'RupandehiAdmin2026!' });

    assert.strictEqual(newLogin.status, 200);
    assert.strictEqual(newLogin.body.success, true);
    assert.strictEqual(newLogin.body.requiresPasswordChange, false);
  });
});
