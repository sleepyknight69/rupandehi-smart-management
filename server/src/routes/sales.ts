import { Router, Request, Response } from 'express';
import { dbHelper } from '../db/connection';
import { requireActiveAdmin } from '../middleware/auth';
import { AccountingService, roundMoney } from '../services/accounting';
import { InventoryService } from '../services/inventory';
import { adToBs, bsToAd, isValidBsDate, isDateInFiscalYear } from '../services/nepaliDate';

const router = Router();

// ==========================================
// SALES INVOICES
// ==========================================

// GET /api/sales
router.get('/', requireActiveAdmin, async (req: Request, res: Response) => {
  const fiscalYearId = parseInt(req.query.fiscalYearId as string, 10) || 1;
  const search = (req.query.search as string || '').trim().toLowerCase();
  const customerId = req.query.customerId ? parseInt(req.query.customerId as string, 10) : null;
  const status = req.query.status as string;
  const startDate = req.query.startDate as string;
  const endDate = req.query.endDate as string;

  const businessId = req.businessId || 'BIZ-0001';
  let sql = `
    SELECT s.*, c.name as customer_name, c.phone as customer_phone, c.pan_number as customer_pan,
      (SELECT COUNT(*) FROM sales_invoice_items WHERE sales_invoice_id = s.id) as items_count,
      (SELECT SUM(quantity) FROM sales_invoice_items WHERE sales_invoice_id = s.id) as total_qty
    FROM sales_invoices s
    JOIN accounts c ON s.customer_account_id = c.id
    WHERE s.fiscal_year_id = ? AND (s.business_id = ? OR s.business_id IS NULL)
  `;
  const params: any[] = [fiscalYearId, businessId];

  if (search) {
    sql += ' AND (LOWER(s.invoice_number) LIKE ? OR LOWER(c.name) LIKE ?)';
    const term = `%${search}%`;
    params.push(term, term);
  }

  if (customerId) {
    sql += ' AND s.customer_account_id = ?';
    params.push(customerId);
  }

  if (status) {
    sql += ' AND s.status = ?';
    params.push(status);
  }

  if (startDate) {
    sql += ' AND s.date_ad >= ?';
    params.push(startDate);
  }

  if (endDate) {
    sql += ' AND s.date_ad <= ?';
    params.push(endDate);
  }

  sql += ' ORDER BY s.date_ad DESC, s.id DESC';

  const invoices = await dbHelper.all(sql, params);
  res.json({ success: true, invoices });
});

// GET /api/sales/next-number
router.get('/next-number', requireActiveAdmin, async (req: Request, res: Response) => {
  const fiscalYearId = parseInt(req.query.fiscalYearId as string, 10) || 1;
  const fy = await dbHelper.get('SELECT name FROM fiscal_years WHERE id = ?', [fiscalYearId]);
  const fySlug = fy ? fy.name.replace(/[^0-9]/g, '').slice(0, 4) : '2082';

  const settings = await dbHelper.get('SELECT sales_invoice_prefix, sales_invoice_start_number FROM business_settings WHERE id = 1');
  const prefix = settings?.sales_invoice_prefix || 'INV-';
  const startNum = settings?.sales_invoice_start_number || 1;

  const pattern = `${prefix}${fySlug}-%`;
  const latest = await dbHelper.get(
    `SELECT invoice_number FROM sales_invoices WHERE fiscal_year_id = ? AND invoice_number LIKE ? ORDER BY id DESC LIMIT 1`,
    [fiscalYearId, pattern]
  );

  let nextSeq = startNum;
  if (latest && latest.invoice_number) {
    const parts = latest.invoice_number.split('-');
    const lastSeq = parseInt(parts[parts.length - 1], 10);
    if (!isNaN(lastSeq) && lastSeq >= nextSeq) {
      nextSeq = lastSeq + 1;
    }
  }

  let nextNumber = `${prefix}${fySlug}-${String(nextSeq).padStart(4, '0')}`;
  while (await dbHelper.get('SELECT id FROM sales_invoices WHERE fiscal_year_id = ? AND invoice_number = ?', [fiscalYearId, nextNumber])) {
    nextSeq++;
    nextNumber = `${prefix}${fySlug}-${String(nextSeq).padStart(4, '0')}`;
  }
  const lastInvoice = await dbHelper.get(
    'SELECT date_ad, date_bs FROM sales_invoices WHERE fiscal_year_id = ? ORDER BY id DESC LIMIT 1',
    [fiscalYearId]
  );
  res.json({
    success: true,
    nextNumber,
    prefix,
    startNumber: startNum,
    lastInvoiceDateAd: lastInvoice?.date_ad || null,
    lastInvoiceDateBs: lastInvoice?.date_bs || null
  });
});

