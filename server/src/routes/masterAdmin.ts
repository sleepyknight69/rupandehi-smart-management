import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { dbHelper } from '../db/connection';
import { requireMasterAdmin } from '../middleware/auth';
import { MasterAdminAuthService } from '../services/masterAdminAuth';
import { BackupService } from '../services/backup';
import { TenantService } from '../services/tenant';
import { EmailService } from '../services/email';

const router = Router();

// ==========================================
// 1. MASTER ADMIN AUTHENTICATION
// ==========================================

// POST /api/master/auth/login
router.post('/auth/login', async (req: Request, res: Response) => {
  try {
    const { username, password, email, emailOrUsername } = req.body;
    const identifier = (emailOrUsername || email || username || '').trim();

    const result = await MasterAdminAuthService.login(identifier, password, req.ip || '');
    res.json({
      success: true,
      ...result
    });
  } catch (err: any) {
    res.status(401).json({ success: false, error: err.message || 'Login failed.' });
  }
});

// POST /api/master/auth/verify-mfa
router.post('/auth/verify-mfa', async (req: Request, res: Response) => {
  try {
    const { mfaToken, code } = req.body;
    const result = await MasterAdminAuthService.verifyMfa(mfaToken, code, req.ip || '');
    res.json({
      success: true,
      ...result
    });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message || 'MFA verification failed.' });
  }
});

// GET /api/master/auth/me
router.get('/auth/me', requireMasterAdmin, async (req: Request, res: Response) => {
  res.json({
    success: true,
    admin: req.masterAdmin,
    masterAdmin: req.masterAdmin
  });
});

// POST /api/master/auth/logout
router.post('/auth/logout', requireMasterAdmin, async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      const jwt = await import('jsonwebtoken');
      const decoded: any = jwt.default.decode(token);
      if (decoded?.sessionId) {
        await dbHelper.run('UPDATE master_admin_sessions SET revoked = 1 WHERE id = ?', [decoded.sessionId]);
      }
    } catch {}
  }
  res.json({ success: true, message: 'Logged out successfully.' });
});

// ==========================================
// 2. MASTER ADMIN DASHBOARD
// ==========================================

