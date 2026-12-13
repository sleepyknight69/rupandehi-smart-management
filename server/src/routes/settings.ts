import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { dbHelper } from '../db/connection';
import { requireActiveAdmin } from '../middleware/auth';

const router = Router();

// GET /api/settings
router.get('/', requireActiveAdmin, async (req: Request, res: Response) => {
  const businessId = req.businessId || 'BIZ-0001';
  let settings = await dbHelper.get('SELECT * FROM business_settings WHERE business_id = ?', [businessId]);
  if (!settings) {
    settings = await dbHelper.get('SELECT * FROM business_settings WHERE id = 1');
  }
  res.json({ success: true, settings });
});

// PUT /api/settings
router.put('/', requireActiveAdmin, async (req: Request, res: Response) => {
  const businessId = req.businessId || 'BIZ-0001';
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
    print_behavior,
    fonepay_qr_string,
    payment_qr_providers,
    bill_scan_api_key,
    bill_scan_model,
    bill_scan_endpoint
  } = req.body;

  let current = await dbHelper.get('SELECT * FROM business_settings WHERE business_id = ?', [businessId]);
  if (!current) {
    current = await dbHelper.get('SELECT * FROM business_settings WHERE id = 1');
  }
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');

  const targetId = current?.id || 1;
  await dbHelper.run(
    `UPDATE business_settings 
     SET business_name = ?, short_name = ?, pan_number = ?, address = ?, phone = ?, email = ?, 
         date_preference = ?, allow_negative_stock = ?, currency = ?, timezone = ?,
         sales_invoice_prefix = ?, sales_invoice_start_number = ?,
         purchase_prefix = ?, purchase_start_number = ?, print_behavior = ?,
         fonepay_qr_string = ?, payment_qr_providers = ?,
         bill_scan_api_key = ?, bill_scan_model = ?, bill_scan_endpoint = ?, updated_at = ?
     WHERE id = ?`,
    [
      business_name || current?.business_name || 'Business',
      short_name || current?.short_name || 'BIZ',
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
      fonepay_qr_string !== undefined ? fonepay_qr_string : current?.fonepay_qr_string,
      payment_qr_providers !== undefined ? payment_qr_providers : current?.payment_qr_providers,
      bill_scan_api_key !== undefined ? bill_scan_api_key : current?.bill_scan_api_key,
      bill_scan_model !== undefined ? bill_scan_model : current?.bill_scan_model,
      bill_scan_endpoint !== undefined ? bill_scan_endpoint : current?.bill_scan_endpoint,
      now,
      targetId
    ]
  );

  // Sync business name and metadata to businesses table
  await dbHelper.run(
    'UPDATE businesses SET name = ?, phone = ?, address = ?, pan_number = ?, updated_at = ? WHERE id = ?',
    [
      business_name || current?.business_name,
      phone !== undefined ? phone : current?.phone,
      address !== undefined ? address : current?.address,
      pan_number !== undefined ? pan_number : current?.pan_number,
      now,
      businessId
    ]
  );

  await dbHelper.logAudit(req.user!.id, 'UPDATE', 'SETTINGS', targetId, 'Business settings updated', req.ip || '', businessId);

  const updated = await dbHelper.get('SELECT * FROM business_settings WHERE id = ?', [targetId]);
  res.json({ success: true, settings: updated, message: 'Settings saved successfully.' });
});

// GET /api/settings/audit-logs
router.get('/audit-logs', requireActiveAdmin, async (req: Request, res: Response) => {
  const businessId = req.businessId || 'BIZ-0001';
  const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
  const offset = parseInt(req.query.offset as string) || 0;

  const totalRow = await dbHelper.get<{ count: number }>(
    'SELECT COUNT(*) as count FROM audit_logs WHERE business_id = ? OR business_id IS NULL',
    [businessId]
  );
  const total = totalRow?.count || 0;
  const logs = await dbHelper.all(
    `SELECT al.*, u.username 
     FROM audit_logs al 
     LEFT JOIN users u ON al.user_id = u.id 
     WHERE al.business_id = ? OR al.business_id IS NULL
     ORDER BY al.id DESC 
     LIMIT ? OFFSET ?`,
    [businessId, limit, offset]
  );

  res.json({ success: true, logs, total, limit, offset });
});

// GET /api/settings/email-logs
router.get('/email-logs', requireActiveAdmin, async (req: Request, res: Response) => {
  const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
  const offset = parseInt(req.query.offset as string) || 0;

  const totalRow = await dbHelper.get('SELECT COUNT(*) as count FROM email_logs');
  const total = totalRow?.count || 0;
  const logs = await dbHelper.all(
    `SELECT el.*, u.username 
     FROM email_logs el 
     LEFT JOIN users u ON el.user_id = u.id 
     ORDER BY el.id DESC 
     LIMIT ? OFFSET ?`,
    [limit, offset]
  );

  res.json({ success: true, logs, total, limit, offset });
});

