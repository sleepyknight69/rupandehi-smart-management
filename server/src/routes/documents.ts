import { Router, Request, Response } from 'express';
import { dbHelper } from '../db/connection';
import { requireActiveAdmin } from '../middleware/auth';
import path from 'path';
import fs from 'fs';

const router = Router();

const documentsDir = path.resolve(__dirname, '../../uploads/documents');
if (!fs.existsSync(documentsDir)) {
  fs.mkdirSync(documentsDir, { recursive: true });
}

// GET /api/documents - List all documents
router.get('/', requireActiveAdmin, async (req: Request, res: Response) => {
  const businessId = req.businessId || 'BIZ-0001';
  const category = req.query.category as string;
  let sql = 'SELECT * FROM business_documents WHERE (business_id = ? OR business_id IS NULL)';
  const params: any[] = [businessId];

  if (category && category !== 'ALL') {
    sql += ' AND category = ?';
    params.push(category);
  }

  sql += ' ORDER BY id DESC';
  const documents = await dbHelper.all(sql, params);
  res.json({ success: true, documents });
});

// GET /api/documents/:id - Single document detail
router.get('/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const businessId = req.businessId || 'BIZ-0001';
  const id = parseInt(req.params.id, 10);
  const doc = await dbHelper.get('SELECT * FROM business_documents WHERE id = ? AND (business_id = ? OR business_id IS NULL)', [id, businessId]);
  if (!doc) {
    res.status(404).json({ success: false, error: 'Document not found.' });
    return;
  }
  res.json({ success: true, document: doc });
});

// POST /api/documents - Upload new business document
router.post('/', requireActiveAdmin, async (req: Request, res: Response) => {
  const {
    title,
    category = 'GENERAL',
    document_number,
    notes,
    file_name,
    mime_type = 'application/pdf',
    file_data // base64 string
  } = req.body;

  if (!title || !title.trim()) {
    res.status(400).json({ success: false, error: 'Document title is required.' });
    return;
  }

  if (!file_data) {
    res.status(400).json({ success: false, error: 'Document file is required.' });
    return;
  }

  try {
    // Clean base64 header if present (e.g. "data:image/png;base64,....")
    const cleanBase64 = file_data.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');

    const ext = file_name ? path.extname(file_name) : '.pdf';
    const safeBase = file_name ? path.basename(file_name, ext).replace(/[^a-zA-Z0-9_-]/g, '_') : 'doc';
    const uniqueFileName = `${Date.now()}_${safeBase}${ext}`;
    const targetFilePath = path.join(documentsDir, uniqueFileName);

    fs.writeFileSync(targetFilePath, buffer);
    const relativeUrl = `/uploads/documents/${uniqueFileName}`;
    const fileSize = buffer.length;

    const businessId = req.businessId || 'BIZ-0001';
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const result = await dbHelper.run(
      `INSERT INTO business_documents 
       (business_id, title, category, document_number, file_name, file_path, file_size, mime_type, notes, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        businessId,
        title.trim(),
        category,
        document_number ? document_number.trim() : null,
        file_name || uniqueFileName,
        relativeUrl,
        fileSize,
        mime_type,
        notes ? notes.trim() : null,
        req.user?.id || 1,
        now,
        now
      ]
    );

    const docId = Number(result.lastInsertRowid);
    const createdDoc = await dbHelper.get('SELECT * FROM business_documents WHERE id = ?', [docId]);

    await dbHelper.logAudit(req.user?.id || 1, 'CREATE', 'DOCUMENT', docId, JSON.stringify({ title }), req.ip || '', businessId);

    res.json({
      success: true,
      document: createdDoc,
      message: 'Business document uploaded and secured successfully.'
    });
  } catch (err: any) {
    console.error('Document upload error:', err);
    res.status(500).json({ success: false, error: err.message || 'Failed to save document file.' });
  }
});

// DELETE /api/documents/:id - Delete document
router.delete('/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const businessId = req.businessId || 'BIZ-0001';
  const id = parseInt(req.params.id, 10);
  const doc = await dbHelper.get('SELECT * FROM business_documents WHERE id = ? AND (business_id = ? OR business_id IS NULL)', [id, businessId]);
  if (!doc) {
    res.status(404).json({ success: false, error: 'Document not found.' });
    return;
  }

  try {
    // Delete physical file if exists
    if (doc.file_path) {
      const fileName = path.basename(doc.file_path);
      const fullPath = path.join(documentsDir, fileName);
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
    }
  } catch (err) {
    console.warn('Could not delete physical file:', err);
  }

  await dbHelper.run('DELETE FROM business_documents WHERE id = ? AND (business_id = ? OR business_id IS NULL)', [id, businessId]);
  await dbHelper.logAudit(req.user?.id || 1, 'DELETE', 'DOCUMENT', id, JSON.stringify({ title: doc.title }), req.ip || '', businessId);

  res.json({ success: true, message: 'Document removed successfully.' });
});

export default router;