// GET /api/sales/find-by-number
router.get('/find-by-number', requireActiveAdmin, async (req: Request, res: Response) => {
  const invoiceNumber = (req.query.invoiceNumber as string || '').trim();
  const fiscalYearId = parseInt(req.query.fiscalYearId as string, 10);

  if (!invoiceNumber) {
    res.status(400).json({ success: false, error: 'Invoice number is required.' });
    return;
  }

  let sql = `
    SELECT s.*, c.name as customer_name, c.address as customer_address, c.phone as customer_phone, 
       c.pan_number as customer_pan, c.contact_person, fy.name as fiscal_year_name,
       settle.name as settlement_account_name
    FROM sales_invoices s
    JOIN accounts c ON s.customer_account_id = c.id
    JOIN fiscal_years fy ON s.fiscal_year_id = fy.id
    LEFT JOIN accounts settle ON s.settlement_account_id = settle.id
    WHERE (s.invoice_number = ? OR s.invoice_number LIKE ? OR s.invoice_number LIKE ? OR s.id = ?)
  `;
  const params: any[] = [
    invoiceNumber,
    `%-${invoiceNumber}`,
    `%${invoiceNumber}%`,
    parseInt(invoiceNumber, 10) || 0
  ];

  if (fiscalYearId) {
    sql += ' AND s.fiscal_year_id = ?';
    params.push(fiscalYearId);
  }

  sql += ' ORDER BY s.id DESC LIMIT 1';

  const invoice = await dbHelper.get(sql, params);
  if (!invoice) {
    res.status(404).json({ success: false, error: `Sales invoice '${invoiceNumber}' not found.` });
    return;
  }

  const items = await dbHelper.all(
    `SELECT sii.*, i.name as item_name, i.code as item_code, i.isbn, i.author, i.publisher,
       u.name as unit_name, u.symbol as unit_symbol
     FROM sales_invoice_items sii
     JOIN items i ON sii.item_id = i.id
     JOIN units u ON sii.unit_id = u.id
     WHERE sii.sales_invoice_id = ?`,
    [invoice.id]
  );

  res.json({ success: true, invoice, items });
});

// GET /api/sales/:id
router.get('/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const invoice = await dbHelper.get(
    `SELECT s.*, c.name as customer_name, c.address as customer_address, c.phone as customer_phone, 
       c.pan_number as customer_pan, c.contact_person, fy.name as fiscal_year_name,
       settle.name as settlement_account_name
     FROM sales_invoices s
     JOIN accounts c ON s.customer_account_id = c.id
     JOIN fiscal_years fy ON s.fiscal_year_id = fy.id
     LEFT JOIN accounts settle ON s.settlement_account_id = settle.id
     WHERE s.id = ?`,
    [id]
  );

  if (!invoice) {
    res.status(404).json({ success: false, error: 'Sales invoice not found.' });
    return;
  }

  const items = await dbHelper.all(
    `SELECT sii.*, i.name as item_name, i.code as item_code, i.isbn, i.author, i.publisher,
       u.name as unit_name, u.symbol as unit_symbol
     FROM sales_invoice_items sii
     JOIN items i ON sii.item_id = i.id
     JOIN units u ON sii.unit_id = u.id
     WHERE sii.sales_invoice_id = ?
     ORDER BY sii.id ASC`,
    [id]
  );

  // Journal entries if posted
  const journalLines = await dbHelper.all(
    `SELECT jel.*, a.name as account_name, a.code as account_code 
     FROM journal_entry_lines jel 
     JOIN journal_entries je ON jel.journal_entry_id = je.id 
     JOIN accounts a ON jel.account_id = a.id 
     WHERE je.reference_type = 'SALES_INVOICE' AND je.reference_id = ? AND je.is_cancelled = 0`,
    [id]
  );

  // Returns against this invoice
  const returns = await dbHelper.all(
    `SELECT sr.*, (SELECT SUM(quantity) FROM sales_return_items WHERE sales_return_id = sr.id) as return_qty
     FROM sales_returns sr 
     WHERE sr.original_invoice_id = ? AND sr.status = 'POSTED'`,
    [id]
  );

  res.json({
    success: true,
    invoice,
    items,
    journalLines,
    returns
  });
});

