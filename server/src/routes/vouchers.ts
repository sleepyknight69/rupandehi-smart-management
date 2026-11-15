import { Router, Request, Response } from 'express';
import { dbHelper } from '../db/connection';
import { requireActiveAdmin } from '../middleware/auth';
import { AccountingService, roundMoney } from '../services/accounting';
import { adToBs, bsToAd, isValidBsDate, isDateInFiscalYear } from '../services/nepaliDate';

const router = Router();

// GET /api/vouchers/outstanding-invoices
router.get('/outstanding-invoices', requireActiveAdmin, async (req: Request, res: Response) => {
  const partyAccountId = parseInt(req.query.partyAccountId as string, 10);
  const voucherType = req.query.voucherType as string; // 'RECEIPT' or 'PAYMENT'
  const fiscalYearId = parseInt(req.query.fiscalYearId as string, 10) || 1;

  if (!partyAccountId || !voucherType) {
    res.status(400).json({ success: false, error: 'Party account ID and voucher type are required.' });
    return;
  }

  if (voucherType === 'RECEIPT') {
    // Receipts allocate against Sales Invoices (Customer receivables)
    const sales = await dbHelper.all(
      `SELECT id, invoice_number as doc_number, date_ad, date_bs, total_amount, paid_amount, outstanding_balance 
       FROM sales_invoices 
       WHERE customer_account_id = ? AND fiscal_year_id = ? AND status = 'POSTED' AND outstanding_balance > 0
       ORDER BY date_ad ASC`,
      [partyAccountId, fiscalYearId]
    );
    res.json({ success: true, outstandingInvoices: sales, documentType: 'SALES_INVOICE' });
  } else {
    // Payments allocate against Purchase Invoices (Supplier payables)
    const purchases = await dbHelper.all(
      `SELECT id, purchase_number as doc_number, supplier_bill_no, date_ad, date_bs, total_amount, paid_amount, outstanding_balance 
       FROM purchase_invoices 
       WHERE supplier_account_id = ? AND fiscal_year_id = ? AND status = 'POSTED' AND outstanding_balance > 0
       ORDER BY date_ad ASC`,
      [partyAccountId, fiscalYearId]
    );
    res.json({ success: true, outstandingInvoices: purchases, documentType: 'PURCHASE_INVOICE' });
  }
});

// GET /api/vouchers
router.get('/', requireActiveAdmin, async (req: Request, res: Response) => {
  const fiscalYearId = parseInt(req.query.fiscalYearId as string, 10) || 1;
  const voucherType = req.query.voucherType as string; // 'PAYMENT' or 'RECEIPT'
  const partyId = req.query.partyId ? parseInt(req.query.partyId as string, 10) : null;
  const search = (req.query.search as string || '').trim().toLowerCase();
  const startDate = req.query.startDate as string;
  const endDate = req.query.endDate as string;

  const businessId = req.businessId || 'BIZ-0001';
  let sql = `
    SELECT v.*, party.name as party_name, party.phone as party_phone, cash.name as cash_bank_name,
      (SELECT COALESCE(SUM(allocated_amount), 0) FROM voucher_allocations WHERE voucher_id = v.id) as allocated_total
    FROM vouchers v
    LEFT JOIN accounts party ON v.party_account_id = party.id
    LEFT JOIN accounts cash ON v.cash_bank_account_id = cash.id
    WHERE v.fiscal_year_id = ? AND (v.business_id = ? OR v.business_id IS NULL)
  `;
  const params: any[] = [fiscalYearId, businessId];

  if (voucherType) {
    sql += ' AND v.voucher_type = ?';
    params.push(voucherType);
  }

  if (partyId) {
    sql += ' AND v.party_account_id = ?';
    params.push(partyId);
  }

  if (search) {
    sql += ' AND (LOWER(v.voucher_number) LIKE ? OR LOWER(COALESCE(party.name, "")) LIKE ? OR LOWER(COALESCE(v.reference_number, "")) LIKE ? OR LOWER(COALESCE(v.short_narration, "")) LIKE ? OR LOWER(COALESCE(v.long_narration, "")) LIKE ? OR CAST(v.amount AS CHAR) LIKE ?)';
    const t = `%${search}%`;
    params.push(t, t, t, t, t, t);
  }

  if (startDate) {
    sql += ' AND v.date_ad >= ?';
    params.push(startDate);
  }

  if (endDate) {
    sql += ' AND v.date_ad <= ?';
    params.push(endDate);
  }

  sql += ' ORDER BY v.date_ad DESC, v.id DESC';

  const rows = await dbHelper.all(sql, params);
  const vouchers = rows.map((v: any) => ({
    ...v,
    unallocatedAmount: roundMoney(Math.max(0, v.amount - v.allocated_total))
  }));

  res.json({ success: true, vouchers });
});

