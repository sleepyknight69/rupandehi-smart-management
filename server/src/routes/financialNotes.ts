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

// ==========================================
// 1. GET /api/financial-notes (List & Search)
// ==========================================
router.get('/', requireActiveAdmin, async (req: Request, res: Response) => {
  const fiscalYearId = parseInt(req.query.fiscalYearId as string, 10);
  const noteType = req.query.noteType as string; // 'CREDIT_NOTE' | 'DEBIT_NOTE' | undefined
  const search = (req.query.search as string || '').trim().toLowerCase();
  const startDate = req.query.startDate as string;
  const endDate = req.query.endDate as string;
  const status = req.query.status as string;

  let sql = `
    SELECT 
      fn.id,
      fn.fiscal_year_id,
      fn.note_type,
      fn.series,
      fn.voucher_number,
      fn.date_ad,
      fn.date_bs,
      fn.party_account_id,
      fn.total_amount,
      fn.related_document_type,
      fn.related_document_id,
      fn.narration,
      fn.status,
      fn.cancellation_reason,
      fn.created_at,
      p.name as party_name,
      p.code as party_code,
      p.phone as party_phone,
      u.username as created_by_name,
      (SELECT COUNT(*) FROM financial_note_lines WHERE note_id = fn.id) as line_count,
      CASE 
        WHEN fn.related_document_type = 'SALES_INVOICE' THEN (SELECT invoice_number FROM sales_invoices WHERE id = fn.related_document_id)
        WHEN fn.related_document_type = 'PURCHASE_INVOICE' THEN (SELECT purchase_number FROM purchase_invoices WHERE id = fn.related_document_id)
        ELSE NULL
      END as related_document_number
    FROM financial_notes fn
    LEFT JOIN accounts p ON fn.party_account_id = p.id
    LEFT JOIN users u ON fn.created_by = u.id
    WHERE (fn.business_id = ? OR fn.business_id IS NULL)
  `;

  const businessId = req.businessId || 'BIZ-0001';
  const params: any[] = [businessId];

  if (fiscalYearId && !isNaN(fiscalYearId)) {
    sql += ' AND fn.fiscal_year_id = ?';
    params.push(fiscalYearId);
  }

  if (noteType && (noteType === 'CREDIT_NOTE' || noteType === 'DEBIT_NOTE')) {
    sql += ' AND fn.note_type = ?';
    params.push(noteType);
  }

  if (status) {
    sql += ' AND fn.status = ?';
    params.push(status);
  }

  if (startDate) {
    sql += ' AND fn.date_ad >= ?';
    params.push(startDate);
  }

  if (endDate) {
    sql += ' AND fn.date_ad <= ?';
    params.push(endDate);
  }

  if (search) {
    sql += ` AND (
      LOWER(fn.voucher_number) LIKE ? 
      OR LOWER(fn.series) LIKE ? 
      OR LOWER(p.name) LIKE ? 
      OR LOWER(COALESCE(fn.narration, '')) LIKE ?
    )`;
    const wildcard = `%${search}%`;
    params.push(wildcard, wildcard, wildcard, wildcard);
  }

  sql += ' ORDER BY fn.date_ad DESC, fn.id DESC';

  const notes = await dbHelper.all(sql, params);
  res.json({ success: true, notes });
});

// ==========================================
// 2. GET /api/financial-notes/next-number
// ==========================================
router.get('/next-number', requireActiveAdmin, async (req: Request, res: Response) => {
  const noteType = (req.query.noteType as string || req.query.type as string || 'CREDIT_NOTE') as 'CREDIT_NOTE' | 'DEBIT_NOTE';
  const fiscalYearId = await resolveFiscalYearId(req.query.fiscalYearId);
  const series = (req.query.series as string || 'Main').trim();

  const prefix = noteType === 'CREDIT_NOTE' ? 'CN' : 'DN';
  const nextNumber = await AccountingService.generateDocumentNumber(prefix, fiscalYearId, 'financial_notes', 'voucher_number');

  res.json({
    success: true,
    nextNumber,
    voucherNumber: nextNumber,
    series,
    noteType,
    fiscalYearId
  });
});