// POST /api/sales
router.post('/', requireActiveAdmin, async (req: Request, res: Response) => {
  const {
    fiscalYearId,
    invoiceNumber,
    dateBs,
    dateAd,
    customerAccountId,
    paymentMode,
    settlementAccountId,
    paidAmount,
    narration,
    items,
    invoiceDiscountPct,
    invoiceDiscountAmount,
    chequeNumber,
    chequeBank,
    chequeDateBs,
    chequeDateAd,
    status, // 'DRAFT' or 'POSTED'
    idempotencyKey
  } = req.body;

  if (!fiscalYearId || !customerAccountId || !items || !Array.isArray(items) || items.length === 0) {
    res.status(400).json({ success: false, error: 'Customer, Fiscal Year, and at least one line item are required.' });
    return;
  }

  // Idempotency check
  if (idempotencyKey) {
    const existingKey = await dbHelper.get('SELECT id FROM sales_invoices WHERE idempotency_key = ?', [idempotencyKey]);
    if (existingKey) {
      const existingInv = await dbHelper.get('SELECT * FROM sales_invoices WHERE id = ?', [existingKey.id]);
      res.json({ success: true, invoice: existingInv, isDuplicate: true });
      return;
    }
  }

  // Check fiscal year status
  const fy = await dbHelper.get('SELECT * FROM fiscal_years WHERE id = ?', [fiscalYearId]);
  if (!fy) {
    res.status(400).json({ success: false, error: 'Fiscal year not found.' });
    return;
  }
  if (fy.is_closed) {
    res.status(400).json({ success: false, error: `Fiscal year '${fy.name}' is closed. No new invoices can be posted.` });
    return;
  }

  // Determine canonical AD and BS dates
  let finalDateAd = dateAd;
  let finalDateBs = dateBs;
  if (finalDateBs && isValidBsDate(finalDateBs)) {
    finalDateAd = bsToAd(finalDateBs);
  } else if (finalDateAd) {
    finalDateBs = adToBs(finalDateAd);
  } else {
    const now = new Date();
    finalDateAd = now.toISOString().slice(0, 10);
    finalDateBs = adToBs(now);
  }

  // Validate date is within fiscal year
  if (!isDateInFiscalYear(finalDateAd, fy.start_date_ad, fy.end_date_ad)) {
    res.status(400).json({
      success: false,
      error: `Invoice date (${finalDateBs} BS / ${finalDateAd} AD) falls outside active fiscal year range (${fy.start_date_bs} to ${fy.end_date_bs}).`
    });
    return;
  }

  // Calculate line items and totals
  let subtotal = 0;
  let lineDiscountTotal = 0;
  let taxableSubtotal = 0;
  let exemptSubtotal = 0;

  const processedLines: any[] = [];

  for (const row of items) {
    const qty = parseFloat(row.quantity) || 0;
    const listPrice = parseFloat(row.listPrice) || 0;
    if (qty <= 0) {
      res.status(400).json({ success: false, error: `Quantity must be greater than zero for all items.` });
      return;
    }

    const rowSubtotal = roundMoney(qty * listPrice);
    let rowDiscount = 0;
    if (row.discountPct && parseFloat(row.discountPct) > 0) {
      rowDiscount = roundMoney(rowSubtotal * (parseFloat(row.discountPct) / 100));
    } else if (row.discountAmount && parseFloat(row.discountAmount) > 0) {
      rowDiscount = roundMoney(parseFloat(row.discountAmount));
    }

    const effectiveUnitPrice = roundMoney((rowSubtotal - rowDiscount) / qty);
    const lineTotal = roundMoney(rowSubtotal - rowDiscount);
    const taxCat = row.taxCategory || 'EXEMPT';

    let vatAmount = 0;
    if (taxCat === 'VAT_13') {
      vatAmount = roundMoney(lineTotal * 0.13);
      taxableSubtotal += lineTotal;
    } else {
      exemptSubtotal += lineTotal;
    }

    subtotal += rowSubtotal;
    lineDiscountTotal += rowDiscount;

    processedLines.push({
      itemId: row.itemId,
      quantity: qty,
      unitId: row.unitId || row.unit_id || 1,
      listPrice,
      discountPct: parseFloat(row.discountPct) || 0,
      discountAmount: rowDiscount,
      effectiveUnitPrice,
      taxCategory: taxCat,
      vatAmount,
      lineTotal
    });
  }

  // Invoice-level discount
  let invDiscAmount = parseFloat(invoiceDiscountAmount) || 0;
  const invDiscPct = parseFloat(invoiceDiscountPct) || 0;
  if (invDiscPct > 0) {
    invDiscAmount = roundMoney((subtotal - lineDiscountTotal) * (invDiscPct / 100));
  }

  const taxableAfterDisc = taxableSubtotal > 0 && invDiscAmount > 0
    ? roundMoney(taxableSubtotal - (invDiscAmount * (taxableSubtotal / (taxableSubtotal + exemptSubtotal))))
    : taxableSubtotal;

  const vatTotal = roundMoney(taxableAfterDisc * 0.13);
  const rawTotal = roundMoney(subtotal - lineDiscountTotal - invDiscAmount + vatTotal);
  const totalAmount = Math.round(rawTotal); // clean rounding for cash wholesale billing
  const roundingAdjustment = roundMoney(totalAmount - rawTotal);

  const postStatus = status === 'POSTED' ? 'POSTED' : 'DRAFT';
  const pMode = paymentMode || 'CREDIT';
  let paid = 0;
  if (pMode === 'CASH' || pMode === 'CHEQUE') {
    paid = paidAmount !== undefined ? parseFloat(paidAmount) : totalAmount;
  } else if (pMode === 'PARTIAL') {
    paid = paidAmount !== undefined ? parseFloat(paidAmount) : 0;
  } else {
    paid = 0;
  }
  paid = roundMoney(Math.min(paid, totalAmount));
  const outstanding = roundMoney(totalAmount - paid);

  const finalInvNum = invoiceNumber?.trim() || (await AccountingService.generateDocumentNumber('INV', fiscalYearId, 'sales_invoices', 'invoice_number'));

  try {
    const invoiceId = await dbHelper.transaction(async () => {
      // 1. Insert Sales Invoice
      const businessId = req.businessId || 'BIZ-0001';
      const resRun = await dbHelper.run(
        `INSERT INTO sales_invoices 
         (business_id, fiscal_year_id, invoice_number, date_ad, date_bs, customer_account_id, payment_mode, settlement_account_id, narration, subtotal, line_discount_total, invoice_discount_pct, invoice_discount_amount, taxable_amount, exempt_amount, vat_amount, rounding_adjustment, total_amount, paid_amount, outstanding_balance, status, idempotency_key, version, created_by, cheque_number, cheque_bank, cheque_date_bs, cheque_date_ad, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        [
          businessId,
          fiscalYearId,
          finalInvNum,
          finalDateAd,
          finalDateBs,
          customerAccountId,
          pMode,
          settlementAccountId || null,
          narration || null,
          roundMoney(subtotal),
          roundMoney(lineDiscountTotal),
          invDiscPct,
          roundMoney(invDiscAmount),
          roundMoney(taxableSubtotal),
          roundMoney(exemptSubtotal),
          vatTotal,
          roundingAdjustment,
          totalAmount,
          paid,
          outstanding,
          postStatus,
          idempotencyKey || null,
          req.user!.id,
          chequeNumber || null,
          chequeBank || null,
          chequeDateBs || null,
          chequeDateAd || null
        ]
      );

      const invId = Number(resRun.lastInsertRowid);

      // 2. Insert line items
      for (const line of processedLines) {
        await dbHelper.run(
          `INSERT INTO sales_invoice_items 
           (sales_invoice_id, item_id, quantity, unit_id, list_price, discount_pct, discount_amount, effective_unit_price, tax_category, vat_amount, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            invId,
            line.itemId,
            line.quantity,
            line.unitId,
            line.listPrice,
            line.discountPct,
            line.discountAmount,
            line.effectiveUnitPrice,
            line.taxCategory,
            line.vatAmount,
            line.lineTotal
          ]
        );

        // If POSTED, record outward stock movement
        if (postStatus === 'POSTED') {
          await InventoryService.recordMovement({
            fiscalYearId,
            itemId: line.itemId,
            dateAd: finalDateAd,
            dateBs: finalDateBs,
            movementType: 'SALE',
            referenceType: 'SALES_INVOICE',
            referenceId: invId,
            quantityChange: -line.quantity, // Outward
            unitCost: line.effectiveUnitPrice
          });
        }
      }

      // 3. If POSTED, record double-entry accounting entries
      if (postStatus === 'POSTED') {
        const salesAccId = await AccountingService.getSystemAccountId('ACC-SALES');
        const journalLines = [];

        // Debit Customer for total or unpaid balance
        if (outstanding > 0) {
          journalLines.push({
            accountId: customerAccountId,
            debit: outstanding,
            credit: 0,
            narration: `Sales Invoice #${finalInvNum} (Credit)`
          });
        }

        // Debit Cash/Bank for immediate settlement
        if (paid > 0) {
          const cashAccId = settlementAccountId || (await AccountingService.getSystemAccountId('ACC-CASH'));
          journalLines.push({
            accountId: cashAccId,
            debit: paid,
            credit: 0,
            narration: `Immediate settlement for Sales #${finalInvNum}`
          });
        }

        // Credit Sales for revenue
        const netSalesRevenue = roundMoney(subtotal - lineDiscountTotal - invDiscAmount);
        journalLines.push({
          accountId: salesAccId,
          debit: 0,
          credit: netSalesRevenue,
          narration: `Sales Revenue on #${finalInvNum}`
        });

        // Credit Output VAT if applicable
        if (vatTotal > 0) {
          const vatAccId = await AccountingService.getSystemAccountId('ACC-VAT-OUT');
          journalLines.push({
            accountId: vatAccId,
            debit: 0,
            credit: vatTotal,
            narration: `Output VAT on Sales #${finalInvNum}`
          });
        }

        // Rounding adjustment
        if (Math.abs(roundingAdjustment) > 0) {
          const roundAccId = await AccountingService.getSystemAccountId('ACC-RND');
          if (roundingAdjustment > 0) {
            journalLines.push({
              accountId: roundAccId,
              debit: 0,
              credit: roundingAdjustment,
              narration: `Fractional rounding adjustment`
            });
          } else {
            journalLines.push({
              accountId: roundAccId,
              debit: Math.abs(roundingAdjustment),
              credit: 0,
              narration: `Fractional rounding adjustment`
            });
          }
        }

        await AccountingService.postJournalEntry({
          fiscalYearId,
          entryNumber: `JRN-${finalInvNum}`,
          dateAd: finalDateAd,
          dateBs: finalDateBs,
          referenceType: 'SALES_INVOICE',
          referenceId: invId,
          narration: narration || `Sales invoice ${finalInvNum}`,
          lines: journalLines
        });

        // Cheque reminder in calendar
        if (chequeNumber) {
          let chqDateAd = chequeDateAd;
          let chqDateBs = chequeDateBs;
          if (chqDateBs && isValidBsDate(chqDateBs)) chqDateAd = bsToAd(chqDateBs);
          else if (!chqDateAd) chqDateAd = finalDateAd;

          const party = await dbHelper.get('SELECT name FROM accounts WHERE id = ?', [customerAccountId]);
          await dbHelper.run(
            `INSERT INTO calendar_events
             (fiscal_year_id, event_type, title, description, date_ad, date_bs, amount, cheque_number, bank_name, party_account_id, status, related_document_type, related_document_id, created_at, updated_at)
             VALUES (?, 'CHEQUE_REMINDER', ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 'SALES_INVOICE', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
            [
              fiscalYearId,
              `Cheque Clearance: ${party?.name || 'Customer'} (Inv #${finalInvNum})`,
              `Cheque for Sales Invoice #${finalInvNum}`,
              chqDateAd,
              chqDateBs || finalDateBs,
              paid || totalAmount,
              chequeNumber,
              chequeBank || null,
              customerAccountId,
              invId
            ]
          );
        }
      }

      // Audit Log
      await dbHelper.logAudit(req.user!.id, postStatus, 'SALES_INVOICE', invId, JSON.stringify({ invoiceNumber: finalInvNum, totalAmount }));

      return invId;
    });

    const created = await dbHelper.get('SELECT * FROM sales_invoices WHERE id = ?', [invoiceId]);
    res.json({ success: true, invoice: created, message: `Sales invoice ${finalInvNum} created successfully.` });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// PUT /api/sales/:id - Modify existing sales invoice
router.put('/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const existingInv = await dbHelper.get('SELECT * FROM sales_invoices WHERE id = ?', [id]);
  if (!existingInv) {
    res.status(404).json({ success: false, error: 'Sales invoice not found.' });
    return;
  }

  if (existingInv.status === 'CANCELLED') {
    res.status(400).json({ success: false, error: 'Cannot modify a cancelled invoice.' });
    return;
  }

  const {
    fiscalYearId = existingInv.fiscal_year_id,
    invoiceNumber = existingInv.invoice_number,
    dateBs,
    dateAd,
    customerAccountId,
    paymentMode,
    settlementAccountId,
    paidAmount,
    narration,
    items,
    invoiceDiscountPct,
    invoiceDiscountAmount,
    chequeNumber,
    chequeBank,
    chequeDateBs,
    chequeDateAd,
    status
  } = req.body;

  if (!customerAccountId || !items || !Array.isArray(items) || items.length === 0) {
    res.status(400).json({ success: false, error: 'Customer and at least one line item are required.' });
    return;
  }

  const fy = await dbHelper.get('SELECT * FROM fiscal_years WHERE id = ?', [fiscalYearId]);
  if (fy && fy.is_closed) {
    res.status(400).json({ success: false, error: `Fiscal year '${fy.name}' is closed.` });
    return;
  }

  let finalDateAd = dateAd || existingInv.date_ad;
  let finalDateBs = dateBs || existingInv.date_bs;
  if (finalDateBs && isValidBsDate(finalDateBs)) {
    finalDateAd = bsToAd(finalDateBs);
  } else if (finalDateAd) {
    finalDateBs = adToBs(finalDateAd);
  }

  let subtotal = 0;
  let lineDiscountTotal = 0;
  let taxableSubtotal = 0;
  let exemptSubtotal = 0;
  const processedLines: any[] = [];

  for (const row of items) {
    const qty = parseFloat(row.quantity) || 0;
    const listPrice = parseFloat(row.listPrice ?? row.list_price) || 0;
    if (qty <= 0) {
      res.status(400).json({ success: false, error: 'Quantity must be greater than zero for all items.' });
      return;
    }

    const rowSubtotal = roundMoney(qty * listPrice);
    let rowDiscount = 0;
    const dPct = parseFloat(row.discountPct ?? row.discount_percent) || 0;
    const dAmt = parseFloat(row.discountAmount ?? row.discount_amount) || 0;
    if (dPct > 0) {
      rowDiscount = roundMoney(rowSubtotal * (dPct / 100));
    } else if (dAmt > 0) {
      rowDiscount = roundMoney(dAmt);
    }

    const effectiveUnitPrice = roundMoney((rowSubtotal - rowDiscount) / qty);
    const lineTotal = roundMoney(rowSubtotal - rowDiscount);
    const taxCat = row.taxCategory ?? row.tax_category ?? 'EXEMPT';

    let vatAmount = 0;
    if (taxCat === 'VAT_13') {
      vatAmount = roundMoney(lineTotal * 0.13);
      taxableSubtotal += lineTotal;
    } else {
      exemptSubtotal += lineTotal;
    }

    subtotal += rowSubtotal;
    lineDiscountTotal += rowDiscount;

    processedLines.push({
      itemId: row.itemId ?? row.item_id,
      quantity: qty,
      unitId: row.unitId ?? row.unit_id ?? 1,
      listPrice,
      discountPct: dPct,
      discountAmount: rowDiscount,
      effectiveUnitPrice,
      taxCategory: taxCat,
      vatAmount,
      lineTotal
    });
  }

  let invDiscAmount = parseFloat(invoiceDiscountAmount) || 0;
  const invDiscPct = parseFloat(invoiceDiscountPct) || 0;
  if (invDiscPct > 0) {
    invDiscAmount = roundMoney((subtotal - lineDiscountTotal) * (invDiscPct / 100));
  }

  const vatTotal = roundMoney(taxableSubtotal * 0.13);
  const rawTotal = roundMoney(subtotal - lineDiscountTotal - invDiscAmount + vatTotal);
  const totalAmount = Math.round(rawTotal);
  const roundingAdjustment = roundMoney(totalAmount - rawTotal);

  const postStatus = status === 'POSTED' ? 'POSTED' : (status === 'DRAFT' ? 'DRAFT' : existingInv.status);
  const pMode = paymentMode || existingInv.payment_mode || 'CREDIT';

  let paid = 0;
  if (pMode === 'CASH' || pMode === 'CHEQUE') {
    paid = paidAmount !== undefined ? parseFloat(paidAmount) : totalAmount;
  } else if (pMode === 'PARTIAL') {
    paid = paidAmount !== undefined ? parseFloat(paidAmount) : 0;
  } else {
    paid = 0;
  }
  paid = roundMoney(Math.min(paid, totalAmount));
  const outstanding = roundMoney(totalAmount - paid);
  const finalInvNum = invoiceNumber?.trim() || existingInv.invoice_number;

  try {
    await dbHelper.transaction(async () => {
      // If previously POSTED, reverse previous stock movements and journals
      if (existingInv.status === 'POSTED') {
        await InventoryService.deleteMovementsForDocument('SALES_INVOICE', id);
        await AccountingService.cancelJournalEntry('SALES_INVOICE', id, 'Reversed for invoice update');
        await dbHelper.run("DELETE FROM calendar_events WHERE related_document_type = 'SALES_INVOICE' AND related_document_id = ?", [id]);
      }

      // Update Sales Invoice
      await dbHelper.run(
        `UPDATE sales_invoices
         SET fiscal_year_id = ?, invoice_number = ?, date_ad = ?, date_bs = ?,
             customer_account_id = ?, payment_mode = ?, settlement_account_id = ?, narration = ?,
             subtotal = ?, line_discount_total = ?, invoice_discount_pct = ?, invoice_discount_amount = ?,
             taxable_amount = ?, exempt_amount = ?, vat_amount = ?, rounding_adjustment = ?,
             total_amount = ?, paid_amount = ?, outstanding_balance = ?, status = ?,
             cheque_number = ?, cheque_bank = ?, cheque_date_bs = ?, cheque_date_ad = ?,
             version = version + 1, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [
          fiscalYearId,
          finalInvNum,
          finalDateAd,
          finalDateBs,
          customerAccountId,
          pMode,
          settlementAccountId || null,
          narration || null,
          roundMoney(subtotal),
          roundMoney(lineDiscountTotal),
          invDiscPct,
          roundMoney(invDiscAmount),
          roundMoney(taxableSubtotal),
          roundMoney(exemptSubtotal),
          vatTotal,
          roundingAdjustment,
          totalAmount,
          paid,
          outstanding,
          postStatus,
          chequeNumber || null,
          chequeBank || null,
          chequeDateBs || null,
          chequeDateAd || null,
          id
        ]
      );

      // Re-insert line items
      await dbHelper.run('DELETE FROM sales_invoice_items WHERE sales_invoice_id = ?', [id]);
      for (const line of processedLines) {
        await dbHelper.run(
          `INSERT INTO sales_invoice_items
           (sales_invoice_id, item_id, quantity, unit_id, list_price, discount_pct, discount_amount, effective_unit_price, tax_category, vat_amount, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            line.itemId,
            line.quantity,
            line.unitId,
            line.listPrice,
            line.discountPct,
            line.discountAmount,
            line.effectiveUnitPrice,
            line.taxCategory,
            line.vatAmount,
            line.lineTotal
          ]
        );

        if (postStatus === 'POSTED') {
          await InventoryService.recordMovement({
            fiscalYearId,
            itemId: line.itemId,
            dateAd: finalDateAd,
            dateBs: finalDateBs,
            movementType: 'SALE',
            referenceType: 'SALES_INVOICE',
            referenceId: id,
            quantityChange: -line.quantity,
            unitCost: line.effectiveUnitPrice
          });
        }
      }

      // If new status is POSTED, post journal
      if (postStatus === 'POSTED') {
        const salesAccId = await AccountingService.getSystemAccountId('ACC-SALES');
        const journalLines = [];

        if (outstanding > 0) {
          journalLines.push({
            accountId: customerAccountId,
            debit: outstanding,
            credit: 0,
            narration: `Sales Invoice #${finalInvNum} (Credit)`
          });
        }

        if (paid > 0) {
          const cashAccId = settlementAccountId || (await AccountingService.getSystemAccountId('ACC-CASH'));
          journalLines.push({
            accountId: cashAccId,
            debit: paid,
            credit: 0,
            narration: `Settlement for Sales #${finalInvNum}`
          });
        }

        const netSalesRevenue = roundMoney(subtotal - lineDiscountTotal - invDiscAmount);
        journalLines.push({
          accountId: salesAccId,
          debit: 0,
          credit: netSalesRevenue,
          narration: `Sales Revenue on #${finalInvNum}`
        });

        if (vatTotal > 0) {
          const vatAccId = await AccountingService.getSystemAccountId('ACC-VAT-OUT');
          journalLines.push({
            accountId: vatAccId,
            debit: 0,
            credit: vatTotal,
            narration: `Output VAT on Sales #${finalInvNum}`
          });
        }

        if (Math.abs(roundingAdjustment) > 0) {
          const roundAccId = await AccountingService.getSystemAccountId('ACC-RND');
          if (roundingAdjustment > 0) {
            journalLines.push({ accountId: roundAccId, debit: 0, credit: roundingAdjustment, narration: 'Fractional rounding' });
          } else {
            journalLines.push({ accountId: roundAccId, debit: Math.abs(roundingAdjustment), credit: 0, narration: 'Fractional rounding' });
          }
        }

        await AccountingService.postJournalEntry({
          fiscalYearId,
          entryNumber: `JRN-${finalInvNum}`,
          dateAd: finalDateAd,
          dateBs: finalDateBs,
          referenceType: 'SALES_INVOICE',
          referenceId: id,
          narration: narration || `Sales invoice ${finalInvNum}`,
          lines: journalLines
        });

        if (chequeNumber) {
          let chqDateAd = chequeDateAd;
          let chqDateBs = chequeDateBs;
          if (chqDateBs && isValidBsDate(chqDateBs)) chqDateAd = bsToAd(chqDateBs);
          else if (!chqDateAd) chqDateAd = finalDateAd;

          const party = await dbHelper.get('SELECT name FROM accounts WHERE id = ?', [customerAccountId]);
          await dbHelper.run(
            `INSERT INTO calendar_events
             (fiscal_year_id, event_type, title, description, date_ad, date_bs, amount, cheque_number, bank_name, party_account_id, status, related_document_type, related_document_id, created_at, updated_at)
             VALUES (?, 'CHEQUE_REMINDER', ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 'SALES_INVOICE', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
            [
              fiscalYearId,
              `Cheque Clearance: ${party?.name || 'Customer'} (Inv #${finalInvNum})`,
              `Cheque payment for Sales Invoice #${finalInvNum}`,
              chqDateAd,
              chqDateBs || finalDateBs,
              paid || totalAmount,
              chequeNumber,
              chequeBank || null,
              customerAccountId,
              id
            ]
          );
        }
      }

      await dbHelper.logAudit(req.user!.id, 'UPDATE', 'SALES_INVOICE', id, JSON.stringify({ invoiceNumber: finalInvNum, totalAmount }));
    });

    const updated = await dbHelper.get('SELECT * FROM sales_invoices WHERE id = ?', [id]);
    res.json({ success: true, invoice: updated, message: `Sales invoice #${finalInvNum} updated successfully.` });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/sales/:id/cancel
router.post('/:id/cancel', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const { reason } = req.body;

  if (!reason || reason.trim().length < 5) {
    res.status(400).json({ success: false, error: 'A valid cancellation explanation is required.' });
    return;
  }

  const invoice = await dbHelper.get('SELECT * FROM sales_invoices WHERE id = ?', [id]);
  if (!invoice) {
    res.status(404).json({ success: false, error: 'Sales invoice not found.' });
    return;
  }

  if (invoice.status === 'CANCELLED') {
    res.status(400).json({ success: false, error: 'Invoice is already cancelled.' });
    return;
  }

  // Check if returns exist
  const existingReturn = await dbHelper.get("SELECT id FROM sales_returns WHERE original_invoice_id = ? AND status = 'POSTED'", [id]);
  if (existingReturn) {
    res.status(400).json({
      success: false,
      error: 'Cannot cancel invoice: Sales returns have already been recorded against this invoice. Cancel returns first.'
    });
    return;
  }

  // Check if payments/receipts allocated
  const existingAlloc = await dbHelper.get(
    'SELECT id FROM voucher_allocations WHERE document_type = ? AND document_id = ?',
    ['SALES_INVOICE', id]
  );
  if (existingAlloc) {
    res.status(400).json({
      success: false,
      error: 'Cannot cancel invoice: Subsequent receipt vouchers have been allocated against this invoice. Cancel the receipts first.'
    });
    return;
  }

  await dbHelper.transaction(async () => {
    // 1. Mark invoice cancelled
    await dbHelper.run(
      `UPDATE sales_invoices 
       SET status = 'CANCELLED', cancellation_reason = ?, updated_at = CURRENT_TIMESTAMP 
       WHERE id = ?`,
      [reason.trim(), id]
    );

    // 2. Reverse stock movements
    await InventoryService.deleteMovementsForDocument('SALES_INVOICE', id);

    // 3. Reverse accounting entries
    await AccountingService.cancelJournalEntry('SALES_INVOICE', id, reason.trim());

    // 4. Audit
    await dbHelper.logAudit(req.user!.id, 'CANCEL', 'SALES_INVOICE', id, JSON.stringify({ reason }));
  });

  res.json({ success: true, message: `Sales invoice #${invoice.invoice_number} has been cancelled and reversed.` });
});

// ==========================================
// SALES RETURNS
// ==========================================

// GET /api/sales/returns
router.get('/returns/list', requireActiveAdmin, async (req: Request, res: Response) => {
  const fiscalYearId = parseInt(req.query.fiscalYearId as string, 10) || 1;
  const search = (req.query.search as string || '').trim().toLowerCase();

  let sql = `
    SELECT sr.*, c.name as customer_name, c.phone as customer_phone,
      orig.invoice_number as original_invoice_number,
      (SELECT SUM(quantity) FROM sales_return_items WHERE sales_return_id = sr.id) as return_qty
    FROM sales_returns sr
    JOIN accounts c ON sr.customer_account_id = c.id
    LEFT JOIN sales_invoices orig ON sr.original_invoice_id = orig.id
    WHERE sr.fiscal_year_id = ?
  `;
  const params: any[] = [fiscalYearId];

  if (search) {
    sql += ' AND (LOWER(sr.return_number) LIKE ? OR LOWER(c.name) LIKE ?)';
    const t = `%${search}%`;
    params.push(t, t);
  }

  sql += ' ORDER BY sr.date_ad DESC, sr.id DESC';

  const returns = await dbHelper.all(sql, params);
  res.json({ success: true, returns });
});

// POST /api/sales/returns
router.post('/returns', requireActiveAdmin, async (req: Request, res: Response) => {
  const {
    fiscalYearId,
    originalInvoiceId,
    isManualReference,
    manualReferenceReason,
    dateBs,
    customerAccountId,
    settlementMode, // 'CREDIT_NOTE' or 'REFUND'
    refundAccountId,
    reason,
    invoiceDiscountPct,
    invoiceDiscountAmount,
    items // array of { originalItemId, itemId, quantity, unitId, unitPrice, discountPct, discountAmount, lineTotal }
  } = req.body;

  if (!fiscalYearId || !customerAccountId || !items || items.length === 0) {
    res.status(400).json({ success: false, error: 'Customer and returned line items are required.' });
    return;
  }

  const finalReturnReason = reason?.trim() || 'Sales Return';
  const finalManualReason = manualReferenceReason?.trim() || (isManualReference ? 'Manual Reference Return' : null);

  let finalDateAd = new Date().toISOString().slice(0, 10);
  let finalDateBs = adToBs(new Date());
  if (dateBs && isValidBsDate(dateBs)) {
    finalDateBs = dateBs;
    finalDateAd = bsToAd(dateBs);
  }

  const returnNumber = await AccountingService.generateDocumentNumber('SR', fiscalYearId, 'sales_returns', 'return_number');

  try {
    const returnId = await dbHelper.transaction(async () => {
      let totalAmount = 0;
      for (const itm of items) {
        totalAmount += roundMoney(itm.lineTotal);
      }
      totalAmount = roundMoney(totalAmount);

      // Apply bill-level discount
      let calculatedInvoiceDiscountAmount = 0;
      if (invoiceDiscountPct && invoiceDiscountPct > 0) {
        calculatedInvoiceDiscountAmount = roundMoney(totalAmount * (Math.min(100, Math.max(0, invoiceDiscountPct)) / 100));
      } else if (invoiceDiscountAmount && invoiceDiscountAmount > 0) {
        calculatedInvoiceDiscountAmount = roundMoney(Math.min(totalAmount, Math.max(0, invoiceDiscountAmount)));
      }
      const finalTotalAmount = roundMoney(totalAmount - calculatedInvoiceDiscountAmount);

      // 1. Insert header
      const resRun = await dbHelper.run(
        `INSERT INTO sales_returns 
         (fiscal_year_id, return_number, original_invoice_id, is_manual_reference, manual_reference_reason, date_ad, date_bs, customer_account_id, settlement_mode, refund_account_id, reason, total_amount, invoice_discount_pct, invoice_discount_amount, status, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'POSTED', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        [
          fiscalYearId,
          returnNumber,
          originalInvoiceId || null,
          isManualReference ? 1 : 0,
          finalManualReason,
          finalDateAd,
          finalDateBs,
          customerAccountId,
          settlementMode || 'CREDIT_NOTE',
          refundAccountId || null,
          finalReturnReason,
          finalTotalAmount,
          invoiceDiscountPct || 0,
          invoiceDiscountAmount || 0,
          req.user!.id
        ]
      );

      const sReturnId = Number(resRun.lastInsertRowid);

      // 2. Line items & stock restoration
      for (const line of items) {
        // If linked to original invoice item, validate remaining returnable quantity
        if (line.originalItemId) {
          const origLine = await dbHelper.get('SELECT quantity, returned_quantity FROM sales_invoice_items WHERE id = ?', [line.originalItemId]);
          if (origLine) {
            const maxReturnable = roundMoney(origLine.quantity - origLine.returned_quantity);
            if (line.quantity > maxReturnable) {
              throw new Error(`Return quantity (${line.quantity}) exceeds remaining returnable quantity (${maxReturnable}) for this line.`);
            }
            await dbHelper.run(
              'UPDATE sales_invoice_items SET returned_quantity = returned_quantity + ? WHERE id = ?',
              [line.quantity, line.originalItemId]
            );
          }
        }

        const discountAmount = parseFloat(line.discountAmount) || 0;
        const discountPct = parseFloat(line.discountPct) || 0;
        await dbHelper.run(
          `INSERT INTO sales_return_items 
           (sales_return_id, original_item_id, item_id, quantity, unit_id, unit_price, discount_pct, discount_amount, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            sReturnId,
            line.originalItemId || null,
            line.itemId,
            line.quantity,
            line.unitId || line.unit_id || 1,
            line.unitPrice,
            discountPct,
            discountAmount,
            line.lineTotal
          ]
        );

        // Inward stock movement (Sales return puts items back in stock)
        await InventoryService.recordMovement({
          fiscalYearId,
          itemId: line.itemId,
          dateAd: finalDateAd,
          dateBs: finalDateBs,
          movementType: 'SALE_RETURN',
          referenceType: 'SALES_RETURN',
          referenceId: sReturnId,
          quantityChange: line.quantity, // Inward
          unitCost: line.unitPrice
        });
      }

      // 3. Double-entry accounting - use finalTotalAmount (after bill discount)
      const salesReturnAccId = await AccountingService.getSystemAccountId('ACC-SRTN');
      const journalLines = [
        // Debit Sales Return Account
        {
          accountId: salesReturnAccId,
          debit: finalTotalAmount,
          credit: 0,
          narration: `Sales Return #${returnNumber}`
        }
      ];

      if (settlementMode === 'REFUND') {
        const cashAccId = refundAccountId || (await AccountingService.getSystemAccountId('ACC-CASH'));
        journalLines.push({
          accountId: cashAccId,
          debit: 0,
          credit: finalTotalAmount,
          narration: `Cash/Bank Refund on Return #${returnNumber}`
        });
      } else {
        // Credit Note: reduces customer receivable
        journalLines.push({
          accountId: customerAccountId,
          debit: 0,
          credit: finalTotalAmount,
          narration: `Credit Note #${returnNumber} applied to customer`
        });

        // Also reduce outstanding balance on original invoice if present
        if (originalInvoiceId) {
          await dbHelper.run(
            'UPDATE sales_invoices SET outstanding_balance = GREATEST(0, outstanding_balance - ?) WHERE id = ?',
            [finalTotalAmount, originalInvoiceId]
          );
        }
      }

      await AccountingService.postJournalEntry({
        fiscalYearId,
        entryNumber: `JRN-${returnNumber}`,
        dateAd: finalDateAd,
        dateBs: finalDateBs,
        referenceType: 'SALES_RETURN',
        referenceId: sReturnId,
        narration: `Sales return ${returnNumber}: ${reason}`,
        lines: journalLines
      });

      // Audit Log
      await dbHelper.logAudit(req.user!.id, 'POST', 'SALES_RETURN', sReturnId, JSON.stringify({ returnNumber, totalAmount: finalTotalAmount, invoiceDiscountAmount: calculatedInvoiceDiscountAmount }));

      return sReturnId;
    });

    res.json({ success: true, returnId, message: `Sales Return ${returnNumber} posted successfully.` });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

export default router;
