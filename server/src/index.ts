import './config/loadEnv';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { runMigrations } from './db/schema';
import { seedInitialData } from './db/seed';
import { dbHelper } from './db/connection';

import authRoutes from './routes/auth';
import settingsRoutes from './routes/settings';
import fiscalYearsRoutes from './routes/fiscalYears';
import accountsRoutes from './routes/accounts';
import itemsRoutes from './routes/items';
import salesRoutes from './routes/sales';
import purchasesRoutes from './routes/purchases';
import vouchersRoutes from './routes/vouchers';
import reportsRoutes from './routes/reports';
import calendarRoutes from './routes/calendar';
import documentsRoutes from './routes/documents';
import financialNotesRoutes from './routes/financialNotes';
import salesConfirmationsRoutes from './routes/salesConfirmations';
import masterAdminRoutes from './routes/masterAdmin';
import businessPortalRoutes from './routes/businessPortal';
import aiAssistantRoutes from './routes/aiAssistant';
import billScanRoutes from './routes/billScan';

const app = express();
const PORT = process.env.PORT || 5000;

// Security & Middleware
app.use(cors({
  origin: true,
  credentials: true
}));
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Static uploads folder for company logo
const uploadsDir = path.resolve(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use('/uploads', express.static(uploadsDir));

// Initialize database schema and seeds
export async function initializeDatabase(): Promise<void> {
  try {
    await runMigrations();
    await seedInitialData();
  } catch (err) {
    console.error('Failed to run database migrations and seed:', err);
  }
}

initializeDatabase();

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/fiscal-years', fiscalYearsRoutes);
app.use('/api/accounts', accountsRoutes);
app.use('/api/items', itemsRoutes);
app.use('/api/sales', salesRoutes);
app.use('/api/purchases', purchasesRoutes);
app.use('/api/vouchers', vouchersRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/documents', documentsRoutes);
app.use('/api/financial-notes', financialNotesRoutes);
app.use('/api/sales-confirmations', salesConfirmationsRoutes);
app.use('/api/master', masterAdminRoutes);
app.use('/api/business', businessPortalRoutes);
app.use('/api/ai', aiAssistantRoutes);
app.use('/api/scan', billScanRoutes);

// Health check endpoint
app.get('/api/health', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    app: 'Rupandehi Smart Management (RSM)',
    company: 'New Rupandehi Books and Stationers',
    database: 'MySQL / MariaDB',
    timestamp: new Date().toISOString()
  });
});

// Database health and master counts diagnostic endpoint
app.get('/api/health/db', async (req: Request, res: Response) => {
  try {
    const userCount = (await dbHelper.get('SELECT COUNT(*) as c FROM users'))?.c ?? 0;
    const itemCount = (await dbHelper.get('SELECT COUNT(*) as c FROM items'))?.c ?? 0;
    const accountCount = (await dbHelper.get('SELECT COUNT(*) as c FROM accounts'))?.c ?? 0;
    const itemGroupCount = (await dbHelper.get('SELECT COUNT(*) as c FROM item_groups'))?.c ?? 0;
    const accountGroupCount = (await dbHelper.get('SELECT COUNT(*) as c FROM account_groups'))?.c ?? 0;
    const unitCount = (await dbHelper.get('SELECT COUNT(*) as c FROM units'))?.c ?? 0;
    const fiscalYears = await dbHelper.all('SELECT id, name FROM fiscal_years');
    const users = await dbHelper.all('SELECT id, username, email, email_verified, must_change_password FROM users');

    res.json({
      status: 'ok',
      engine: 'MySQL',
      counts: {
        items: itemCount,
        accounts: accountCount,
        itemGroups: itemGroupCount,
        accountGroups: accountGroupCount,
        units: unitCount,
        users: userCount
      },
      users,
      fiscalYears,
      timestamp: new Date().toISOString()
    });
  } catch (err: any) {
    res.status(500).json({
      status: 'error',
      error: err.message
    });
  }
});

