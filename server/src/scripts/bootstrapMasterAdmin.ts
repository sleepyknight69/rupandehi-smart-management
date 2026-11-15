import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { dbHelper, closeDatabase, ensureDatabaseExists } from '../db/connection';
import { runMigrations } from '../db/schema';

function validateStrongPassword(password: string): { valid: boolean; reason?: string } {
  if (password.length < 10) {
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

export async function bootstrapMasterAdmin(options?: {
  email?: string;
  username?: string;
  password?: string;
  fullName?: string;
}): Promise<{ email: string; username: string }> {
  await ensureDatabaseExists();
  await runMigrations();

  const email = (options?.email || process.env.MASTER_ADMIN_EMAIL || 'masteradmin@platform.local').trim().toLowerCase();
  const username = (options?.username || process.env.MASTER_ADMIN_USERNAME || 'masteradmin').trim();
  const password = options?.password || process.env.MASTER_ADMIN_PASSWORD || 'MasterAdmin2026!PlatformSecure';
  const fullName = options?.fullName || 'Platform Master Operator';

  const validation = validateStrongPassword(password);
  if (!validation.valid) {
    throw new Error(`Security validation failed: ${validation.reason}`);
  }

  const existing = await dbHelper.get(
    'SELECT * FROM master_admins WHERE LOWER(email) = ? OR LOWER(username) = ?',
    [email, username.toLowerCase()]
  );

  const hash = await bcrypt.hash(password, 12);
  const now = new Date().toISOString();

  if (existing) {
    await dbHelper.run(
      `UPDATE master_admins 
       SET password_hash = ?, full_name = ?, is_active = 1, mfa_enabled = 1, updated_at = ?
       WHERE id = ?`,
      [hash, fullName, now, existing.id]
    );
    console.log(`[RSM Security] Existing Master Admin (${email}) credentials updated securely.`);
  } else {
    await dbHelper.run(
      `INSERT INTO master_admins (email, username, password_hash, full_name, is_active, mfa_enabled, role, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, 1, 'SUPER_ADMIN', ?, ?)`,
      [email, username, hash, fullName, now, now]
    );
    console.log(`[RSM Security] New Master Admin (${email}) bootstrapped successfully.`);
  }

  return { email, username };
}

// Run directly if invoked from CLI
if (require.main === module || process.argv[1]?.includes('bootstrapMasterAdmin')) {
  (async () => {
    try {
      const args = process.argv.slice(2);
      const getArg = (name: string): string | undefined => {
        const idx = args.indexOf(`--${name}`);
        return idx !== -1 && args[idx + 1] ? args[idx + 1] : undefined;
      };

      const result = await bootstrapMasterAdmin({
        email: getArg('email'),
        username: getArg('username'),
        password: getArg('password'),
        fullName: getArg('name')
      });

      console.log('Master Admin Bootstrap completed for:', result);
      await closeDatabase();
      process.exit(0);
    } catch (err: any) {
      console.error('[RSM Security Error]', err.message);
      await closeDatabase();
      process.exit(1);
    }
  })();
}
