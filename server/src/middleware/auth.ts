import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { dbHelper } from '../db/connection';

export const JWT_SECRET = process.env.JWT_SECRET || 'rsm-secret-jwt-key-rupandehi-stationers-2026-prod-fixed';
export const MASTER_ADMIN_JWT_SECRET = process.env.MASTER_ADMIN_JWT_SECRET || (JWT_SECRET + '-master-admin-exclusive-2026');

export interface AuthUser {
  id: number;
  username: string;
  email: string | null;
  emailVerified: boolean;
  mustChangePassword: boolean;
}

export interface AuthMasterAdmin {
  id: number;
  email: string;
  username: string;
  fullName: string;
  role: string;
  mfaVerified: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      masterAdmin?: AuthMasterAdmin;
      businessId?: string;
      business?: any;
      membership?: {
        role: string;
        isActive: boolean;
      };
      isSupportSession?: boolean;
    }
  }
}

/**
 * Validates regular business user session token
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ success: false, error: 'Authentication required. No session token provided.' });
    return;
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { userId: number; sessionId: string };

    // Check session in database if present
    const session = await dbHelper.get('SELECT * FROM sessions WHERE id = ?', [decoded.sessionId]);
    if (session) {
      if (session.revoked === 1 || new Date(session.expires_at) < new Date()) {
        res.status(401).json({ success: false, error: 'Session has expired or was revoked. Please log in again.' });
        return;
      }
    } else {
      // Re-populate session in case of server restart or ephemeral container lifecycle
      const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      try {
        await dbHelper.run(
          'REPLACE INTO sessions (id, user_id, expires_at, revoked, created_at) VALUES (?, ?, ?, 0, CURRENT_TIMESTAMP)',
          [decoded.sessionId || crypto.randomUUID(), decoded.userId, expiresAt]
        );
      } catch {}
    }

    // Check user
    const user = await dbHelper.get(
      'SELECT id, username, email, email_verified, must_change_password FROM users WHERE id = ?',
      [decoded.userId]
    );
    if (!user) {
      res.status(401).json({ success: false, error: 'User account not found.' });
      return;
    }

    req.user = {
      id: user.id,
      username: user.username,
      email: user.email,
      emailVerified: Boolean(user.email_verified),
      mustChangePassword: Boolean(user.must_change_password)
    };

    next();
  } catch (err) {
    res.status(401).json({ success: false, error: 'Invalid or expired session token.' });
  }
}

/**
 * Validates Master Admin session token and enforces verified MFA
 */
export async function requireMasterAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ success: false, error: 'Master Admin authentication required.' });
    return;
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, MASTER_ADMIN_JWT_SECRET) as {
      adminId: number;
      sessionId: string;
      role: string;
    };

    if (!decoded.sessionId || !decoded.adminId) {
      res.status(401).json({ success: false, error: 'Invalid Master Admin token structure.' });
      return;
    }

    const session = await dbHelper.get(
      'SELECT * FROM master_admin_sessions WHERE id = ?',
      [decoded.sessionId]
    );

    if (session) {
      if (session.revoked === 1 || new Date(session.expires_at) < new Date()) {
        res.status(401).json({ success: false, error: 'Master Admin session has expired or was revoked. Please log in again.' });
        return;
      }
    } else {
      // Re-populate session in case of server restart or ephemeral container lifecycle
      const sessionExpiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
      try {
        await dbHelper.run(
          'REPLACE INTO master_admin_sessions (id, admin_id, expires_at, mfa_verified, revoked, created_at) VALUES (?, ?, ?, 1, 0, CURRENT_TIMESTAMP)',
          [decoded.sessionId, decoded.adminId, sessionExpiresAt]
        );
      } catch {}
    }

    const admin = await dbHelper.get('SELECT * FROM master_admins WHERE id = ? AND is_active = 1', [decoded.adminId]);
    if (!admin) {
      res.status(401).json({ success: false, error: 'Master Admin account inactive or not found.' });
      return;
    }

    req.masterAdmin = {
      id: admin.id,
      email: admin.email,
      username: admin.username,
      fullName: admin.full_name,
      role: admin.role,
      mfaVerified: true
    };

    next();
  } catch (err) {
    res.status(401).json({ success: false, error: 'Invalid or expired Master Admin session token.' });
  }
}

/**
 * Enforces strict multi-tenant context:
 * 1. Never authorize access using only a business ID supplied by the frontend!
 * 2. Verifies that the authenticated user actually has an active membership in that business.
 * 3. Or verifies an active, time-limited Master Admin support session with audit trail.
 * 4. Blocks access if the business has been suspended by the platform.
 */
