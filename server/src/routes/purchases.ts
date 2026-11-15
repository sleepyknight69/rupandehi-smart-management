import { Router, Request, Response } from 'express';
import { dbHelper } from '../db/connection';
import { requireActiveAdmin } from '../middleware/auth';
import { AccountingService, roundMoney } from '../services/accounting';
import { InventoryService } from '../services/inventory';
import { adToBs, bsToAd, isValidBsDate, isDateInFiscalYear } from '../services/nepaliDate';

const router = Router();

// ==========================================
// PURCHASE INVOICES
// ==========================================

// GET /api/purchases
router.get('/', requireActiveAdmin, async (req: Request, res: Response) => {
  const fiscalYearId = parseInt(req.query.fiscalYearId as string, 10) || 1;
  const search = (req.query.search as string || '').trim().toLowerCase();
  const supplierId = req.query.supplierId ? parseInt(req.query.supplierId as string, 10) : null;
  const status = req.query.status as string;
  const startDate = req.query.startDate as string;
  const endDate = req.query.endDate as string;

  const businessId = req.businessId || 'BIZ-0001';
  let sql = `
    SELECT p.*, s.name as supplier_name, s.phone as supplier_phone, s.pan_number as supplier_pan,
      (SELECT COUNT(*) FROM purchase_invoice_items WHERE purchase_invoice_id = p.id) as items_count,
      (SELECT SUM(quantity) FROM purchase_invoice_items WHERE purchase_invoice_id = p.id) as total_qty
    FROM purchase_invoices p
    JOIN accounts s ON p.supplier_account_id = s.id
    WHERE p.fiscal_year_id = ? AND (p.business_id = ? OR p.business_id IS NULL)
  `;
  const params: any[] = [fiscalYearId, businessId];

  if (search) {
    sql += ' AND (LOWER(p.purchase_number) LIKE ? OR LOWER(s.name) LIKE ? OR LOWER(COALESCE(p.supplier_bill_no, "")) LIKE ?)';
    const term = `%${search}%`;
    params.push(term, term, term);
  }

  if (supplierId) {
    sql += ' AND p.supplier_account_id = ?';
    params.push(supplierId);
  }

  if (status) {
    sql += ' AND p.status = ?';
    params.push(status);
  }

  if (startDate) {
    sql += ' AND p.date_ad >= ?';
    params.push(startDate);
  }

  if (endDate) {
    sql += ' AND p.date_ad <= ?';
    params.push(endDate);
  }

  sql += ' ORDER BY p.date_ad DESC, p.id DESC';

  const purchases = await dbHelper.all(sql, params);
  res.json({ success: true, purchases });
});

// GET /api/purchases/next-number
router.get('/next-number', requireActiveAdmin, async (req: Request, res: Response) => {
  const fiscalYearId = parseInt(req.query.fiscalYearId as string, 10) || 1;
  const fy = await dbHelper.get('SELECT name FROM fiscal_years WHERE id = ?', [fiscalYearId]);
  const fySlug = fy ? fy.name.replace(/[^0-9]/g, '').slice(0, 4) : '2082';

  const settings = await dbHelper.get('SELECT purchase_prefix, purchase_start_number FROM business_settings WHERE id = 1');
  const prefix = settings?.purchase_prefix || 'PUR-';
  const startNum = settings?.purchase_start_number || 1;

  const pattern = `${prefix}${fySlug}-%`;
  const latest = await dbHelper.get(
    `SELECT purchase_number FROM purchase_invoices WHERE fiscal_year_id = ? AND purchase_number LIKE ? ORDER BY id DESC LIMIT 1`,
    [fiscalYearId, pattern]
  );

  let nextSeq = startNum;
  if (latest && latest.purchase_number) {
    const parts = latest.purchase_number.split('-');
    const lastSeq = parseInt(parts[parts.length - 1], 10);
    if (!isNaN(lastSeq) && lastSeq >= nextSeq) {
      nextSeq = lastSeq + 1;
    }
  }

  let nextNumber = `${prefix}${fySlug}-${String(nextSeq).padStart(4, '0')}`;
  while (await dbHelper.get('SELECT id FROM purchase_invoices WHERE fiscal_year_id = ? AND purchase_number = ?', [fiscalYearId, nextNumber])) {
    nextSeq++;
    nextNumber = `${prefix}${fySlug}-${String(nextSeq).padStart(4, '0')}`;
  }
  const lastPurchase = await dbHelper.get(
    'SELECT date_ad, date_bs FROM purchase_invoices WHERE fiscal_year_id = ? ORDER BY id DESC LIMIT 1',
    [fiscalYearId]
  );
  res.json({
    success: true,
    nextNumber,
    prefix,
    startNumber: startNum,
    lastPurchaseDateAd: lastPurchase?.date_ad || null,
    lastPurchaseDateBs: lastPurchase?.date_bs || null
  });
});

