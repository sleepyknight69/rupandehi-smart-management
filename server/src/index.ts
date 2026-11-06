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

// Serve frontend in production
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req: Request, res: Response) => {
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