const backupTables = [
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
  'calendar_events',
  'financial_notes',
  'financial_note_lines',
  'financial_note_history',
  'sales_confirmation_templates',
  'sales_confirmations',
  'business_documents',
  'email_logs',
  'audit_logs'
];

// POST /api/settings/backup
router.post('/backup', requireActiveAdmin, async (req: Request, res: Response) => {
  const backupData: Record<string, any> = {
    version: '2.0.0',
    appName: 'Rupandehi Smart Management (RSM)',
    company: 'New Rupandehi Books and Stationers',
    databaseEngine: 'MySQL',
    createdAt: new Date().toISOString(),
    data: {}
  };

  for (const table of backupTables) {
    backupData.data[table] = await dbHelper.all(`SELECT * FROM ${table}`);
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

  await dbHelper.logAudit(req.user!.id, 'BACKUP', 'SYSTEM', 1, JSON.stringify({ filename, checksum }));

  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(finalPayload);
});

// Helper for SQL dump generation
const handleSqlDump = async (res: Response) => {
  const filename = `rsm_mysql_dump_${new Date().toISOString().slice(0, 10)}.sql`;
  let sqlDump = `-- Rupandehi Smart Management (RSM) MySQL Database Dump\n`;
  sqlDump += `-- Engine: MariaDB / MySQL (UTF8MB4)\n`;
  sqlDump += `-- Generated: ${new Date().toISOString()}\n\n`;
  sqlDump += `SET FOREIGN_KEY_CHECKS = 0;\n\n`;

  for (const table of backupTables) {
    const rows = await dbHelper.all(`SELECT * FROM ${table}`);
    if (rows && rows.length > 0) {
      sqlDump += `-- --------------------------------------------------------\n`;
      sqlDump += `-- Table data for \`${table}\` (${rows.length} rows)\n`;
      sqlDump += `-- --------------------------------------------------------\n`;
      for (const row of rows) {
        const cols = Object.keys(row).map(c => `\`${c}\``).join(', ');
        const vals = Object.values(row).map(v => {
          if (v === null || v === undefined) return 'NULL';
          if (typeof v === 'number') return v;
          if (typeof v === 'boolean') return v ? 1 : 0;
          return "'" + String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
        }).join(', ');
        sqlDump += `REPLACE INTO \`${table}\` (${cols}) VALUES (${vals});\n`;
      }
      sqlDump += `\n`;
    }
  }

  sqlDump += `SET FOREIGN_KEY_CHECKS = 1;\n`;
  res.setHeader('Content-Type', 'application/sql');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(sqlDump);
};

// GET /api/settings/backup/sql - Direct MySQL .sql dump
router.get('/backup/sql', requireActiveAdmin, async (req: Request, res: Response) => {
  try {
    await handleSqlDump(res);
  } catch (err: any) {
    res.status(500).json({ success: false, error: `Failed to generate SQL dump: ${err.message}` });
  }
});

// GET /api/settings/backup/sqlite - Alias to SQL dump for compatibility
router.get('/backup/sqlite', requireActiveAdmin, async (req: Request, res: Response) => {
  try {
    await handleSqlDump(res);
  } catch (err: any) {
    res.status(500).json({ success: false, error: `Failed to download database: ${err.message}` });
  }
});

// POST /api/settings/restore
router.post('/restore', requireActiveAdmin, async (req: Request, res: Response) => {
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
    await dbHelper.transaction(async () => {
      const data = backupPayload.data;
      await dbHelper.run('SET FOREIGN_KEY_CHECKS = 0');

      // Delete child tables first, then parent tables
      const reverseTables = [...backupTables].reverse();
      for (const t of reverseTables) {
        await dbHelper.run(`DELETE FROM ${t}`);
      }

      // Insert tables in dependency order
      for (const t of backupTables) {
        const rows = data[t];
        if (Array.isArray(rows) && rows.length > 0) {
          const sample = rows[0];
          const cols = Object.keys(sample);
          const placeholders = cols.map(() => '?').join(', ');
          const sql = `INSERT INTO ${t} (${cols.map(c => `\`${c}\``).join(', ')}) VALUES (${placeholders})`;

          for (const row of rows) {
            const vals = cols.map(c => row[c]);
            await dbHelper.run(sql, vals);
          }
        }
      }

      await dbHelper.run('SET FOREIGN_KEY_CHECKS = 1');
      await dbHelper.logAudit(req.user!.id, 'RESTORE', 'SYSTEM', 1, JSON.stringify({ restoredAt: new Date().toISOString() }));
    });

    res.json({ success: true, message: 'Database successfully restored from validated backup archive.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: `Restore failed: ${err.message}` });
  }
});

export default router;