// ==========================================
// 3. GET /api/financial-notes/outstanding-documents
// ==========================================
router.get('/outstanding-documents', requireActiveAdmin, async (req: Request, res: Response) => {
  const partyAccountId = parseInt(req.query.partyAccountId as string, 10);
  const noteType = req.query.noteType as string; // CREDIT_NOTE (Sales) or DEBIT_NOTE (Purchases)

  if (!partyAccountId || isNaN(partyAccountId)) {
    res.json({ success: true, documents: [] });
    return;
  }

  let documents: any[] = [];

  if (noteType === 'CREDIT_NOTE') {
    // Return customer sales invoices with outstanding balance
    documents = await dbHelper.all(
      `SELECT 
         id, invoice_number as doc_number, 'SALES_INVOICE' as doc_type,
         date_bs, date_ad, total_amount, paid_amount, outstanding_balance
       FROM sales_invoices
       WHERE customer_account_id = ? 
         AND status = 'POSTED'
         AND outstanding_balance > 0
       ORDER BY date_ad ASC, id ASC`,
      [partyAccountId]
    );
  } else if (noteType === 'DEBIT_NOTE') {
    // Return supplier purchase invoices with outstanding balance
    documents = await dbHelper.all(
      `SELECT 
         id, purchase_number as doc_number, 'PURCHASE_INVOICE' as doc_type,
         supplier_bill_no, date_bs, date_ad, total_amount, paid_amount, outstanding_balance
       FROM purchase_invoices
       WHERE supplier_account_id = ? 
         AND status = 'POSTED'
         AND outstanding_balance > 0
       ORDER BY date_ad ASC, id ASC`,
      [partyAccountId]
    );
  }

  res.json({ success: true, documents });
});

// ==========================================
// 4. GET /api/financial-notes/:id (Detail & Audit)
// ==========================================
router.get('/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);

  const note = await dbHelper.get(
    `SELECT 
       fn.*,
       p.name as party_name,
       p.code as party_code,
       p.phone as party_phone,
       p.address as party_address,
       p.pan_number as party_pan,
       u.username as created_by_name,
       CASE 
         WHEN fn.related_document_type = 'SALES_INVOICE' THEN (SELECT invoice_number FROM sales_invoices WHERE id = fn.related_document_id)
         WHEN fn.related_document_type = 'PURCHASE_INVOICE' THEN (SELECT purchase_number FROM purchase_invoices WHERE id = fn.related_document_id)
         ELSE NULL
       END as related_document_number,
       CASE 
         WHEN fn.related_document_type = 'SALES_INVOICE' THEN (SELECT total_amount FROM sales_invoices WHERE id = fn.related_document_id)
         WHEN fn.related_document_type = 'PURCHASE_INVOICE' THEN (SELECT total_amount FROM purchase_invoices WHERE id = fn.related_document_id)
         ELSE NULL
       END as related_document_total
     FROM financial_notes fn
     LEFT JOIN accounts p ON fn.party_account_id = p.id
     LEFT JOIN users u ON fn.created_by = u.id
     WHERE fn.id = ?`,
    [id]
  );

  if (!note) {
    res.status(404).json({ success: false, error: 'Debit/Credit Note not found.' });
    return;
  }

  const lines = await dbHelper.all(
    `SELECT 
       fnl.*,
       a.name as account_name,
       a.code as account_code,
       ag.name as group_name,
       ag.nature as group_nature
     FROM financial_note_lines fnl
     JOIN accounts a ON fnl.account_id = a.id
     JOIN account_groups ag ON a.group_id = ag.id
     WHERE fnl.note_id = ?
     ORDER BY fnl.line_number ASC`,
    [id]
  );

  const history = await dbHelper.all(
    `SELECT h.*, u.username as changed_by_name
     FROM financial_note_history h
     LEFT JOIN users u ON h.changed_by = u.id
     WHERE h.note_id = ?
     ORDER BY h.id DESC`,
    [id]
  );

  res.json({
    success: true,
    note,
    lines,
    history
  });
});