// GET /api/purchases/find-by-number
router.get('/find-by-number', requireActiveAdmin, async (req: Request, res: Response) => {
  const purchaseNumber = (req.query.purchaseNumber as string || req.query.invoiceNumber as string || '').trim();
  const fiscalYearId = parseInt(req.query.fiscalYearId as string, 10);

  if (!purchaseNumber) {
    res.status(400).json({ success: false, error: 'Purchase number is required.' });
    return;
  }

  let sql = `
    SELECT p.*, s.name as supplier_name, s.address as supplier_address, s.phone as supplier_phone, 
       s.pan_number as supplier_pan, s.contact_person, fy.name as fiscal_year_name,
       settle.name as settlement_account_name
    FROM purchase_invoices p
    JOIN accounts s ON p.supplier_account_id = s.id
    JOIN fiscal_years fy ON p.fiscal_year_id = fy.id
    LEFT JOIN accounts settle ON p.settlement_account_id = settle.id
    WHERE (p.purchase_number = ? OR p.purchase_number LIKE ? OR p.purchase_number LIKE ? OR p.supplier_bill_no = ? OR p.id = ?)
  `;
  const params: any[] = [
    purchaseNumber,
    `%-${purchaseNumber}`,
    `%${purchaseNumber}%`,
    purchaseNumber,
    parseInt(purchaseNumber, 10) || 0
  ];

  if (!isNaN(fiscalYearId) && fiscalYearId > 0) {
    sql += ' AND p.fiscal_year_id = ?';
    params.push(fiscalYearId);
  }

  sql += ' ORDER BY p.id DESC LIMIT 1';

  const purchase = await dbHelper.get(sql, params);

  if (!purchase) {
    res.status(404).json({ success: false, error: `Purchase invoice '${purchaseNumber}' not found.` });
    return;
  }

  const items = await dbHelper.all(
    `SELECT pii.*, i.name as item_name, i.code as item_code, i.isbn, i.author, i.publisher,
       u.name as unit_name, u.symbol as unit_symbol
     FROM purchase_invoice_items pii
     JOIN items i ON pii.item_id = i.id
     JOIN units u ON pii.unit_id = u.id
     WHERE pii.purchase_invoice_id = ?`,
    [purchase.id]
  );

  res.json({ success: true, purchase, items });
});

// GET /api/purchases/:id
router.get('/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const purchase = await dbHelper.get(
    `SELECT p.*, s.name as supplier_name, s.address as supplier_address, s.phone as supplier_phone, 
       s.pan_number as supplier_pan, s.contact_person, fy.name as fiscal_year_name,
       settle.name as settlement_account_name
     FROM purchase_invoices p
     JOIN accounts s ON p.supplier_account_id = s.id
     JOIN fiscal_years fy ON p.fiscal_year_id = fy.id
     LEFT JOIN accounts settle ON p.settlement_account_id = settle.id
     WHERE p.id = ?`,
    [id]
  );

  if (!purchase) {
    res.status(404).json({ success: false, error: 'Purchase invoice not found.' });
    return;
  }

  const items = await dbHelper.all(
    `SELECT pii.*, i.name as item_name, i.code as item_code, i.isbn, i.author, i.publisher,
       u.name as unit_name, u.symbol as unit_symbol
     FROM purchase_invoice_items pii
     JOIN items i ON pii.item_id = i.id
     JOIN units u ON pii.unit_id = u.id
     WHERE pii.purchase_invoice_id = ?
     ORDER BY pii.id ASC`,
    [id]
  );

  // Journal entries if posted
  const journalLines = await dbHelper.all(
    `SELECT jel.*, a.name as account_name, a.code as account_code 
     FROM journal_entry_lines jel 
     JOIN journal_entries je ON jel.journal_entry_id = je.id 
     JOIN accounts a ON jel.account_id = a.id 
     WHERE je.reference_type = 'PURCHASE_INVOICE' AND je.reference_id = ? AND je.is_cancelled = 0`,
    [id]
  );

  // Returns against this purchase
  const returns = await dbHelper.all(
    `SELECT pr.*, (SELECT SUM(quantity) FROM purchase_return_items WHERE purchase_return_id = pr.id) as return_qty
     FROM purchase_returns pr 
     WHERE pr.original_invoice_id = ? AND pr.status = 'POSTED'`,
    [id]
  );

  res.json({
    success: true,
    purchase,
    items,
    journalLines,
    returns
  });
});

