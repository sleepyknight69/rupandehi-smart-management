import { Router, Request, Response } from 'express';
import { dbHelper } from '../db/connection';
import { requireActiveAdmin } from '../middleware/auth';
import { AccountingService, roundMoney } from '../services/accounting';
import { InventoryService } from '../services/inventory';
import { generateCsv, generateXlsx } from '../services/exporter';
import { EmailService } from '../services/email';

const router = Router();

async function getTargetFiscalYearId(queryVal: any): Promise<number> {
  let fyId = parseInt(queryVal as string, 10);
  if (!fyId || isNaN(fyId)) {
    const activeFy = await dbHelper.get('SELECT id FROM fiscal_years WHERE is_closed = 0 ORDER BY id DESC LIMIT 1');
    fyId = activeFy ? activeFy.id : 1;
  }
  return fyId;
}

// ==========================================
// OVERVIEW DASHBOARD
// ==========================================

// GET /api/reports/overview
router.get('/overview', requireActiveAdmin, async (req: Request, res: Response) => {
  const businessId = req.businessId || 'BIZ-0001';
  const fiscalYearId = await getTargetFiscalYearId(req.query.fiscalYearId);
  const startDate = req.query.startDate as string;
  const endDate = req.query.endDate as string;

  // 1. Sales metrics
  let salesSql = "SELECT COALESCE(SUM(total_amount), 0) as total, COUNT(*) as count FROM sales_invoices WHERE fiscal_year_id = ? AND (business_id = ? OR business_id IS NULL) AND status = 'POSTED'";
  const salesParams: any[] = [fiscalYearId, businessId];
  if (startDate) { salesSql += ' AND date_ad >= ?'; salesParams.push(startDate); }
  if (endDate) { salesSql += ' AND date_ad <= ?'; salesParams.push(endDate); }
  const salesRow = await dbHelper.get(salesSql, salesParams);

  // 2. Purchases metrics
  let purSql = "SELECT COALESCE(SUM(total_amount), 0) as total, COUNT(*) as count FROM purchase_invoices WHERE fiscal_year_id = ? AND (business_id = ? OR business_id IS NULL) AND status = 'POSTED'";
  const purParams: any[] = [fiscalYearId, businessId];
  if (startDate) { purSql += ' AND date_ad >= ?'; purParams.push(startDate); }
  if (endDate) { purSql += ' AND date_ad <= ?'; purParams.push(endDate); }
  const purRow = await dbHelper.get(purSql, purParams);

  // 3. Customer Receivables: Sum outstanding balances of all posted sales invoices
  const recRow = await dbHelper.get(
    "SELECT COALESCE(SUM(outstanding_balance), 0) as total FROM sales_invoices WHERE fiscal_year_id = ? AND (business_id = ? OR business_id IS NULL) AND status = 'POSTED'",
    [fiscalYearId, businessId]
  );

  // 4. Supplier Payables: Sum outstanding balances of all posted purchase invoices
  const payRow = await dbHelper.get(
    "SELECT COALESCE(SUM(outstanding_balance), 0) as total FROM purchase_invoices WHERE fiscal_year_id = ? AND (business_id = ? OR business_id IS NULL) AND status = 'POSTED'",
    [fiscalYearId, businessId]
  );

  // 5. Total Stock Quantity & Valuation across all active items
  const stockMap = await InventoryService.getAllItemsStock(fiscalYearId);
  const items = await dbHelper.all('SELECT id, name, code FROM items WHERE is_active = 1');
  let totalStockQty = 0;
  let totalStockValue = 0;
  for (const itm of items) {
    const s = stockMap.get(itm.id) || { currentQty: 0, currentValue: 0 };
    totalStockQty += s.currentQty;
    totalStockValue += s.currentValue;
  }

  // 6. Recent documents
  const recentSales = await dbHelper.all(
    `SELECT s.id, s.invoice_number as doc_number, s.date_bs, s.total_amount, s.status, c.name as party_name, 'SALE' as type
     FROM sales_invoices s
     JOIN accounts c ON s.customer_account_id = c.id
     WHERE s.fiscal_year_id = ?
     ORDER BY s.date_ad DESC, s.id DESC LIMIT 5`,
    [fiscalYearId]
  );

  const recentPurchases = await dbHelper.all(
    `SELECT p.id, p.purchase_number as doc_number, p.date_bs, p.total_amount, p.status, s.name as party_name, 'PURCHASE' as type
     FROM purchase_invoices p
     JOIN accounts s ON p.supplier_account_id = s.id
     WHERE p.fiscal_year_id = ?
     ORDER BY p.date_ad DESC, p.id DESC LIMIT 5`,
    [fiscalYearId]
  );

  const recentVouchers = await dbHelper.all(
    `SELECT v.id, v.voucher_number as doc_number, v.date_bs, v.amount as total_amount, v.status, p.name as party_name, v.voucher_type as type
     FROM vouchers v
     JOIN accounts p ON v.party_account_id = p.id
     WHERE v.fiscal_year_id = ?
     ORDER BY v.date_ad DESC, v.id DESC LIMIT 5`,
    [fiscalYearId]
  );

  const recentSalesReturns = await dbHelper.all(
    `SELECT sr.id, sr.return_number as doc_number, sr.date_bs, sr.total_amount, sr.status, c.name as party_name, 'SALES_RETURN' as type
     FROM sales_returns sr
     JOIN accounts c ON sr.customer_account_id = c.id
     WHERE sr.fiscal_year_id = ?
     ORDER BY sr.date_ad DESC, sr.id DESC LIMIT 5`,
    [fiscalYearId]
  );

  const recentPurchaseReturns = await dbHelper.all(
    `SELECT pr.id, pr.return_number as doc_number, pr.date_bs, pr.total_amount, pr.status, s.name as party_name, 'PURCHASE_RETURN' as type
     FROM purchase_returns pr
     JOIN accounts s ON pr.supplier_account_id = s.id
     WHERE pr.fiscal_year_id = ?
     ORDER BY pr.date_ad DESC, pr.id DESC LIMIT 5`,
    [fiscalYearId]
  );

  // 7. Cash & Bank Liquidity (Total cash in hand and in bank)
  const cashAccounts = await dbHelper.all(
    `SELECT a.id, a.name FROM accounts a
     JOIN account_groups ag ON a.group_id = ag.id
     WHERE LOWER(ag.name) LIKE '%cash%' OR LOWER(ag.name) LIKE '%bank%'`
  );
  let cashBankLiquidity = 0;
  for (const ca of cashAccounts) {
    const bal = await AccountingService.getAccountBalance(ca.id, fiscalYearId);
    if (bal.balanceType === 'DR') {
      cashBankLiquidity += bal.balance;
    } else {
      cashBankLiquidity -= bal.balance;
    }
  }

  // 8. Monthly Trends for Chart (Sales vs Purchases across the year)
  const monthlySales = await dbHelper.all(
    `SELECT substr(date_bs, 1, 7) as month_bs, ANY_VALUE(substr(date_ad, 1, 7)) as month_ad,
       COALESCE(SUM(total_amount), 0) as sales_total
     FROM sales_invoices
     WHERE fiscal_year_id = ? AND status = 'POSTED'
     GROUP BY substr(date_bs, 1, 7)
     ORDER BY month_bs ASC LIMIT 12`,
    [fiscalYearId]
  );

  const monthlyPurchases = await dbHelper.all(
    `SELECT substr(date_bs, 1, 7) as month_bs, ANY_VALUE(substr(date_ad, 1, 7)) as month_ad,
       COALESCE(SUM(total_amount), 0) as purchase_total
     FROM purchase_invoices
     WHERE fiscal_year_id = ? AND status = 'POSTED'
     GROUP BY substr(date_bs, 1, 7)
     ORDER BY month_bs ASC LIMIT 12`,
    [fiscalYearId]
  );

  const salesMap = new Map<string, { label: string; total: number }>();
  monthlySales.forEach((s: any) => {
    const key = s.month_bs || s.month_ad;
    salesMap.set(key, { label: s.month_bs || s.month_ad, total: s.sales_total });
  });

  const purchaseMap = new Map<string, { label: string; total: number }>();
  monthlyPurchases.forEach((p: any) => {
    const key = p.month_bs || p.month_ad;
    purchaseMap.set(key, { label: p.month_bs || p.month_ad, total: p.purchase_total });
  });

  const allMonths = Array.from(new Set([...salesMap.keys(), ...purchaseMap.keys()])).sort();
  const monthlyTrends = allMonths.map(m => ({
    month: m,
    sales: roundMoney(salesMap.get(m)?.total || 0),
    purchases: roundMoney(purchaseMap.get(m)?.total || 0)
  }));

  // If no transactions yet, provide basic fallback structure
  if (monthlyTrends.length === 0) {
    monthlyTrends.push(
      { month: 'Month 1', sales: 0, purchases: 0 },
      { month: 'Month 2', sales: 0, purchases: 0 },
      { month: 'Month 3', sales: 0, purchases: 0 }
    );
  }

  // 9. Top 5 Selling Books / Items
  const topSellingItems = await dbHelper.all(
    `SELECT i.id, i.name, i.code, u.symbol as unit_symbol,
       COALESCE(SUM(sii.quantity), 0) as total_qty,
       COALESCE(SUM(sii.line_total), 0) as total_amount
     FROM sales_invoice_items sii
     JOIN sales_invoices s ON sii.sales_invoice_id = s.id
     JOIN items i ON sii.item_id = i.id
     LEFT JOIN units u ON i.unit_id = u.id
     WHERE s.fiscal_year_id = ? AND s.status = 'POSTED'
     GROUP BY i.id, i.name, i.code, u.symbol
     ORDER BY total_amount DESC LIMIT 5`,
    [fiscalYearId]
  );

  // 10. Payment Mode Breakdown
  const paymentModeBreakdown = await dbHelper.all(
    `SELECT payment_mode, COUNT(*) as count, COALESCE(SUM(total_amount), 0) as total
     FROM sales_invoices
     WHERE fiscal_year_id = ? AND status = 'POSTED'
     GROUP BY payment_mode`,
    [fiscalYearId]
  );

  // 11. Upcoming / Pending Cheque Reminders
  const upcomingCheques = await dbHelper.all(
    `SELECT ce.*, p.name as party_name, p.phone as party_phone
     FROM calendar_events ce
     LEFT JOIN accounts p ON ce.party_account_id = p.id
     WHERE ce.status = 'PENDING'
     ORDER BY ce.date_ad ASC LIMIT 5`
  );

  // 12. Low Stock Alerts
  const lowStockItems = [];
  for (const itm of items) {
    const s = stockMap.get(itm.id) || { currentQty: 0 };
    if (s.currentQty <= 5) {
      lowStockItems.push({
        id: itm.id,
        name: itm.name,
        code: itm.code,
        currentQty: s.currentQty
      });
      if (lowStockItems.length >= 5) break;
    }
  }

  const sTotal = roundMoney(salesRow?.total || 0);
  const sCount = salesRow?.count || 0;
  const pTotal = roundMoney(purRow?.total || 0);
  const pCount = purRow?.count || 0;
  const recTotal = roundMoney(recRow?.total || 0);
  const payTotal = roundMoney(payRow?.total || 0);

  res.json({
    success: true,
    // Direct objects for legacy and convenience
    sales: { total: sTotal, count: sCount },
    purchases: { total: pTotal, count: pCount },
    receivables: { total: recTotal },
    payables: { total: payTotal },
    inventory: { totalStockQty: roundMoney(totalStockQty), totalStockValue: roundMoney(totalStockValue) },
    cashBankLiquidity: roundMoney(cashBankLiquidity),
    // Detailed metrics bundle
    metrics: {
      salesTotal: sTotal,
      salesCount: sCount,
      purchasesTotal: pTotal,
      purchasesCount: pCount,
      customerReceivables: recTotal,
      supplierPayables: payTotal,
      totalStockQty: roundMoney(totalStockQty),
      totalStockValue: roundMoney(totalStockValue),
      cashBankLiquidity: roundMoney(cashBankLiquidity)
    },
    monthlyTrends,
    topSellingItems,
    paymentModeBreakdown,
    upcomingCheques,
    lowStockItems: lowStockItems.slice(0, 5),
    recentTransactions: [...recentSales, ...recentPurchases, ...recentVouchers, ...recentSalesReturns, ...recentPurchaseReturns].sort((a, b) => b.id - a.id).slice(0, 10)
  });
});

