import path from 'path';
import fs from 'fs';
import { dbHelper, closeDatabase } from '../db/connection';
import { runMigrations } from '../db/schema';

// Load Node.js SQLite dynamically
const { DatabaseSync } = (process as any).getBuiltinModule 
  ? (process as any).getBuiltinModule('node:sqlite') 
  : require('node:sqlite');

export async function migrateSqliteToMysql(): Promise<void> {
  console.log('===========================================================');
  console.log(' RSM Migration: SQLite (rsm.db) -> MySQL (rsm_db)');
  console.log('===========================================================');

  const sqlitePath = process.env.SQLITE_DB_PATH || path.resolve(__dirname, '../../data/rsm.db');
  if (!fs.existsSync(sqlitePath)) {
    console.log(`No SQLite database found at ${sqlitePath}. Migration skipped.`);
    return;
  }

  console.log(`Source SQLite Database: ${sqlitePath}`);
  const sqliteDb = new DatabaseSync(sqlitePath);

  console.log('Running MySQL schema migrations...');
  await runMigrations();

  const tablesToMigrate = [
    'users',
    'password_resets',
    'email_verifications',
    'sessions',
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
    'audit_logs',
    'email_logs',
    'calendar_events',
    'business_documents',
    'financial_notes',
    'financial_note_lines',
    'financial_note_history',
    'sales_confirmation_templates',
    'sales_confirmations'
  ];

  await dbHelper.exec('SET FOREIGN_KEY_CHECKS = 0;');

  const summary: Array<{ table: string; sqliteRows: number; mysqlRows: number; status: string }> = [];

  for (const table of tablesToMigrate) {
    try {
      // Check if table exists in SQLite
      const tableExists = sqliteDb.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name = ?").get(table);
      if (!tableExists) {
        continue;
      }

      const sqliteRows = sqliteDb.prepare(`SELECT * FROM ${table}`).all() as any[];
      if (sqliteRows.length === 0) {
        const myCountRow = await dbHelper.get<{ c: number }>(`SELECT COUNT(*) as c FROM \`${table}\``);
        summary.push({
          table,
          sqliteRows: 0,
          mysqlRows: myCountRow?.c || 0,
          status: 'EMPTY'
        });
        continue;
      }

      // Truncate existing rows in MySQL table to prevent duplicate key errors during migration
      await dbHelper.exec(`DELETE FROM \`${table}\`;`);

      const columns = Object.keys(sqliteRows[0]);
      const columnList = columns.map(c => `\`${c}\``).join(', ');
      const placeholders = columns.map(() => '?').join(', ');
      const insertSql = `INSERT INTO \`${table}\` (${columnList}) VALUES (${placeholders})`;

      // Insert in chunks of 100 for maximum performance
      const chunkSize = 100;
      for (let i = 0; i < sqliteRows.length; i += chunkSize) {
        const chunk = sqliteRows.slice(i, i + chunkSize);
        for (const row of chunk) {
          const values = columns.map(c => {
            const val = row[c];
            return val === undefined ? null : val;
          });
          await dbHelper.run(insertSql, values);
        }
      }

      const myCount = await dbHelper.get<{ c: number }>(`SELECT COUNT(*) as c FROM \`${table}\``);
      const rowCount = myCount?.c || 0;

      summary.push({
        table,
        sqliteRows: sqliteRows.length,
        mysqlRows: rowCount,
        status: sqliteRows.length === rowCount ? 'SUCCESS' : 'MISMATCH'
      });
    } catch (err: any) {
      console.error(`Error migrating table ${table}:`, err.message);
      summary.push({
        table,
        sqliteRows: 0,
        mysqlRows: 0,
        status: `ERROR: ${err.message}`
      });
    }
  }

  await dbHelper.exec('SET FOREIGN_KEY_CHECKS = 1;');

  console.log('\n--- MIGRATION SUMMARY ---');
  console.table(summary);

  const errors = summary.filter(s => s.status.startsWith('ERROR') || s.status === 'MISMATCH');
  if (errors.length > 0) {
    console.error(`\nMigration completed with ${errors.length} issue(s). Review summary above.`);
  } else {
    console.log('\nAll tables successfully migrated from SQLite to MySQL with 100% integrity!');
  }
}

if (require.main === module || process.argv[1]?.includes('migrateSqliteToMysql')) {
  migrateSqliteToMysql()
    .then(() => closeDatabase())
    .then(() => process.exit(0))
    .catch(err => {
      console.error('Fatal migration failure:', err);
      process.exit(1);
    });
}
