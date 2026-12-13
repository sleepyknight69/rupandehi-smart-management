import { Router, Request, Response } from 'express';
import { dbHelper } from '../db/connection';
import { requireActiveAdmin } from '../middleware/auth';
import { adToBs, bsToAd, isValidBsDate } from '../services/nepaliDate';

const router = Router();

// GET /api/calendar/events
router.get('/events', requireActiveAdmin, async (req: Request, res: Response) => {
  const fiscalYearId = parseInt(req.query.fiscalYearId as string, 10);
  const startDate = req.query.startDate as string;
  const endDate = req.query.endDate as string;
  const status = req.query.status as string;
  const eventType = req.query.eventType as string;

  const businessId = req.businessId || 'BIZ-0001';
  let sql = `
    SELECT ce.*, 
      p.name as party_name, p.phone as party_phone
    FROM calendar_events ce
    LEFT JOIN accounts p ON ce.party_account_id = p.id
    WHERE (ce.business_id = ? OR ce.business_id IS NULL)
  `;
  const params: any[] = [businessId];

  if (fiscalYearId) {
    sql += ' AND (ce.fiscal_year_id = ? OR ce.fiscal_year_id IS NULL)';
    params.push(fiscalYearId);
  }

  if (startDate) {
    sql += ' AND ce.date_ad >= ?';
    params.push(startDate);
  }

  if (endDate) {
    sql += ' AND ce.date_ad <= ?';
    params.push(endDate);
  }

  if (status) {
    sql += ' AND ce.status = ?';
    params.push(status);
  }

  if (eventType) {
    sql += ' AND ce.event_type = ?';
    params.push(eventType);
  }

  sql += ' ORDER BY ce.date_ad ASC, ce.id ASC';

  const events = await dbHelper.all(sql, params);
  res.json({ success: true, events });
});

// GET /api/calendar/reminders/due
router.get('/reminders/due', requireActiveAdmin, async (req: Request, res: Response) => {
  const businessId = req.businessId || 'BIZ-0001';
  const now = new Date();
  const todayAd = now.toISOString().slice(0, 10);
  const todayBs = adToBs(now);

  // Date 7 days ahead
  const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const nextWeekAd = nextWeek.toISOString().slice(0, 10);

  // Reminders due today (pending)
  const dueToday = await dbHelper.all(
    `SELECT ce.*, p.name as party_name, p.phone as party_phone
     FROM calendar_events ce
     LEFT JOIN accounts p ON ce.party_account_id = p.id
     WHERE (ce.business_id = ? OR ce.business_id IS NULL)
       AND ce.date_ad = ? AND ce.status = 'PENDING'
     ORDER BY ce.amount DESC`,
    [businessId, todayAd]
  );

  // Upcoming in the next 7 days (pending)
  const upcoming = await dbHelper.all(
    `SELECT ce.*, p.name as party_name, p.phone as party_phone
     FROM calendar_events ce
     LEFT JOIN accounts p ON ce.party_account_id = p.id
     WHERE (ce.business_id = ? OR ce.business_id IS NULL)
       AND ce.date_ad > ? AND ce.date_ad <= ? AND ce.status = 'PENDING'
     ORDER BY ce.date_ad ASC, ce.amount DESC`,
    [businessId, todayAd, nextWeekAd]
  );

  // Overdue pending cheques from past
  const overdue = await dbHelper.all(
    `SELECT ce.*, p.name as party_name, p.phone as party_phone
     FROM calendar_events ce
     LEFT JOIN accounts p ON ce.party_account_id = p.id
     WHERE (ce.business_id = ? OR ce.business_id IS NULL)
       AND ce.date_ad < ? AND ce.status = 'PENDING'
     ORDER BY ce.date_ad ASC LIMIT 20`,
    [businessId, todayAd]
  );

  const pendingCheques = await dbHelper.get(
    `SELECT COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total
     FROM calendar_events
     WHERE (business_id = ? OR business_id IS NULL)
       AND status = 'PENDING' AND event_type = 'CHEQUE_REMINDER'`,
    [businessId]
  );

  res.json({
    success: true,
    todayAd,
    todayBs,
    dueToday,
    upcoming,
    overdue,
    pendingCheques: {
      count: Number(pendingCheques?.count) || 0,
      total: Number(pendingCheques?.total) || 0
    },
    totalPendingCount: dueToday.length + overdue.length
  });
});