// ==========================================
// ACCOUNT LEDGER REPORT
// ==========================================

// GET /api/reports/ledger
router.get('/ledger', requireActiveAdmin, async (req: Request, res: Response) => {
  const accountId = parseInt(req.query.accountId as string, 10);
  const fiscalYearId = await getTargetFiscalYearId(req.query.fiscalYearId);
  const startDate = req.query.startDate as string;
  const endDate = req.query.endDate as string;
  const docType = req.query.docType as string;
  const search = (req.query.search as string || '').trim().toLowerCase();
  const format = req.query.format as string; // 'csv' or 'xlsx'

  if (!accountId) {
    res.status(400).json({ success: false, error: 'Account ID is required.' });
    return;
  }

  const account = await dbHelper.get(
    `SELECT a.*, ag.name as group_name, ag.nature as group_nature 
     FROM accounts a 
     JOIN account_groups ag ON a.group_id = ag.id 
     WHERE a.id = ?`,
    [accountId]
  );

  if (!account) {
    res.status(404).json({ success: false, error: 'Account not found.' });
    return;
  }

  // 1. Fetch opening balance for active year
  const obRow = await dbHelper.get(
    'SELECT opening_balance, opening_balance_type FROM account_year_balances WHERE account_id = ? AND fiscal_year_id = ?',
    [accountId, fiscalYearId]
  );

  const initialOpeningBalance = obRow ? roundMoney(obRow.opening_balance) : 0;
  const initialOpeningType = (obRow ? obRow.opening_balance_type : 'DR') as 'DR' | 'CR';

  // 2. Fetch journal lines in chronological order
  let sql = `
    SELECT 
      jel.id as line_id,
      jel.debit,
      jel.credit,
      jel.narration as line_narration,
      je.id as journal_id,
      je.entry_number,
      je.date_ad,
      je.date_bs,
      je.reference_type,
      je.reference_id,
      je.narration as entry_narration
    FROM journal_entry_lines jel
    JOIN journal_entries je ON jel.journal_entry_id = je.id
    WHERE jel.account_id = ? 
      AND je.fiscal_year_id = ?
      AND je.is_cancelled = 0
  `;
  const params: any[] = [accountId, fiscalYearId];

  if (docType) {
    sql += ' AND je.reference_type = ?';
    params.push(docType);
  }

  sql += ' ORDER BY je.date_ad ASC, je.id ASC, jel.id ASC';

  const allLines = await dbHelper.all(sql, params);

  // Compute prior movements if date filter is set (before startDate)
  let openingBalance = initialOpeningBalance;
  let openingBalanceType = initialOpeningType;

  const filteredLines: any[] = [];
  let periodDebit = 0;
  let periodCredit = 0;

  let runningNet = (openingBalanceType === 'DR' ? openingBalance : -openingBalance);

  for (const row of allLines) {
    // If before startDate, fold into effective opening balance
    if (startDate && row.date_ad < startDate) {
      runningNet += (row.debit - row.credit);
      continue;
    }

    if (endDate && row.date_ad > endDate) {
      continue;
    }

    if (search) {
      const lineStr = `${row.entry_number} ${row.reference_type} ${row.line_narration || ''} ${row.entry_narration || ''}`.toLowerCase();
      if (!lineStr.includes(search)) continue;
    }

    runningNet += (row.debit - row.credit);
    periodDebit += row.debit;
    periodCredit += row.credit;

    // Determine counter account particulars
    const otherLines = await dbHelper.all(
      `SELECT a.name FROM journal_entry_lines ol 
       JOIN accounts a ON ol.account_id = a.id 
       WHERE ol.journal_entry_id = ? AND ol.account_id != ? LIMIT 2`,
      [row.journal_id, accountId]
    );
    const counterAccountName = otherLines.map((l: any) => l.name).join(', ') || 'Various Accounts';

    // If sales/purchase, fetch items summary
    let itemDetails = '';
    if (row.reference_type === 'SALES_INVOICE') {
      const items = await dbHelper.all(
        `SELECT i.name, sii.quantity, u.symbol 
         FROM sales_invoice_items sii 
         JOIN items i ON sii.item_id = i.id 
         JOIN units u ON sii.unit_id = u.id 
         WHERE sii.sales_invoice_id = ?`,
        [row.reference_id]
      );
      itemDetails = items.map((i: any) => `${i.name} (${i.quantity} ${i.symbol})`).join('; ');
    } else if (row.reference_type === 'PURCHASE_INVOICE') {
      const items = await dbHelper.all(
        `SELECT i.name, pii.quantity, u.symbol 
         FROM purchase_invoice_items pii 
         JOIN items i ON pii.item_id = i.id 
         JOIN units u ON pii.unit_id = u.id 
         WHERE pii.purchase_invoice_id = ?`,
        [row.reference_id]
      );
      itemDetails = items.map((i: any) => `${i.name} (${i.quantity} ${i.symbol})`).join('; ');
    }

    const runningBalVal = Math.abs(roundMoney(runningNet));
    const runningBalType = runningNet >= 0 ? 'DR' : 'CR';
    const vNum = row.entry_number.replace(/^JRN-/, '');

    filteredLines.push({
      id: row.line_id,
      dateAd: row.date_ad,
      date_ad: row.date_ad,
      dateBs: row.date_bs,
      date_bs: row.date_bs,
      referenceType: row.reference_type,
      reference_type: row.reference_type,
      referenceId: row.reference_id,
      reference_id: row.reference_id,
      voucherNumber: vNum,
      doc_number: vNum,
      particulars: counterAccountName,
      debit: row.debit > 0 ? row.debit : null,
      debit_amount: row.debit > 0 ? row.debit : 0,
      credit: row.credit > 0 ? row.credit : null,
      credit_amount: row.credit > 0 ? row.credit : 0,
      runningBalance: runningBalVal,
      running_balance: runningBalVal,
      runningBalanceType: runningBalType,
      running_balance_type: runningBalType,
      narration: row.line_narration || row.entry_narration || '',
      itemDetails
    });
  }

  // Adjust opening balance if date filter was provided
  if (startDate) {
    openingBalance = Math.abs(roundMoney(runningNet - (periodDebit - periodCredit)));
    openingBalanceType = (runningNet - (periodDebit - periodCredit)) >= 0 ? 'DR' : 'CR';
  }

  const closingBalance = Math.abs(roundMoney(runningNet));
  const closingBalanceType = runningNet >= 0 ? 'DR' : 'CR';

  // Export handling
  if (format === 'csv') {
    const columns = [
      { header: 'Date (BS)', key: 'dateBs' },
      { header: 'Date (AD)', key: 'dateAd' },
      { header: 'Type', key: 'referenceType' },
      { header: 'Voucher No', key: 'voucherNumber' },
      { header: 'Particulars', key: 'particulars' },
      { header: 'Debit (NPR)', key: 'debit' },
      { header: 'Credit (NPR)', key: 'credit' },
      { header: 'Running Bal', key: 'runningBalance' },
      { header: 'Dr/Cr', key: 'runningBalanceType' },
      { header: 'Narration', key: 'narration' }
    ];
    const csvContent = generateCsv(columns, filteredLines);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="Ledger_${account.name.replace(/\s+/g, '_')}.csv"`);
    res.send(csvContent);
    return;
  }

  if (format === 'xlsx') {
    const columns = [
      { header: 'Date (BS)', key: 'dateBs', width: 14 },
      { header: 'Date (AD)', key: 'dateAd', width: 14 },
      { header: 'Type', key: 'referenceType', width: 18 },
      { header: 'Voucher No', key: 'voucherNumber', width: 16 },
      { header: 'Particulars', key: 'particulars', width: 26 },
      { header: 'Debit (NPR)', key: 'debit', width: 16 },
      { header: 'Credit (NPR)', key: 'credit', width: 16 },
      { header: 'Running Bal', key: 'runningBalance', width: 16 },
      { header: 'Dr/Cr', key: 'runningBalanceType', width: 8 },
      { header: 'Narration', key: 'narration', width: 30 }
    ];
    const buffer = await generateXlsx(
      'Account Ledger',
      columns,
      filteredLines,
      { particulars: 'Totals', debit: periodDebit, credit: periodCredit }
    );
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="Ledger_${account.name.replace(/\s+/g, '_')}.xlsx"`);
    res.send(buffer);
    return;
  }

  res.json({
    success: true,
    account,
    openingBalance,
    openingBalanceType,
    periodDebit: roundMoney(periodDebit),
    periodCredit: roundMoney(periodCredit),
    closingBalance,
    closingBalanceType,
    entries: filteredLines
  });
});

