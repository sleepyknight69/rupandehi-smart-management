import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { dbHelper } from '../db/connection';
import { requireAuth, JWT_SECRET } from '../middleware/auth';
import { loginLimiter, passwordResetLimiter } from '../middleware/rateLimiter';
import { EmailService } from '../services/email';
import { TenantService } from '../services/tenant';
import { MasterAdminAuthService } from '../services/masterAdminAuth';

const router = Router();

// POST /api/auth/login
router.post('/login', loginLimiter, async (req: Request, res: Response) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      res.status(400).json({ success: false, error: 'Username and password are required.' });
      return;
    }

    const trimmed = username.trim();

    // 1. Check if credentials belong to a Master Admin operator
    const masterAdmin = await dbHelper.get(
      'SELECT * FROM master_admins WHERE (LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)) AND is_active = 1',
      [trimmed, trimmed]
    );

    if (masterAdmin) {
      const isMasterMatch = await bcrypt.compare(password, masterAdmin.password_hash);
      if (isMasterMatch) {
        const authResult = await MasterAdminAuthService.login(trimmed, password, req.ip || '');
        res.json({
          success: true,
          isMasterAdmin: true,
          token: authResult.token,
          masterAdmin: authResult.admin,
          redirectTo: '/master'
        });
        return;
      }
    }

    // 2. Otherwise authenticate regular business user
    const user = await dbHelper.get(
      'SELECT * FROM users WHERE username = ? OR LOWER(email) = LOWER(?)',
      [trimmed, trimmed]
    );
    if (!user) {
      res.status(401).json({ success: false, error: 'Invalid username or password.' });
      return;
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      res.status(401).json({ success: false, error: 'Invalid username or password.' });
      return;
    }

    // Create session
    const sessionId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    await dbHelper.run(
      'INSERT INTO sessions (id, user_id, expires_at, revoked, created_at) VALUES (?, ?, ?, 0, CURRENT_TIMESTAMP)',
      [sessionId, user.id, expiresAt]
    );

    // Generate JWT
    const token = jwt.sign(
      { userId: user.id, sessionId, username: user.username },
      JWT_SECRET,
      { expiresIn: '30d' }
    );

    // Audit log
    await dbHelper.logAudit(user.id, 'LOGIN', 'USER', user.id, 'User logged in', req.ip || '');

    const memberships = await dbHelper.all(
      `SELECT bm.business_id, bm.role, b.name, b.slug, b.business_type, b.status 
       FROM business_memberships bm 
       JOIN businesses b ON bm.business_id = b.id 
       WHERE bm.user_id = ? AND bm.is_active = 1`,
      [user.id]
    );

    const activeBizId = memberships.length > 0 ? memberships[0].business_id : 'BIZ-0001';
    let settings = await dbHelper.get('SELECT * FROM business_settings WHERE business_id = ?', [activeBizId]);
    if (!settings) {
      settings = await dbHelper.get('SELECT * FROM business_settings WHERE id = 1');
    }

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        emailVerified: Boolean(user.email_verified),
        mustChangePassword: Boolean(user.must_change_password)
      },
      settings,
      memberships,
      activeBusinessId: activeBizId,
      requiresPasswordChange: Boolean(user.must_change_password)
    });
  } catch (err: any) {
    console.error('[Login Error]', err);
    res.status(500).json({ success: false, error: err.message || 'Login failed.' });
  }
});