// Diagnostic check endpoints to inspect accounts and items queries directly
app.get('/api/debug/accounts-check', async (req: Request, res: Response) => {
  try {
    const fiscalYearId = parseInt(req.query.fiscalYearId as string, 10) || 2;
    const { AccountingService } = await import('./services/accounting');
    
    let sql = `
      SELECT a.*, ag.name as group_name, ag.nature as group_nature,
        ayb.opening_balance, ayb.opening_balance_type
      FROM accounts a
      LEFT JOIN account_groups ag ON a.group_id = ag.id
      LEFT JOIN account_year_balances ayb ON ayb.account_id = a.id AND ayb.fiscal_year_id = ?
      WHERE 1=1
      ORDER BY a.name ASC
    `;
    const rows = await dbHelper.all(sql, [fiscalYearId]);
    const balanceMap = await AccountingService.getAllAccountsBalance(fiscalYearId);

    const accountsWithBalance = rows.map((acc) => {
      const bal = balanceMap.get(acc.id) || {
        balance: acc.opening_balance ? Number(acc.opening_balance) : 0,
        balanceType: (acc.opening_balance_type || 'DR') as 'DR' | 'CR',
        openingBalance: acc.opening_balance ? Number(acc.opening_balance) : 0,
        openingBalanceType: (acc.opening_balance_type || 'DR') as 'DR' | 'CR'
      };
      return {
        ...acc,
        currentBalance: bal.balance,
        currentBalanceType: bal.balanceType,
        openingBalance: bal.openingBalance,
        openingBalanceType: bal.openingBalanceType
      };
    });

    res.json({
      success: true,
      totalCount: accountsWithBalance.length,
      sampleAccounts: accountsWithBalance.slice(0, 3)
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message, stack: err.stack });
  }
});

app.get('/api/debug/items-check', async (req: Request, res: Response) => {
  try {
    const fiscalYearId = parseInt(req.query.fiscalYearId as string, 10) || 2;
    const { InventoryService } = await import('./services/inventory');
    
    let sql = `
      SELECT i.*, ig.name as group_name, u.name as unit_name, u.symbol as unit_symbol,
        iys.opening_qty, iys.opening_value, iys.opening_cost_per_unit
      FROM items i
      LEFT JOIN item_groups ig ON i.item_group_id = ig.id
      LEFT JOIN units u ON i.unit_id = u.id
      LEFT JOIN item_year_stocks iys ON iys.item_id = i.id AND iys.fiscal_year_id = ?
      WHERE 1=1
      ORDER BY i.name ASC
    `;
    const rows = await dbHelper.all(sql, [fiscalYearId]);
    const stockMap = await InventoryService.getAllItemsStock(fiscalYearId);

    const itemsWithStock = rows.map((item) => {
      const stock = stockMap.get(item.id) || {
        currentQty: Number(item.opening_qty) || 0,
        currentValue: Number(item.opening_value) || 0,
        avgCost: Number(item.opening_cost_per_unit) || 0
      };
      return {
        ...item,
        purchase_price: Number(item.purchase_price) || 0,
        selling_price: Number(item.selling_price) || 0,
        mrp: Number(item.mrp) || 0,
        currentStock: Number(stock.currentQty) || 0,
        stockValue: Number(stock.currentValue) || 0,
        avgCost: Number(stock.avgCost) || 0
      };
    });

    res.json({
      success: true,
      totalCount: itemsWithStock.length,
      sampleItems: itemsWithStock.slice(0, 3)
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message, stack: err.stack });
  }
});

// Serve frontend in production
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  // Use app.all so that any method (GET, POST, HEAD) hitting non-API paths safely returns the SPA index.html
  // without triggering browser "Confirm Form Resubmission" or 404 crashes
  app.all('*', (req: Request, res: Response) => {
    if (req.path.startsWith('/api')) {
      return res.status(404).json({ success: false, error: `API route not found: ${req.method} ${req.path}` });
    }
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

// Global Sanitized Error Handler
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  console.error('[RSM Server Error]', err.message);
  res.status(err.status || 500).json({
    success: false,
    error: process.env.NODE_ENV === 'production' 
      ? 'An unexpected operational error occurred. Please retry or contact support.' 
      : err.message
  });
});

export function startServer(port = PORT) {
  return app.listen(port, () => {
    console.log(`=======================================================`);
    console.log(` Rupandehi Smart Management (RSM) Server`);
    console.log(` Business: New Rupandehi Books and Stationers`);
    console.log(` Port: ${port}`);
    console.log(` Database: MySQL / MariaDB (Connection Pooled, UTF8MB4 Unicode)`);
    console.log(` Timezone: Asia/Kathmandu`);
    console.log(`=======================================================`);
  });
}

if (process.env.NODE_ENV !== 'test' && !process.argv.some(arg => arg.includes('test'))) {
  startServer();
}

export default app;