// ==========================================
// REGISTERS (Sales, Purchase, Returns, Vouchers)
// ==========================================

// GET /api/reports/sales-register
router.get('/sales-register', requireActiveAdmin, async (req: Request, res: Response) => {
  const fiscalYearId = await getTargetFiscalYearId(req.query.fiscalYearId);
  const startDate = req.query.startDate as string;
  const endDate = req.query.endDate as string;
  const customerId = req.query.customerId ? parseInt(req.query.customerId as string, 10) : null;
  const format = req.query.format as string;

  let sql = `
    SELECT s.*, c.name as customer_name, c.pan_number as customer_pan,
      (SELECT COUNT(*) FROM sales_invoice_items WHERE sales_invoice_id = s.id) as items_count,
      (SELECT SUM(quantity) FROM sales_invoice_items WHERE sales_invoice_id = s.id) as total_qty
    FROM sales_invoices s
    JOIN accounts c ON s.customer_account_id = c.id
    WHERE s.fiscal_year_id = ? AND s.status = 'POSTED'
  `;
  const params: any[] = [fiscalYearId];

  if (startDate) { sql += ' AND s.date_ad >= ?'; params.push(startDate); }
  if (endDate) { sql += ' AND s.date_ad <= ?'; params.push(endDate); }
  if (customerId) { sql += ' AND s.customer_account_id = ?'; params.push(customerId); }

  sql += ' ORDER BY s.date_ad DESC, s.id DESC';

  const rows = await dbHelper.all(sql, params);

  // Attach expandable items details
  const invoicesWithItems = await Promise.all(rows.map(async (inv: any) => {
    const items = await dbHelper.all(
      `SELECT sii.*, i.name as item_name, i.code as item_code, u.symbol as unit_symbol 
       FROM sales_invoice_items sii 
       JOIN items i ON sii.item_id = i.id 
       JOIN units u ON sii.unit_id = u.id 
       WHERE sii.sales_invoice_id = ?`,
      [inv.id]
    );
    return { ...inv, items };
  }));

  const totalBills = rows.length;
  const totalItemRows = rows.reduce((acc: number, r: any) => acc + (r.items_count || 0), 0);
  const totalQuantity = roundMoney(rows.reduce((acc: number, r: any) => acc + (r.total_qty || 0), 0));
  const totalAmount = roundMoney(rows.reduce((acc: number, r: any) => acc + (r.total_amount || 0), 0));
  const totalTaxable = roundMoney(rows.reduce((acc: number, r: any) => acc + (r.taxable_amount || 0), 0));
  const totalVat = roundMoney(rows.reduce((acc: number, r: any) => acc + (r.vat_amount || 0), 0));

  if (format === 'csv') {
    const columns = [
      { header: 'Invoice No', key: 'invoice_number' },
      { header: 'Date (BS)', key: 'date_bs' },
      { header: 'Date (AD)', key: 'date_ad' },
      { header: 'Customer', key: 'customer_name' },
      { header: 'Payment Mode', key: 'payment_mode' },
      { header: 'Subtotal (NPR)', key: 'subtotal' },
      { header: 'Discount (NPR)', key: 'line_discount_total' },
      { header: 'VAT (NPR)', key: 'vat_amount' },
      { header: 'Total (NPR)', key: 'total_amount' },
      { header: 'Paid (NPR)', key: 'paid_amount' },
      { header: 'Outstanding (NPR)', key: 'outstanding_balance' }
    ];
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="Sales_Register.csv"');
    res.send(generateCsv(columns, rows));
    return;
  }

  res.json({
    success: true,
    summary: {
      totalBills,
      totalItemRows,
      totalQuantity,
      totalAmount,
      totalTaxable,
      totalVat
    },
    invoices: invoicesWithItems
  });
});