// POST /api/purchases
router.post('/', requireActiveAdmin, async (req: Request, res: Response) => {
  const {
    fiscalYearId,
    purchaseNumber,
    supplierBillNo,
    supplierBillDate,
    dateBs,
    dateAd,
    supplierAccountId,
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

  if (!fiscalYearId || !supplierAccountId || !items || !Array.isArray(items) || items.length === 0) {
    res.status(400).json({ success: false, error: 'Supplier, Fiscal Year, and at least one line item are required.' });
    return;
  }

  // Idempotency check
  if (idempotencyKey) {
    const existingKey = await dbHelper.get('SELECT id FROM purchase_invoices WHERE idempotency_key = ?', [idempotencyKey]);
    if (existingKey) {
      const existingInv = await dbHelper.get('SELECT * FROM purchase_invoices WHERE id = ?', [existingKey.id]);
      res.json({ success: true, purchase: existingInv, isDuplicate: true });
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
    res.status(400).json({ success: false, error: `Fiscal year '${fy.name}' is closed. No new purchases can be posted.` });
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

  if (!isDateInFiscalYear(finalDateAd, fy.start_date_ad, fy.end_date_ad)) {
    res.status(400).json({
      success: false,
      error: `Purchase date (${finalDateBs} BS / ${finalDateAd} AD) falls outside active fiscal year range (${fy.start_date_bs} to ${fy.end_date_bs}).`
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
      res.status(400).json({ success: false, error: 'Quantity must be greater than zero for all items.' });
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

  // Invoice discount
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
  const totalAmount = Math.round(rawTotal);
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

  const finalPurNum = purchaseNumber?.trim() || await AccountingService.generateDocumentNumber('PUR', fiscalYearId, 'purchase_invoices', 'purchase_number');

  try {
    const purchaseId = await dbHelper.transaction(async () => {
      const businessId = req.businessId || 'BIZ-0001';
      // 1. Insert Purchase Invoice
      const resRun = await dbHelper.run(
        `INSERT INTO purchase_invoices 
         (business_id, fiscal_year_id, purchase_number, supplier_bill_no, supplier_bill_date, date_ad, date_bs, supplier_account_id, payment_mode, settlement_account_id, narration, subtotal, line_discount_total, invoice_discount_pct, invoice_discount_amount, taxable_amount, exempt_amount, vat_amount, rounding_adjustment, total_amount, paid_amount, outstanding_balance, status, idempotency_key, version, created_by, cheque_number, cheque_bank, cheque_date_bs, cheque_date_ad, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        [
          businessId,
          fiscalYearId,
          finalPurNum,
          supplierBillNo || null,
          supplierBillDate || null,
          finalDateAd,
          finalDateBs,
          supplierAccountId,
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

      const purId = Number(resRun.lastInsertRowid);

      // 2. Insert line items & stock inward movements
      for (const line of processedLines) {
        await dbHelper.run(
          `INSERT INTO purchase_invoice_items 
           (purchase_invoice_id, item_id, quantity, unit_id, list_price, discount_pct, discount_amount, effective_unit_price, tax_category, vat_amount, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            purId,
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

        // If POSTED, record inward stock movement with WAC
        if (postStatus === 'POSTED') {
          await InventoryService.recordMovement({
            fiscalYearId,
            itemId: line.itemId,
            dateAd: finalDateAd,
            dateBs: finalDateBs,
            movementType: 'PURCHASE',
            referenceType: 'PURCHASE_INVOICE',
            referenceId: purId,
            quantityChange: line.quantity, // Inward
            unitCost: line.effectiveUnitPrice
          });
        }
      }

      // 3. If POSTED, record double-entry accounting entries
      if (postStatus === 'POSTED') {
        const purchaseAccId = await AccountingService.getSystemAccountId('ACC-PURCH');
        const journalLines = [];

        // Debit Purchase Account for net goods cost
        const netPurchaseCost = roundMoney(subtotal - lineDiscountTotal - invDiscAmount);
        journalLines.push({
          accountId: purchaseAccId,
          debit: netPurchaseCost,
          credit: 0,
          narration: `Purchase Invoice #${finalPurNum}`
        });

        // Debit Input VAT if applicable
        if (vatTotal > 0) {
          const vatAccId = await AccountingService.getSystemAccountId('ACC-VAT-IN');
          journalLines.push({
            accountId: vatAccId,
            debit: vatTotal,
            credit: 0,
            narration: `Input VAT on Purchase #${finalPurNum}`
          });
        }

        // Credit Supplier for total or unpaid balance
        if (outstanding > 0) {
          journalLines.push({
            accountId: supplierAccountId,
            debit: 0,
            credit: outstanding,
            narration: `Payable to supplier on #${finalPurNum}`
          });
        }

        // Credit Cash/Bank for immediate settlement
        if (paid > 0) {
          const cashAccId = settlementAccountId || await AccountingService.getSystemAccountId('ACC-CASH');
          journalLines.push({
            accountId: cashAccId,
            debit: 0,
            credit: paid,
            narration: `Immediate settlement for Purchase #${finalPurNum}`
          });
        }

        // Rounding adjustment
        if (Math.abs(roundingAdjustment) > 0) {
          const roundAccId = await AccountingService.getSystemAccountId('ACC-RND');
          if (roundingAdjustment > 0) {
            journalLines.push({
              accountId: roundAccId,
              debit: roundingAdjustment,
              credit: 0,
              narration: 'Fractional rounding adjustment'
            });
          } else {
            journalLines.push({
              accountId: roundAccId,
              debit: 0,
              credit: Math.abs(roundingAdjustment),
              narration: 'Fractional rounding adjustment'
            });
          }
        }

        await AccountingService.postJournalEntry({
          fiscalYearId,
          entryNumber: `JRN-${finalPurNum}`,
          dateAd: finalDateAd,
          dateBs: finalDateBs,
          referenceType: 'PURCHASE_INVOICE',
          referenceId: purId,
          narration: narration || `Purchase invoice ${finalPurNum}`,
          lines: journalLines
        });

        // Cheque reminder in calendar
        if (chequeNumber) {
          let chqDateAd = chequeDateAd;
          let chqDateBs = chequeDateBs;
          if (chqDateBs && isValidBsDate(chqDateBs)) chqDateAd = bsToAd(chqDateBs);
          else if (!chqDateAd) chqDateAd = finalDateAd;

          const party = await dbHelper.get('SELECT name FROM accounts WHERE id = ?', [supplierAccountId]);
          await dbHelper.run(
            `INSERT INTO calendar_events
             (fiscal_year_id, event_type, title, description, date_ad, date_bs, amount, cheque_number, bank_name, party_account_id, status, related_document_type, related_document_id, created_at, updated_at)
             VALUES (?, 'CHEQUE_REMINDER', ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 'PURCHASE_INVOICE', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
            [
              fiscalYearId,
              `Cheque Issue: ${party?.name || 'Supplier'} (Pur #${finalPurNum})`,
              `Cheque payment to supplier for Purchase #${finalPurNum}`,
              chqDateAd,
              chqDateBs || finalDateBs,
              paid || totalAmount,
              chequeNumber,
              chequeBank || null,
              supplierAccountId,
              purId
            ]
          );
        }
      }

      // Audit Log
      await dbHelper.logAudit(req.user!.id, postStatus, 'PURCHASE_INVOICE', purId, JSON.stringify({ purchaseNumber: finalPurNum, totalAmount }));

      return purId;
    });

    const created = await dbHelper.get('SELECT * FROM purchase_invoices WHERE id = ?', [purchaseId]);
    res.json({ success: true, purchase: created, message: `Purchase invoice ${finalPurNum} recorded successfully.` });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// PUT /api/purchases/:id - Modify existing purchase invoice
router.put('/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const existingPur = await dbHelper.get('SELECT * FROM purchase_invoices WHERE id = ?', [id]);
  if (!existingPur) {
    res.status(404).json({ success: false, error: 'Purchase invoice not found.' });
    return;
  }

  if (existingPur.status === 'CANCELLED') {
    res.status(400).json({ success: false, error: 'Cannot modify a cancelled purchase invoice.' });
    return;
  }

  const {
    fiscalYearId = existingPur.fiscal_year_id,
    purchaseNumber = existingPur.purchase_number,
    supplierBillNo,
    supplierBillDate,
    dateBs,
    dateAd,
    supplierAccountId,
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

  if (!supplierAccountId || !items || !Array.isArray(items) || items.length === 0) {
    res.status(400).json({ success: false, error: 'Supplier and at least one line item are required.' });
    return;
  }

  const fy = await dbHelper.get('SELECT * FROM fiscal_years WHERE id = ?', [fiscalYearId]);
  if (fy && fy.is_closed) {
    res.status(400).json({ success: false, error: `Fiscal year '${fy.name}' is closed.` });
    return;
  }

  let finalDateAd = dateAd || existingPur.date_ad;
  let finalDateBs = dateBs || existingPur.date_bs;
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

  const postStatus = status === 'POSTED' ? 'POSTED' : (status === 'DRAFT' ? 'DRAFT' : existingPur.status);
  const pMode = paymentMode || existingPur.payment_mode || 'CREDIT';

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
  const finalPurNum = purchaseNumber?.trim() || existingPur.purchase_number;

  try {
    await dbHelper.transaction(async () => {
      // If previously POSTED, reverse previous stock movements and journals
      if (existingPur.status === 'POSTED') {
        await InventoryService.deleteMovementsForDocument('PURCHASE_INVOICE', id);
        await AccountingService.cancelJournalEntry('PURCHASE_INVOICE', id, 'Reversed for purchase update');
        await dbHelper.run("DELETE FROM calendar_events WHERE related_document_type = 'PURCHASE_INVOICE' AND related_document_id = ?", [id]);
      }

      // Update Purchase Invoice
      await dbHelper.run(
        `UPDATE purchase_invoices
         SET fiscal_year_id = ?, purchase_number = ?, supplier_bill_no = ?, supplier_bill_date = ?,
             date_ad = ?, date_bs = ?, supplier_account_id = ?, payment_mode = ?, settlement_account_id = ?, narration = ?,
             subtotal = ?, line_discount_total = ?, invoice_discount_pct = ?, invoice_discount_amount = ?,
             taxable_amount = ?, exempt_amount = ?, vat_amount = ?, rounding_adjustment = ?,
             total_amount = ?, paid_amount = ?, outstanding_balance = ?, status = ?,
             cheque_number = ?, cheque_bank = ?, cheque_date_bs = ?, cheque_date_ad = ?,
             version = version + 1, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [
          fiscalYearId,
          finalPurNum,
          supplierBillNo || null,
          supplierBillDate || null,
          finalDateAd,
          finalDateBs,
          supplierAccountId,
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
      await dbHelper.run('DELETE FROM purchase_invoice_items WHERE purchase_invoice_id = ?', [id]);
      for (const line of processedLines) {
        await dbHelper.run(
          `INSERT INTO purchase_invoice_items
           (purchase_invoice_id, item_id, quantity, unit_id, list_price, discount_pct, discount_amount, effective_unit_price, tax_category, vat_amount, line_total)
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
            movementType: 'PURCHASE',
            referenceType: 'PURCHASE_INVOICE',
            referenceId: id,
            quantityChange: line.quantity,
            unitCost: line.effectiveUnitPrice
          });
        }
      }

      // If new status is POSTED, post journal
      if (postStatus === 'POSTED') {
        const purchaseAccId = await AccountingService.getSystemAccountId('ACC-PURCH');
        const journalLines = [];

        // Debit Purchases for inventory additions
        const netPurchaseExpense = roundMoney(subtotal - lineDiscountTotal - invDiscAmount);
        journalLines.push({
          accountId: purchaseAccId,
          debit: netPurchaseExpense,
          credit: 0,
          narration: `Purchase Expense on #${finalPurNum}`
        });

        if (vatTotal > 0) {
          const vatAccId = await AccountingService.getSystemAccountId('ACC-VAT-IN');
          journalLines.push({
            accountId: vatAccId,
            debit: vatTotal,
            credit: 0,
            narration: `Input VAT on Purchase #${finalPurNum}`
          });
        }

        if (outstanding > 0) {
          journalLines.push({
            accountId: supplierAccountId,
            debit: 0,
            credit: outstanding,
            narration: `Purchase Invoice #${finalPurNum} (Credit Payable)`
          });
        }

        if (paid > 0) {
          const cashAccId = settlementAccountId || await AccountingService.getSystemAccountId('ACC-CASH');
          journalLines.push({
            accountId: cashAccId,
            debit: 0,
            credit: paid,
            narration: `Settlement for Purchase #${finalPurNum}`
          });
        }

        if (Math.abs(roundingAdjustment) > 0) {
          const roundAccId = await AccountingService.getSystemAccountId('ACC-RND');
          if (roundingAdjustment > 0) {
            journalLines.push({ accountId: roundAccId, debit: roundingAdjustment, credit: 0, narration: 'Fractional rounding' });
          } else {
            journalLines.push({ accountId: roundAccId, debit: 0, credit: Math.abs(roundingAdjustment), narration: 'Fractional rounding' });
          }
        }

        await AccountingService.postJournalEntry({
          fiscalYearId,
          entryNumber: `JRN-${finalPurNum}`,
          dateAd: finalDateAd,
          dateBs: finalDateBs,
          referenceType: 'PURCHASE_INVOICE',
          referenceId: id,
          narration: narration || `Purchase invoice ${finalPurNum}`,
          lines: journalLines
        });

        if (chequeNumber) {
          let chqDateAd = chequeDateAd;
          let chqDateBs = chequeDateBs;
          if (chqDateBs && isValidBsDate(chqDateBs)) chqDateAd = bsToAd(chqDateBs);
          else if (!chqDateAd) chqDateAd = finalDateAd;

          const party = await dbHelper.get('SELECT name FROM accounts WHERE id = ?', [supplierAccountId]);
          await dbHelper.run(
            `INSERT INTO calendar_events
             (fiscal_year_id, event_type, title, description, date_ad, date_bs, amount, cheque_number, bank_name, party_account_id, status, related_document_type, related_document_id, created_at, updated_at)
             VALUES (?, 'CHEQUE_REMINDER', ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 'PURCHASE_INVOICE', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
            [
              fiscalYearId,
              `Cheque Issue: ${party?.name || 'Supplier'} (Pur #${finalPurNum})`,
              `Cheque payment to supplier for Purchase #${finalPurNum}`,
              chqDateAd,
              chqDateBs || finalDateBs,
              paid || totalAmount,
              chequeNumber,
              chequeBank || null,
              supplierAccountId,
              id
            ]
          );
        }
      }

      await dbHelper.logAudit(req.user!.id, 'UPDATE', 'PURCHASE_INVOICE', id, JSON.stringify({ purchaseNumber: finalPurNum, totalAmount }));
    });

    const updated = await dbHelper.get('SELECT * FROM purchase_invoices WHERE id = ?', [id]);
    res.json({ success: true, purchase: updated, message: `Purchase invoice #${finalPurNum} updated successfully.` });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/purchases/:id/cancel
router.post('/:id/cancel', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const { reason } = req.body;

  if (!reason || reason.trim().length < 5) {
    res.status(400).json({ success: false, error: 'A valid cancellation explanation is required.' });
    return;
  }

  const purchase = await dbHelper.get('SELECT * FROM purchase_invoices WHERE id = ?', [id]);
  if (!purchase) {
    res.status(404).json({ success: false, error: 'Purchase invoice not found.' });
    return;
  }

  if (purchase.status === 'CANCELLED') {
    res.status(400).json({ success: false, error: 'Purchase invoice is already cancelled.' });
    return;
  }

  // Check if returns exist
  const existingReturn = await dbHelper.get("SELECT id FROM purchase_returns WHERE original_invoice_id = ? AND status = 'POSTED'", [id]);
  if (existingReturn) {
    res.status(400).json({
      success: false,
      error: 'Cannot cancel invoice: Purchase returns have already been recorded against this purchase. Cancel returns first.'
    });
    return;
  }

  // Check if payments allocated
  const existingAlloc = await dbHelper.get(
    'SELECT id FROM voucher_allocations WHERE document_type = ? AND document_id = ?',
    ['PURCHASE_INVOICE', id]
  );
  if (existingAlloc) {
    res.status(400).json({
      success: false,
      error: 'Cannot cancel invoice: Subsequent payment vouchers have been allocated against this purchase. Cancel payments first.'
    });
    return;
  }

  await dbHelper.transaction(async () => {
    // 1. Mark cancelled
    await dbHelper.run(
      `UPDATE purchase_invoices 
       SET status = 'CANCELLED', cancellation_reason = ?, updated_at = CURRENT_TIMESTAMP 
       WHERE id = ?`,
      [reason.trim(), id]
    );

    // 2. Reverse stock movements
    await InventoryService.deleteMovementsForDocument('PURCHASE_INVOICE', id);

    // 3. Reverse accounting entries
    await AccountingService.cancelJournalEntry('PURCHASE_INVOICE', id, reason.trim());

    // 4. Audit
    await dbHelper.logAudit(req.user!.id, 'CANCEL', 'PURCHASE_INVOICE', id, JSON.stringify({ reason }));
  });

  res.json({ success: true, message: `Purchase invoice #${purchase.purchase_number} has been cancelled and reversed.` });
});

// ==========================================
// PURCHASE RETURNS
// ==========================================

// GET /api/purchases/returns
router.get('/returns/list', requireActiveAdmin, async (req: Request, res: Response) => {
  const fiscalYearId = parseInt(req.query.fiscalYearId as string, 10) || 1;
  const search = (req.query.search as string || '').trim().toLowerCase();

  let sql = `
    SELECT pr.*, s.name as supplier_name, s.phone as supplier_phone,
      orig.purchase_number as original_purchase_number,
      (SELECT SUM(quantity) FROM purchase_return_items WHERE purchase_return_id = pr.id) as return_qty
    FROM purchase_returns pr
    JOIN accounts s ON pr.supplier_account_id = s.id
    LEFT JOIN purchase_invoices orig ON pr.original_invoice_id = orig.id
    WHERE pr.fiscal_year_id = ?
  `;
  const params: any[] = [fiscalYearId];

  if (search) {
    sql += ' AND (LOWER(pr.return_number) LIKE ? OR LOWER(s.name) LIKE ?)';
    const t = `%${search}%`;
    params.push(t, t);
  }

  sql += ' ORDER BY pr.date_ad DESC, pr.id DESC';

  const returns = await dbHelper.all(sql, params);
  res.json({ success: true, returns });
});

// POST /api/purchases/returns
router.post('/returns', requireActiveAdmin, async (req: Request, res: Response) => {
  const {
    fiscalYearId,
    originalInvoiceId,
    isManualReference,
    manualReferenceReason,
    dateBs,
    supplierAccountId,
    settlementMode, // 'DEBIT_NOTE' or 'REFUND'
    refundAccountId,
    reason,
    items
  } = req.body;

  if (!fiscalYearId || !supplierAccountId || !items || items.length === 0) {
    res.status(400).json({ success: false, error: 'Supplier and returned items are required.' });
    return;
  }

  const finalReturnReason = reason?.trim() || 'Purchase Return';
  const finalManualReason = manualReferenceReason?.trim() || (isManualReference ? 'Manual Reference Return' : null);

  let finalDateAd = new Date().toISOString().slice(0, 10);
  let finalDateBs = adToBs(new Date());
  if (dateBs && isValidBsDate(dateBs)) {
    finalDateBs = dateBs;
    finalDateAd = bsToAd(dateBs);
  }

  const returnNumber = await AccountingService.generateDocumentNumber('PR', fiscalYearId, 'purchase_returns', 'return_number');

  try {
    const returnId = await dbHelper.transaction(async () => {
      let totalAmount = 0;
      for (const itm of items) {
        totalAmount += roundMoney(itm.lineTotal);
      }
      totalAmount = roundMoney(totalAmount);

      // 1. Insert header
      const resRun = await dbHelper.run(
        `INSERT INTO purchase_returns 
         (fiscal_year_id, return_number, original_invoice_id, is_manual_reference, manual_reference_reason, date_ad, date_bs, supplier_account_id, settlement_mode, refund_account_id, reason, total_amount, status, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'POSTED', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        [
          fiscalYearId,
          returnNumber,
          originalInvoiceId || null,
          isManualReference ? 1 : 0,
          finalManualReason,
          finalDateAd,
          finalDateBs,
          supplierAccountId,
          settlementMode || 'DEBIT_NOTE',
          refundAccountId || null,
          finalReturnReason,
          totalAmount,
          req.user!.id
        ]
      );

      const pReturnId = Number(resRun.lastInsertRowid);

      // 2. Line items & stock deduction
      for (const line of items) {
        if (line.originalItemId) {
          const origLine = await dbHelper.get('SELECT quantity, returned_quantity FROM purchase_invoice_items WHERE id = ?', [line.originalItemId]);
          if (origLine) {
            const maxReturnable = roundMoney(origLine.quantity - origLine.returned_quantity);
            if (line.quantity > maxReturnable) {
              throw new Error(`Return quantity (${line.quantity}) exceeds remaining returnable quantity (${maxReturnable}) for this line.`);
            }
            await dbHelper.run(
              'UPDATE purchase_invoice_items SET returned_quantity = returned_quantity + ? WHERE id = ?',
              [line.quantity, line.originalItemId]
            );
          }
        }

        await dbHelper.run(
          `INSERT INTO purchase_return_items 
           (purchase_return_id, original_item_id, item_id, quantity, unit_id, unit_price, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            pReturnId,
            line.originalItemId || null,
            line.itemId,
            line.quantity,
            line.unitId || line.unit_id || 1,
            line.unitPrice,
            line.lineTotal
          ]
        );

        // Outward stock movement (Purchase return sends goods back to supplier)
        await InventoryService.recordMovement({
          fiscalYearId,
          itemId: line.itemId,
          dateAd: finalDateAd,
          dateBs: finalDateBs,
          movementType: 'PURCHASE_RETURN',
          referenceType: 'PURCHASE_RETURN',
          referenceId: pReturnId,
          quantityChange: -line.quantity, // Outward
          unitCost: line.unitPrice
        });
      }

      // 3. Double-entry accounting
      const purchaseReturnAccId = await AccountingService.getSystemAccountId('ACC-PRTN');
      const journalLines = [
        // Credit Purchase Return Account
        {
          accountId: purchaseReturnAccId,
          debit: 0,
          credit: totalAmount,
          narration: `Purchase Return #${returnNumber}`
        }
      ];

      if (settlementMode === 'REFUND') {
        const cashAccId = refundAccountId || await AccountingService.getSystemAccountId('ACC-CASH');
        journalLines.push({
          accountId: cashAccId,
          debit: totalAmount,
          credit: 0,
          narration: `Cash/Bank Refund received on Purchase Return #${returnNumber}`
        });
      } else {
        // Debit Note: reduces supplier payable
        journalLines.push({
          accountId: supplierAccountId,
          debit: totalAmount,
          credit: 0,
          narration: `Debit Note #${returnNumber} applied to supplier`
        });

        if (originalInvoiceId) {
          await dbHelper.run(
            'UPDATE purchase_invoices SET outstanding_balance = GREATEST(0, outstanding_balance - ?) WHERE id = ?',
            [totalAmount, originalInvoiceId]
          );
        }
      }

      await AccountingService.postJournalEntry({
        fiscalYearId,
        entryNumber: `JRN-${returnNumber}`,
        dateAd: finalDateAd,
        dateBs: finalDateBs,
        referenceType: 'PURCHASE_RETURN',
        referenceId: pReturnId,
        narration: `Purchase return ${returnNumber}: ${reason}`,
        lines: journalLines
      });

      // Audit Log
      await dbHelper.logAudit(req.user!.id, 'POST', 'PURCHASE_RETURN', pReturnId, JSON.stringify({ returnNumber, totalAmount }));

      return pReturnId;
    });

    res.json({ success: true, returnId, message: `Purchase Return ${returnNumber} posted successfully.` });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

export default router;