// GET /api/vouchers/:id
router.get('/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const voucher = await dbHelper.get(
    `SELECT v.*, party.name as party_name, party.phone as party_phone,
       cash.name as cash_bank_name, fy.name as fiscal_year_name
     FROM vouchers v
     JOIN accounts party ON v.party_account_id = party.id
     JOIN accounts cash ON v.cash_bank_account_id = cash.id
     JOIN fiscal_years fy ON v.fiscal_year_id = fy.id
     WHERE v.id = ?`,
    [id]
  );

  if (!voucher) {
    res.status(404).json({ success: false, error: 'Voucher not found.' });
    return;
  }

  const allocations = await dbHelper.all(
    `SELECT va.*, 
       CASE 
         WHEN va.document_type = 'SALES_INVOICE' THEN (SELECT invoice_number FROM sales_invoices WHERE id = va.document_id)
         ELSE (SELECT purchase_number FROM purchase_invoices WHERE id = va.document_id)
       END as invoice_number
     FROM voucher_allocations va
     WHERE va.voucher_id = ?`,
    [id]
  );

  // Journal breakdown
  const journalLines = await dbHelper.all(
    `SELECT jel.*, a.name as account_name, a.code as account_code 
     FROM journal_entry_lines jel 
     JOIN journal_entries je ON jel.journal_entry_id = je.id 
     JOIN accounts a ON jel.account_id = a.id 
     WHERE (je.reference_type = 'PAYMENT' OR je.reference_type = 'RECEIPT') 
       AND je.reference_id = ? AND je.is_cancelled = 0`,
    [id]
  );

  res.json({
    success: true,
    voucher,
    allocations,
    journalLines
  });
});