// POST /api/calendar/events
router.post('/events', requireActiveAdmin, async (req: Request, res: Response) => {
  const {
    fiscalYearId,
    eventType = 'CUSTOM_EVENT',
    title,
    description,
    dateBs,
    dateAd,
    amount = 0,
    chequeNumber,
    bankName,
    partyAccountId,
    relatedDocumentType,
    relatedDocumentId
  } = req.body;

  if (!title || !title.trim()) {
    res.status(400).json({ success: false, error: 'Event title is required.' });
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

  const businessId = req.businessId || 'BIZ-0001';
  const result = await dbHelper.run(
    `INSERT INTO calendar_events
     (business_id, fiscal_year_id, event_type, title, description, date_ad, date_bs, amount, cheque_number, bank_name, party_account_id, status, related_document_type, related_document_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
    [
      businessId,
      fiscalYearId || null,
      eventType,
      title.trim(),
      description ? description.trim() : null,
      finalDateAd,
      finalDateBs,
      parseFloat(amount) || 0,
      chequeNumber ? chequeNumber.trim() : null,
      bankName ? bankName.trim() : null,
      partyAccountId ? parseInt(partyAccountId, 10) : null,
      relatedDocumentType || null,
      relatedDocumentId || null
    ]
  );

  const eventId = Number(result.lastInsertRowid);
  const created = await dbHelper.get('SELECT * FROM calendar_events WHERE id = ?', [eventId]);

  res.json({ success: true, event: created, message: 'Event / Reminder created successfully.' });
});

// PUT /api/calendar/events/:id
router.put('/events/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const businessId = req.businessId || 'BIZ-0001';
  const existing = await dbHelper.get(
    'SELECT * FROM calendar_events WHERE id = ? AND (business_id = ? OR business_id IS NULL)',
    [id, businessId]
  );
  if (!existing) {
    res.status(404).json({ success: false, error: 'Calendar event not found.' });
    return;
  }

  const {
    title,
    description,
    status, // 'PENDING', 'CLEARED', 'CANCELLED', 'BOUNCED'
    amount,
    chequeNumber,
    bankName,
    dateBs,
    dateAd
  } = req.body;

  let finalDateAd = dateAd || existing.date_ad;
  let finalDateBs = dateBs || existing.date_bs;
  if (dateBs && isValidBsDate(dateBs)) {
    finalDateAd = bsToAd(dateBs);
  } else if (dateAd) {
    finalDateBs = adToBs(dateAd);
  }

  await dbHelper.run(
    `UPDATE calendar_events
     SET title = ?, description = ?, status = ?, amount = ?, cheque_number = ?, bank_name = ?,
         date_ad = ?, date_bs = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND (business_id = ? OR business_id IS NULL)`,
    [
      title !== undefined ? title.trim() : existing.title,
      description !== undefined ? description.trim() : existing.description,
      status || existing.status,
      amount !== undefined ? parseFloat(amount) : existing.amount,
      chequeNumber !== undefined ? chequeNumber : existing.cheque_number,
      bankName !== undefined ? bankName : existing.bank_name,
      finalDateAd,
      finalDateBs,
      id,
      businessId
    ]
  );

  const updated = await dbHelper.get('SELECT * FROM calendar_events WHERE id = ?', [id]);
  res.json({ success: true, event: updated, message: 'Event updated successfully.' });
});

// DELETE /api/calendar/events/:id
router.delete('/events/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const businessId = req.businessId || 'BIZ-0001';
  const existing = await dbHelper.get(
    'SELECT * FROM calendar_events WHERE id = ? AND (business_id = ? OR business_id IS NULL)',
    [id, businessId]
  );
  if (!existing) {
    res.status(404).json({ success: false, error: 'Calendar event not found.' });
    return;
  }

  await dbHelper.run(
    'DELETE FROM calendar_events WHERE id = ? AND (business_id = ? OR business_id IS NULL)',
    [id, businessId]
  );
  res.json({ success: true, message: 'Event deleted successfully.' });
});

export default router;