// POST /api/auth/change-password
router.post('/change-password', requireAuth, async (req: Request, res: Response) => {
  const { currentPassword, newPassword } = req.body;

  if (!newPassword || newPassword.length < 8) {
    res.status(400).json({ success: false, error: 'New password must be at least 8 characters long.' });
    return;
  }

  const user = await dbHelper.get('SELECT * FROM users WHERE id = ?', [req.user!.id]);
  if (!user) {
    res.status(404).json({ success: false, error: 'User not found.' });
    return;
  }

  const isMatch = await bcrypt.compare(currentPassword, user.password_hash);
  if (!isMatch) {
    res.status(400).json({ success: false, error: 'Current password does not match.' });
    return;
  }

  const newHash = await bcrypt.hash(newPassword, 10);
  const now = new Date().toISOString();

  await dbHelper.run(
    'UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = ? WHERE id = ?',
    [newHash, now, user.id]
  );

  // Revoke other sessions
  await dbHelper.run('UPDATE sessions SET revoked = 1 WHERE user_id = ? AND expires_at > ?', [user.id, now]);

  const newSessionId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  await dbHelper.run(
    'INSERT INTO sessions (id, user_id, expires_at, revoked, created_at) VALUES (?, ?, ?, 0, ?)',
    [newSessionId, user.id, expiresAt, now]
  );

  const newToken = jwt.sign(
    { userId: user.id, sessionId: newSessionId, username: user.username },
    JWT_SECRET,
    { expiresIn: '7d' }
  );

  await dbHelper.logAudit(user.id, 'PASSWORD_CHANGE', 'USER', user.id, 'User password changed');

  res.json({
    success: true,
    message: 'Password changed successfully.',
    token: newToken
  });
});

// POST /api/auth/onboarding
router.post('/onboarding', requireAuth, async (req: Request, res: Response) => {
  const {
    newPassword,
    email,
    businessName,
    address,
    phone,
    panNumber,
    datePreference,
    initialFiscalYear
  } = req.body;

  const user = await dbHelper.get('SELECT * FROM users WHERE id = ?', [req.user!.id]);
  if (!user) {
    res.status(404).json({ success: false, error: 'User not found.' });
    return;
  }

  if (newPassword && newPassword.length < 8) {
    res.status(400).json({ success: false, error: 'New password must be at least 8 characters long.' });
    return;
  }

  if (!email || !email.includes('@')) {
    res.status(400).json({ success: false, error: 'A valid administrator email address is required.' });
    return;
  }

  const now = new Date().toISOString();

  await dbHelper.transaction(async () => {
    let newHash = user.password_hash;
    if (newPassword) {
      newHash = bcrypt.hashSync(newPassword, 10);
    }

    await dbHelper.run(
      'UPDATE users SET password_hash = ?, email = ?, email_verified = 1, must_change_password = 0, updated_at = ? WHERE id = ?',
      [newHash, email.trim(), now, user.id]
    );

    await dbHelper.run(
      `UPDATE business_settings 
       SET business_name = ?, address = ?, phone = ?, pan_number = ?, email = ?, date_preference = ?, is_onboarded = 1, updated_at = ?
       WHERE id = 1`,
      [
        businessName || 'New Rupandehi Books and Stationers',
        address || 'Ward No. 4, Butwal, Rupandehi, Nepal',
        phone || '9857020000',
        panNumber || '300670905',
        email.trim(),
        datePreference || 'BS',
        now
      ]
    );

    if (initialFiscalYear) {
      const existingFy = await dbHelper.get('SELECT id FROM fiscal_years WHERE name = ?', [initialFiscalYear]);
      if (!existingFy) {
        await dbHelper.run(
          `INSERT INTO fiscal_years (name, start_date_bs, end_date_bs, start_date_ad, end_date_ad, is_closed, created_at)
           VALUES (?, '2082-04-01', '2083-03-31', '2025-07-16', '2026-07-15', 0, ?)`,
          [initialFiscalYear, now]
        );
      }
    }

    await dbHelper.logAudit(user.id, 'ONBOARDING', 'SYSTEM', '1', 'First login onboarding completed');
  });

  const updatedSettings = await dbHelper.get('SELECT * FROM business_settings WHERE id = 1');
  const updatedUser = await dbHelper.get('SELECT id, username, email, email_verified, must_change_password FROM users WHERE id = ?', [user.id]);

  res.json({
    success: true,
    message: 'Onboarding completed successfully.',
    user: {
      ...updatedUser,
      emailVerified: Boolean(updatedUser.email_verified),
      mustChangePassword: Boolean(updatedUser.must_change_password)
    },
    settings: updatedSettings
  });
});