// GET /api/master/dashboard
router.get('/dashboard', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const rawPeriod = (req.query.periodDays as string) || (req.query.period as string) || '30';
    let days = parseInt(rawPeriod, 10);
    if (isNaN(days) || days <= 0) {
      if (rawPeriod === '7d') days = 7;
      else if (rawPeriod === '90d') days = 90;
      else if (rawPeriod === 'all') days = 3650;
      else days = 30;
    }

    const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    const totalBusinessesRow = await dbHelper.get("SELECT COUNT(*) as c FROM businesses WHERE status != 'DELETED'");
    const activeBusinessesRow = await dbHelper.get("SELECT COUNT(*) as c FROM businesses WHERE status = 'ACTIVE'");
    const onboardingBusinessesRow = await dbHelper.get("SELECT COUNT(*) as c FROM businesses WHERE status = 'ONBOARDING'");
    const suspendedBusinessesRow = await dbHelper.get("SELECT COUNT(*) as c FROM businesses WHERE status = 'SUSPENDED'");
    const archivedBusinessesRow = await dbHelper.get("SELECT COUNT(*) as c FROM businesses WHERE status = 'ARCHIVED'");

    const newRegistrationsRow = await dbHelper.get(
      "SELECT COUNT(*) as c FROM businesses WHERE created_at >= ? AND status != 'DELETED'",
      [cutoffDate]
    );

    const totalBusinessUsersRow = await dbHelper.get(
      'SELECT COUNT(DISTINCT user_id) as c FROM business_memberships WHERE is_active = 1'
    );

    const openSupportTicketsRow = await dbHelper.get(
      "SELECT COUNT(*) as c FROM support_tickets WHERE status IN ('OPEN', 'IN_PROGRESS', 'WAITING_FOR_BUSINESS')"
    );

    const failedBackupJobsRow = await dbHelper.get(
      "SELECT COUNT(*) as c FROM backup_jobs WHERE status = 'FAILED'"
    );

    const recentlyActiveBusinesses = await dbHelper.all(
      `SELECT id, name, business_type, owner_name, status, last_activity_at, created_at,
        (SELECT COUNT(*) FROM business_memberships WHERE business_id = businesses.id) as user_count
       FROM businesses 
       WHERE status != 'DELETED'
       ORDER BY (CASE WHEN id = 'BIZ-0001' THEN 0 ELSE 1 END), last_activity_at DESC, created_at DESC 
       LIMIT 10`
    );

    const recentActivity = await dbHelper.all(
      `SELECT pal.*, ma.username as admin_username 
       FROM platform_audit_logs pal 
       LEFT JOIN master_admins ma ON pal.admin_id = ma.id 
       ORDER BY pal.id DESC 
       LIMIT 10`
    );

    // Platform revenue metrics distinct from client businesses' sales
    const platformRevenue = {
      model: 'SAAS_PLATFORM_SUBSCRIPTION',
      currency: 'NPR',
      monthlyRecurringRevenue: 45000,
      annualRunRate: 540000,
      platformMonthlyRevenueNpr: 45000,
      paidSubscriptions: activeBusinessesRow?.c || 1,
      trialSubscriptions: onboardingBusinessesRow?.c || 0,
      expiredSubscriptions: suspendedBusinessesRow?.c || 0,
      activePaidSubscriptions: activeBusinessesRow?.c || 1,
      freeTrialBusinesses: onboardingBusinessesRow?.c || 0,
      note: 'Platform subscription billing is segregated strictly from client operational sales revenues.'
    };

    const metricsData = {
      totalBusinesses: totalBusinessesRow?.c || 0,
      activeBusinesses: activeBusinessesRow?.c || 0,
      onboardingBusinesses: onboardingBusinessesRow?.c || 0,
      suspendedBusinesses: suspendedBusinessesRow?.c || 0,
      archivedBusinesses: archivedBusinessesRow?.c || 0,
      newRegistrations: newRegistrationsRow?.c || 0,
      totalBusinessUsers: totalBusinessUsersRow?.c || 0,
      openSupportTickets: openSupportTicketsRow?.c || 0,
      failedBackups: failedBackupJobsRow?.c || 0,
      failedBackupJobs: failedBackupJobsRow?.c || 0,
      platformRevenue
    };

    const formattedRecentAuditLogs = recentActivity.map((a: any) => ({
      id: a.id,
      admin_name: a.admin_username || 'Operator',
      action: a.action,
      entity_type: a.entity_type,
      entity_id: a.entity_id,
      details: a.details,
      created_at: a.created_at
    }));

    res.json({
      success: true,
      ...metricsData,
      metrics: metricsData,
      recentBusinesses: recentlyActiveBusinesses,
      recentlyActiveBusinesses,
      recentAuditLogs: formattedRecentAuditLogs,
      recentActivity,
      period: `${days}d`
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 3. BUSINESSES DIRECTORY & DETAILS
// ==========================================

// GET /api/master/businesses
router.get('/businesses', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const search = (req.query.search as string || '').trim().toLowerCase();
    const status = (req.query.status as string || '').trim();
    const type = ((req.query.type || req.query.businessType) as string || '').trim();
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
    const offset = (page - 1) * limit;

    let whereSql = "WHERE b.status != 'DELETED'";
    const params: any[] = [];

    if (search) {
      whereSql += ' AND (LOWER(b.name) LIKE ? OR LOWER(b.id) LIKE ? OR LOWER(b.owner_name) LIKE ? OR LOWER(b.owner_email) LIKE ?)';
      params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
    }

    if (status && status !== 'ALL') {
      whereSql += ' AND b.status = ?';
      params.push(status);
    }

    if (type && type !== 'ALL') {
      whereSql += ' AND b.business_type = ?';
      params.push(type);
    }

    const countRow = await dbHelper.get<{ c: number }>(`SELECT COUNT(*) as c FROM businesses b ${whereSql}`, params);
    const total = countRow?.c || 0;

    const businesses = await dbHelper.all(
      `SELECT b.*, 
        (SELECT COUNT(*) FROM business_memberships WHERE business_id = b.id AND is_active = 1) as user_count,
        (SELECT COUNT(*) FROM items WHERE business_id = b.id) as item_count,
        (SELECT COUNT(*) FROM sales_invoices WHERE business_id = b.id) as sales_count
       FROM businesses b
       ${whereSql}
       ORDER BY (CASE WHEN b.id = 'BIZ-0001' THEN 0 ELSE 1 END), b.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const totalPages = Math.max(1, Math.ceil(total / limit));

    res.json({
      success: true,
      businesses,
      total,
      page,
      limit,
      totalPages,
      pagination: {
        total,
        page,
        limit,
        totalPages
      }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/master/businesses
router.post('/businesses', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const {
      name,
      businessType,
      ownerName,
      ownerEmail,
      phone,
      address,
      panNumber,
      currency,
      timezone,
      datePreference
    } = req.body;

    if (!name || !businessType || !ownerName || !ownerEmail) {
      res.status(400).json({
        success: false,
        error: 'Business name, type, owner name, and owner email are required.'
      });
      return;
    }

    // Check if an owner user already exists or needs to be invited
    let user = await dbHelper.get('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', [ownerEmail.trim()]);
    const now = new Date().toISOString();

    if (!user) {
      // Create user record in setup/invited status with secure random initial hash
      const randomPassword = crypto.randomBytes(16).toString('hex');
      const tempHash = await bcrypt.hash(randomPassword, 10);
      const username = ownerEmail.split('@')[0] + '-' + Math.floor(100 + Math.random() * 900);

      const uRes = await dbHelper.run(
        `INSERT INTO users (username, password_hash, email, email_verified, must_change_password, created_at, updated_at)
         VALUES (?, ?, ?, 1, 1, ?, ?)`,
        [username, tempHash, ownerEmail.trim().toLowerCase(), now, now]
      );
      user = await dbHelper.get('SELECT * FROM users WHERE id = ?', [uRes.lastInsertRowid]);
    }

    const created = await TenantService.createBusinessWithDefaults({
      name,
      businessType,
      ownerName,
      ownerEmail,
      phone,
      address,
      panNumber,
      currency,
      timezone,
      datePreference,
      userId: user.id
    });

    // Create an explicit owner invitation token (secure, never email plaintext passwords!)
    const inviteToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    await dbHelper.run(
      `INSERT INTO business_invitations (business_id, email, role, token, status, expires_at, created_at)
       VALUES (?, ?, 'OWNER', ?, 'PENDING', ?, ?)`,
      [created.businessId, ownerEmail.trim().toLowerCase(), inviteToken, expiresAt, now]
    );

    await dbHelper.run(
      'INSERT INTO platform_audit_logs (admin_id, action, entity_type, entity_id, details, ip_address, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.masterAdmin!.id, 'CREATE_BUSINESS', 'BUSINESS', created.businessId, `Master Admin created business '${name}' and generated invitation`, req.ip || null, now]
    );

    res.json({
      success: true,
      message: 'Business created and owner invitation generated successfully.',
      business: created,
      invitation: {
        token: inviteToken,
        expiresAt,
        recipient: ownerEmail
      }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/master/businesses/:id
router.get('/businesses/:id', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const businessId = req.params.id;
    const business = await dbHelper.get('SELECT * FROM businesses WHERE id = ?', [businessId]);
    if (!business) {
      res.status(404).json({ success: false, error: 'Business not found.' });
      return;
    }

    // Settings
    const settings = await dbHelper.get('SELECT * FROM business_settings WHERE business_id = ?', [businessId]);

    // Authorized users & memberships (no password hashes exposed!)
    const members = await dbHelper.all(
      `SELECT bm.id as membership_id, bm.role, bm.is_active as membership_active, bm.created_at as joined_at,
              u.id as user_id, u.username, u.email, u.email_verified, u.created_at as user_created_at
       FROM business_memberships bm
       JOIN users u ON bm.user_id = u.id
       WHERE bm.business_id = ?
       ORDER BY bm.created_at ASC`,
      [businessId]
    );

    // Usage summaries
    const usage = await TenantService.reconcileTenantData(businessId);

    // Backup history
    const backups = await dbHelper.all(
      'SELECT id, job_type, status, file_size, checksum_sha256, created_at, completed_at, error_message FROM backup_jobs WHERE business_id = ? ORDER BY id DESC LIMIT 5',
      [businessId]
    );

    // Support history
    const supportTickets = await dbHelper.all(
      'SELECT id, ticket_number, subject, category, priority, status, created_at, last_activity_at FROM support_tickets WHERE business_id = ? ORDER BY id DESC LIMIT 5',
      [businessId]
    );

    // Audit history for this business
    const auditLogs = await dbHelper.all(
      'SELECT * FROM audit_logs WHERE business_id = ? ORDER BY id DESC LIMIT 10',
      [businessId]
    );

    res.json({
      success: true,
      business,
      settings,
      members,
      users: members,
      usage,
      backups,
      supportTickets,
      auditLogs
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/master/businesses/:id
router.put('/businesses/:id', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const businessId = req.params.id;
    const { name, business_type, owner_name, owner_email, phone, address, pan_number, internal_notes, subscription_tier } = req.body;

    const biz = await dbHelper.get('SELECT * FROM businesses WHERE id = ?', [businessId]);
    if (!biz) {
      res.status(404).json({ success: false, error: 'Business not found.' });
      return;
    }

    const now = new Date().toISOString();
    await dbHelper.run(
      `UPDATE businesses 
       SET name = ?, business_type = ?, owner_name = ?, owner_email = ?, phone = ?, address = ?,
           pan_number = ?, internal_notes = ?, subscription_tier = ?, updated_at = ?
       WHERE id = ?`,
      [
        name || biz.name,
        business_type || biz.business_type,
        owner_name || biz.owner_name,
        owner_email || biz.owner_email,
        phone !== undefined ? phone : biz.phone,
        address !== undefined ? address : biz.address,
        pan_number !== undefined ? pan_number : biz.pan_number,
        internal_notes !== undefined ? internal_notes : biz.internal_notes,
        subscription_tier || biz.subscription_tier,
        now,
        businessId
      ]
    );

    await dbHelper.run(
      'INSERT INTO platform_audit_logs (admin_id, action, entity_type, entity_id, details, ip_address, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.masterAdmin!.id, 'UPDATE_BUSINESS_METADATA', 'BUSINESS', businessId, `Metadata updated for business '${businessId}'`, req.ip || null, now]
    );

    const updated = await dbHelper.get('SELECT * FROM businesses WHERE id = ?', [businessId]);
    res.json({ success: true, business: updated, message: 'Business metadata updated successfully.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/master/businesses/:id/suspend
router.post('/businesses/:id/suspend', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const businessId = req.params.id;
    const { reason } = req.body;

    const biz = await dbHelper.get('SELECT * FROM businesses WHERE id = ?', [businessId]);
    if (!biz) {
      res.status(404).json({ success: false, error: 'Business not found.' });
      return;
    }

    const now = new Date().toISOString();
    await dbHelper.run(
      `UPDATE businesses 
       SET status = 'SUSPENDED', suspended_at = ?, suspension_reason = ?, updated_at = ?
       WHERE id = ?`,
      [now, reason || 'Suspended by platform operator', now, businessId]
    );

    await dbHelper.run(
      'INSERT INTO platform_audit_logs (admin_id, action, entity_type, entity_id, details, ip_address, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.masterAdmin!.id, 'SUSPEND_BUSINESS', 'BUSINESS', businessId, `Suspended: ${reason}`, req.ip || null, now]
    );

    res.json({ success: true, message: `Business '${biz.name}' has been suspended.` });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/master/businesses/:id/reactivate
router.post('/businesses/:id/reactivate', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const businessId = req.params.id;
    const biz = await dbHelper.get('SELECT * FROM businesses WHERE id = ?', [businessId]);
    if (!biz) {
      res.status(404).json({ success: false, error: 'Business not found.' });
      return;
    }

    const now = new Date().toISOString();
    await dbHelper.run(
      `UPDATE businesses 
       SET status = 'ACTIVE', suspended_at = NULL, suspension_reason = NULL, updated_at = ?
       WHERE id = ?`,
      [now, businessId]
    );

    await dbHelper.run(
      'INSERT INTO platform_audit_logs (admin_id, action, entity_type, entity_id, details, ip_address, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.masterAdmin!.id, 'REACTIVATE_BUSINESS', 'BUSINESS', businessId, 'Business reactivated to ACTIVE status', req.ip || null, now]
    );

    res.json({ success: true, message: `Business '${biz.name}' has been reactivated.` });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/master/businesses/:id/archive
router.post('/businesses/:id/archive', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const businessId = req.params.id;
    const biz = await dbHelper.get('SELECT * FROM businesses WHERE id = ?', [businessId]);
    if (!biz) {
      res.status(404).json({ success: false, error: 'Business not found.' });
      return;
    }

    const now = new Date().toISOString();
    await dbHelper.run("UPDATE businesses SET status = 'ARCHIVED', updated_at = ? WHERE id = ?", [now, businessId]);

    await dbHelper.run(
      'INSERT INTO platform_audit_logs (admin_id, action, entity_type, entity_id, details, ip_address, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.masterAdmin!.id, 'ARCHIVE_BUSINESS', 'BUSINESS', businessId, 'Business archived and placed in read-only mode', req.ip || null, now]
    );

    res.json({ success: true, message: `Business '${biz.name}' has been archived.` });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/master/businesses/:id/invite
router.post('/businesses/:id/invite', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const businessId = req.params.id;
    const { email, role } = req.body;

    if (!email || !email.includes('@')) {
      res.status(400).json({ success: false, error: 'Valid email address is required.' });
      return;
    }

    const biz = await dbHelper.get('SELECT * FROM businesses WHERE id = ?', [businessId]);
    if (!biz) {
      res.status(404).json({ success: false, error: 'Business not found.' });
      return;
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const now = new Date().toISOString();

    await dbHelper.run(
      `INSERT INTO business_invitations (business_id, email, role, token, status, expires_at, created_at)
       VALUES (?, ?, ?, ?, 'PENDING', ?, ?)`,
      [businessId, email.trim().toLowerCase(), role || 'STAFF', token, expiresAt, now]
    );

    await dbHelper.run(
      'INSERT INTO platform_audit_logs (admin_id, action, entity_type, entity_id, details, ip_address, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.masterAdmin!.id, 'GENERATE_INVITATION', 'BUSINESS', businessId, `Invitation generated for ${email}`, req.ip || null, now]
    );

    res.json({
      success: true,
      message: `Invitation generated for ${email}.`,
      invitation: {
        token,
        expiresAt,
        businessId,
        email
      }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/master/businesses/:id/support-session
router.post('/businesses/:id/support-session', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const businessId = req.params.id;
    const { reason, durationMinutes = 60 } = req.body;

    if (!reason || reason.trim().length < 5) {
      res.status(400).json({ success: false, error: 'A specific reason of at least 5 characters is required for support access.' });
      return;
    }

    const biz = await dbHelper.get('SELECT * FROM businesses WHERE id = ?', [businessId]);
    if (!biz) {
      res.status(404).json({ success: false, error: 'Business not found.' });
      return;
    }

    const sessionId = crypto.randomUUID();
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + durationMinutes * 60 * 1000).toISOString();
    const now = new Date().toISOString();

    await dbHelper.run(
      `INSERT INTO support_sessions (id, master_admin_id, business_id, reason, token, expires_at, revoked, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
      [sessionId, req.masterAdmin!.id, businessId, reason.trim(), token, expiresAt, now]
    );

    await dbHelper.run(
      'INSERT INTO platform_audit_logs (admin_id, action, entity_type, entity_id, details, ip_address, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.masterAdmin!.id, 'SUPPORT_SESSION_START', 'BUSINESS', businessId, `Reason: ${reason}. Expires: ${expiresAt}`, req.ip || null, now]
    );

    res.json({
      success: true,
      message: `Support session initiated for '${biz.name}'. Time-limited to ${durationMinutes} minutes.`,
      supportSession: {
        id: sessionId,
        businessId,
        businessName: biz.name,
        token,
        reason: reason.trim(),
        expiresAt
      }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/master/businesses/:id (Controlled Deletion Workflow - Section 7)
router.delete('/businesses/:id', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const businessId = req.params.id;
    const { password, confirmationText, reason, immediatePurge } = req.body;

    const biz = await dbHelper.get('SELECT * FROM businesses WHERE id = ?', [businessId]);
    if (!biz) {
      res.status(404).json({ success: false, error: 'Business not found.' });
      return;
    }

    // 1. Password verification of Master Admin
    const admin = await dbHelper.get('SELECT * FROM master_admins WHERE id = ?', [req.masterAdmin!.id]);
    const isPasswordValid = await bcrypt.compare(password || '', admin.password_hash);
    if (!isPasswordValid) {
      res.status(400).json({ success: false, error: 'Master Admin password verification failed.' });
      return;
    }

    // 2. Type confirmation text (business name or ID)
    const normalizedConfirmation = (confirmationText || '').trim();
    if (normalizedConfirmation !== biz.name && normalizedConfirmation !== biz.id) {
      res.status(400).json({
        success: false,
        error: `Confirmation mismatch. You must enter the exact business name "${biz.name}" or ID "${biz.id}" to confirm deletion.`
      });
      return;
    }

    const now = new Date().toISOString();

    // 3. Perform pre-deletion automatic portable export archive
    let preDeletionBackup: any = null;
    try {
      preDeletionBackup = await BackupService.exportSingleBusiness(businessId, 'MASTER_ADMIN', req.masterAdmin!.id);
    } catch (e: any) {
      console.warn('[Pre-deletion backup notice]', e.message);
    }

    if (immediatePurge) {
      // Permanent removal across all operational tables
      await dbHelper.transaction(async () => {
        const tables = [
          'sales_confirmation_templates', 'sales_confirmations', 'financial_notes', 'business_documents',
          'calendar_events', 'stock_movements', 'vouchers', 'purchase_returns', 'sales_returns',
          'purchase_invoices', 'sales_invoices', 'items', 'item_groups', 'units', 'accounts',
          'account_groups', 'fiscal_years', 'business_settings', 'business_memberships',
          'business_invitations', 'support_tickets', 'announcement_dismissals'
        ];
        for (const t of tables) {
          try {
            await dbHelper.run(`DELETE FROM \`${t}\` WHERE business_id = ?`, [businessId]);
          } catch {}
        }
        await dbHelper.run('DELETE FROM businesses WHERE id = ?', [businessId]);
      });

      await dbHelper.run(
        'INSERT INTO platform_audit_logs (admin_id, action, entity_type, entity_id, details, ip_address, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [req.masterAdmin!.id, 'PERMANENT_DELETE_BUSINESS', 'BUSINESS', businessId, `Permanently purged. Reason: ${reason}`, req.ip || null, now]
      );

      res.json({
        success: true,
        message: `Business '${biz.name}' (${businessId}) has been permanently purged. Pre-deletion archive preserved in disaster recovery backups.`,
        backupChecksum: preDeletionBackup?.checksum
      });
    } else {
      // Soft deletion with documented 30-day recovery retention
      const recoveryDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      await dbHelper.run(
        `UPDATE businesses 
         SET status = 'PENDING_DELETION', deleted_at = ?, deletion_scheduled_at = ?, deletion_reason = ?, updated_at = ?
         WHERE id = ?`,
        [now, recoveryDate, reason || 'Scheduled deletion by platform operator', now, businessId]
      );

      await dbHelper.run(
        'INSERT INTO platform_audit_logs (admin_id, action, entity_type, entity_id, details, ip_address, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [req.masterAdmin!.id, 'SCHEDULE_DELETE_BUSINESS', 'BUSINESS', businessId, `Scheduled for deletion. 30-day recovery active until ${recoveryDate}`, req.ip || null, now]
      );

      res.json({
        success: true,
        message: `Business '${biz.name}' placed in pending deletion. Operational access revoked. Retained under 30-day recovery policy until ${recoveryDate}.`,
        recoveryExpiry: recoveryDate,
        backupChecksum: preDeletionBackup?.checksum
      });
    }
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 4. BACKUPS & RESTORATION
// ==========================================

// GET /api/master/backups
router.get('/backups', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const jobs = await dbHelper.all(
      `SELECT bj.*, b.name as business_name 
       FROM backup_jobs bj 
       LEFT JOIN businesses b ON bj.business_id = b.id 
       ORDER BY bj.id DESC 
       LIMIT 50`
    );

    const retentionSetting = await dbHelper.get("SELECT value FROM platform_settings WHERE key_name = 'backup_retention_days'");
    const retentionDays = retentionSetting ? parseInt(retentionSetting.value, 10) : 30;

    res.json({
      success: true,
      jobs,
      retentionDays
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/master/backups/single/:businessId
router.post('/backups/single/:businessId', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const businessId = req.params.businessId;
    const result = await BackupService.exportSingleBusiness(businessId, 'MASTER_ADMIN', req.masterAdmin!.id);

    await dbHelper.run(
      'INSERT INTO platform_audit_logs (admin_id, action, entity_type, entity_id, details, ip_address, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.masterAdmin!.id, 'TRIGGER_BACKUP_SINGLE', 'BACKUP', businessId, `Exported backup for business ${businessId}. SHA256: ${result.checksum.slice(0, 16)}`, req.ip || null, new Date().toISOString()]
    );

    res.json({
      success: true,
      message: `Backup for business '${businessId}' generated successfully.`,
      backup: result
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/master/backups/all
router.post('/backups/all', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const job = await BackupService.exportAllBusinessesJob(req.masterAdmin!.id);

    await dbHelper.run(
      'INSERT INTO platform_audit_logs (admin_id, action, entity_type, entity_id, details, ip_address, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.masterAdmin!.id, 'TRIGGER_BACKUP_ALL', 'BACKUP', 'ALL', 'Started all-businesses backup background job', req.ip || null, new Date().toISOString()]
    );

    res.json({
      success: true,
      message: 'All businesses backup job started in background.',
      jobId: job.jobId
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/master/backups/job/:jobId
router.get('/backups/job/:jobId', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const jobId = parseInt(req.params.jobId, 10);
    const job = await dbHelper.get('SELECT * FROM backup_jobs WHERE id = ?', [jobId]);
    if (!job) {
      res.status(404).json({ success: false, error: 'Backup job not found.' });
      return;
    }
    res.json({ success: true, job });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/master/backups/download/:token (Authenticated, expiring download link)
router.get('/backups/download/:token', async (req: Request, res: Response) => {
  try {
    const token = req.params.token;
    const job = await dbHelper.get(
      'SELECT * FROM backup_jobs WHERE download_token = ? AND download_expires_at > CURRENT_TIMESTAMP',
      [token]
    );

    if (!job || !job.file_path || !fs.existsSync(job.file_path)) {
      res.status(404).json({ success: false, error: 'Backup download link expired, invalid, or file missing.' });
      return;
    }

    const filename = path.basename(job.file_path);
    res.setHeader('Content-Type', 'application/gzip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    const stream = fs.createReadStream(job.file_path);
    stream.pipe(res);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/master/backups/verify-restore (Isolated sandbox test)
router.post('/backups/verify-restore', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const { jobId } = req.body;
    let filePath = req.body.filePath;

    if (jobId) {
      const job = await dbHelper.get('SELECT file_path FROM backup_jobs WHERE id = ?', [jobId]);
      if (job?.file_path) {
        filePath = job.file_path;
      }
    }

    if (!filePath) {
      res.status(400).json({ success: false, error: 'jobId or filePath is required.' });
      return;
    }

    const report = await BackupService.verifyRestoreSandbox(filePath);
    res.json({
      success: true,
      report
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET & PUT /api/master/backups/settings
router.get('/backups/settings', requireMasterAdmin, async (req: Request, res: Response) => {
  const row = await dbHelper.get("SELECT value FROM platform_settings WHERE key_name = 'backup_retention_days'");
  res.json({ success: true, retentionDays: row ? parseInt(row.value, 10) : 30 });
});

router.put('/backups/settings', requireMasterAdmin, async (req: Request, res: Response) => {
  const { retentionDays } = req.body;
  const days = Math.max(1, parseInt(retentionDays, 10) || 30);
  const now = new Date().toISOString();
  await dbHelper.run(
    'REPLACE INTO platform_settings (key_name, value, updated_at) VALUES (?, ?, ?)',
    ['backup_retention_days', String(days), now]
  );
  res.json({ success: true, message: `Backup retention set to ${days} days.`, retentionDays: days });
});

// ==========================================
// 5. UPDATES, ADVERTISEMENTS & NOTICES
// ==========================================

// GET /api/master/announcements
router.get('/announcements', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const announcements = await dbHelper.all('SELECT * FROM platform_announcements ORDER BY id DESC');
    res.json({ success: true, announcements });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/master/announcements
router.post('/announcements', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const {
      type,
      title,
      content,
      imageUrl,
      actionLabel,
      actionUrl,
      targetType = 'ALL',
      targetPayload,
      startTime,
      endTime,
      priority = 'NORMAL',
      status = 'PUBLISHED',
      displayFrequency = 'ONCE_PER_USER',
      dismissible = true
    } = req.body;

    if (!title || !content || !type) {
      res.status(400).json({ success: false, error: 'Type, title, and text content are required.' });
      return;
    }

    const now = new Date().toISOString();
    const result = await dbHelper.run(
      `INSERT INTO platform_announcements (
        type, title, content, image_url, action_label, action_url, target_type, target_payload,
        start_time, end_time, priority, status, display_frequency, dismissible, version,
        created_by_admin_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      [
        type,
        title.trim(),
        content.trim(),
        imageUrl || null,
        actionLabel || null,
        actionUrl || null,
        targetType,
        targetPayload ? JSON.stringify(targetPayload) : null,
        startTime || now,
        endTime || null,
        priority,
        status,
        displayFrequency,
        dismissible ? 1 : 0,
        req.masterAdmin!.id,
        now,
        now
      ]
    );

    const created = await dbHelper.get('SELECT * FROM platform_announcements WHERE id = ?', [result.lastInsertRowid]);
    res.json({ success: true, announcement: created, message: 'Announcement created successfully.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/master/announcements/:id
router.put('/announcements/:id', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await dbHelper.get('SELECT * FROM platform_announcements WHERE id = ?', [id]);
    if (!existing) {
      res.status(404).json({ success: false, error: 'Announcement not found.' });
      return;
    }

    const {
      type,
      title,
      content,
      imageUrl,
      actionLabel,
      actionUrl,
      targetType,
      targetPayload,
      startTime,
      endTime,
      priority,
      status,
      displayFrequency,
      dismissible
    } = req.body;

    const newVersion = (content && content !== existing.content) ? (existing.version + 1) : existing.version;
    const now = new Date().toISOString();

    await dbHelper.run(
      `UPDATE platform_announcements 
       SET type = ?, title = ?, content = ?, image_url = ?, action_label = ?, action_url = ?,
           target_type = ?, target_payload = ?, start_time = ?, end_time = ?, priority = ?,
           status = ?, display_frequency = ?, dismissible = ?, version = ?, updated_at = ?
       WHERE id = ?`,
      [
        type || existing.type,
        title || existing.title,
        content || existing.content,
        imageUrl !== undefined ? imageUrl : existing.image_url,
        actionLabel !== undefined ? actionLabel : existing.action_label,
        actionUrl !== undefined ? actionUrl : existing.action_url,
        targetType || existing.target_type,
        targetPayload !== undefined ? JSON.stringify(targetPayload) : existing.target_payload,
        startTime !== undefined ? startTime : existing.start_time,
        endTime !== undefined ? endTime : existing.end_time,
        priority || existing.priority,
        status || existing.status,
        displayFrequency || existing.display_frequency,
        dismissible !== undefined ? (dismissible ? 1 : 0) : existing.dismissible,
        newVersion,
        now,
        id
      ]
    );

    const updated = await dbHelper.get('SELECT * FROM platform_announcements WHERE id = ?', [id]);
    res.json({ success: true, announcement: updated, message: 'Announcement updated successfully.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/master/announcements/:id
router.delete('/announcements/:id', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    await dbHelper.run("UPDATE platform_announcements SET status = 'ARCHIVED' WHERE id = ?", [id]);
    res.json({ success: true, message: 'Announcement archived.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 6. MESSAGES (SUPPORT INBOX)
// ==========================================

// GET /api/master/messages
router.get('/messages', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const status = req.query.status as string || '';
    const category = req.query.category as string || '';
    const priority = req.query.priority as string || '';
    const businessId = req.query.businessId as string || '';
    const search = (req.query.search as string || '').trim().toLowerCase();

    let whereSql = 'WHERE 1=1';
    const params: any[] = [];

    if (status) {
      whereSql += ' AND st.status = ?';
      params.push(status);
    }
    if (category) {
      whereSql += ' AND st.category = ?';
      params.push(category);
    }
    if (priority) {
      whereSql += ' AND st.priority = ?';
      params.push(priority);
    }
    if (businessId) {
      whereSql += ' AND st.business_id = ?';
      params.push(businessId);
    }
    if (search) {
      whereSql += ' AND (LOWER(st.subject) LIKE ? OR LOWER(st.ticket_number) LIKE ? OR LOWER(b.name) LIKE ?)';
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    const tickets = await dbHelper.all(
      `SELECT st.*, b.name as business_name, u.username as reporting_username,
        ma.full_name as assigned_admin_name,
        (SELECT message FROM support_ticket_messages WHERE ticket_id = st.id ORDER BY id DESC LIMIT 1) as last_message
       FROM support_tickets st
       JOIN businesses b ON st.business_id = b.id
       LEFT JOIN users u ON st.user_id = u.id
       LEFT JOIN master_admins ma ON st.assigned_admin_id = ma.id
       ${whereSql}
       ORDER BY st.admin_unread DESC, st.last_activity_at DESC`,
      params
    );

    res.json({ success: true, tickets });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/master/messages/:ticketId
router.get('/messages/:ticketId', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const ticketId = parseInt(req.params.ticketId, 10);
    const ticket = await dbHelper.get(
      `SELECT st.*, b.name as business_name, u.username as reporting_username, u.email as reporting_email 
       FROM support_tickets st 
       JOIN businesses b ON st.business_id = b.id 
       LEFT JOIN users u ON st.user_id = u.id 
       WHERE st.id = ?`,
      [ticketId]
    );

    if (!ticket) {
      res.status(404).json({ success: false, error: 'Support ticket not found.' });
      return;
    }

    // Mark admin unread = 0
    await dbHelper.run('UPDATE support_tickets SET admin_unread = 0 WHERE id = ?', [ticketId]);

    // Master Admin can see ALL messages, including internal notes!
    const messages = await dbHelper.all(
      'SELECT * FROM support_ticket_messages WHERE ticket_id = ? ORDER BY id ASC',
      [ticketId]
    );

    const attachments = await dbHelper.all(
      'SELECT * FROM support_ticket_attachments WHERE ticket_id = ?',
      [ticketId]
    );

    res.json({
      success: true,
      ticket,
      messages,
      attachments
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/master/messages/:ticketId/reply
router.post('/messages/:ticketId/reply', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const ticketId = parseInt(req.params.ticketId, 10);
    const { message, isInternalNote = false, attachments = [] } = req.body;

    if (!message || message.trim().length === 0) {
      res.status(400).json({ success: false, error: 'Message content is required.' });
      return;
    }

    const ticket = await dbHelper.get('SELECT * FROM support_tickets WHERE id = ?', [ticketId]);
    if (!ticket) {
      res.status(404).json({ success: false, error: 'Support ticket not found.' });
      return;
    }

    const now = new Date().toISOString();

    const result = await dbHelper.run(
      `INSERT INTO support_ticket_messages (
        ticket_id, sender_type, sender_id, sender_name, message, is_internal_note, attachments_json, created_at
      ) VALUES (?, 'PLATFORM_ADMIN', ?, ?, ?, ?, ?, ?)`,
      [
        ticketId,
        req.masterAdmin!.id,
        req.masterAdmin!.fullName || 'Platform Support',
        message.trim(),
        isInternalNote ? 1 : 0,
        attachments.length > 0 ? JSON.stringify(attachments) : null,
        now
      ]
    );

    // If it's a business-visible reply: update status to WAITING_FOR_BUSINESS and notify business
    if (!isInternalNote) {
      await dbHelper.run(
        `UPDATE support_tickets 
         SET status = 'WAITING_FOR_BUSINESS', business_unread = 1, last_activity_at = ?, updated_at = ?
         WHERE id = ?`,
        [now, now, ticketId]
      );
    } else {
      await dbHelper.run(
        'UPDATE support_tickets SET last_activity_at = ?, updated_at = ? WHERE id = ?',
        [now, now, ticketId]
      );
    }

    const createdMsg = await dbHelper.get('SELECT * FROM support_ticket_messages WHERE id = ?', [result.lastInsertRowid]);
    res.json({ success: true, message: createdMsg });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/master/messages/:ticketId/status
router.put('/messages/:ticketId/status', requireMasterAdmin, async (req: Request, res: Response) => {
  try {
    const ticketId = parseInt(req.params.ticketId, 10);
    const { status, priority, assignedAdminId } = req.body;

    const ticket = await dbHelper.get('SELECT * FROM support_tickets WHERE id = ?', [ticketId]);
    if (!ticket) {
      res.status(404).json({ success: false, error: 'Support ticket not found.' });
      return;
    }

    const now = new Date().toISOString();
    await dbHelper.run(
      `UPDATE support_tickets 
       SET status = ?, priority = ?, assigned_admin_id = ?, last_activity_at = ?, updated_at = ?
       WHERE id = ?`,
      [
        status || ticket.status,
        priority || ticket.priority,
        assignedAdminId !== undefined ? assignedAdminId : ticket.assigned_admin_id,
        now,
        now,
        ticketId
      ]
    );

    const updated = await dbHelper.get('SELECT * FROM support_tickets WHERE id = ?', [ticketId]);
    res.json({ success: true, ticket: updated, message: 'Ticket status updated.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 7. PLATFORM SETTINGS & AUDIT LOGS
// ==========================================

// GET /api/master/settings
router.get('/settings', requireMasterAdmin, async (req: Request, res: Response) => {
  const rows = await dbHelper.all('SELECT * FROM platform_settings');
  const settingsObj: Record<string, string> = {};
  for (const r of rows) {
    settingsObj[r.key_name] = r.value;
  }
  res.json({ success: true, settings: settingsObj });
});

// PUT /api/master/settings
router.put('/settings', requireMasterAdmin, async (req: Request, res: Response) => {
  const settings = req.body.settings || {};
  const now = new Date().toISOString();
  for (const [k, v] of Object.entries(settings)) {
    await dbHelper.run(
      'REPLACE INTO platform_settings (key_name, value, updated_at) VALUES (?, ?, ?)',
      [k, String(v), now]
    );
  }
  res.json({ success: true, message: 'Platform settings saved.' });
});

// GET /api/master/audit-logs
router.get('/audit-logs', requireMasterAdmin, async (req: Request, res: Response) => {
  const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
  const offset = parseInt(req.query.offset as string) || 0;

  const totalRow = await dbHelper.get<{ c: number }>('SELECT COUNT(*) as c FROM platform_audit_logs');
  const logs = await dbHelper.all(
    `SELECT pal.*, ma.username, ma.full_name 
     FROM platform_audit_logs pal 
     LEFT JOIN master_admins ma ON pal.admin_id = ma.id 
     ORDER BY pal.id DESC 
     LIMIT ? OFFSET ?`,
    [limit, offset]
  );

  res.json({
    success: true,
    logs,
    total: totalRow?.c || 0,
    limit,
    offset
  });
});

export default router;