// POST /api/vouchers
router.post('/', requireActiveAdmin, async (req: Request, res: Response) => {
  const {
    fiscalYearId,
    voucherType, // 'PAYMENT' or 'RECEIPT'
    partyAccountId,
    cashBankAccountId,
    amount,
    dateBs,
    dateAd,
    paymentMethod,
    referenceNumber,
    chequeNumber,
    chequeDateBs,
    chequeDateAd,
    chequeBankName,
    shortNarration,
    longNarration,
    allocations, // array of { documentId, documentType, allocatedAmount }
    idempotencyKey
  } = req.body;

  if (!fiscalYearId || !voucherType || !partyAccountId || !cashBankAccountId || !amount) {
    res.status(400).json({ success: false, error: 'Voucher type, party account, cash/bank account, and amount are required.' });
    return;
  }

  const totalVoucherAmount = roundMoney(parseFloat(amount));
  if (totalVoucherAmount <= 0) {
    res.status(400).json({ success: false, error: 'Amount must be greater than zero.' });
    return;
  }

  // Idempotency check
  if (idempotencyKey) {
    const existingKey = await dbHelper.get('SELECT id FROM vouchers WHERE idempotency_key = ?', [idempotencyKey]);
    if (existingKey) {
      const existingV = await dbHelper.get('SELECT * FROM vouchers WHERE id = ?', [existingKey.id]);
      res.json({ success: true, voucher: existingV, isDuplicate: true });
      return;
    }
  }

  const fy = await dbHelper.get('SELECT * FROM fiscal_years WHERE id = ?', [fiscalYearId]);
  if (!fy) {
    res.status(400).json({ success: false, error: 'Fiscal year not found.' });
    return;
  }
  if (fy.is_closed) {
    res.status(400).json({ success: false, error: `Fiscal year '${fy.name}' is closed. No new vouchers can be posted.` });
    return;
  }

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
      error: `Voucher date falls outside active fiscal year range (${fy.start_date_bs} to ${fy.end_date_bs}).`
    });
    return;
  }

  const prefix = voucherType === 'PAYMENT' ? 'PAY' : 'RCP';
  const voucherNumber = await AccountingService.generateDocumentNumber(prefix, fiscalYearId, 'vouchers', 'voucher_number');

  try {
    const voucherId = await dbHelper.transaction(async () => {
      let cleanPaymentMethod = paymentMethod || 'CASH';
      if (cleanPaymentMethod === 'ESEWA_KHALTI') cleanPaymentMethod = 'MOBILE_BANKING';
      if (!['CASH', 'BANK_TRANSFER', 'CHEQUE', 'MOBILE_BANKING', 'OTHER'].includes(cleanPaymentMethod)) {
        cleanPaymentMethod = 'OTHER';
      }

      const businessId = req.businessId || 'BIZ-0001';
      // 1. Insert Voucher
      const resRun = await dbHelper.run(
        `INSERT INTO vouchers 
         (business_id, fiscal_year_id, voucher_type, voucher_number, date_ad, date_bs, party_account_id, cash_bank_account_id, amount, payment_method, reference_number, short_narration, long_narration, status, idempotency_key, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'POSTED', ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        [
          businessId,
          fiscalYearId,
          voucherType,
          voucherNumber,
          finalDateAd,
          finalDateBs,
          partyAccountId,
          cashBankAccountId,
          totalVoucherAmount,
          cleanPaymentMethod,
          referenceNumber || null,
          shortNarration || null,
          longNarration || null,
          idempotencyKey || null,
          req.user!.id
        ]
      );

      const vId = Number(resRun.lastInsertRowid);

      // 2. Process Allocations
      let sumAllocated = 0;
      if (Array.isArray(allocations)) {
        for (const alloc of allocations) {
          const allocAmt = roundMoney(parseFloat(alloc.allocatedAmount) || 0);
          if (allocAmt <= 0) continue;

          if (voucherType === 'RECEIPT') {
            // Apply to sales invoice
            const inv = await dbHelper.get('SELECT outstanding_balance, paid_amount FROM sales_invoices WHERE id = ?', [alloc.documentId]);
            if (inv) {
              if (allocAmt > inv.outstanding_balance) {
                throw new Error(`Allocation NPR ${allocAmt} exceeds invoice outstanding balance NPR ${inv.outstanding_balance}`);
              }
              await dbHelper.run(
                'UPDATE sales_invoices SET paid_amount = paid_amount + ?, outstanding_balance = outstanding_balance - ? WHERE id = ?',
                [allocAmt, allocAmt, alloc.documentId]
              );
            }
          } else {
            // Apply to purchase invoice
            const inv = await dbHelper.get('SELECT outstanding_balance, paid_amount FROM purchase_invoices WHERE id = ?', [alloc.documentId]);
            if (inv) {
              if (allocAmt > inv.outstanding_balance) {
                throw new Error(`Allocation NPR ${allocAmt} exceeds purchase invoice outstanding balance NPR ${inv.outstanding_balance}`);
              }
              await dbHelper.run(
                'UPDATE purchase_invoices SET paid_amount = paid_amount + ?, outstanding_balance = outstanding_balance - ? WHERE id = ?',
                [allocAmt, allocAmt, alloc.documentId]
              );
            }
          }

          await dbHelper.run(
            `INSERT INTO voucher_allocations (voucher_id, document_type, document_id, allocated_amount)
             VALUES (?, ?, ?, ?)`,
            [vId, alloc.documentType || (voucherType === 'RECEIPT' ? 'SALES_INVOICE' : 'PURCHASE_INVOICE'), alloc.documentId, allocAmt]
          );

          sumAllocated += allocAmt;
        }
      }

      sumAllocated = roundMoney(sumAllocated);
      if (sumAllocated > totalVoucherAmount) {
        throw new Error(`Total invoice allocations (NPR ${sumAllocated}) cannot exceed the voucher amount (NPR ${totalVoucherAmount}).`);
      }

      // 3. Double-entry accounting
      const journalLines = [];
      if (voucherType === 'PAYMENT') {
        // Payment out: Debit Supplier/Party, Credit Cash/Bank
        journalLines.push({
          accountId: partyAccountId,
          debit: totalVoucherAmount,
          credit: 0,
          narration: shortNarration || `Payment voucher #${voucherNumber}`
        });
        journalLines.push({
          accountId: cashBankAccountId,
          debit: 0,
          credit: totalVoucherAmount,
          narration: `Paid via cash/bank on #${voucherNumber}`
        });
      } else {
        // Receipt in: Debit Cash/Bank, Credit Customer/Party
        journalLines.push({
          accountId: cashBankAccountId,
          debit: totalVoucherAmount,
          credit: 0,
          narration: `Received via cash/bank on #${voucherNumber}`
        });
        journalLines.push({
          accountId: partyAccountId,
          debit: 0,
          credit: totalVoucherAmount,
          narration: shortNarration || `Receipt voucher #${voucherNumber}`
        });
      }

      await AccountingService.postJournalEntry({
        fiscalYearId,
        entryNumber: `JRN-${voucherNumber}`,
        dateAd: finalDateAd,
        dateBs: finalDateBs,
        referenceType: voucherType as 'PAYMENT' | 'RECEIPT',
        referenceId: vId,
        narration: shortNarration || `${voucherType} voucher ${voucherNumber}`,
        lines: journalLines
      });

      // If Cheque, create reminder in calendar
      if (paymentMethod === 'CHEQUE') {
        const party = await dbHelper.get('SELECT name FROM accounts WHERE id = ?', [partyAccountId]);
        let chqDateAd = finalDateAd;
        let chqDateBs = finalDateBs;
        if (chequeDateBs && isValidBsDate(chequeDateBs)) {
          chqDateBs = chequeDateBs;
          chqDateAd = bsToAd(chequeDateBs);
        } else if (chequeDateAd) {
          chqDateAd = chequeDateAd;
          chqDateBs = adToBs(chequeDateAd);
        }

        const effectiveChequeNo = chequeNumber || referenceNumber || null;
        const effectiveBankName = chequeBankName || null;

        await dbHelper.run(
          `INSERT INTO calendar_events
           (fiscal_year_id, event_type, title, description, date_ad, date_bs, amount, cheque_number, bank_name, party_account_id, status, related_document_type, related_document_id, created_at, updated_at)
           VALUES (?, 'CHEQUE_REMINDER', ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
          [
            fiscalYearId,
            `Cheque ${voucherType === 'PAYMENT' ? 'Issue' : 'Receipt'}: ${party?.name || 'Party'} (#${voucherNumber})`,
            `Voucher #${voucherNumber} (${paymentMethod}) ref: ${effectiveChequeNo || 'None'}${effectiveBankName ? ' • ' + effectiveBankName : ''}`,
            chqDateAd,
            chqDateBs,
            totalVoucherAmount,
            effectiveChequeNo,
            effectiveBankName,
            partyAccountId,
            voucherType,
            vId
          ]
        );
      }

      // Audit Log
      await dbHelper.logAudit(req.user!.id, 'POST', voucherType, vId, JSON.stringify({ voucherNumber, totalVoucherAmount, sumAllocated }));

      return vId;
    });

    res.json({ success: true, voucherId, message: `${voucherType} voucher ${voucherNumber} recorded successfully.` });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// PUT /api/vouchers/:id - Modify existing voucher
