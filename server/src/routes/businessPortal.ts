import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { dbHelper } from '../db/connection';
import { requireBusinessContext, requireAuth } from '../middleware/auth';
import { TenantService } from '../services/tenant';

const router = Router();

// ==========================================
// 1. BUSINESS SUPPORT TICKETS
// ==========================================

// GET /api/business/support
router.get('/support', requireBusinessContext, async (req: Request, res: Response) => {
  try {
    const businessId = req.businessId!;
    const tickets = await dbHelper.all(
      `SELECT st.*, u.username as reporting_username,
        (SELECT message FROM support_ticket_messages WHERE ticket_id = st.id AND is_internal_note = 0 ORDER BY id DESC LIMIT 1) as last_message
       FROM support_tickets st
       LEFT JOIN users u ON st.user_id = u.id
       WHERE st.business_id = ?
       ORDER BY st.last_activity_at DESC`,
      [businessId]
    );

    res.json({ success: true, tickets });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/business/support
router.post('/support', requireBusinessContext, async (req: Request, res: Response) => {
  try {
    const businessId = req.businessId!;
    const { subject, category, priority = 'MEDIUM', description, attachments = [] } = req.body;

    if (!subject || !description || !category) {
      res.status(400).json({ success: false, error: 'Subject, category, and description are required.' });
      return;
    }

    const now = new Date().toISOString();
    const year = new Date().getFullYear();
    const rand = Math.floor(1000 + Math.random() * 9000);
    const ticketNumber = `TICK-${year}-${rand}`;

    const tRes = await dbHelper.run(
      `INSERT INTO support_tickets (
        ticket_number, business_id, user_id, category, priority, subject, description,
        status, last_activity_at, business_unread, admin_unread, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, 0, 1, ?, ?)`,
      [
        ticketNumber,
        businessId,
        req.user!.id,
        category,
        priority,
        subject.trim(),
        description.trim(),
        now,
        now,
        now
      ]
    );

    const ticketId = Number(tRes.lastInsertRowid);

    // Initial message
    await dbHelper.run(
      `INSERT INTO support_ticket_messages (
        ticket_id, sender_type, sender_id, sender_name, message, is_internal_note, attachments_json, created_at
      ) VALUES (?, 'BUSINESS_USER', ?, ?, ?, 0, ?, ?)`,
      [
        ticketId,
        req.user!.id,
        req.user!.username,
        description.trim(),
        attachments.length > 0 ? JSON.stringify(attachments) : null,
        now
      ]
    );

    // Attachments
    for (const att of attachments) {
      if (att.name && att.path) {
        await dbHelper.run(
          `INSERT INTO support_ticket_attachments (ticket_id, file_name, file_path, file_size, mime_type, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [ticketId, att.name, att.path, att.size || 0, att.mimeType || 'application/octet-stream', now]
        );
      }
    }

    const created = await dbHelper.get('SELECT * FROM support_tickets WHERE id = ?', [ticketId]);
    res.json({
      success: true,
      ticket: created,
      message: `Support ticket ${ticketNumber} created successfully.`
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/business/support/:id
router.get('/support/:id', requireBusinessContext, async (req: Request, res: Response) => {
  try {
    const businessId = req.businessId!;
    const ticketId = parseInt(req.params.id, 10);

    const ticket = await dbHelper.get(
      `SELECT st.*, u.username as reporting_username 
       FROM support_tickets st 
       LEFT JOIN users u ON st.user_id = u.id 
       WHERE st.id = ? AND st.business_id = ?`,
      [ticketId, businessId]
    );

    if (!ticket) {
      res.status(404).json({ success: false, error: 'Support ticket not found.' });
      return;
    }

    // Mark business unread = 0
    await dbHelper.run('UPDATE support_tickets SET business_unread = 0 WHERE id = ?', [ticketId]);

    // STRICT MULTI-TENANT ISOLATION: Internal notes are NEVER returned to business clients!
    const messages = await dbHelper.all(
      `SELECT id, ticket_id, sender_type, sender_id, sender_name, message, attachments_json, created_at 
       FROM support_ticket_messages 
       WHERE ticket_id = ? AND is_internal_note = 0 
       ORDER BY id ASC`,
      [ticketId]
    );

    const attachments = await dbHelper.all(
      'SELECT id, ticket_id, file_name, file_path, file_size, mime_type, created_at FROM support_ticket_attachments WHERE ticket_id = ?',
      [ticketId]
    );

    res.json({
      success: true,
      ticket,
      messages,
      attachments
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/business/support/:id/reply
router.post('/support/:id/reply', requireBusinessContext, async (req: Request, res: Response) => {
  try {
    const businessId = req.businessId!;
    const ticketId = parseInt(req.params.id, 10);
    const { message, attachments = [] } = req.body;

    if (!message || message.trim().length === 0) {
      res.status(400).json({ success: false, error: 'Message content is required.' });
      return;
    }

    const ticket = await dbHelper.get(
      'SELECT * FROM support_tickets WHERE id = ? AND business_id = ?',
      [ticketId, businessId]
    );

    if (!ticket) {
      res.status(404).json({ success: false, error: 'Support ticket not found.' });
      return;
    }

    const now = new Date().toISOString();

    const mRes = await dbHelper.run(
      `INSERT INTO support_ticket_messages (
        ticket_id, sender_type, sender_id, sender_name, message, is_internal_note, attachments_json, created_at
      ) VALUES (?, 'BUSINESS_USER', ?, ?, ?, 0, ?, ?)`,
      [
        ticketId,
        req.user!.id,
        req.user!.username,
        message.trim(),
        attachments.length > 0 ? JSON.stringify(attachments) : null,
        now
      ]
    );

    // If ticket was RESOLVED or CLOSED, reopen it to IN_PROGRESS
    const newStatus = ticket.status === 'RESOLVED' || ticket.status === 'CLOSED' ? 'IN_PROGRESS' : 'OPEN';

    await dbHelper.run(
      `UPDATE support_tickets 
       SET status = ?, admin_unread = 1, business_unread = 0, last_activity_at = ?, updated_at = ?
       WHERE id = ?`,
      [newStatus, now, now, ticketId]
    );

    const createdMsg = await dbHelper.get(
      'SELECT id, ticket_id, sender_type, sender_id, sender_name, message, attachments_json, created_at FROM support_ticket_messages WHERE id = ?',
      [mRes.lastInsertRowid]
    );

    res.json({ success: true, message: createdMsg });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 2. ANNOUNCEMENTS, UPDATES & NOTICES
// ==========================================

// GET /api/business/announcements
router.get('/announcements', requireBusinessContext, async (req: Request, res: Response) => {
  try {
    const businessId = req.businessId!;
    const userId = req.user!.id;
    const now = new Date().toISOString();

    // Query active announcements
    const candidates = await dbHelper.all(
      `SELECT * FROM platform_announcements 
       WHERE status = 'PUBLISHED' 
         AND start_time <= ? 
         AND (end_time IS NULL OR end_time >= ?)
       ORDER BY priority = 'URGENT' DESC, priority = 'HIGH' DESC, id DESC`,
      [now, now]
    );

    const biz = req.business || (await dbHelper.get('SELECT * FROM businesses WHERE id = ?', [businessId]));

    // Filter by audience targeting
    const targetMatched = candidates.filter((ann) => {
      if (ann.target_type === 'ALL') return true;
      if (!ann.target_payload) return false;
      try {
        const payload = JSON.parse(ann.target_payload);
        if (ann.target_type === 'SPECIFIC_BUSINESSES' && Array.isArray(payload)) {
          return payload.includes(businessId);
        }
        if (ann.target_type === 'BUSINESS_TYPE' && Array.isArray(payload)) {
          return payload.includes(biz?.business_type);
        }
      } catch {}
      return false;
    });

    // Filter by user dismissal and display frequency
    const dismissals = await dbHelper.all(
      'SELECT * FROM announcement_dismissals WHERE user_id = ? AND business_id = ?',
      [userId, businessId]
    );
    const dismissalMap = new Map<number, { version: number; dismissed_at: string }>();
    for (const d of dismissals) {
      dismissalMap.set(d.announcement_id, {
        version: d.announcement_version,
        dismissed_at: d.dismissed_at
      });
    }

    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const activeAnnouncements = targetMatched.filter((ann) => {
      const dismissal = dismissalMap.get(ann.id);
      if (!dismissal) return true;

      if (ann.display_frequency === 'ONCE_PER_USER') {
        return false;
      }
      if (ann.display_frequency === 'ONCE_PER_VERSION') {
        return ann.version > dismissal.version;
      }
      if (ann.display_frequency === 'ONCE_PER_DAY') {
        return dismissal.dismissed_at < oneDayAgo;
      }
      return false;
    });

    res.json({ success: true, announcements: activeAnnouncements });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/business/announcements/:id/dismiss
router.post('/announcements/:id/dismiss', requireBusinessContext, async (req: Request, res: Response) => {
  try {
    const businessId = req.businessId!;
    const userId = req.user!.id;
    const announcementId = parseInt(req.params.id, 10);

    const announcement = await dbHelper.get('SELECT * FROM platform_announcements WHERE id = ?', [announcementId]);
    if (!announcement) {
      res.status(404).json({ success: false, error: 'Announcement not found.' });
      return;
    }

    const now = new Date().toISOString();
    await dbHelper.run(
      `REPLACE INTO announcement_dismissals (announcement_id, user_id, business_id, announcement_version, dismissed_at)
       VALUES (?, ?, ?, ?, ?)`,
      [announcementId, userId, businessId, announcement.version, now]
    );

    res.json({ success: true, message: 'Announcement dismissed.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/business/announcements/history
router.get('/announcements/history', requireBusinessContext, async (req: Request, res: Response) => {
  try {
    const businessId = req.businessId!;
    const announcements = await dbHelper.all(
      `SELECT * FROM platform_announcements 
       WHERE status = 'PUBLISHED' 
       ORDER BY created_at DESC 
       LIMIT 30`
    );
    res.json({ success: true, announcements });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 3. MULTI-BUSINESS MEMBERSHIPS & SWITCHER
// ==========================================

// GET /api/business/memberships
router.get('/memberships', requireAuth, async (req: Request, res: Response) => {
  try {
    const memberships = await dbHelper.all(
      `SELECT bm.business_id, bm.role, bm.is_active, bm.created_at as joined_at,
              b.name, b.slug, b.business_type, b.owner_name, b.status, b.currency, b.date_preference, b.logo_path
       FROM business_memberships bm
       JOIN businesses b ON bm.business_id = b.id
       WHERE bm.user_id = ? AND bm.is_active = 1
       ORDER BY bm.created_at ASC`,
      [req.user!.id]
    );

    res.json({ success: true, memberships });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/business/register (Create another business for user)
router.post('/register', requireAuth, async (req: Request, res: Response) => {
  try {
    const {
      businessName,
      businessType,
      ownerName,
      ownerEmail,
      phone,
      address,
      panNumber,
      currency,
      timezone,
      datePreference
    } = req.body;

    if (!businessName || !businessType || !ownerName) {
      res.status(400).json({ success: false, error: 'Business name, type, and owner name are required.' });
      return;
    }

    const email = (ownerEmail || req.user!.email || '').trim().toLowerCase();

    const created = await TenantService.createBusinessWithDefaults({
      name: businessName,
      businessType,
      ownerName,
      ownerEmail: email,
      phone,
      address,
      panNumber,
      currency,
      timezone,
      datePreference,
      userId: req.user!.id
    });

    res.json({
      success: true,
      message: `Business '${businessName}' successfully created.`,
      business: created
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/business/accept-invitation
router.post('/accept-invitation', requireAuth, async (req: Request, res: Response) => {
  try {
    const { token } = req.body;
    if (!token) {
      res.status(400).json({ success: false, error: 'Invitation token is required.' });
      return;
    }

    const invite = await dbHelper.get(
      'SELECT * FROM business_invitations WHERE token = ? AND status = \'PENDING\' AND expires_at > CURRENT_TIMESTAMP',
      [token.trim()]
    );

    if (!invite) {
      res.status(400).json({ success: false, error: 'Invalid or expired invitation token.' });
      return;
    }

    const now = new Date().toISOString();

    await dbHelper.transaction(async () => {
      // Upsert membership
      const existing = await dbHelper.get(
        'SELECT id FROM business_memberships WHERE business_id = ? AND user_id = ?',
        [invite.business_id, req.user!.id]
      );

      if (existing) {
        await dbHelper.run(
          'UPDATE business_memberships SET role = ?, is_active = 1, updated_at = ? WHERE id = ?',
          [invite.role, now, existing.id]
        );
      } else {
        await dbHelper.run(
          'INSERT INTO business_memberships (business_id, user_id, role, is_active, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)',
          [invite.business_id, req.user!.id, invite.role, now, now]
        );
      }

      await dbHelper.run("UPDATE business_invitations SET status = 'ACCEPTED' WHERE id = ?", [invite.id]);
    });

    const biz = await dbHelper.get('SELECT * FROM businesses WHERE id = ?', [invite.business_id]);

    res.json({
      success: true,
      message: `Successfully joined ${biz?.name || 'the business'}.`,
      businessId: invite.business_id,
      role: invite.role
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
