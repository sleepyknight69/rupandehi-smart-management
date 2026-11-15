import { Router, Request, Response } from 'express';
import { dbHelper } from '../db/connection';
import { requireActiveAdmin } from '../middleware/auth';
import { AccountingService, roundMoney } from '../services/accounting';
import { isValidBsDate, bsToAd, adToBs } from '../services/nepaliDate';

const router = Router();

async function resolveFiscalYearId(fiscalYearId?: any): Promise<number> {
  if (fiscalYearId && !isNaN(parseInt(String(fiscalYearId), 10))) {
    return parseInt(String(fiscalYearId), 10);
  }
  const activeFy = await dbHelper.get('SELECT id FROM fiscal_years WHERE is_closed = 0 ORDER BY id DESC LIMIT 1');
  if (activeFy) return activeFy.id;
  const anyFy = await dbHelper.get('SELECT id FROM fiscal_years ORDER BY id DESC LIMIT 1');
  return anyFy ? anyFy.id : 1;
}

// Helper to compute ledger sales metrics for an account & fiscal year
export async function calculateAccountSalesMetrics(accountId: number, fiscalYearId: number) {
  const fy = await dbHelper.get('SELECT * FROM fiscal_years WHERE id = ?', [fiscalYearId]);
  if (!fy) throw new Error('Fiscal year not found');

  const account = await dbHelper.get('SELECT * FROM accounts WHERE id = ?', [accountId]);
  if (!account) throw new Error('Account not found');

  // 1. Opening balance from account_year_balances
  const obRow = await dbHelper.get(
    'SELECT opening_balance, opening_balance_type FROM account_year_balances WHERE account_id = ? AND fiscal_year_id = ?',
    [accountId, fiscalYearId]
  );
  const openingBalance = obRow ? roundMoney(obRow.opening_balance) : 0;
  const openingBalanceType = (obRow ? obRow.opening_balance_type : 'DR') as 'DR' | 'CR';

  // 2. Gross Sales for this customer in this fiscal year
  const grossSalesRow = await dbHelper.get(
    `SELECT COALESCE(SUM(total_amount), 0) as total
     FROM sales_invoices
     WHERE customer_account_id = ? AND fiscal_year_id = ? AND status = 'POSTED'`,
    [accountId, fiscalYearId]
  );
  const grossSales = roundMoney(grossSalesRow?.total || 0);

  // 3. Sales Returns for this customer in this fiscal year
  const returnsRow = await dbHelper.get(
    `SELECT COALESCE(SUM(total_amount), 0) as total
     FROM sales_returns
     WHERE customer_account_id = ? AND fiscal_year_id = ? AND status = 'POSTED'`,
    [accountId, fiscalYearId]
  );
  const salesReturns = roundMoney(returnsRow?.total || 0);

  // 4. Sales Adjustments (Credit notes linked directly to sales invoices)
  const cnAdjustmentsRow = await dbHelper.get(
    `SELECT COALESCE(SUM(total_amount), 0) as total
     FROM financial_notes
     WHERE party_account_id = ? AND fiscal_year_id = ? AND note_type = 'CREDIT_NOTE' 
       AND status = 'POSTED' AND related_document_type = 'SALES_INVOICE'`,
    [accountId, fiscalYearId]
  );
  const salesAdjustments = roundMoney(cnAdjustmentsRow?.total || 0);

  // Net Sales: Gross sales less returns and sales adjustments (Payments DO NOT reduce this)
  const netSales = Math.max(0, roundMoney(grossSales - salesReturns - salesAdjustments));

  // 5. Closing balance from double-entry ledger
  const bal = await AccountingService.getAccountBalance(accountId, fiscalYearId);
  const closingBalance = roundMoney(bal.balance);
  const closingBalanceType = bal.balanceType;

  return {
    account: {
      id: account.id,
      name: account.name,
      code: account.code,
      address: account.address || '',
      pan: account.pan_number || '',
      phone: account.phone || ''
    },
    fiscalYear: {
      id: fy.id,
      name: fy.name,
      startDateBs: fy.start_date_bs,
      endDateBs: fy.end_date_bs,
      startDateAd: fy.start_date_ad,
      endDateAd: fy.end_date_ad
    },
    openingBalance,
    openingBalanceType,
    grossSales,
    salesReturns,
    salesAdjustments,
    netSales,
    closingBalance,
    closingBalanceType
  };
}

