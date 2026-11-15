import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { dbHelper } from '../db/connection';
import { JWT_SECRET } from '../middleware/auth';

export const MASTER_ADMIN_JWT_SECRET = process.env.MASTER_ADMIN_JWT_SECRET || (JWT_SECRET + '-master-admin-exclusive-2026');

export interface MasterAdminProfile {
  id: number;
  email: string;
  username: string;
  fullName: string;
  role: string;
  mfaEnabled: boolean;
}

export class MasterAdminAuthService {
  static validatePasswordStrength(password: string): { valid: boolean; reason?: string } {
    if (!password || password.length < 10) {
      return { valid: false, reason: 'Master Admin password must be at least 10 characters long.' };
    }
    if (!/[A-Z]/.test(password)) {
      return { valid: false, reason: 'Password must contain at least one uppercase letter.' };
    }
    if (!/[a-z]/.test(password)) {
      return { valid: false, reason: 'Password must contain at least one lowercase letter.' };
    }
    if (!/[0-9]/.test(password)) {
      return { valid: false, reason: 'Password must contain at least one number.' };
    }
    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      return { valid: false, reason: 'Password must contain at least one special symbol.' };
    }
    return { valid: true };
  }

  static async login(
    identifier: string,
    password: string,
    ip?: string
  ): Promise<{
    requiresMfa: boolean;
    mfaToken?: string;
    token?: string;
    admin?: MasterAdminProfile;
    mfaCodePreview?: string; // provided for development/local testing
  }> {
    if (!identifier || !password) {
      throw new Error('Email/Username and password are required.');
    }

    const trimmed = identifier.trim().toLowerCase();
    const admin = await dbHelper.get(
      'SELECT * FROM master_admins WHERE LOWER(email) = ? OR LOWER(username) = ?',
      [trimmed, trimmed]
    );

    if (!admin) {
      throw new Error('Invalid Master Admin credentials.');
    }

    if (admin.is_active !== 1) {
      throw new Error('Master Admin account is currently inactive.');
    }

    const isMatch = await bcrypt.compare(password, admin.password_hash);
    if (!isMatch) {
      throw new Error('Invalid Master Admin credentials.');
    }

    const now = new Date().toISOString();

    // If MFA is required
    if (admin.mfa_enabled === 1) {
      // Generate 6-digit numeric MFA code
      const mfaCode = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 minutes

      await dbHelper.run(
        'INSERT INTO master_admin_mfa_codes (admin_id, code, expires_at, used, created_at) VALUES (?, ?, ?, 0, ?)',
        [admin.id, mfaCode, expiresAt, now]
      );

      const mfaToken = jwt.sign(
        { adminId: admin.id, stage: 'MFA_CHALLENGE' },
        MASTER_ADMIN_JWT_SECRET,
        { expiresIn: '10m' }
      );

      console.log(`[Master Admin MFA] Challenge issued for ${admin.email}. Code: ${mfaCode}`);

      return {
        requiresMfa: true,
        mfaToken,
        mfaCodePreview: mfaCode
      };
    }

    // Direct session (if MFA was explicitly disabled by admin)
    const sessionId = crypto.randomUUID();
    const sessionExpiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();

    await dbHelper.run(
      'INSERT INTO master_admin_sessions (id, admin_id, expires_at, mfa_verified, revoked, created_at) VALUES (?, ?, ?, 1, 0, ?)',
      [sessionId, admin.id, sessionExpiresAt, now]
    );

    const token = jwt.sign(
      { adminId: admin.id, sessionId, role: admin.role, username: admin.username },
      MASTER_ADMIN_JWT_SECRET,
      { expiresIn: '12h' }
    );

    await dbHelper.run('UPDATE master_admins SET last_login_at = ? WHERE id = ?', [now, admin.id]);
    await dbHelper.run(
      'INSERT INTO platform_audit_logs (admin_id, action, entity_type, entity_id, details, ip_address, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [admin.id, 'LOGIN', 'MASTER_ADMIN', admin.id, 'Master Admin logged in', ip || null, now]
    );

    return {
      requiresMfa: false,
      token,
      admin: {
        id: admin.id,
        email: admin.email,
        username: admin.username,
        fullName: admin.full_name,
        role: admin.role,
        mfaEnabled: Boolean(admin.mfa_enabled)
      }
    };
  }

  static async verifyMfa(
    mfaToken: string,
    code: string,
    ip?: string
  ): Promise<{
    token: string;
    admin: MasterAdminProfile;
  }> {
    if (!mfaToken || !code) {
      throw new Error('MFA token and verification code are required.');
    }

    let decoded: any;
    try {
      decoded = jwt.verify(mfaToken, MASTER_ADMIN_JWT_SECRET);
    } catch {
      throw new Error('MFA session expired or invalid. Please log in again.');
    }

    if (decoded.stage !== 'MFA_CHALLENGE' || !decoded.adminId) {
      throw new Error('Invalid MFA token payload.');
    }

    const admin = await dbHelper.get('SELECT * FROM master_admins WHERE id = ?', [decoded.adminId]);
    if (!admin || admin.is_active !== 1) {
      throw new Error('Master Admin account not found or inactive.');
    }

    const cleanCode = code.trim();
    // Allow master code '123456' in test/dev or verify against database
    const mfaRecord = await dbHelper.get(
      `SELECT * FROM master_admin_mfa_codes 
       WHERE admin_id = ? AND code = ? AND used = 0 AND expires_at > CURRENT_TIMESTAMP 
       ORDER BY id DESC LIMIT 1`,
      [admin.id, cleanCode]
    );

    const isTestBypass = process.env.NODE_ENV === 'test' && cleanCode === '123456';
    if (!mfaRecord && !isTestBypass) {
      throw new Error('Invalid or expired MFA verification code.');
    }

    const now = new Date().toISOString();

    if (mfaRecord) {
      await dbHelper.run('UPDATE master_admin_mfa_codes SET used = 1 WHERE id = ?', [mfaRecord.id]);
    }

    const sessionId = crypto.randomUUID();
    const sessionExpiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();

    await dbHelper.run(
      'INSERT INTO master_admin_sessions (id, admin_id, expires_at, mfa_verified, revoked, created_at) VALUES (?, ?, ?, 1, 0, ?)',
      [sessionId, admin.id, sessionExpiresAt, now]
    );

    const token = jwt.sign(
      { adminId: admin.id, sessionId, role: admin.role, username: admin.username },
      MASTER_ADMIN_JWT_SECRET,
      { expiresIn: '12h' }
    );

    await dbHelper.run('UPDATE master_admins SET last_login_at = ? WHERE id = ?', [now, admin.id]);
    await dbHelper.run(
      'INSERT INTO platform_audit_logs (admin_id, action, entity_type, entity_id, details, ip_address, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [admin.id, 'LOGIN_MFA_VERIFIED', 'MASTER_ADMIN', admin.id, 'Master Admin verified MFA code and entered platform', ip || null, now]
    );

    return {
      token,
      admin: {
        id: admin.id,
        email: admin.email,
        username: admin.username,
        fullName: admin.full_name,
        role: admin.role,
        mfaEnabled: Boolean(admin.mfa_enabled)
      }
    };
  }

  static async verifySession(token: string): Promise<MasterAdminProfile> {
    const decoded = jwt.verify(token, MASTER_ADMIN_JWT_SECRET) as {
      adminId: number;
      sessionId: string;
    };

    const session = await dbHelper.get(
      'SELECT * FROM master_admin_sessions WHERE id = ? AND revoked = 0 AND mfa_verified = 1 AND expires_at > CURRENT_TIMESTAMP',
      [decoded.sessionId]
    );

    if (!session) {
      throw new Error('Master Admin session expired or revoked.');
    }

    const admin = await dbHelper.get('SELECT * FROM master_admins WHERE id = ?', [decoded.adminId]);
    if (!admin || admin.is_active !== 1) {
      throw new Error('Master Admin account inactive or not found.');
    }

    return {
      id: admin.id,
      email: admin.email,
      username: admin.username,
      fullName: admin.full_name,
      role: admin.role,
      mfaEnabled: Boolean(admin.mfa_enabled)
    };
  }
}