// GET /api/reports/purchase-register
router.get('/purchase-register', requireActiveAdmin, async (req: Request, res: Response) => {
  const fiscalYearId = await getTargetFiscalYearId(req.query.fiscalYearId);
  const startDate = req.query.startDate as string;
  const endDate = req.query.endDate as string;
  const supplierId = req.query.supplierId ? parseInt(req.query.supplierId as string, 10) : null;
  const format = req.query.format as string;

  let sql = `
    SELECT p.*, s.name as supplier_name, s.pan_number as supplier_pan,
      (SELECT COUNT(*) FROM purchase_invoice_items WHERE purchase_invoice_id = p.id) as items_count,
      (SELECT SUM(quantity) FROM purchase_invoice_items WHERE purchase_invoice_id = p.id) as total_qty
    FROM purchase_invoices p
    JOIN accounts s ON p.supplier_account_id = s.id
    WHERE p.fiscal_year_id = ? AND p.status = 'POSTED'
  `;
  const params: any[] = [fiscalYearId];

  if (startDate) { sql += ' AND p.date_ad >= ?'; params.push(startDate); }
  if (endDate) { sql += ' AND p.date_ad <= ?'; params.push(endDate); }
  if (supplierId) { sql += ' AND p.supplier_account_id = ?'; params.push(supplierId); }

  sql += ' ORDER BY p.date_ad DESC, p.id DESC';

  const rows = await dbHelper.all(sql, params);

  const purchasesWithItems = await Promise.all(rows.map(async (pur: any) => {
    const items = await dbHelper.all(
      `SELECT pii.*, i.name as item_name, i.code as item_code, u.symbol as unit_symbol 
       FROM purchase_invoice_items pii 
       JOIN items i ON pii.item_id = i.id 
       JOIN units u ON pii.unit_id = u.id 
       WHERE pii.purchase_invoice_id = ?`,
      [pur.id]
    );
    return { ...pur, items };
  }));

  const totalBills = rows.length;
  const totalItemRows = rows.reduce((acc: number, r: any) => acc + (r.items_count || 0), 0);
  const totalQuantity = roundMoney(rows.reduce((acc: number, r: any) => acc + (r.total_qty || 0), 0));
  const totalAmount = roundMoney(rows.reduce((acc: number, r: any) => acc + (r.total_amount || 0), 0));

  if (format === 'csv') {
    const columns = [
      { header: 'Purchase No', key: 'purchase_number' },
      { header: 'Supplier Bill No', key: 'supplier_bill_no' },
      { header: 'Date (BS)', key: 'date_bs' },
      { header: 'Supplier', key: 'supplier_name' },
      { header: 'Subtotal (NPR)', key: 'subtotal' },
      { header: 'Total (NPR)', key: 'total_amount' },
      { header: 'Paid (NPR)', key: 'paid_amount' },
      { header: 'Outstanding (NPR)', key: 'outstanding_balance' }
    ];
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="Purchase_Register.csv"');
    res.send(generateCsv(columns, rows));
    return;
  }

  res.json({
    success: true,
    summary: { totalBills, totalItemRows, totalQuantity, totalAmount },
    purchases: purchasesWithItems
  });
});