// POST /api/auth/forgot-password
router.post('/forgot-password', passwordResetLimiter, async (req: Request, res: Response) => {
  const { email } = req.body;
  const genericMessage = 'If that email address is registered, a password reset link has been dispatched.';

  if (!email || !email.includes('@')) {
    res.json({ success: true, message: genericMessage });
    return;
  }

  const user = await dbHelper.get('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', [email.trim()]);
  if (!user) {
    res.json({ success: true, message: genericMessage });
    return;
  }

  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();

  await dbHelper.run(
    'INSERT INTO password_resets (user_id, token, expires_at, used, created_at) VALUES (?, ?, ?, 0, CURRENT_TIMESTAMP)',
    [user.id, token, expiresAt]
  );

  await EmailService.sendEmail({
    userId: user.id,
    recipient: user.email,
    subject: 'Password Reset Request - Rupandehi Smart Management',
    textBody: `Hello ${user.username},\n\nA password reset request was received for your RSM administrator account. Please use this security token to reset your password:\n\n${token}\n\nThis token will expire in 60 minutes.\n\nIf you did not make this request, please disregard this email.`
  });

  res.json({ success: true, message: genericMessage, resetToken: token });
});

// POST /api/auth/reset-password
router.post('/reset-password', passwordResetLimiter, async (req: Request, res: Response) => {
  const { token, newPassword } = req.body;

  if (!token || !newPassword || newPassword.length < 8) {
    res.status(400).json({ success: false, error: 'A valid reset token and a new password of at least 8 characters are required.' });
    return;
  }

  const record = await dbHelper.get(
    'SELECT * FROM password_resets WHERE token = ? AND used = 0 AND expires_at > CURRENT_TIMESTAMP',
    [token]
  );

  if (!record) {
    res.status(400).json({ success: false, error: 'Invalid or expired password reset token.' });
    return;
  }

  const newHash = await bcrypt.hash(newPassword, 10);
  const now = new Date().toISOString();

  await dbHelper.transaction(async () => {
    await dbHelper.run('UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = ? WHERE id = ?', [newHash, now, record.user_id]);
    await dbHelper.run('UPDATE password_resets SET used = 1 WHERE id = ?', [record.id]);
    await dbHelper.run('UPDATE sessions SET revoked = 1 WHERE user_id = ?', [record.user_id]);
    await dbHelper.logAudit(record.user_id, 'PASSWORD_RESET', 'USER', record.user_id, 'Password reset via token');
  });

  res.json({ success: true, message: 'Password has been reset successfully. Please log in with your new password.' });
});

// POST /api/auth/logout
router.post('/logout', requireAuth, async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      const decoded = jwt.decode(token) as { sessionId: string };
      if (decoded?.sessionId) {
        await dbHelper.run('UPDATE sessions SET revoked = 1 WHERE id = ?', [decoded.sessionId]);
      }
    } catch {}
  }

  await dbHelper.logAudit(req.user!.id, 'LOGOUT', 'USER', req.user!.id, 'User logged out');

  res.json({ success: true, message: 'Logged out successfully.' });
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req: Request, res: Response) => {
  const user = await dbHelper.get('SELECT id, username, email, email_verified, must_change_password FROM users WHERE id = ?', [req.user!.id]);

  const memberships = await dbHelper.all(
    `SELECT bm.business_id, bm.role, b.name, b.slug, b.business_type, b.status 
     FROM business_memberships bm 
     JOIN businesses b ON bm.business_id = b.id 
     WHERE bm.user_id = ? AND bm.is_active = 1`,
    [req.user!.id]
  );

  const requestedBizId = (req.headers['x-business-id'] as string) || (memberships.length > 0 ? memberships[0].business_id : 'BIZ-0001');
  let settings = await dbHelper.get('SELECT * FROM business_settings WHERE business_id = ?', [requestedBizId]);
  if (!settings) {
    settings = await dbHelper.get('SELECT * FROM business_settings WHERE id = 1');
  }

  const fiscalYears = await dbHelper.all(
    'SELECT * FROM fiscal_years WHERE business_id = ? OR business_id IS NULL ORDER BY id DESC',
    [requestedBizId]
  );

  res.json({
    success: true,
    user: {
      ...user,
      emailVerified: true,
      mustChangePassword: Boolean(user?.must_change_password)
    },
    settings,
    memberships,
    activeBusinessId: requestedBizId,
    fiscalYears
  });
});