// Factory Default Template Content
export const FACTORY_DEFAULT_TEMPLATE = {
  name: 'Standard Audit & Balance Confirmation (English)',
  language: 'en',
  is_default: 1,
  title: 'TRANSACTION & BALANCE CONFIRMATION',
  subject: 'Transaction & Balance Confirmation for the F/Y {fiscal_year}.',
  greeting: 'Dear Sir/Madam,',
  body_paragraphs: [
    'In connection with the audit of our financial statements for the fiscal year {fiscal_year}, we request you to kindly confirm the correctness of the transactions and balance of your account as per our books of account detailed below:',
    'Please examine the balance and transactions carefully. If the details stated above agree with your books of account, kindly sign and return this confirmation letter affixed with your official company seal/stamp.',
    'If you find any discrepancy or difference in the figures, please note details of the difference on this letter or attach an account reconciliation statement.'
  ],
  table_labels: {
    opening_balance: '1. Opening Balance as on {fy_start}',
    net_sales: '2. Net Sales during the F/Y {fiscal_year}',
    closing_balance: '3. Closing Balance as on {fy_end}'
  },
  closing_message: 'Thanking you for your continued cooperation and support.',
  signoff_text: 'Yours faithfully,',
  signatory_label: 'Authorized Signatory',
  seal_label: 'Company Seal / Stamp',
  confirmation_footer_text: 'CUSTOMER\'S CONFIRMATION & VERIFICATION\nWe hereby confirm that the above stated transactions and closing balance for the F/Y {fiscal_year} agree with our records.\n(Discrepancy, if any: ____________________________________________________________________)\n\nCustomer Signature & Seal: __________________________     Date: _________________________'
};

// ==========================================
// 1. GET /api/sales-confirmations (List & History)
// ==========================================
router.get('/', requireActiveAdmin, async (req: Request, res: Response) => {
  const fiscalYearId = req.query.fiscalYearId ? parseInt(req.query.fiscalYearId as string, 10) : null;
  const search = (req.query.search as string || '').trim().toLowerCase();
  const status = req.query.status as string;
  const startDate = req.query.startDate as string;
  const endDate = req.query.endDate as string;

  let sql = `
    SELECT 
      sc.*,
      fy.name as fiscal_year_name,
      a.code as account_code,
      u.username as created_by_name
    FROM sales_confirmations sc
    JOIN fiscal_years fy ON sc.fiscal_year_id = fy.id
    JOIN accounts a ON sc.account_id = a.id
    LEFT JOIN users u ON sc.created_by = u.id
    WHERE (sc.business_id = ? OR sc.business_id IS NULL)
  `;
  const businessId = req.businessId || 'BIZ-0001';
  const params: any[] = [businessId];

  if (fiscalYearId && !isNaN(fiscalYearId)) {
    sql += ' AND sc.fiscal_year_id = ?';
    params.push(fiscalYearId);
  }

  if (status) {
    sql += ' AND sc.status = ?';
    params.push(status);
  }

  if (startDate) {
    sql += ' AND sc.date_ad >= ?';
    params.push(startDate);
  }

  if (endDate) {
    sql += ' AND sc.date_ad <= ?';
    params.push(endDate);
  }

  if (search) {
    sql += ` AND (
      LOWER(sc.confirmation_number) LIKE ?
      OR LOWER(sc.customer_name) LIKE ?
      OR LOWER(COALESCE(sc.customer_pan, '')) LIKE ?
      OR LOWER(a.code) LIKE ?
    )`;
    const wildcard = `%${search}%`;
    params.push(wildcard, wildcard, wildcard, wildcard);
  }

  sql += ' ORDER BY sc.date_ad DESC, sc.id DESC';

  const rows = await dbHelper.all(sql, params);
  const confirmations = rows.map((row: any) => {
    let parsedTemplate = null;
    try {
      parsedTemplate = JSON.parse(row.template_snapshot);
    } catch {}
    return {
      ...row,
      template: parsedTemplate
    };
  });

  res.json({ success: true, confirmations });
});

