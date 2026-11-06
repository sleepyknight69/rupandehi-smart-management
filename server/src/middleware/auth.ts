import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { dbHelper } from '../db/connection';

export const JWT_SECRET = process.env.JWT_SECRET || 'rsm-secret-jwt-key-rupandehi-stationers-2026-prod-fixed';

export interface AuthUser {
  id: number;
  username: string;
  email: string | null;
  emailVerified: boolean;
  mustChangePassword: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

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
    const user = await dbHelper.get('SELECT id, username, email, email_verified, must_change_password FROM users WHERE id = ?', [decoded.userId]);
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
 * Ensures user has completed the mandatory first-time password change & onboarding
 */
export function requireActiveAdmin(req: Request, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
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