// POST /api/auth/register-business
router.post('/register-business', async (req: Request, res: Response) => {
  try {
    const {
      businessName,
      businessType,
      ownerName,
      ownerEmail,
      password,
      phone,
      address,
      panNumber,
      currency = 'NPR',
      timezone = 'Asia/Kathmandu',
      datePreference = 'BS'
    } = req.body;

    if (!businessName || !businessType || !ownerName || !ownerEmail || !password) {
      res.status(400).json({
        success: false,
        error: 'Business name, type, owner name, verified email, and password are required.'
      });
      return;
    }

    if (password.length < 8) {
      res.status(400).json({
        success: false,
        error: 'Password must be at least 8 characters long.'
      });
      return;
    }

    const cleanEmail = ownerEmail.trim().toLowerCase();
    let user = await dbHelper.get('SELECT * FROM users WHERE LOWER(email) = ?', [cleanEmail]);
    const now = new Date().toISOString();

    if (!user) {
      const username = cleanEmail.split('@')[0] + '-' + Math.floor(100 + Math.random() * 900);
      const hash = await bcrypt.hash(password, 10);
      const uRes = await dbHelper.run(
        `INSERT INTO users (username, password_hash, email, email_verified, must_change_password, created_at, updated_at)
         VALUES (?, ?, ?, 1, 0, ?, ?)`,
        [username, hash, cleanEmail, now, now]
      );
      user = await dbHelper.get('SELECT * FROM users WHERE id = ?', [uRes.lastInsertRowid]);
    }

    const created = await TenantService.createBusinessWithDefaults({
      name: businessName,
      businessType,
      ownerName,
      ownerEmail: cleanEmail,
      phone,
      address,
      panNumber,
      currency,
      timezone,
      datePreference,
      userId: user.id
    });

    const sessionId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    await dbHelper.run(
      'INSERT INTO sessions (id, user_id, expires_at, revoked, created_at) VALUES (?, ?, ?, 0, CURRENT_TIMESTAMP)',
      [sessionId, user.id, expiresAt]
    );

    const token = jwt.sign(
      { userId: user.id, sessionId, username: user.username },
      JWT_SECRET,
      { expiresIn: '30d' }
    );

    const settings = await dbHelper.get('SELECT * FROM business_settings WHERE business_id = ?', [created.businessId]);

    res.json({
      success: true,
      token,
      business: created,
      activeBusinessId: created.businessId,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        emailVerified: true,
        mustChangePassword: false
      },
      settings,
      message: 'Business created and registered successfully.'
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/auth/delete-account
router.post('/delete-account', requireAuth, async (req: Request, res: Response) => {
  const { password, confirmationText } = req.body;

  if (confirmationText !== 'DELETE MY ACCOUNT') {
    res.status(400).json({
      success: false,
      error: 'Confirmation phrase mismatch. Please enter "DELETE MY ACCOUNT" to confirm.'
    });
    return;
  }

  const user = await dbHelper.get('SELECT * FROM users WHERE id = ?', [req.user!.id]);
  if (!user) {
    res.status(404).json({ success: false, error: 'User not found.' });
    return;
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    res.status(400).json({ success: false, error: 'Incorrect password verification.' });
    return;
  }

  const userId = user.id;
  const username = user.username;

  await dbHelper.transaction(async () => {
    // Revoke all sessions first
    await dbHelper.run('UPDATE sessions SET revoked = 1 WHERE user_id = ?', [userId]);
    
    // Log audit before deletion
    await dbHelper.logAudit(userId, 'ACCOUNT_DELETED', 'USER', String(userId), `User account '${username}' deleted by owner`);
    
    // Delete the user - this will cascade to:
    // - sessions (FK user_id ON DELETE CASCADE)
    // - password_resets (FK user_id ON DELETE CASCADE)
    // - email_verifications (FK user_id ON DELETE CASCADE)
    // - business_memberships (FK user_id ON DELETE CASCADE)
    // - audit_logs (FK user_id ON DELETE SET NULL - keeps audit trail)
    // - email_logs (FK user_id ON DELETE SET NULL)
    // - support_tickets (FK user_id ON DELETE CASCADE)
    // - announcement_dismissals (FK user_id ON DELETE CASCADE)
    await dbHelper.run('DELETE FROM users WHERE id = ?', [userId]);
  });

  res.json({
    success: true,
    message: 'Your account has been permanently deleted. All associated data has been removed.'
  });
});

export default router;