// ==========================================
// 2. GET /api/sales-confirmations/defaults
// ==========================================
router.get('/defaults', requireActiveAdmin, async (req: Request, res: Response) => {
  // Last used fiscal year in sales_confirmations, or active fiscal year
  const lastConf = await dbHelper.get(
    'SELECT fiscal_year_id FROM sales_confirmations ORDER BY id DESC LIMIT 1'
  );

  let defaultFiscalYearId: number;
  if (lastConf && lastConf.fiscal_year_id) {
    defaultFiscalYearId = lastConf.fiscal_year_id;
  } else {
    defaultFiscalYearId = await resolveFiscalYearId();
  }

  // Get active default template
  let tmplRow = await dbHelper.get(
    'SELECT * FROM sales_confirmation_templates WHERE is_default = 1 LIMIT 1'
  );
  if (!tmplRow) {
    tmplRow = await dbHelper.get(
      'SELECT * FROM sales_confirmation_templates ORDER BY id ASC LIMIT 1'
    );
  }

  let defaultTemplate: any = null;
  if (tmplRow) {
    try {
      defaultTemplate = {
        ...tmplRow,
        body_paragraphs: JSON.parse(tmplRow.body_paragraphs),
        table_labels: JSON.parse(tmplRow.table_labels)
      };
    } catch {
      defaultTemplate = tmplRow;
    }
  } else {
    defaultTemplate = FACTORY_DEFAULT_TEMPLATE;
  }

  // Business settings
  const businessId = req.businessId || 'BIZ-0001';
  let settings = await dbHelper.get(
    'SELECT business_name, short_name, address, pan_number, phone, email FROM business_settings WHERE business_id = ?',
    [businessId]
  );
  if (!settings) {
    settings = await dbHelper.get('SELECT business_name, short_name, address, pan_number, phone, email FROM business_settings WHERE id = 1');
  }

  res.json({
    success: true,
    defaultFiscalYearId,
    defaultTemplate,
    businessSettings: settings || {
      business_name: 'Business',
      address: '',
      pan_number: '',
      phone: ''
    }
  });
});

// ==========================================
// 3. GET /api/sales-confirmations/account-summary
// ==========================================
router.get('/account-summary', requireActiveAdmin, async (req: Request, res: Response) => {
  const accountId = parseInt(req.query.accountId as string, 10);
  const fiscalYearId = await resolveFiscalYearId(req.query.fiscalYearId);

  if (!accountId || isNaN(accountId)) {
    res.status(400).json({ success: false, error: 'A valid accountId is required.' });
    return;
  }

  try {
    const summary = await calculateAccountSalesMetrics(accountId, fiscalYearId);
    res.json({ success: true, summary });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message || 'Unable to compute account metrics.' });
  }
});

// ==========================================
// 4. GET /api/sales-confirmations/next-number
// ==========================================
router.get('/next-number', requireActiveAdmin, async (req: Request, res: Response) => {
  const fiscalYearId = await resolveFiscalYearId(req.query.fiscalYearId);
  const nextNumber = await AccountingService.generateDocumentNumber(
    'SC',
    fiscalYearId,
    'sales_confirmations',
    'confirmation_number'
  );

  res.json({ success: true, nextNumber, fiscalYearId });
});

// ==========================================
// 5. GET /api/sales-confirmations/templates
// ==========================================
router.get('/templates', requireActiveAdmin, async (req: Request, res: Response) => {
  const rows = await dbHelper.all('SELECT * FROM sales_confirmation_templates ORDER BY is_default DESC, id ASC');
  const templates = rows.map((tmpl: any) => {
    try {
      return {
        ...tmpl,
        body_paragraphs: JSON.parse(tmpl.body_paragraphs),
        table_labels: JSON.parse(tmpl.table_labels)
      };
    } catch {
      return tmpl;
    }
  });

  res.json({ success: true, templates });
});

