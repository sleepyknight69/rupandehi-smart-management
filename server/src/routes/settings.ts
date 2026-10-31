import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { db, dbHelper } from '../db/connection';
import { requireActiveAdmin } from '../middleware/auth';

const router = Router();

// GET /api/settings
router.get('/', requireActiveAdmin, (req: Request, res: Response) => {
  const settings = dbHelper.get('SELECT * FROM business_settings WHERE id = 1');
  res.json({ success: true, settings });
});

// PUT /api/settings
router.put('/', requireActiveAdmin, (req: Request, res: Response) => {
  const {
    business_name,
    short_name,
    pan_number,
    address,
    phone,
    email,
    date_preference,
    allow_negative_stock,
    currency,
    timezone,
    sales_invoice_prefix,
    sales_invoice_start_number,
    purchase_prefix,
    purchase_start_number,
    print_behavior
  } = req.body;

  const current = dbHelper.get('SELECT * FROM business_settings WHERE id = 1');
  const now = new Date().toISOString();

  dbHelper.run(
    `UPDATE business_settings 
     SET business_name = ?, short_name = ?, pan_number = ?, address = ?, phone = ?, email = ?, 
         date_preference = ?, allow_negative_stock = ?, currency = ?, timezone = ?,
         sales_invoice_prefix = ?, sales_invoice_start_number = ?,
         purchase_prefix = ?, purchase_start_number = ?, print_behavior = ?, updated_at = ?
     WHERE id = 1`,
    [
      business_name || current?.business_name || 'New Rupandehi Books and Stationers',
      short_name || current?.short_name || 'RSM',
      pan_number !== undefined ? pan_number : current?.pan_number,
      address !== undefined ? address : current?.address,
      phone !== undefined ? phone : current?.phone,
      email !== undefined ? email : current?.email,
      date_preference || current?.date_preference || 'BS',
      allow_negative_stock !== undefined ? (allow_negative_stock ? 1 : 0) : current?.allow_negative_stock,
      currency || current?.currency || 'NPR',
      timezone || current?.timezone || 'Asia/Kathmandu',
      sales_invoice_prefix || current?.sales_invoice_prefix || 'INV-',
      sales_invoice_start_number !== undefined ? parseInt(sales_invoice_start_number, 10) : (current?.sales_invoice_start_number || 1),
      purchase_prefix || current?.purchase_prefix || 'PUR-',
      purchase_start_number !== undefined ? parseInt(purchase_start_number, 10) : (current?.purchase_start_number || 1),
      print_behavior || current?.print_behavior || 'ASK',
      now
    ]
  );

  dbHelper.logAudit(req.user!.id, 'UPDATE', 'SETTINGS', 1, 'Business settings updated');

  const updated = dbHelper.get('SELECT * FROM business_settings WHERE id = 1');
  res.json({ success: true, settings: updated, message: 'Settings saved successfully.' });
});

// GET /api/settings/audit-logs
router.get('/audit-logs', requireActiveAdmin, (req: Request, res: Response) => {
  const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
  const offset = parseInt(req.query.offset as string) || 0;

  const total = dbHelper.get('SELECT COUNT(*) as count FROM audit_logs')?.count || 0;
  const logs = dbHelper.all(
    `SELECT al.*, u.username 
     FROM audit_logs al 
     LEFT JOIN users u ON al.user_id = u.id 
     ORDER BY al.id DESC 
     LIMIT ? OFFSET ?`,
    [limit, offset]
  );

  res.json({ success: true, logs, total, limit, offset });
});

// GET /api/settings/email-logs
router.get('/email-logs', requireActiveAdmin, (req: Request, res: Response) => {
  const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
  const offset = parseInt(req.query.offset as string) || 0;

  const total = dbHelper.get('SELECT COUNT(*) as count FROM email_logs')?.count || 0;
  const logs = dbHelper.all(
    `SELECT el.*, u.username 
     FROM email_logs el 
     LEFT JOIN users u ON el.user_id = u.id 
     ORDER BY el.id DESC 
     LIMIT ? OFFSET ?`,
    [limit, offset]
  );

  res.json({ success: true, logs, total, limit, offset });
});