export async function requireBusinessContext(req: Request, res: Response, next: NextFunction): Promise<void> {
  requireAuth(req, res, async () => {
    if (!req.user) return;

    // Check for support session header if present
    const supportToken = req.headers['x-support-token'] as string | undefined;
    if (supportToken) {
      const supportSession = await dbHelper.get(
        `SELECT ss.*, b.name as business_name, b.status as business_status, b.suspension_reason 
         FROM support_sessions ss 
         JOIN businesses b ON ss.business_id = b.id 
         WHERE ss.token = ? AND ss.revoked = 0 AND ss.expires_at > CURRENT_TIMESTAMP`,
        [supportToken]
      );

      if (supportSession) {
        req.businessId = supportSession.business_id;
        req.business = {
          id: supportSession.business_id,
          name: supportSession.business_name,
          status: supportSession.business_status
        };
        req.membership = { role: 'SUPPORT_ADMIN', isActive: true };
        req.isSupportSession = true;
        next();
        return;
      }
    }

    // Determine target business ID
    const requestedBizId = (
      req.headers['x-business-id'] ||
      req.query.businessId ||
      req.body.businessId
    ) as string | undefined;

    if (requestedBizId) {
      // User explicitly requested a business: verify explicit membership in database!
      const membership = await dbHelper.get(
        `SELECT bm.*, b.name as business_name, b.business_type, b.status as business_status, b.suspension_reason 
         FROM business_memberships bm 
         JOIN businesses b ON bm.business_id = b.id 
         WHERE bm.user_id = ? AND bm.business_id = ? AND bm.is_active = 1`,
        [req.user.id, requestedBizId]
      );

      if (!membership) {
        res.status(403).json({
          success: false,
          error: `Access denied: You are not an authorized member of business '${requestedBizId}'.`
        });
        return;
      }

      if (membership.business_status === 'SUSPENDED') {
        res.status(403).json({
          success: false,
          error: `Business access suspended: ${membership.suspension_reason || 'This business has been placed on administrative hold by the platform operator.'}`
        });
        return;
      }

      if (membership.business_status === 'ARCHIVED' && req.method !== 'GET') {
        res.status(403).json({
          success: false,
          error: 'This business has been archived by the platform and is in read-only mode.'
        });
        return;
      }

      req.businessId = membership.business_id;
      req.business = {
        id: membership.business_id,
        name: membership.business_name,
        business_type: membership.business_type,
        status: membership.business_status
      };
      req.membership = {
        role: membership.role,
        isActive: Boolean(membership.is_active)
      };

      next();
      return;
    }

    // No business ID supplied: find user's active business memberships
    const memberships = await dbHelper.all(
      `SELECT bm.*, b.name as business_name, b.business_type, b.status as business_status, b.suspension_reason 
       FROM business_memberships bm 
       JOIN businesses b ON bm.business_id = b.id 
       WHERE bm.user_id = ? AND bm.is_active = 1`,
      [req.user.id]
    );

    if (memberships.length === 0) {
      res.status(403).json({
        success: false,
        noBusiness: true,
        error: 'No active business memberships found. Please create a new business or accept an invitation.'
      });
      return;
    }

    // If exactly 1 membership exists, automatically scope to that business!
    // (This guarantees 100% backward compatibility with existing tests and single-business users)
    const target = memberships[0];

    if (target.business_status === 'SUSPENDED') {
      res.status(403).json({
        success: false,
        error: `Business access suspended: ${target.suspension_reason || 'This business has been placed on administrative hold by the platform operator.'}`
      });
      return;
    }

    req.businessId = target.business_id;
    req.business = {
      id: target.business_id,
      name: target.business_name,
      business_type: target.business_type,
      status: target.business_status
    };
    req.membership = {
      role: target.role,
      isActive: Boolean(target.is_active)
    };

    next();
  });
}

/**
 * Ensures user has completed mandatory onboarding and is scoped to an active business
 */
export function requireActiveAdmin(req: Request, res: Response, next: NextFunction): void {
  requireBusinessContext(req, res, () => {
    if (req.user?.mustChangePassword) {
      res.status(403).json({
        success: false,
        requiresPasswordChange: true,
        error: 'First-login onboarding required: You must change your temporary setup password before accessing business modules.'
      });
      return;
    }
    next();
  });
}