// ==========================================
// 6. POST /api/sales-confirmations/templates
// ==========================================
router.post('/templates', requireActiveAdmin, async (req: Request, res: Response) => {
  const {
    id,
    name,
    language = 'en',
    is_default = false,
    title,
    subject,
    greeting,
    body_paragraphs,
    table_labels,
    closing_message,
    signoff_text,
    signatory_label,
    seal_label,
    confirmation_footer_text
  } = req.body;

  if (!name || !subject || !greeting || !body_paragraphs || !table_labels) {
    res.status(400).json({ success: false, error: 'All core template fields are required.' });
    return;
  }

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const bodyJson = typeof body_paragraphs === 'string' ? body_paragraphs : JSON.stringify(body_paragraphs);
  const tableJson = typeof table_labels === 'string' ? table_labels : JSON.stringify(table_labels);

  try {
    await dbHelper.transaction(async () => {
      if (is_default) {
        await dbHelper.run('UPDATE sales_confirmation_templates SET is_default = 0');
      }

      if (id && !isNaN(parseInt(String(id), 10))) {
        // Update existing template
        await dbHelper.run(
          `UPDATE sales_confirmation_templates SET
             name = ?, language = ?, is_default = ?, title = ?, subject = ?, greeting = ?,
             body_paragraphs = ?, table_labels = ?, closing_message = ?, signoff_text = ?,
             signatory_label = ?, seal_label = ?, confirmation_footer_text = ?, updated_at = ?
           WHERE id = ?`,
          [
            name.trim(),
            language,
            is_default ? 1 : 0,
            title || 'TRANSACTION & BALANCE CONFIRMATION',
            subject.trim(),
            greeting.trim(),
            bodyJson,
            tableJson,
            closing_message || '',
            signoff_text || 'Yours faithfully,',
            signatory_label || 'Authorized Signatory',
            seal_label || 'Company Seal / Stamp',
            confirmation_footer_text || null,
            now,
            parseInt(String(id), 10)
          ]
        );
      } else {
        // Create new template
        await dbHelper.run(
          `INSERT INTO sales_confirmation_templates (
             name, language, is_default, title, subject, greeting,
             body_paragraphs, table_labels, closing_message, signoff_text,
             signatory_label, seal_label, confirmation_footer_text, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            name.trim(),
            language,
            is_default ? 1 : 0,
            title || 'TRANSACTION & BALANCE CONFIRMATION',
            subject.trim(),
            greeting.trim(),
            bodyJson,
            tableJson,
            closing_message || '',
            signoff_text || 'Yours faithfully,',
            signatory_label || 'Authorized Signatory',
            seal_label || 'Company Seal / Stamp',
            confirmation_footer_text || null,
            now,
            now
          ]
        );
      }
    });

    res.json({ success: true, message: 'Template saved successfully.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || 'Failed to save template.' });
  }
});

// ==========================================
// 7. POST /api/sales-confirmations/templates/restore-default
// ==========================================
router.post('/templates/restore-default', requireActiveAdmin, async (req: Request, res: Response) => {
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  try {
    await dbHelper.transaction(async () => {
      await dbHelper.run('UPDATE sales_confirmation_templates SET is_default = 0');
      
      const existing = await dbHelper.get(
        "SELECT id FROM sales_confirmation_templates WHERE name LIKE '%Standard Audit%' LIMIT 1"
      );

      if (existing) {
        await dbHelper.run(
          `UPDATE sales_confirmation_templates SET
             is_default = 1,
             title = ?, subject = ?, greeting = ?, body_paragraphs = ?, table_labels = ?,
             closing_message = ?, signoff_text = ?, signatory_label = ?, seal_label = ?,
             confirmation_footer_text = ?, updated_at = ?
           WHERE id = ?`,
          [
            FACTORY_DEFAULT_TEMPLATE.title,
            FACTORY_DEFAULT_TEMPLATE.subject,
            FACTORY_DEFAULT_TEMPLATE.greeting,
            JSON.stringify(FACTORY_DEFAULT_TEMPLATE.body_paragraphs),
            JSON.stringify(FACTORY_DEFAULT_TEMPLATE.table_labels),
            FACTORY_DEFAULT_TEMPLATE.closing_message,
            FACTORY_DEFAULT_TEMPLATE.signoff_text,
            FACTORY_DEFAULT_TEMPLATE.signatory_label,
            FACTORY_DEFAULT_TEMPLATE.seal_label,
            FACTORY_DEFAULT_TEMPLATE.confirmation_footer_text,
            now,
            existing.id
          ]
        );
      } else {
        await dbHelper.run(
          `INSERT INTO sales_confirmation_templates (
             name, language, is_default, title, subject, greeting,
             body_paragraphs, table_labels, closing_message, signoff_text,
             signatory_label, seal_label, confirmation_footer_text, created_at, updated_at
           ) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            FACTORY_DEFAULT_TEMPLATE.name,
            FACTORY_DEFAULT_TEMPLATE.language,
            FACTORY_DEFAULT_TEMPLATE.title,
            FACTORY_DEFAULT_TEMPLATE.subject,
            FACTORY_DEFAULT_TEMPLATE.greeting,
            JSON.stringify(FACTORY_DEFAULT_TEMPLATE.body_paragraphs),
            JSON.stringify(FACTORY_DEFAULT_TEMPLATE.table_labels),
            FACTORY_DEFAULT_TEMPLATE.closing_message,
            FACTORY_DEFAULT_TEMPLATE.signoff_text,
            FACTORY_DEFAULT_TEMPLATE.signatory_label,
            FACTORY_DEFAULT_TEMPLATE.seal_label,
            FACTORY_DEFAULT_TEMPLATE.confirmation_footer_text,
            now,
            now
          ]
        );
      }
    });

    res.json({
      success: true,
      message: 'Original default template restored successfully.',
      defaultTemplate: FACTORY_DEFAULT_TEMPLATE
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || 'Failed to restore original template.' });
  }
});

