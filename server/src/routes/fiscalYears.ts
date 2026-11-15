import { Router, Request, Response } from 'express';
import { dbHelper } from '../db/connection';
import { requireActiveAdmin } from '../middleware/auth';
import { CarryForwardService } from '../services/carryForward';
import { bsToAd, isValidBsDate } from '../services/nepaliDate';

const router = Router();

// GET /api/fiscal-years
router.get('/', requireActiveAdmin, async (req: Request, res: Response) => {
  const businessId = req.businessId || 'BIZ-0001';
  const years = await dbHelper.all(`
    SELECT fy.*, 
      (SELECT COUNT(*) FROM sales_invoices WHERE fiscal_year_id = fy.id AND (business_id = ? OR business_id IS NULL)) as sales_count,
      (SELECT COUNT(*) FROM purchase_invoices WHERE fiscal_year_id = fy.id AND (business_id = ? OR business_id IS NULL)) as purchase_count,
      (SELECT COUNT(*) FROM vouchers WHERE fiscal_year_id = fy.id AND (business_id = ? OR business_id IS NULL)) as voucher_count,
      cf.status as carry_forward_status,
      cf.is_stale as carry_forward_stale
    FROM fiscal_years fy
    LEFT JOIN fiscal_year_carry_forwards cf ON cf.to_fiscal_year_id = fy.id
    WHERE fy.business_id = ? OR fy.business_id IS NULL
    ORDER BY fy.id DESC
  `, [businessId, businessId, businessId, businessId]);

  res.json({ success: true, fiscalYears: years });
});

// POST /api/fiscal-years
router.post('/', requireActiveAdmin, async (req: Request, res: Response) => {
  const businessId = req.businessId || 'BIZ-0001';
  const { name, startDateBs, endDateBs } = req.body;

  if (!name || !startDateBs || !endDateBs) {
    res.status(400).json({ success: false, error: 'Name, Start Date (BS), and End Date (BS) are required.' });
    return;
  }

  if (!isValidBsDate(startDateBs) || !isValidBsDate(endDateBs)) {
    res.status(400).json({ success: false, error: 'Invalid Bikram Sambat start or end date.' });
    return;
  }

  const existing = await dbHelper.get(
    'SELECT id FROM fiscal_years WHERE name = ? AND (business_id = ? OR business_id IS NULL)',
    [name.trim(), businessId]
  );
  if (existing) {
    res.status(400).json({ success: false, error: `Fiscal year '${name}' already exists.` });
    return;
  }

  const startDateAd = bsToAd(startDateBs);
  const endDateAd = bsToAd(endDateBs);

  if (startDateAd >= endDateAd) {
    res.status(400).json({ success: false, error: 'Fiscal year start date must be before end date.' });
    return;
  }

  const now = new Date().toISOString();
  const result = await dbHelper.run(
    `INSERT INTO fiscal_years (business_id, name, start_date_bs, end_date_bs, start_date_ad, end_date_ad, is_closed, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
    [businessId, name.trim(), startDateBs, endDateBs, startDateAd, endDateAd, now]
  );

  await dbHelper.logAudit(req.user!.id, 'CREATE', 'FISCAL_YEAR', Number(result.lastInsertRowid), JSON.stringify({ name, startDateBs, endDateBs }));

  const created = await dbHelper.get('SELECT * FROM fiscal_years WHERE id = ?', [result.lastInsertRowid]);
  res.json({ success: true, fiscalYear: created, message: 'Fiscal year created successfully.' });
});

// PUT /api/fiscal-years/:id
router.put('/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const { name, isClosed, reopenReason } = req.body;

  const existing = await dbHelper.get('SELECT * FROM fiscal_years WHERE id = ?', [id]);
  if (!existing) {
    res.status(404).json({ success: false, error: 'Fiscal year not found.' });
    return;
  }

  const now = new Date().toISOString();

  // If reopening a closed fiscal year
  if (existing.is_closed === 1 && isClosed === false) {
    if (!reopenReason || reopenReason.trim().length < 5) {
      res.status(400).json({
        success: false,
        error: 'Reopening a closed fiscal year requires an explicit, documented explanation for audit compliance.'
      });
      return;
    }

    await dbHelper.run(
      `UPDATE fiscal_years 
       SET is_closed = 0, reopened_at = ?, reopened_reason = ? 
       WHERE id = ?`,
      [now, reopenReason.trim(), id]
    );

    // Check if next year had already carried forward from this year, mark it stale!
    await dbHelper.run(
      `UPDATE fiscal_year_carry_forwards 
       SET is_stale = 1 
       WHERE from_fiscal_year_id = ?`,
      [id]
    );

    await dbHelper.logAudit(req.user!.id, 'REOPEN', 'FISCAL_YEAR', id, JSON.stringify({ reason: reopenReason }));

    const updated = await dbHelper.get('SELECT * FROM fiscal_years WHERE id = ?', [id]);
    res.json({ success: true, fiscalYear: updated, message: 'Fiscal year reopened. Audit trail recorded.' });
    return;
  }

  // If closing the fiscal year
  if (existing.is_closed === 0 && isClosed === true) {
    await dbHelper.run('UPDATE fiscal_years SET is_closed = 1 WHERE id = ?', [id]);
    await dbHelper.logAudit(req.user!.id, 'CLOSE', 'FISCAL_YEAR', id, 'Fiscal year closed');

    const updated = await dbHelper.get('SELECT * FROM fiscal_years WHERE id = ?', [id]);
    res.json({ success: true, fiscalYear: updated, message: 'Fiscal year closed. Edits to this year will be rejected.' });
    return;
  }

  // Update label
  if (name) {
    await dbHelper.run('UPDATE fiscal_years SET name = ? WHERE id = ?', [name.trim(), id]);
  }

  const updated = await dbHelper.get('SELECT * FROM fiscal_years WHERE id = ?', [id]);
  res.json({ success: true, fiscalYear: updated, message: 'Fiscal year updated.' });
});

// GET /api/fiscal-years/carry-forward/preview
router.get('/carry-forward/preview', requireActiveAdmin, async (req: Request, res: Response) => {
  const fromFyId = parseInt(req.query.fromFyId as string, 10);
  const toFyId = parseInt(req.query.toFyId as string, 10);

  if (!fromFyId || !toFyId) {
    res.status(400).json({ success: false, error: 'Both fromFyId and toFyId are required.' });
    return;
  }

  try {
    const preview = await CarryForwardService.preview(fromFyId, toFyId);
    res.json({ success: true, ...preview });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/fiscal-years/carry-forward/execute
router.post('/carry-forward/execute', requireActiveAdmin, async (req: Request, res: Response) => {
  const { fromFyId, toFyId, forceReconcile } = req.body;

  if (!fromFyId || !toFyId) {
    res.status(400).json({ success: false, error: 'Both fromFyId and toFyId are required.' });
    return;
  }

  try {
    const result = await CarryForwardService.execute(fromFyId, toFyId, req.user!.id, Boolean(forceReconcile));
    res.json({
      success: true,
      message: `Carry-forward successfully completed: ${result.accountsCarried} accounts and ${result.itemsCarried} item stocks transferred.`,
      ...result
    });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

export default router;
