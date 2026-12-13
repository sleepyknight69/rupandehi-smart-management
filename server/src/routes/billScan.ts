import { Router, Request, Response } from 'express';
import { requireActiveAdmin } from '../middleware/auth';
import {
  isBillScanKind,
  loadVisionConfig,
  scanBillImage,
} from '../services/billScanner';

const router = Router();

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_LENGTH = 11 * 1024 * 1024; // ~8 MB binary image

const SCAN_WINDOW_MS = 60_000;
const SCAN_LIMIT_PER_WINDOW = 20;
const scanHits = new Map<string, number[]>();

function takeScanSlot(key: string): boolean {
  const now = Date.now();
  const recent = (scanHits.get(key) || []).filter((time) => now - time < SCAN_WINDOW_MS);
  if (recent.length >= SCAN_LIMIT_PER_WINDOW) {
    scanHits.set(key, recent);
    return false;
  }
  recent.push(now);
  scanHits.set(key, recent);

  if (scanHits.size > 500) {
    for (const [entryKey, times] of scanHits) {
      if (times.length === 0 || now - times[times.length - 1] > SCAN_WINDOW_MS) {
        scanHits.delete(entryKey);
      }
    }
  }

  return true;
}

/**
 * POST /api/scan/bill
 * Reads a photo of a bill and returns structured, editable data.
 * It never saves a transaction. The client fills the form and the user saves.
 */
router.post('/bill', requireActiveAdmin, async (req: Request, res: Response) => {
  try {
    const businessId = req.businessId || 'BIZ-0001';
    const kind = req.body?.kind;
    const mimeType = String(req.body?.mimeType || '').toLowerCase();
    let imageBase64 = String(req.body?.imageBase64 || '');
    let finalMime = mimeType;

    if (!takeScanSlot(`${businessId}:${req.user?.id || 'anon'}`)) {
      res.status(429).json({
        success: false,
        error: 'Too many bill scans. Please wait a minute and try again.',
      });
      return;
    }

    if (!isBillScanKind(kind)) {
      res.status(400).json({
        success: false,
        error: 'Invalid bill type. Use purchase, sale, purchaseReturn or saleReturn.',
      });
      return;
    }

    if (imageBase64.startsWith('data:')) {
      const match = imageBase64.match(/^data:([^;]+);base64,(.*)$/s);
      if (!match) {
        res.status(400).json({ success: false, error: 'The uploaded image is not valid base64 data.' });
        return;
      }
      if (!ALLOWED_MIME_TYPES.has(match[1].toLowerCase())) {
        res.status(400).json({
          success: false,
          error: 'Unsupported image type. Use a JPG, PNG or WebP photo.',
        });
        return;
      }
      finalMime = match[1].toLowerCase();
      imageBase64 = match[2];
    } else if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      res.status(400).json({
        success: false,
        error: 'Unsupported image type. Use a JPG, PNG or WebP photo.',
      });
      return;
    }

    if (!imageBase64 || imageBase64.length < 100) {
      res.status(400).json({ success: false, error: 'Please upload a bill photo first.' });
      return;
    }

    if (imageBase64.length > MAX_BASE64_LENGTH) {
      res.status(413).json({
        success: false,
        error: 'The photo is too large. Take a smaller photo or reduce the image quality.',
      });
      return;
    }

    const config = await loadVisionConfig(businessId);
    if (!config) {
      res.status(400).json({
        success: false,
        error:
          'Bill scanner is not configured. Open Settings → Bill Scanner and paste your free Gemini API key, or set VISION_API_KEY in server/.env. The key starts with AIza...',
      });
      return;
    }

    const data = await scanBillImage({
      businessId,
      kind,
      imageBase64,
      mimeType: finalMime,
      config,
    });

    res.json({ success: true, data });
  } catch (err: any) {
    console.error('[Bill Scan] Failed:', err?.message || err);
    res.status(500).json({
      success: false,
      error: err?.message || 'Could not read the bill photo. Try again with a clearer image.',
    });
  }
});

export default router;