// ==========================================
// 8. GET /api/sales-confirmations/:id
// ==========================================
router.get('/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const conf = await dbHelper.get(
    `SELECT sc.*, fy.name as fiscal_year_name, a.code as account_code, u.username as created_by_name
     FROM sales_confirmations sc
     JOIN fiscal_years fy ON sc.fiscal_year_id = fy.id
     JOIN accounts a ON sc.account_id = a.id
     LEFT JOIN users u ON sc.created_by = u.id
     WHERE sc.id = ?`,
    [id]
  );

  if (!conf) {
    res.status(404).json({ success: false, error: 'Sales confirmation record not found.' });
    return;
  }

  let template = null;
  try {
    template = JSON.parse(conf.template_snapshot);
  } catch {
    template = FACTORY_DEFAULT_TEMPLATE;
  }

  // Get current live ledger values for comparison
  let liveSummary = null;
  try {
    liveSummary = await calculateAccountSalesMetrics(conf.account_id, conf.fiscal_year_id);
  } catch {}

  res.json({
    success: true,
    confirmation: {
      ...conf,
      template
    },
    liveSummary
  });
});

// ==========================================
// 9. POST /api/sales-confirmations (Create & Save)
// ==========================================
router.post('/', requireActiveAdmin, async (req: Request, res: Response) => {
  const {
    confirmationNumber,
    fiscalYearId,
    accountId,
    dateAd,
    dateBs,
    customerName,
    customerAddress,
    customerPan,
    customerPhone,
    openingBalance,
    openingBalanceType = 'DR',
    netSales,
    closingBalance,
    closingBalanceType = 'DR',
    template,
    notes,
    status = 'SAVED'
  } = req.body;

  const resolvedFyId = await resolveFiscalYearId(fiscalYearId);
  const accId = parseInt(String(accountId), 10);

  if (!accId || isNaN(accId) || !customerName) {
    res.status(400).json({ success: false, error: 'Customer account and name are required.' });
    return;
  }

  // Date resolution
  let finalDateAd = dateAd;
  let finalDateBs = dateBs;
  if (!finalDateBs && finalDateAd) {
    finalDateBs = adToBs(finalDateAd);
  } else if (!finalDateAd && finalDateBs) {
    finalDateAd = bsToAd(finalDateBs);
  }

  if (!finalDateBs || !isValidBsDate(finalDateBs)) {
    res.status(400).json({ success: false, error: 'A valid Bikram Sambat date is required.' });
    return;
  }

  // Voucher / Confirmation number
  const finalConfNumber = (confirmationNumber && confirmationNumber.trim())
    || await AccountingService.generateDocumentNumber('SC', resolvedFyId, 'sales_confirmations', 'confirmation_number');

  // Prevent duplicate confirmation number in the same fiscal year
  const existingNum = await dbHelper.get(
    'SELECT id FROM sales_confirmations WHERE fiscal_year_id = ? AND confirmation_number = ?',
    [resolvedFyId, finalConfNumber]
  );
  if (existingNum) {
    res.status(400).json({
      success: false,
      error: `Confirmation number '${finalConfNumber}' already exists for this fiscal year.`
    });
    return;
  }

  // Compute live ledger metrics for audit & comparison
  let ledgerMetrics: any = null;
  try {
    ledgerMetrics = await calculateAccountSalesMetrics(accId, resolvedFyId);
  } catch {}

  const ledgerOp = ledgerMetrics?.openingBalance || 0;
  const ledgerOpType = ledgerMetrics?.openingBalanceType || 'DR';
  const ledgerSales = ledgerMetrics?.netSales || 0;
  const ledgerCl = ledgerMetrics?.closingBalance || 0;
  const ledgerClType = ledgerMetrics?.closingBalanceType || 'DR';

  const docOp = roundMoney(parseFloat(String(openingBalance)) || 0);
  const docSales = roundMoney(parseFloat(String(netSales)) || 0);
  const docCl = roundMoney(parseFloat(String(closingBalance)) || 0);

  const isManualOverride = (
    Math.abs(docOp - ledgerOp) > 0.001 ||
    openingBalanceType !== ledgerOpType ||
    Math.abs(docSales - ledgerSales) > 0.001 ||
    Math.abs(docCl - ledgerCl) > 0.001 ||
    closingBalanceType !== ledgerClType
  ) ? 1 : 0;

  const templateSnapshot = typeof template === 'string'
    ? template
    : JSON.stringify(template || FACTORY_DEFAULT_TEMPLATE);

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');

  try {
    let createdId = 0;
    const businessId = req.businessId || 'BIZ-0001';
    await dbHelper.transaction(async () => {
      const resRun = await dbHelper.run(
        `INSERT INTO sales_confirmations (
           business_id, confirmation_number, fiscal_year_id, account_id, date_ad, date_bs,
           customer_name, customer_address, customer_pan, customer_phone,
           opening_balance, opening_balance_type, net_sales, closing_balance, closing_balance_type,
           ledger_opening_balance, ledger_opening_balance_type, ledger_net_sales,
           ledger_closing_balance, ledger_closing_balance_type, is_manual_override,
           template_snapshot, status, notes, created_by, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          businessId,
          finalConfNumber,
          resolvedFyId,
          accId,
          finalDateAd,
          finalDateBs,
          customerName.trim(),
          customerAddress ? customerAddress.trim() : null,
          customerPan ? customerPan.trim() : null,
          customerPhone ? customerPhone.trim() : null,
          docOp,
          openingBalanceType,
          docSales,
          docCl,
          closingBalanceType,
          ledgerOp,
          ledgerOpType,
          ledgerSales,
          ledgerCl,
          ledgerClType,
          isManualOverride,
          templateSnapshot,
          status,
          notes ? notes.trim() : null,
          req.user!.id,
          now,
          now
        ]
      );

      createdId = Number(resRun.lastInsertRowid);

      await dbHelper.logAudit(
        req.user!.id,
        'CREATE',
        'SALES_CONFIRMATION',
        createdId,
        JSON.stringify({
          confirmationNumber: finalConfNumber,
          customerName,
          closingBalance: docCl,
          isManualOverride
        }),
        req.ip || null
      );
    });

    res.json({
      success: true,
      message: 'Sales confirmation saved successfully.',
      id: createdId,
      confirmationNumber: finalConfNumber
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || 'Failed to save sales confirmation.' });
  }
});

// ==========================================
// 10. PUT /api/sales-confirmations/:id (Edit & Update)
// ==========================================
router.put('/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const existing = await dbHelper.get('SELECT * FROM sales_confirmations WHERE id = ?', [id]);

  if (!existing) {
    res.status(404).json({ success: false, error: 'Sales confirmation not found.' });
    return;
  }

  const {
    dateAd = existing.date_ad,
    dateBs = existing.date_bs,
    customerName = existing.customer_name,
    customerAddress = existing.customer_address,
    customerPan = existing.customer_pan,
    customerPhone = existing.customer_phone,
    openingBalance = existing.opening_balance,
    openingBalanceType = existing.opening_balance_type,
    netSales = existing.net_sales,
    closingBalance = existing.closing_balance,
    closingBalanceType = existing.closing_balance_type,
    template,
    notes,
    status = existing.status
  } = req.body;

  const docOp = roundMoney(parseFloat(String(openingBalance)) || 0);
  const docSales = roundMoney(parseFloat(String(netSales)) || 0);
  const docCl = roundMoney(parseFloat(String(closingBalance)) || 0);

  const isManualOverride = (
    Math.abs(docOp - existing.ledger_opening_balance) > 0.001 ||
    openingBalanceType !== existing.ledger_opening_balance_type ||
    Math.abs(docSales - existing.ledger_net_sales) > 0.001 ||
    Math.abs(docCl - existing.ledger_closing_balance) > 0.001 ||
    closingBalanceType !== existing.ledger_closing_balance_type
  ) ? 1 : 0;

  const templateSnapshot = template
    ? (typeof template === 'string' ? template : JSON.stringify(template))
    : existing.template_snapshot;

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');

  try {
    await dbHelper.run(
      `UPDATE sales_confirmations SET
         date_ad = ?, date_bs = ?, customer_name = ?, customer_address = ?, customer_pan = ?, customer_phone = ?,
         opening_balance = ?, opening_balance_type = ?, net_sales = ?, closing_balance = ?, closing_balance_type = ?,
         is_manual_override = ?, template_snapshot = ?, status = ?, notes = ?, updated_at = ?
       WHERE id = ?`,
      [
        dateAd,
        dateBs,
        customerName.trim(),
        customerAddress ? customerAddress.trim() : null,
        customerPan ? customerPan.trim() : null,
        customerPhone ? customerPhone.trim() : null,
        docOp,
        openingBalanceType,
        docSales,
        docCl,
        closingBalanceType,
        isManualOverride,
        templateSnapshot,
        status,
        notes !== undefined ? (notes ? notes.trim() : null) : existing.notes,
        now,
        id
      ]
    );

    await dbHelper.logAudit(
      req.user!.id,
      'UPDATE',
      'SALES_CONFIRMATION',
      id,
      JSON.stringify({ customerName, closingBalance: docCl }),
      req.ip || null
    );

    res.json({ success: true, message: 'Sales confirmation updated successfully.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || 'Failed to update sales confirmation.' });
  }
});

// ==========================================
// 11. DELETE /api/sales-confirmations/:id
// ==========================================
router.delete('/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const existing = await dbHelper.get('SELECT id, confirmation_number FROM sales_confirmations WHERE id = ?', [id]);

  if (!existing) {
    res.status(404).json({ success: false, error: 'Sales confirmation not found.' });
    return;
  }

  try {
    await dbHelper.run('DELETE FROM sales_confirmations WHERE id = ?', [id]);
    await dbHelper.logAudit(
      req.user!.id,
      'DELETE',
      'SALES_CONFIRMATION',
      id,
      JSON.stringify({ confirmationNumber: existing.confirmation_number }),
      req.ip || null
    );
    res.json({ success: true, message: 'Sales confirmation deleted.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || 'Failed to delete confirmation.' });
  }
});

export default router;