// POST /api/settings/backup
router.post('/backup', requireActiveAdmin, (req: Request, res: Response) => {
  const tables = [
    'business_settings',
    'fiscal_years',
    'fiscal_year_carry_forwards',
    'account_groups',
    'accounts',
    'account_year_balances',
    'units',
    'item_groups',
    'items',
    'item_year_stocks',
    'sales_invoices',
    'sales_invoice_items',
    'purchase_invoices',
    'purchase_invoice_items',
    'sales_returns',
    'sales_return_items',
    'purchase_returns',
    'purchase_return_items',
    'vouchers',
    'voucher_allocations',
    'stock_movements',
    'journal_entries',
    'journal_entry_lines',
    'audit_logs'
  ];

  const backupData: Record<string, any> = {
    version: '1.0.0',
    appName: 'Rupandehi Smart Management (RSM)',
    company: 'New Rupandehi Books and Stationers',
    createdAt: new Date().toISOString(),
    data: {}
  };

  for (const table of tables) {
    backupData.data[table] = dbHelper.all(`SELECT * FROM ${table}`);
  }

  const rawJson = JSON.stringify(backupData, null, 2);
  const checksum = crypto.createHash('sha256').update(rawJson).digest('hex');
  backupData.checksum = checksum;

  const finalPayload = JSON.stringify(backupData, null, 2);

  const backupDir = path.resolve(__dirname, '../../backups');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }
  const filename = `rsm_backup_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  fs.writeFileSync(path.join(backupDir, filename), finalPayload, 'utf-8');

  dbHelper.logAudit(req.user!.id, 'BACKUP', 'SYSTEM', 1, JSON.stringify({ filename, checksum }));

  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(finalPayload);
});

// GET /api/settings/backup/sqlite - Direct raw SQLite .db download
router.get('/backup/sqlite', requireActiveAdmin, (req: Request, res: Response) => {
  try {
    db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    const dbPath = process.env.DATABASE_URL || path.resolve(__dirname, '../../data/rsm.db');
    if (!fs.existsSync(dbPath)) {
      res.status(404).json({ success: false, error: 'Database file not found.' });
      return;
    }
    const filename = `rsm_database_${new Date().toISOString().slice(0, 10)}.db`;
    res.download(dbPath, filename);
  } catch (err: any) {
    res.status(500).json({ success: false, error: `Failed to download database: ${err.message}` });
  }
});

// POST /api/settings/restore
router.post('/restore', requireActiveAdmin, (req: Request, res: Response) => {
  const { backupPayload } = req.body;

  if (!backupPayload || !backupPayload.data || !backupPayload.checksum) {
    res.status(400).json({ success: false, error: 'Invalid backup file structure or missing checksum.' });
    return;
  }

  const expectedChecksum = backupPayload.checksum;
  const toVerify = { ...backupPayload };
  delete toVerify.checksum;
  const computedChecksum = crypto.createHash('sha256').update(JSON.stringify(toVerify, null, 2)).digest('hex');

  if (expectedChecksum !== computedChecksum) {
    res.status(400).json({
      success: false,
      error: 'Backup verification failed: File checksum mismatch. Data may be corrupted or modified.'
    });
    return;
  }

  try {
    dbHelper.transaction(() => {
      const data = backupPayload.data;
      const tablesInOrder = [
        'audit_logs',
        'journal_entry_lines',
        'journal_entries',
        'stock_movements',
        'voucher_allocations',
        'vouchers',
        'purchase_return_items',
        'purchase_returns',
        'sales_return_items',
        'sales_returns',
        'purchase_invoice_items',
        'purchase_invoices',
        'sales_invoice_items',
        'sales_invoices',
        'item_year_stocks',
        'items',
        'item_groups',
        'units',
        'account_year_balances',
        'accounts',
        'account_groups',
        'fiscal_year_carry_forwards',
        'fiscal_years',
        'business_settings'
      ];

      for (const t of tablesInOrder) {
        dbHelper.run(`DELETE FROM ${t}`);
      }

      const insertOrder = [...tablesInOrder].reverse();
      for (const t of insertOrder) {
        const rows = data[t];
        if (Array.isArray(rows) && rows.length > 0) {
          const sample = rows[0];
          const cols = Object.keys(sample);
          const placeholders = cols.map(() => '?').join(', ');
          const sql = `INSERT INTO ${t} (${cols.join(', ')}) VALUES (${placeholders})`;

          for (const row of rows) {
            const vals = cols.map(c => row[c]);
            dbHelper.run(sql, vals);
          }
        }
      }

      dbHelper.logAudit(req.user!.id, 'RESTORE', 'SYSTEM', 1, JSON.stringify({ restoredAt: new Date().toISOString() }));
    });

    res.json({ success: true, message: 'Database successfully restored from validated backup archive.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: `Restore failed: ${err.message}` });
  }
});

export default router;