// ==========================================
// 5. POST /api/financial-notes (Create & Post)
// ==========================================
router.post('/', requireActiveAdmin, async (req: Request, res: Response) => {
  const {
    fiscalYearId,
    noteType, // 'CREDIT_NOTE' | 'DEBIT_NOTE'
    series = 'Main',
    voucherNumber,
    dateBs,
    dateAd,
    partyAccountId,
    relatedDocumentType = 'NONE', // 'SALES_INVOICE' | 'PURCHASE_INVOICE' | 'NONE'
    relatedDocumentId,
    narration,
    lines, // array of { dcType, accountId, debitAmount, creditAmount, shortNarration }
    idempotencyKey
  } = req.body;

  // 1. Validations
  const resolvedFyId = await resolveFiscalYearId(fiscalYearId);

  if (!resolvedFyId || !noteType || !lines || !Array.isArray(lines) || lines.length < 2) {
    res.status(400).json({
      success: false,
      error: 'Please provide all required fields with at least 2 debit/credit rows.'
    });
    return;
  }

  if (noteType !== 'CREDIT_NOTE' && noteType !== 'DEBIT_NOTE') {
    res.status(400).json({ success: false, error: 'Invalid note type.' });
    return;
  }

  // Check Fiscal Year Open Status
  const fy = await dbHelper.get('SELECT id, is_closed FROM fiscal_years WHERE id = ?', [resolvedFyId]);
  if (!fy) {
    res.status(404).json({ success: false, error: 'Fiscal year not found.' });
    return;
  }
  if (fy.is_closed) {
    res.status(400).json({
      success: false,
      error: 'This fiscal year is closed. Transactions cannot be posted in a closed year.'
    });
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

  // Idempotency check
  if (idempotencyKey) {
    const existingKey = await dbHelper.get('SELECT id, voucher_number FROM financial_notes WHERE idempotency_key = ?', [idempotencyKey]);
    if (existingKey) {
      res.json({
        success: true,
        message: 'Note was already posted.',
        noteId: existingKey.id,
        voucherNumber: existingKey.voucher_number
      });
      return;
    }
  }

  // Validate balanced Debits and Credits
  let totalDebit = 0;
  let totalCredit = 0;
  const processedLines: any[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const accId = parseInt(line.accountId, 10);
    const dc = line.dcType === 'CR' ? 'CR' : 'DR';
    let deb = roundMoney(parseFloat(String(line.debitAmount)) || 0);
    let cre = roundMoney(parseFloat(String(line.creditAmount)) || 0);

    if (!accId || isNaN(accId)) {
      res.status(400).json({ success: false, error: `Row #${i + 1} is missing an Account.` });
      return;
    }

    if (dc === 'DR') {
      cre = 0;
      if (deb <= 0) {
        res.status(400).json({ success: false, error: `Row #${i + 1} has Dr selected but no valid Debit amount.` });
        return;
      }
    } else {
      deb = 0;
      if (cre <= 0) {
        res.status(400).json({ success: false, error: `Row #${i + 1} has Cr selected but no valid Credit amount.` });
        return;
      }
    }

    totalDebit += deb;
    totalCredit += cre;

    processedLines.push({
      lineNumber: i + 1,
      dcType: dc,
      accountId: accId,
      debitAmount: deb,
      creditAmount: cre,
      shortNarration: (line.shortNarration || '').trim() || null
    });
  }

  totalDebit = roundMoney(totalDebit);
  totalCredit = roundMoney(totalCredit);

  if (totalDebit <= 0) {
    res.status(400).json({ success: false, error: 'Total amount must be greater than zero.' });
    return;
  }

  if (Math.abs(roundMoney(totalDebit - totalCredit)) > 0.001) {
    res.status(400).json({
      success: false,
      error: `Debit total (NPR ${totalDebit}) must exactly equal Credit total (NPR ${totalCredit}).`
    });
    return;
  }

  // Generate / Validate Voucher Number
  const prefix = noteType === 'CREDIT_NOTE' ? 'CN' : 'DN';
  const finalVoucherNumber = (voucherNumber && voucherNumber.trim()) 
    || await AccountingService.generateDocumentNumber(prefix, resolvedFyId, 'financial_notes', 'voucher_number');

  // Prevent duplicate voucher number
  const existingVoucher = await dbHelper.get(
    'SELECT id FROM financial_notes WHERE fiscal_year_id = ? AND note_type = ? AND voucher_number = ?',
    [resolvedFyId, noteType, finalVoucherNumber]
  );
  if (existingVoucher) {
    res.status(400).json({
      success: false,
      error: `Voucher number '${finalVoucherNumber}' already exists for this fiscal year.`
    });
    return;
  }

  // Detect primary party if not provided explicitly
  let finalPartyId = partyAccountId ? parseInt(partyAccountId, 10) : null;
  if (!finalPartyId) {
    for (const pl of processedLines) {
      const acc = await dbHelper.get(
        `SELECT a.id, ag.name as group_name FROM accounts a 
         JOIN account_groups ag ON a.group_id = ag.id WHERE a.id = ?`,
        [pl.accountId]
      );
      if (acc) {
        if (noteType === 'CREDIT_NOTE' && acc.group_name.toLowerCase().includes('debtor')) {
          finalPartyId = acc.id;
          break;
        } else if (noteType === 'DEBIT_NOTE' && acc.group_name.toLowerCase().includes('creditor')) {
          finalPartyId = acc.id;
          break;
        }
      }
    }
  }

  // ATOMIC DATABASE TRANSACTION
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  let createdNoteId = 0;

  try {
    await dbHelper.transaction(async () => {
      const businessId = req.businessId || 'BIZ-0001';
      // 1. Insert into financial_notes
      const resRun = await dbHelper.run(
        `INSERT INTO financial_notes 
         (business_id, fiscal_year_id, note_type, series, voucher_number, date_ad, date_bs, party_account_id, 
          total_amount, related_document_type, related_document_id, narration, status, idempotency_key, 
          created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'POSTED', ?, ?, ?, ?)`,
        [
          businessId,
          resolvedFyId,
          noteType,
          series.trim() || 'Main',
          finalVoucherNumber,
          finalDateAd,
          finalDateBs,
          finalPartyId || null,
          totalDebit,
          relatedDocumentType !== 'NONE' ? relatedDocumentType : null,
          relatedDocumentId ? parseInt(relatedDocumentId, 10) : null,
          narration ? narration.trim() : null,
          idempotencyKey || null,
          req.user!.id,
          now,
          now
        ]
      );

      createdNoteId = Number(resRun.lastInsertRowid);

      // 2. Insert lines
      for (const pl of processedLines) {
        await dbHelper.run(
          `INSERT INTO financial_note_lines 
           (note_id, line_number, dc_type, account_id, debit_amount, credit_amount, short_narration)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            createdNoteId,
            pl.lineNumber,
            pl.dcType,
            pl.accountId,
            pl.debitAmount,
            pl.creditAmount,
            pl.shortNarration
          ]
        );
      }

      // 3. Post double-entry journal entry
      await AccountingService.postJournalEntry({
        fiscalYearId: resolvedFyId,
        entryNumber: finalVoucherNumber,
        dateAd: finalDateAd,
        dateBs: finalDateBs,
        referenceType: noteType,
        referenceId: createdNoteId,
        narration: narration || `${noteType === 'CREDIT_NOTE' ? 'Credit Note' : 'Debit Note'} #${finalVoucherNumber}`,
        lines: processedLines.map(l => ({
          accountId: l.accountId,
          debit: l.debitAmount,
          credit: l.creditAmount,
          narration: l.shortNarration || narration
        }))
      });

      // 4. Update linked document outstanding balance if applicable
      if (relatedDocumentId && relatedDocumentType !== 'NONE') {
        const docId = parseInt(relatedDocumentId, 10);

        if (relatedDocumentType === 'SALES_INVOICE') {
          const appliedCredit = processedLines
            .filter(l => l.accountId === finalPartyId && l.dcType === 'CR')
            .reduce((sum, l) => sum + l.creditAmount, 0);

          const adjustmentAmount = appliedCredit > 0 ? appliedCredit : totalDebit;
          const inv = await dbHelper.get(
            'SELECT id, total_amount, paid_amount, outstanding_balance FROM sales_invoices WHERE id = ?',
            [docId]
          );

          if (inv) {
            const newPaid = roundMoney(inv.paid_amount + adjustmentAmount);
            const newOutstanding = Math.max(0, roundMoney(inv.total_amount - newPaid));
            await dbHelper.run(
              'UPDATE sales_invoices SET paid_amount = ?, outstanding_balance = ? WHERE id = ?',
              [newPaid, newOutstanding, inv.id]
            );
          }
        } else if (relatedDocumentType === 'PURCHASE_INVOICE') {
          const appliedDebit = processedLines
            .filter(l => l.accountId === finalPartyId && l.dcType === 'DR')
            .reduce((sum, l) => sum + l.debitAmount, 0);

          const adjustmentAmount = appliedDebit > 0 ? appliedDebit : totalDebit;
          const bill = await dbHelper.get(
            'SELECT id, total_amount, paid_amount, outstanding_balance FROM purchase_invoices WHERE id = ?',
            [docId]
          );

          if (bill) {
            const newPaid = roundMoney(bill.paid_amount + adjustmentAmount);
            const newOutstanding = Math.max(0, roundMoney(bill.total_amount - newPaid));
            await dbHelper.run(
              'UPDATE purchase_invoices SET paid_amount = ?, outstanding_balance = ? WHERE id = ?',
              [newPaid, newOutstanding, bill.id]
            );
          }
        }
      }

      // 5. Record initial history
      await dbHelper.run(
        `INSERT INTO financial_note_history (note_id, action, changed_by, changes_summary, created_at)
         VALUES (?, 'CREATED', ?, ?, ?)`,
        [
          createdNoteId,
          req.user!.id,
          `Initial note created for NPR ${totalDebit} with ${processedLines.length} lines.`,
          now
        ]
      );

      // Audit Log
      await dbHelper.logAudit(
        req.user!.id,
        'CREATE',
        noteType,
        createdNoteId,
        JSON.stringify({ voucherNumber: finalVoucherNumber, totalAmount: totalDebit }),
        req.ip || null
      );
    });

    res.json({
      success: true,
      message: `${noteType === 'CREDIT_NOTE' ? 'Credit Note' : 'Debit Note'} posted successfully.`,
      noteId: createdNoteId,
      voucherNumber: finalVoucherNumber
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || 'Failed to save financial note.' });
  }
});

// ==========================================
// 6. PUT /api/financial-notes/:id (Edit Note)
// ==========================================
router.put('/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);

  const existingNote = await dbHelper.get('SELECT * FROM financial_notes WHERE id = ?', [id]);
  if (!existingNote) {
    res.status(404).json({ success: false, error: 'Note not found.' });
    return;
  }

  if (existingNote.status === 'CANCELLED') {
    res.status(400).json({ success: false, error: 'Cancelled notes cannot be modified.' });
    return;
  }

  const {
    series = existingNote.series,
    voucherNumber = existingNote.voucher_number,
    dateBs = existingNote.date_bs,
    dateAd = existingNote.date_ad,
    partyAccountId = existingNote.party_account_id,
    relatedDocumentType = existingNote.related_document_type,
    relatedDocumentId = existingNote.related_document_id,
    narration,
    lines
  } = req.body;

  if (!lines || !Array.isArray(lines) || lines.length < 2) {
    res.status(400).json({ success: false, error: 'At least 2 debit/credit lines are required.' });
    return;
  }

  // Validate balanced Debits and Credits
  let totalDebit = 0;
  let totalCredit = 0;
  const processedLines: any[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const accId = parseInt(line.accountId, 10);
    const dc = line.dcType === 'CR' ? 'CR' : 'DR';
    let deb = roundMoney(parseFloat(String(line.debitAmount)) || 0);
    let cre = roundMoney(parseFloat(String(line.creditAmount)) || 0);

    if (!accId || isNaN(accId)) {
      res.status(400).json({ success: false, error: `Row #${i + 1} is missing an Account.` });
      return;
    }

    if (dc === 'DR') {
      cre = 0;
      if (deb <= 0) {
        res.status(400).json({ success: false, error: `Row #${i + 1} has Dr selected but no valid Debit amount.` });
        return;
      }
    } else {
      deb = 0;
      if (cre <= 0) {
        res.status(400).json({ success: false, error: `Row #${i + 1} has Cr selected but no valid Credit amount.` });
        return;
      }
    }

    totalDebit += deb;
    totalCredit += cre;

    processedLines.push({
      lineNumber: i + 1,
      dcType: dc,
      accountId: accId,
      debitAmount: deb,
      creditAmount: cre,
      shortNarration: (line.shortNarration || '').trim() || null
    });
  }

  totalDebit = roundMoney(totalDebit);
  totalCredit = roundMoney(totalCredit);

  if (Math.abs(roundMoney(totalDebit - totalCredit)) > 0.001) {
    res.status(400).json({
      success: false,
      error: `Debit total (NPR ${totalDebit}) must equal Credit total (NPR ${totalCredit}).`
    });
    return;
  }

  let finalDateAd = dateAd;
  let finalDateBs = dateBs;
  if (!finalDateBs && finalDateAd) finalDateBs = adToBs(finalDateAd);
  else if (!finalDateAd && finalDateBs) finalDateAd = bsToAd(finalDateBs);

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');

  try {
    await dbHelper.transaction(async () => {
      // 1. Reverse previous document allocation if exists
      if (existingNote.related_document_id && existingNote.related_document_type) {
        if (existingNote.related_document_type === 'SALES_INVOICE') {
          const inv = await dbHelper.get('SELECT id, total_amount, paid_amount FROM sales_invoices WHERE id = ?', [existingNote.related_document_id]);
          if (inv) {
            const revertedPaid = Math.max(0, roundMoney(inv.paid_amount - existingNote.total_amount));
            const revertedOut = Math.max(0, roundMoney(inv.total_amount - revertedPaid));
            await dbHelper.run('UPDATE sales_invoices SET paid_amount = ?, outstanding_balance = ? WHERE id = ?', [revertedPaid, revertedOut, inv.id]);
          }
        } else if (existingNote.related_document_type === 'PURCHASE_INVOICE') {
          const bill = await dbHelper.get('SELECT id, total_amount, paid_amount FROM purchase_invoices WHERE id = ?', [existingNote.related_document_id]);
          if (bill) {
            const revertedPaid = Math.max(0, roundMoney(bill.paid_amount - existingNote.total_amount));
            const revertedOut = Math.max(0, roundMoney(bill.total_amount - revertedPaid));
            await dbHelper.run('UPDATE purchase_invoices SET paid_amount = ?, outstanding_balance = ? WHERE id = ?', [revertedPaid, revertedOut, bill.id]);
          }
        }
      }

      // 2. Cancel previous journal entry
      await AccountingService.cancelJournalEntry(existingNote.note_type, id, 'Note modified by administrator');

      // 3. Update financial_notes header
      await dbHelper.run(
        `UPDATE financial_notes 
         SET series = ?, voucher_number = ?, date_ad = ?, date_bs = ?, party_account_id = ?,
             total_amount = ?, related_document_type = ?, related_document_id = ?, narration = ?, updated_at = ?
         WHERE id = ?`,
        [
          series,
          voucherNumber,
          finalDateAd,
          finalDateBs,
          partyAccountId ? parseInt(partyAccountId, 10) : null,
          totalDebit,
          relatedDocumentType !== 'NONE' ? relatedDocumentType : null,
          relatedDocumentId ? parseInt(relatedDocumentId, 10) : null,
          narration ? narration.trim() : null,
          now,
          id
        ]
      );

      // 4. Delete existing lines and re-insert
      await dbHelper.run('DELETE FROM financial_note_lines WHERE note_id = ?', [id]);
      for (const pl of processedLines) {
        await dbHelper.run(
          `INSERT INTO financial_note_lines 
           (note_id, line_number, dc_type, account_id, debit_amount, credit_amount, short_narration)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            pl.lineNumber,
            pl.dcType,
            pl.accountId,
            pl.debitAmount,
            pl.creditAmount,
            pl.shortNarration
          ]
        );
      }

      // 5. Post new balanced journal entry
      await AccountingService.postJournalEntry({
        fiscalYearId: existingNote.fiscal_year_id,
        entryNumber: voucherNumber,
        dateAd: finalDateAd,
        dateBs: finalDateBs,
        referenceType: existingNote.note_type,
        referenceId: id,
        narration: narration || `${existingNote.note_type === 'CREDIT_NOTE' ? 'Credit Note' : 'Debit Note'} #${voucherNumber}`,
        lines: processedLines.map(l => ({
          accountId: l.accountId,
          debit: l.debitAmount,
          credit: l.creditAmount,
          narration: l.shortNarration || narration
        }))
      });

      // 6. Apply new document allocation if selected
      if (relatedDocumentId && relatedDocumentType !== 'NONE') {
        const docId = parseInt(relatedDocumentId, 10);
        if (relatedDocumentType === 'SALES_INVOICE') {
          const inv = await dbHelper.get('SELECT id, total_amount, paid_amount FROM sales_invoices WHERE id = ?', [docId]);
          if (inv) {
            const newPaid = roundMoney(inv.paid_amount + totalDebit);
            const newOut = Math.max(0, roundMoney(inv.total_amount - newPaid));
            await dbHelper.run('UPDATE sales_invoices SET paid_amount = ?, outstanding_balance = ? WHERE id = ?', [newPaid, newOut, inv.id]);
          }
        } else if (relatedDocumentType === 'PURCHASE_INVOICE') {
          const bill = await dbHelper.get('SELECT id, total_amount, paid_amount FROM purchase_invoices WHERE id = ?', [docId]);
          if (bill) {
            const newPaid = roundMoney(bill.paid_amount + totalDebit);
            const newOut = Math.max(0, roundMoney(bill.total_amount - newPaid));
            await dbHelper.run('UPDATE purchase_invoices SET paid_amount = ?, outstanding_balance = ? WHERE id = ?', [newPaid, newOut, bill.id]);
          }
        }
      }

      // 7. Record edit in history
      await dbHelper.run(
        `INSERT INTO financial_note_history (note_id, action, changed_by, changes_summary, created_at)
         VALUES (?, 'MODIFIED', ?, ?, ?)`,
        [
          id,
          req.user!.id,
          `Modified note details. New total amount: NPR ${totalDebit}.`,
          now
        ]
      );

      await dbHelper.logAudit(
        req.user!.id,
        'UPDATE',
        existingNote.note_type,
        id,
        JSON.stringify({ voucherNumber, totalAmount: totalDebit }),
        req.ip || null
      );
    });

    res.json({ success: true, message: 'Note updated successfully.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || 'Failed to update note.' });
  }
});

// ==========================================
// 7. POST /api/financial-notes/:id/cancel
// ==========================================
router.post('/:id/cancel', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const { reason = 'Cancelled by administrator' } = req.body;

  const note = await dbHelper.get('SELECT * FROM financial_notes WHERE id = ?', [id]);
  if (!note) {
    res.status(404).json({ success: false, error: 'Note not found.' });
    return;
  }

  if (note.status === 'CANCELLED') {
    res.status(400).json({ success: false, error: 'Note is already cancelled.' });
    return;
  }

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');

  try {
    await dbHelper.transaction(async () => {
      // 1. Reverse document allocation if linked
      if (note.related_document_id && note.related_document_type) {
        if (note.related_document_type === 'SALES_INVOICE') {
          const inv = await dbHelper.get('SELECT id, total_amount, paid_amount FROM sales_invoices WHERE id = ?', [note.related_document_id]);
          if (inv) {
            const revertedPaid = Math.max(0, roundMoney(inv.paid_amount - note.total_amount));
            const revertedOut = Math.max(0, roundMoney(inv.total_amount - revertedPaid));
            await dbHelper.run('UPDATE sales_invoices SET paid_amount = ?, outstanding_balance = ? WHERE id = ?', [revertedPaid, revertedOut, inv.id]);
          }
        } else if (note.related_document_type === 'PURCHASE_INVOICE') {
          const bill = await dbHelper.get('SELECT id, total_amount, paid_amount FROM purchase_invoices WHERE id = ?', [note.related_document_id]);
          if (bill) {
            const revertedPaid = Math.max(0, roundMoney(bill.paid_amount - note.total_amount));
            const revertedOut = Math.max(0, roundMoney(bill.total_amount - revertedPaid));
            await dbHelper.run('UPDATE purchase_invoices SET paid_amount = ?, outstanding_balance = ? WHERE id = ?', [revertedPaid, revertedOut, bill.id]);
          }
        }
      }

      // 2. Cancel journal entry
      await AccountingService.cancelJournalEntry(note.note_type, id, reason);

      // 3. Update status
      await dbHelper.run(
        `UPDATE financial_notes SET status = 'CANCELLED', cancellation_reason = ?, updated_at = ? WHERE id = ?`,
        [reason, now, id]
      );

      // 4. Record history
      await dbHelper.run(
        `INSERT INTO financial_note_history (note_id, action, changed_by, changes_summary, created_at)
         VALUES (?, 'CANCELLED', ?, ?, ?)`,
        [id, req.user!.id, `Cancelled note: ${reason}`, now]
      );

      await dbHelper.logAudit(
        req.user!.id,
        'CANCEL',
        note.note_type,
        id,
        JSON.stringify({ voucherNumber: note.voucher_number, reason }),
        req.ip || null
      );
    });

    res.json({ success: true, message: 'Note has been successfully cancelled and reversed.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || 'Failed to cancel note.' });
  }
});

export default router;
