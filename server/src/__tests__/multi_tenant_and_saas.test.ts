process.env.NODE_ENV = 'test';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import request from 'supertest';
import * as serverModule from '../index';
import { dbHelper, closeDatabase } from '../db/connection';
import { runMigrations } from '../db/schema';
import { seedInitialData } from '../db/seed';
import { MasterAdminAuthService } from '../services/masterAdminAuth';
import { TenantService } from '../services/tenant';
import { BackupService } from '../services/backup';

const app = (serverModule as any).default?.default || (serverModule as any).default || serverModule;

describe('RSM Multi-Tenant Commercial SaaS Platform Tests', () => {
  let masterAdminToken: string;
  let biz1Token: string;
  let biz2Token: string;
  let biz2Id: string;
  let sharedUserId: number;

  before(async () => {
    await runMigrations();
    await seedInitialData();

    // Ensure user Rupandehi has known credentials and active status
    const bcrypt = await import('bcryptjs');
    const pwdHash = await bcrypt.default.hash('RupandehiAdmin2026!', 10);
    await dbHelper.run(
      'UPDATE users SET password_hash = ?, must_change_password = 0, email_verified = 1 WHERE username = ?',
      [pwdHash, 'Rupandehi']
    );

    // 1. Authenticate Master Admin directly without MFA
    const loginRes = await MasterAdminAuthService.login('masteradmin@platform.local', 'MasterAdmin2026!PlatformSecure');
    assert.strictEqual(loginRes.requiresMfa, false, 'Master Admin should not require MFA');
    assert.ok(loginRes.token, 'Master Admin should receive direct session token');
    masterAdminToken = loginRes.token!;

    // 2. Authenticate existing tenant user (BIZ-0001)
    const userLogin = await request(app)
      .post('/api/auth/login')
      .send({ username: 'Rupandehi', password: 'RupandehiAdmin2026!' });
    biz1Token = userLogin.body.token;
    sharedUserId = userLogin.body.user.id;
  });

  after(async () => {
    await closeDatabase();
  });

  it('1. Existing business BIZ-0001 retains all original records', async () => {
    const res = await request(app)
      .get('/api/accounts')
      .set('Authorization', `Bearer ${biz1Token}`)
      .set('x-business-id', 'BIZ-0001');

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.accounts.length > 0, 'BIZ-0001 should retain migrated accounts');

    const itemsRes = await request(app)
      .get('/api/items')
      .set('Authorization', `Bearer ${biz1Token}`)
      .set('x-business-id', 'BIZ-0001');

    assert.strictEqual(itemsRes.status, 200);
    assert.ok(itemsRes.body.items.length > 0, 'BIZ-0001 should retain migrated items');
  });

  it('2. Registers a new business (BIZ-0002) with isolated records and own settings', async () => {
    const regRes = await request(app)
      .post('/api/auth/register-business')
      .send({
        businessName: 'Kathmandu Educational Traders',
        businessType: 'Wholesale Distribution',
        ownerName: 'Kathmandu Manager',
        ownerEmail: 'manager@ktmedu.com',
        password: 'Password123!',
        phone: '9841000000',
        address: 'Putalisadak, Kathmandu',
        panNumber: '600123456',
        currency: 'NPR',
        datePreference: 'BS'
      });

    assert.strictEqual(regRes.status, 200);
    assert.strictEqual(regRes.body.success, true);
    assert.ok(regRes.body.business.businessId);
    assert.notStrictEqual(regRes.body.business.businessId, 'BIZ-0001');

    biz2Id = regRes.body.business.businessId;
    biz2Token = regRes.body.token;

    // Check settings for BIZ-0002
    const settingsRes = await request(app)
      .get('/api/settings')
      .set('Authorization', `Bearer ${biz2Token}`)
      .set('x-business-id', biz2Id);

    assert.strictEqual(settingsRes.status, 200);
    assert.strictEqual(settingsRes.body.settings.business_name, 'Kathmandu Educational Traders');
    assert.strictEqual(settingsRes.body.settings.pan_number, '600123456');

    // Create a new item in BIZ-0002
    const itemRes = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${biz2Token}`)
      .set('x-business-id', biz2Id)
      .send({
        code: 'KTM-BK-101',
        name: 'Kathmandu Model Question Set',
        item_group_id: 1,
        unit_id: 1,
        purchase_price: 250,
        selling_price: 350
      });

    assert.strictEqual(itemRes.status, 200);
    assert.strictEqual(itemRes.body.success, true);
  });

  it('3. Enforces strict tenant isolation: changing business ID header cannot access another business', async () => {
    // User 2 attempts to supply x-business-id: BIZ-0001 without membership
    const unauthorizedAttempt = await request(app)
      .get('/api/accounts')
      .set('Authorization', `Bearer ${biz2Token}`)
      .set('x-business-id', 'BIZ-0001');

    assert.strictEqual(unauthorizedAttempt.status, 403);
    assert.strictEqual(unauthorizedAttempt.body.success, false);
    assert.match(unauthorizedAttempt.body.error, /Access denied/);
  });

  it('4. Business users cannot access Master Admin APIs, and normal login endpoint authenticates Master Admin directly without MFA', async () => {
    const res = await request(app)
      .get('/api/master/dashboard')
      .set('Authorization', `Bearer ${biz1Token}`);

    assert.strictEqual(res.status, 401);

    // Normal login endpoint /api/auth/login authenticates Master Admin directly without MFA
    const normalLoginRes = await request(app)
      .post('/api/auth/login')
      .send({ username: 'masteradmin', password: 'MasterAdmin2026!PlatformSecure' });

    assert.strictEqual(normalLoginRes.status, 200);
    assert.strictEqual(normalLoginRes.body.success, true);
    assert.strictEqual(normalLoginRes.body.isMasterAdmin, true);
    assert.strictEqual(normalLoginRes.body.redirectTo, '/master');
    assert.ok(normalLoginRes.body.token, 'Should return master admin token');
    assert.strictEqual(normalLoginRes.body.masterAdmin.username, 'masteradmin');
  });

  it('5. One user can belong to multiple businesses through explicit memberships', async () => {
    // Add user 1 (Rupandehi) to BIZ-0002 as STAFF
    await dbHelper.run(
      "INSERT INTO business_memberships (business_id, user_id, role, is_active, created_at, updated_at) VALUES (?, ?, 'STAFF', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)",
      [biz2Id, sharedUserId]
    );

    const membershipsRes = await request(app)
      .get('/api/business/memberships')
      .set('Authorization', `Bearer ${biz1Token}`);

    assert.strictEqual(membershipsRes.status, 200);
    assert.ok(membershipsRes.body.memberships.length >= 2, 'User should have at least 2 business memberships');

    // User can now legitimately access BIZ-0002 using their own token
    const accessRes = await request(app)
      .get('/api/items')
      .set('Authorization', `Bearer ${biz1Token}`)
      .set('x-business-id', biz2Id);

    assert.strictEqual(accessRes.status, 200);
  });

  it('6. Master Admin can inspect, suspend, and reactivate businesses', async () => {
    // Inspect businesses list
    const listRes = await request(app)
      .get('/api/master/businesses')
      .set('Authorization', `Bearer ${masterAdminToken}`);

    assert.strictEqual(listRes.status, 200);
    assert.ok(listRes.body.businesses.length >= 2);

    // Suspend BIZ-0002
    const suspendRes = await request(app)
      .post(`/api/master/businesses/${biz2Id}/suspend`)
      .set('Authorization', `Bearer ${masterAdminToken}`)
      .send({ reason: 'Audit hold for commercial compliance verification.' });

    assert.strictEqual(suspendRes.status, 200);

    // Operational call to suspended business should now be blocked with 403
    const blockedRes = await request(app)
      .get('/api/items')
      .set('Authorization', `Bearer ${biz2Token}`)
      .set('x-business-id', biz2Id);

    assert.strictEqual(blockedRes.status, 403);
    assert.match(blockedRes.body.error, /Business access suspended/);

    // Reactivate BIZ-0002
    const reactivateRes = await request(app)
      .post(`/api/master/businesses/${biz2Id}/reactivate`)
      .set('Authorization', `Bearer ${masterAdminToken}`);

    assert.strictEqual(reactivateRes.status, 200);

    // Operational call succeeds again
    const restoredRes = await request(app)
      .get('/api/items')
      .set('Authorization', `Bearer ${biz2Token}`)
      .set('x-business-id', biz2Id);

    assert.strictEqual(restoredRes.status, 200);
  });

  it('7. Per-business backups contain only the selected business and exclude credentials', async () => {
    const backupRes = await BackupService.exportSingleBusiness(biz2Id, 'MASTER_ADMIN');
    assert.ok(backupRes.downloadToken);
    assert.ok(backupRes.checksum);
    assert.strictEqual(backupRes.manifest.businessId, biz2Id);
    assert.strictEqual(backupRes.manifest.sanitized, true);

    // Test safe sandbox restore
    const restoreReport = await BackupService.verifyRestoreSandbox(backupRes.filePath);
    assert.strictEqual(restoreReport.verified, true);
    assert.strictEqual(restoreReport.integrityChecksumMatch, true);
  });

  it('8. All-business backup runs as a tracked background job', async () => {
    const jobRes = await BackupService.exportAllBusinessesJob();
    assert.ok(jobRes.jobId > 0);

    await jobRes.promise;

    const jobStatus = await request(app)
      .get(`/api/master/backups/job/${jobRes.jobId}`)
      .set('Authorization', `Bearer ${masterAdminToken}`);

    assert.strictEqual(jobStatus.status, 200);
    assert.ok(jobStatus.body.job);
  });

  it('9. Support ticket flow: business user creates ticket and internal notes remain private', async () => {
    // 1. Business user submits support ticket
    const ticketRes = await request(app)
      .post('/api/business/support')
      .set('Authorization', `Bearer ${biz2Token}`)
      .set('x-business-id', biz2Id)
      .send({
        subject: 'Inquiry regarding printer receipt layout',
        category: 'Technical issue',
        priority: 'MEDIUM',
        description: 'Need assistance setting up 80mm thermal printer format.'
      });

    assert.strictEqual(ticketRes.status, 200);
    const ticketId = ticketRes.body.ticket.id;

    // 2. Master Admin views ticket in support inbox and adds an INTERNAL NOTE
    const noteRes = await request(app)
      .post(`/api/master/messages/${ticketId}/reply`)
      .set('Authorization', `Bearer ${masterAdminToken}`)
      .send({
        message: 'Internal operator assessment: Verified printer model EPSON TM-T82.',
        isInternalNote: true
      });

    assert.strictEqual(noteRes.status, 200);

    // 3. Master Admin also sends a business-facing reply
    const replyRes = await request(app)
      .post(`/api/master/messages/${ticketId}/reply`)
      .set('Authorization', `Bearer ${masterAdminToken}`)
      .send({
        message: 'Hello, please navigate to Settings -> Print Behavior and select "Direct Print".',
        isInternalNote: false
      });

    assert.strictEqual(replyRes.status, 200);

    // 4. Business user fetches the ticket: INTERNAL NOTE MUST NOT BE VISIBLE!
    const bizViewRes = await request(app)
      .get(`/api/business/support/${ticketId}`)
      .set('Authorization', `Bearer ${biz2Token}`)
      .set('x-business-id', biz2Id);

    assert.strictEqual(bizViewRes.status, 200);
    const msgs = bizViewRes.body.messages;
    const internalFound = msgs.some((m: any) => m.message.includes('Internal operator assessment'));
    assert.strictEqual(internalFound, false, 'Internal operator note must NEVER be exposed to the business client');

    const replyFound = msgs.some((m: any) => m.message.includes('Direct Print'));
    assert.strictEqual(replyFound, true, 'Business-facing reply should be visible');
  });

  it('10. Announcements respect targeting, scheduling, and dismissal tracking', async () => {
    // 1. Create announcement targeted only to Wholesale Distribution
    const annRes = await request(app)
      .post('/api/master/announcements')
      .set('Authorization', `Bearer ${masterAdminToken}`)
      .send({
        type: 'PRODUCT_UPDATE',
        title: 'New Bulk Order Processing Feature',
        content: 'Wholesale distributors can now export multi-warehouse packing slips.',
        targetType: 'BUSINESS_TYPE',
        targetPayload: ['Wholesale Distribution'],
        displayFrequency: 'ONCE_PER_USER',
        dismissible: true,
        status: 'PUBLISHED'
      });

    assert.strictEqual(annRes.status, 200);
    const annId = annRes.body.announcement.id;

    // 2. BIZ-0002 (Wholesale Distribution) fetches announcements: should receive it
    const activeRes = await request(app)
      .get('/api/business/announcements')
      .set('Authorization', `Bearer ${biz2Token}`)
      .set('x-business-id', biz2Id);

    assert.strictEqual(activeRes.status, 200);
    const found = activeRes.body.announcements.some((a: any) => a.id === annId);
    assert.strictEqual(found, true, 'Targeted announcement should appear for Wholesale Distribution');

    // 3. User dismisses the announcement
    const dismissRes = await request(app)
      .post(`/api/business/announcements/${annId}/dismiss`)
      .set('Authorization', `Bearer ${biz2Token}`)
      .set('x-business-id', biz2Id);

    assert.strictEqual(dismissRes.status, 200);

    // 4. Fetch announcements again: dismissed announcement should no longer appear
    const postDismissRes = await request(app)
      .get('/api/business/announcements')
      .set('Authorization', `Bearer ${biz2Token}`)
      .set('x-business-id', biz2Id);

    const stillPresent = postDismissRes.body.announcements.some((a: any) => a.id === annId);
    assert.strictEqual(stillPresent, false, 'Dismissed announcement must not reappear on refresh');
  });
});