// GET /api/reports/stock-summary
router.get('/stock-summary', requireActiveAdmin, async (req: Request, res: Response) => {
  const fiscalYearId = await getTargetFiscalYearId(req.query.fiscalYearId);
  const groupId = req.query.groupId ? parseInt(req.query.groupId as string, 10) : null;
  const itemType = req.query.itemType as string;
  const format = req.query.format as string;

  let sql = `
    SELECT i.id, i.code, i.name, i.item_type, ig.name as group_name, u.symbol as unit_symbol,
      i.mrp, i.selling_price, i.purchase_price
    FROM items i
    JOIN item_groups ig ON i.item_group_id = ig.id
    JOIN units u ON i.unit_id = u.id
    WHERE i.is_active = 1
  `;
  const params: any[] = [];

  if (groupId) { sql += ' AND i.item_group_id = ?'; params.push(groupId); }
  if (itemType) { sql += ' AND i.item_type = ?'; params.push(itemType); }

  sql += ' ORDER BY i.name ASC';

  const rows = await dbHelper.all(sql, params);

  let grandOpeningQty = 0;
  let grandInwardQty = 0;
  let grandOutwardQty = 0;
  let grandClosingQty = 0;
  let grandClosingVal = 0;

  const stockMap = await InventoryService.getAllItemsStock(fiscalYearId);
  const stockRows = [];
  for (const r of rows) {
    const s = stockMap.get(r.id) || {
      openingQty: 0,
      openingValue: 0,
      inwardQty: 0,
      inwardValue: 0,
      outwardQty: 0,
      outwardValue: 0,
      currentQty: 0,
      currentValue: 0,
      avgCost: 0
    };
    grandOpeningQty += s.openingQty;
    grandInwardQty += s.inwardQty;
    grandOutwardQty += s.outwardQty;
    grandClosingQty += s.currentQty;
    grandClosingVal += s.currentValue;

    stockRows.push({
      itemId: r.id,
      code: r.code,
      name: r.name,
      groupName: r.group_name,
      itemType: r.item_type,
      unitSymbol: r.unit_symbol,
      mrp: r.mrp,
      sellingPrice: r.selling_price,
      openingQty: s.openingQty,
      openingValue: s.openingValue,
      inwardQty: s.inwardQty,
      inwardValue: s.inwardValue,
      outwardQty: s.outwardQty,
      outwardValue: s.outwardValue,
      closingQty: s.currentQty,
      avgCost: s.avgCost,
      closingValue: s.currentValue
    });
  }

  if (format === 'csv') {
    const columns = [
      { header: 'Item Code', key: 'code' },
      { header: 'Item Name', key: 'name' },
      { header: 'Group', key: 'groupName' },
      { header: 'Type', key: 'itemType' },
      { header: 'Unit', key: 'unitSymbol' },
      { header: 'Opening Qty', key: 'openingQty' },
      { header: 'Inward Qty', key: 'inwardQty' },
      { header: 'Outward Qty', key: 'outwardQty' },
      { header: 'Closing Qty', key: 'closingQty' },
      { header: 'Avg Cost (NPR)', key: 'avgCost' },
      { header: 'Stock Value (NPR)', key: 'closingValue' }
    ];
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="Stock_Summary.csv"');
    res.send(generateCsv(columns, stockRows));
    return;
  }

  res.json({
    success: true,
    summary: {
      totalItems: stockRows.length,
      grandOpeningQty: roundMoney(grandOpeningQty),
      grandInwardQty: roundMoney(grandInwardQty),
      grandOutwardQty: roundMoney(grandOutwardQty),
      grandClosingQty: roundMoney(grandClosingQty),
      grandClosingVal: roundMoney(grandClosingVal)
    },
    items: stockRows
  });
});

// POST /api/reports/send-email
router.post('/send-email', requireActiveAdmin, async (req: Request, res: Response) => {
  const { recipient, subject, textBody, htmlBody, documentType, documentId } = req.body;

  if (!recipient || !recipient.includes('@') || !subject) {
    res.status(400).json({ success: false, error: 'Recipient email and subject are required.' });
    return;
  }

  try {
    const result = await EmailService.sendEmail({
      userId: req.user!.id,
      recipient,
      subject,
      textBody: textBody || `Attached is your requested financial document from New Rupandehi Books and Stationers.`,
      htmlBody,
      documentType,
      documentId
    });

    res.json(result);
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

export default router;