router.put('/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const existingVoucher = await dbHelper.get('SELECT * FROM vouchers WHERE id = ?', [id]);
  if (!existingVoucher) {
    res.status(404).json({ success: false, error: 'Voucher not found.' });
    return;
  }

  if (existingVoucher.status === 'CANCELLED') {
    res.status(400).json({ success: false, error: 'Cannot modify a cancelled voucher.' });
    return;
  }

  const {
    dateBs,
    dateAd,
    cashBankAccountId = existingVoucher.cash_bank_account_id,
    paymentMethod = existingVoucher.payment_method,
    referenceNumber,
    shortNarration,
    longNarration
  } = req.body;

  let finalDateAd = dateAd || existingVoucher.date_ad;
  let finalDateBs = dateBs || existingVoucher.date_bs;
  if (dateBs && isValidBsDate(dateBs)) finalDateAd = bsToAd(dateBs);
  else if (dateAd) finalDateBs = adToBs(dateAd);

  try {
    await dbHelper.transaction(async () => {
      await dbHelper.run(
        `UPDATE vouchers
         SET date_ad = ?, date_bs = ?, cash_bank_account_id = ?, payment_method = ?,
             reference_number = ?, short_narration = ?, long_narration = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [
          finalDateAd,
          finalDateBs,
          cashBankAccountId,
          paymentMethod,
          referenceNumber !== undefined ? referenceNumber : existingVoucher.reference_number,
          shortNarration !== undefined ? shortNarration : existingVoucher.short_narration,
          longNarration !== undefined ? longNarration : existingVoucher.long_narration,
          id
        ]
      );

      // Update journal narration & date
      const je = await dbHelper.get('SELECT id FROM journal_entries WHERE reference_type = ? AND reference_id = ? AND is_cancelled = 0', [existingVoucher.voucher_type, id]);
      if (je) {
        await dbHelper.run(
          `UPDATE journal_entries SET date_ad = ?, date_bs = ?, narration = ? WHERE id = ?`,
          [finalDateAd, finalDateBs, shortNarration || `${existingVoucher.voucher_type} voucher ${existingVoucher.voucher_number}`, je.id]
        );
      }

      await dbHelper.logAudit(req.user!.id, 'UPDATE', existingVoucher.voucher_type, id, JSON.stringify({ voucherNumber: existingVoucher.voucher_number }));
    });

    const updated = await dbHelper.get('SELECT * FROM vouchers WHERE id = ?', [id]);
    res.json({ success: true, voucher: updated, message: `Voucher #${existingVoucher.voucher_number} updated successfully.` });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/vouchers/:id/cancel
router.post('/:id/cancel', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const { reason } = req.body;

  if (!reason || reason.trim().length < 5) {
    res.status(400).json({ success: false, error: 'A valid cancellation explanation is required.' });
    return;
  }

  const voucher = await dbHelper.get('SELECT * FROM vouchers WHERE id = ?', [id]);
  if (!voucher) {
    res.status(404).json({ success: false, error: 'Voucher not found.' });
    return;
  }

  if (voucher.status === 'CANCELLED') {
    res.status(400).json({ success: false, error: 'Voucher is already cancelled.' });
    return;
  }

  await dbHelper.transaction(async () => {
    // 1. Restore invoice outstanding amounts if allocations existed
    const allocs = await dbHelper.all('SELECT * FROM voucher_allocations WHERE voucher_id = ?', [id]);
    for (const alloc of allocs) {
      if (alloc.document_type === 'SALES_INVOICE') {
        await dbHelper.run(
          'UPDATE sales_invoices SET paid_amount = paid_amount - ?, outstanding_balance = outstanding_balance + ? WHERE id = ?',
          [alloc.allocated_amount, alloc.allocated_amount, alloc.document_id]
        );
      } else {
        await dbHelper.run(
          'UPDATE purchase_invoices SET paid_amount = paid_amount - ?, outstanding_balance = outstanding_balance + ? WHERE id = ?',
          [alloc.allocated_amount, alloc.allocated_amount, alloc.document_id]
        );
      }
    }

    // 2. Mark voucher cancelled
    await dbHelper.run(
      "UPDATE vouchers SET status = 'CANCELLED', cancellation_reason = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      [reason.trim(), id]
    );

    // 3. Cancel journal entry
    await AccountingService.cancelJournalEntry(voucher.voucher_type, id, reason.trim());

    // 4. Audit
    await dbHelper.logAudit(req.user!.id, 'CANCEL', voucher.voucher_type, id, JSON.stringify({ reason }));
  });

  res.json({ success: true, message: `${voucher.voucher_type} voucher #${voucher.voucher_number} has been cancelled and reversed.` });
});

export default router;
