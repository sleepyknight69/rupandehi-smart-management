import { Router, Request, Response } from 'express';
import { dbHelper } from '../db/connection';
import { requireActiveAdmin } from '../middleware/auth';
import { InventoryService } from '../services/inventory';
import { roundMoney } from '../services/accounting';

const router = Router();

/**
 * Validates optional ISBN-10 or ISBN-13 checksum
 */
export function validateIsbn(isbnStr: string): { valid: boolean; reason?: string } {
  const clean = isbnStr.replace(/[-\s]/g, '').toUpperCase();
  if (clean.length === 10) {
    let sum = 0;
    for (let i = 0; i < 9; i++) {
      const digit = parseInt(clean[i], 10);
      if (isNaN(digit)) return { valid: false, reason: 'ISBN-10 must contain only digits (last character may be X).' };
      sum += (10 - i) * digit;
    }
    const lastChar = clean[9];
    const lastVal = lastChar === 'X' ? 10 : parseInt(lastChar, 10);
    if (isNaN(lastVal)) return { valid: false, reason: 'Invalid checksum character in ISBN-10.' };
    sum += lastVal;
    if (sum % 11 !== 0) return { valid: false, reason: 'ISBN-10 checksum validation failed.' };
    return { valid: true };
  } else if (clean.length === 13) {
    if (!/^\d{13}$/.test(clean)) return { valid: false, reason: 'ISBN-13 must contain 13 digits.' };
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      const digit = parseInt(clean[i], 10);
      sum += i % 2 === 0 ? digit : digit * 3;
    }
    const checkDigit = (10 - (sum % 10)) % 10;
    if (checkDigit !== parseInt(clean[12], 10)) {
      return { valid: false, reason: 'ISBN-13 checksum validation failed.' };
    }
    return { valid: true };
  }
  return { valid: false, reason: 'ISBN must be 10 or 13 characters long.' };
}

// ==========================================
// UNITS
// ==========================================

// GET /api/items/units
router.get('/units', requireActiveAdmin, async (req: Request, res: Response) => {
  const businessId = req.businessId || 'BIZ-0001';
  const units = await dbHelper.all('SELECT * FROM units WHERE business_id = ? OR business_id IS NULL ORDER BY name ASC', [businessId]);
  res.json({ success: true, units });
});

// POST /api/items/units
router.post('/units', requireActiveAdmin, async (req: Request, res: Response) => {
  const businessId = req.businessId || 'BIZ-0001';
  const { name, symbol } = req.body;
  if (!name || !symbol) {
    res.status(400).json({ success: false, error: 'Unit name and symbol are required.' });
    return;
  }
  const existing = await dbHelper.get(
    'SELECT id FROM units WHERE LOWER(name) = LOWER(?) AND (business_id = ? OR business_id IS NULL)',
    [name.trim(), businessId]
  );
  if (existing) {
    res.status(400).json({ success: false, error: `Unit '${name}' already exists.` });
    return;
  }
  const result = await dbHelper.run(
    'INSERT INTO units (business_id, name, symbol, is_active, created_at) VALUES (?, ?, ?, 1, CURRENT_TIMESTAMP)',
    [businessId, name.trim(), symbol.trim()]
  );
  const created = await dbHelper.get('SELECT * FROM units WHERE id = ?', [result.lastInsertRowid]);
  res.json({ success: true, unit: created, message: 'Unit created.' });
});

// PUT /api/items/units/:id
router.put('/units/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const { name, symbol, is_active } = req.body;
  const unit = await dbHelper.get('SELECT * FROM units WHERE id = ?', [id]);
  if (!unit) {
    res.status(404).json({ success: false, error: 'Unit not found.' });
    return;
  }
  await dbHelper.run(
    'UPDATE units SET name = ?, symbol = ?, is_active = ? WHERE id = ?',
    [name ? name.trim() : unit.name, symbol ? symbol.trim() : unit.symbol, is_active !== undefined ? (is_active ? 1 : 0) : unit.is_active, id]
  );
  const updated = await dbHelper.get('SELECT * FROM units WHERE id = ?', [id]);
  res.json({ success: true, unit: updated, message: 'Unit updated.' });
});

// ==========================================
// ITEM GROUPS
// ==========================================

// GET /api/items/groups
router.get('/groups', requireActiveAdmin, async (req: Request, res: Response) => {
  const businessId = req.businessId || 'BIZ-0001';
  const groups = await dbHelper.all(`
    SELECT ig.*, 
      (SELECT COUNT(*) FROM items WHERE item_group_id = ig.id AND (business_id = ? OR business_id IS NULL)) as items_count 
    FROM item_groups ig 
    WHERE ig.business_id = ? OR ig.business_id IS NULL
    ORDER BY ig.name ASC
  `, [businessId, businessId]);
  res.json({ success: true, groups });
});

// POST /api/items/groups
router.post('/groups', requireActiveAdmin, async (req: Request, res: Response) => {
  const businessId = req.businessId || 'BIZ-0001';
  const { name, description } = req.body;
  if (!name) {
    res.status(400).json({ success: false, error: 'Group name is required.' });
    return;
  }
  const existing = await dbHelper.get(
    'SELECT id FROM item_groups WHERE LOWER(name) = LOWER(?) AND (business_id = ? OR business_id IS NULL)',
    [name.trim(), businessId]
  );
  if (existing) {
    res.status(400).json({ success: false, error: `Item group '${name}' already exists.` });
    return;
  }
  const result = await dbHelper.run(
    'INSERT INTO item_groups (business_id, name, description, is_active, created_at) VALUES (?, ?, ?, 1, CURRENT_TIMESTAMP)',
    [businessId, name.trim(), description || null]
  );
  const created = await dbHelper.get('SELECT * FROM item_groups WHERE id = ?', [result.lastInsertRowid]);
  res.json({ success: true, group: created, message: 'Item group created.' });
});

// PUT /api/items/groups/:id
router.put('/groups/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const { name, description, is_active } = req.body;
  const group = await dbHelper.get('SELECT * FROM item_groups WHERE id = ?', [id]);
  if (!group) {
    res.status(404).json({ success: false, error: 'Item group not found.' });
    return;
  }
  await dbHelper.run(
    'UPDATE item_groups SET name = ?, description = ?, is_active = ? WHERE id = ?',
    [name ? name.trim() : group.name, description !== undefined ? description : group.description, is_active !== undefined ? (is_active ? 1 : 0) : group.is_active, id]
  );
  const updated = await dbHelper.get('SELECT * FROM item_groups WHERE id = ?', [id]);
  res.json({ success: true, group: updated, message: 'Item group updated.' });
});

// ==========================================
// ITEMS MASTER
// ==========================================

// GET /api/items
router.get('/', requireActiveAdmin, async (req: Request, res: Response) => {
  const fiscalYearId = parseInt(req.query.fiscalYearId as string, 10) || 1;
  const search = (req.query.search as string || '').trim().toLowerCase();
  const itemType = req.query.itemType as string;
  const groupId = req.query.groupId ? parseInt(req.query.groupId as string, 10) : null;
  const isActive = req.query.isActive !== undefined ? req.query.isActive === 'true' : null;

  const businessId = req.businessId || 'BIZ-0001';
  let sql = `
    SELECT i.*, ig.name as group_name, u.name as unit_name, u.symbol as unit_symbol,
      iys.opening_qty, iys.opening_value, iys.opening_cost_per_unit
    FROM items i
    LEFT JOIN item_groups ig ON i.item_group_id = ig.id
    LEFT JOIN units u ON i.unit_id = u.id
    LEFT JOIN item_year_stocks iys ON iys.item_id = i.id AND iys.fiscal_year_id = ?
    WHERE (i.business_id = ? OR i.business_id IS NULL)
  `;
  const params: any[] = [fiscalYearId, businessId];

  if (search) {
    sql += ` AND (
      LOWER(i.name) LIKE ? OR 
      LOWER(i.code) LIKE ? OR 
      LOWER(COALESCE(i.isbn, '')) LIKE ? OR 
      LOWER(COALESCE(i.author, '')) LIKE ? OR 
      LOWER(COALESCE(i.publisher, '')) LIKE ? OR
      LOWER(COALESCE(i.subject, '')) LIKE ?
    )`;
    const t = `%${search}%`;
    params.push(t, t, t, t, t, t);
  }

  if (itemType && itemType.toUpperCase() !== 'ALL') {
    sql += ' AND LOWER(i.item_type) = LOWER(?)';
    params.push(itemType);
  }

  if (groupId) {
    sql += ' AND i.item_group_id = ?';
    params.push(groupId);
  }

  if (isActive !== null) {
    sql += ' AND i.is_active = ?';
    params.push(isActive ? 1 : 0);
  }

  sql += ' ORDER BY i.name ASC';

  try {
    const rows = await dbHelper.all(sql, params);

    // High-performance batch stock valuation (2 queries total instead of 2N queries)
    const stockMap = await InventoryService.getAllItemsStock(fiscalYearId);

    const itemsWithStock = rows.map((item) => {
      const stock = stockMap.get(item.id) || {
        currentQty: Number(item.opening_qty) || 0,
        currentValue: Number(item.opening_value) || 0,
        avgCost: Number(item.opening_cost_per_unit) || 0
      };
      return {
        ...item,
        purchase_price: Number(item.purchase_price) || 0,
        selling_price: Number(item.selling_price) || 0,
        mrp: Number(item.mrp) || 0,
        currentStock: Number(stock.currentQty) || 0,
        stockValue: Number(stock.currentValue) || 0,
        avgCost: Number(stock.avgCost) || 0
      };
    });

    res.json({ success: true, items: itemsWithStock });
  } catch (err: any) {
    console.error('[RSM Items Query Error]', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/items/:id
router.get('/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const fiscalYearId = parseInt(req.query.fiscalYearId as string, 10) || 1;

  const item = await dbHelper.get(
    `SELECT i.*, ig.name as group_name, u.name as unit_name, u.symbol as unit_symbol,
       iys.opening_qty, iys.opening_value, iys.opening_cost_per_unit
     FROM items i
     JOIN item_groups ig ON i.item_group_id = ig.id
     JOIN units u ON i.unit_id = u.id
     LEFT JOIN item_year_stocks iys ON iys.item_id = i.id AND iys.fiscal_year_id = ?
     WHERE i.id = ?`,
    [fiscalYearId, id]
  );

  if (!item) {
    res.status(404).json({ success: false, error: 'Item not found.' });
    return;
  }

  const stock = await InventoryService.getItemStock(id, fiscalYearId);

  // Stock movement history
  const movements = await dbHelper.all(
    `SELECT * FROM stock_movements 
     WHERE item_id = ? AND fiscal_year_id = ? 
     ORDER BY date_ad DESC, id DESC LIMIT 50`,
    [id, fiscalYearId]
  );

  res.json({
    success: true,
    item: {
      ...item,
      currentStock: stock.currentQty,
      stockValue: stock.currentValue,
      avgCost: stock.avgCost,
      openingQty: stock.openingQty,
      openingValue: stock.openingValue,
      inwardQty: stock.inwardQty,
      inwardValue: stock.inwardValue,
      outwardQty: stock.outwardQty,
      outwardValue: stock.outwardValue
    },
    movements
  });
});

// POST /api/items
router.post('/', requireActiveAdmin, async (req: Request, res: Response) => {
  const {
    code,
    name,
    alias,
    print_name,
    item_type = (req.body as any).itemType,
    item_group_id,
    unit_id,
    isbn,
    author,
    publisher,
    edition,
    language,
    subject,
    grade_class,
    description,
    purchase_price = (req.body as any).purchasePrice,
    selling_price = (req.body as any).sellingPrice,
    mrp = (req.body as any).mrp,
    min_selling_price,
    default_sales_discount_pct = (req.body as any).defaultSalesDiscountPct ?? (req.body as any).default_sales_discount_percent,
    default_purchase_discount_pct = (req.body as any).defaultPurchaseDiscountPct ?? (req.body as any).default_purchase_discount_percent,
    tax_category,
    opening_qty = (req.body as any).openingStockQty,
    opening_value = (req.body as any).openingValue,
    fiscalYearId
  } = req.body;

  const resolvedGroupId = item_group_id || (req.body as any).itemGroupId;
  const resolvedUnitId = unit_id || (req.body as any).unitId || 1;

  if (!name || !resolvedGroupId || !resolvedUnitId) {
    res.status(400).json({ success: false, error: 'Item name, item group, and unit are required.' });
    return;
  }

  // Validate ISBN if provided
  if (isbn && isbn.trim()) {
    const check = validateIsbn(isbn.trim());
    if (!check.valid) {
      res.status(400).json({ success: false, error: `Invalid ISBN: ${check.reason}` });
      return;
    }
  }

  const businessId = req.businessId || 'BIZ-0001';
  const itemCode = code ? code.trim() : `ITM-${Date.now().toString().slice(-6)}`;
  const existing = await dbHelper.get(
    'SELECT id FROM items WHERE code = ? AND (business_id = ? OR business_id IS NULL)',
    [itemCode, businessId]
  );
  if (existing) {
    res.status(400).json({ success: false, error: `Item code '${itemCode}' already exists.` });
    return;
  }

  const now = new Date().toISOString();
  const fyId = parseInt(fiscalYearId, 10) || 1;
  const opQty = parseFloat(opening_qty) || 0;
  const openingRate = parseFloat((req.body as any).openingStockRate) || 0;
  const opVal = parseFloat(opening_value) || opQty * openingRate;
  const opUnitCost = opQty > 0 ? roundMoney(opVal / opQty) : (parseFloat(purchase_price) || 0);

  const rawType = (item_type || 'book').toString().trim().toLowerCase();
  const normalizedItemType = rawType === 'stationery' ? 'stationery' : 'book';

  const rawTax = (tax_category || 'EXEMPT').toString().trim().toUpperCase();
  const normalizedTaxCat = (rawTax === 'TAXABLE' || rawTax === 'VAT_13') ? 'VAT_13' : 'EXEMPT';

  const normalizedGradeClass = grade_class || (req.body as any).class_grade || null;
  const inferredGradeClass =
    normalizedGradeClass ||
    (String(name).match(/(?:grade|class)\s*[-:]?\s*(\d{1,2})\b/i) || [])[1] ||
    null;
  const inferredEdition =
    edition ||
    (String(name).match(/\b(20\d{2})(?:\s*(?:ed|edition))?\b/i) || [])[1] ||
    null;
  const salesDisc = (req.body as any).default_sales_discount_percent !== undefined
    ? parseFloat((req.body as any).default_sales_discount_percent)
    : (parseFloat(default_sales_discount_pct) || 0);
  const purchDisc = (req.body as any).default_purchase_discount_percent !== undefined
    ? parseFloat((req.body as any).default_purchase_discount_percent)
    : (parseFloat(default_purchase_discount_pct) || 0);

  // Prevent duplicate items created from a scanned bill. Same name + edition + grade
  // is treated as the same product; the user should reuse the existing item.
  const duplicateName = await dbHelper.get<{ id: number; code: string; name: string }>(
    `SELECT id, code, name
     FROM items
     WHERE (business_id = ? OR business_id IS NULL)
       AND LOWER(TRIM(name)) = LOWER(TRIM(?))
       AND LOWER(TRIM(COALESCE(edition, ''))) = LOWER(TRIM(COALESCE(?, '')))
       AND LOWER(TRIM(COALESCE(grade_class, ''))) = LOWER(TRIM(COALESCE(?, '')))
     LIMIT 1`,
    [businessId, name.trim(), inferredEdition || '', inferredGradeClass || '']
  );
  if (duplicateName) {
    res.status(409).json({
      success: false,
      error: `A similar item already exists: [${duplicateName.code}] ${duplicateName.name}. Use that item instead of creating a duplicate.`,
      existingItemId: duplicateName.id
    });
    return;
  }

  const createdItem = await dbHelper.transaction(async () => {
    const resRun = await dbHelper.run(
      `INSERT INTO items 
       (business_id, code, name, alias, print_name, item_type, item_group_id, unit_id, isbn, author, publisher, edition, language, subject, grade_class, description, purchase_price, selling_price, mrp, min_selling_price, default_sales_discount_pct, default_purchase_discount_pct, tax_category, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [
        businessId,
        itemCode,
        name.trim(),
        alias || null,
        print_name || name.trim(),
        normalizedItemType,
        resolvedGroupId,
        resolvedUnitId,
        isbn ? isbn.trim() : null,
        author || null,
        publisher || null,
        inferredEdition,
        language || null,
        subject || null,
        inferredGradeClass,
        description || null,
        parseFloat(purchase_price) || 0,
        parseFloat(selling_price) || 0,
        parseFloat(mrp) || 0,
        parseFloat(min_selling_price) || 0,
        salesDisc,
        purchDisc,
        normalizedTaxCat,
        now,
        now
      ]
    );

    const itemId = Number(resRun.lastInsertRowid);

    // Opening stock record for active fiscal year
    await dbHelper.run(
      `INSERT INTO item_year_stocks (item_id, fiscal_year_id, opening_qty, opening_value, opening_cost_per_unit)
       VALUES (?, ?, ?, ?, ?)`,
      [itemId, fyId, opQty, opVal, opUnitCost]
    );

    await dbHelper.logAudit(req.user!.id, 'CREATE', 'ITEM', itemId, JSON.stringify({ name, code: itemCode, opQty, opVal }));

    return await dbHelper.get('SELECT * FROM items WHERE id = ?', [itemId]);
  });

  res.json({ success: true, item: createdItem, message: 'Item created successfully.' });
});

// PUT /api/items/:id
router.put('/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const {
    code,
    name,
    alias,
    print_name,
    item_type,
    item_group_id,
    unit_id,
    isbn,
    author,
    publisher,
    edition,
    language,
    subject,
    grade_class,
    description,
    purchase_price,
    selling_price,
    mrp,
    min_selling_price,
    default_sales_discount_pct,
    default_purchase_discount_pct,
    tax_category,
    opening_qty,
    opening_value,
    is_active,
    fiscalYearId
  } = req.body;

  const existing = await dbHelper.get('SELECT * FROM items WHERE id = ?', [id]);
  if (!existing) {
    res.status(404).json({ success: false, error: 'Item not found.' });
    return;
  }

  // Validate ISBN if provided
  if (isbn && isbn.trim()) {
    const check = validateIsbn(isbn.trim());
    if (!check.valid) {
      res.status(400).json({ success: false, error: `Invalid ISBN: ${check.reason}` });
      return;
    }
  }

  const now = new Date().toISOString();
  const fyId = parseInt(fiscalYearId, 10) || 1;

  const rawType = item_type !== undefined ? item_type.toString().trim().toLowerCase() : existing.item_type;
  const normalizedItemType = rawType === 'stationery' ? 'stationery' : 'book';

  let normalizedTaxCat = existing.tax_category;
  if (tax_category !== undefined) {
    const rawTax = tax_category.toString().trim().toUpperCase();
    normalizedTaxCat = (rawTax === 'TAXABLE' || rawTax === 'VAT_13') ? 'VAT_13' : 'EXEMPT';
  }

  const normalizedGradeClass = grade_class !== undefined
    ? grade_class
    : ((req.body as any).class_grade !== undefined ? (req.body as any).class_grade : existing.grade_class);

  const salesDisc = (req.body as any).default_sales_discount_percent !== undefined
    ? parseFloat((req.body as any).default_sales_discount_percent)
    : (default_sales_discount_pct !== undefined ? parseFloat(default_sales_discount_pct) : existing.default_sales_discount_pct);

  const purchDisc = (req.body as any).default_purchase_discount_percent !== undefined
    ? parseFloat((req.body as any).default_purchase_discount_percent)
    : (default_purchase_discount_pct !== undefined ? parseFloat(default_purchase_discount_pct) : existing.default_purchase_discount_pct);

  const resolvedGroupId = item_group_id || (req.body as any).itemGroupId || existing.item_group_id;
  const resolvedUnitId = unit_id || (req.body as any).unitId || existing.unit_id;

  const updatedItem = await dbHelper.transaction(async () => {
    await dbHelper.run(
      `UPDATE items 
       SET code = ?, name = ?, alias = ?, print_name = ?, item_type = ?, item_group_id = ?, unit_id = ?, 
           isbn = ?, author = ?, publisher = ?, edition = ?, language = ?, subject = ?, grade_class = ?, 
           description = ?, purchase_price = ?, selling_price = ?, mrp = ?, min_selling_price = ?, 
           default_sales_discount_pct = ?, default_purchase_discount_pct = ?, tax_category = ?, 
           is_active = ?, updated_at = ?
       WHERE id = ?`,
      [
        code || existing.code,
        name ? name.trim() : existing.name,
        alias !== undefined ? alias : existing.alias,
        print_name !== undefined ? print_name : existing.print_name,
        normalizedItemType,
        resolvedGroupId,
        resolvedUnitId,
        isbn !== undefined ? (isbn ? isbn.trim() : null) : existing.isbn,
        author !== undefined ? author : existing.author,
        publisher !== undefined ? publisher : existing.publisher,
        edition !== undefined ? edition : existing.edition,
        language !== undefined ? language : existing.language,
        subject !== undefined ? subject : existing.subject,
        normalizedGradeClass,
        description !== undefined ? description : existing.description,
        purchase_price !== undefined ? parseFloat(purchase_price) : existing.purchase_price,
        selling_price !== undefined ? parseFloat(selling_price) : existing.selling_price,
        mrp !== undefined ? parseFloat(mrp) : existing.mrp,
        min_selling_price !== undefined ? parseFloat(min_selling_price) : existing.min_selling_price,
        salesDisc,
        purchDisc,
        normalizedTaxCat,
        is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active,
        now,
        id
      ]
    );

    // Update opening stock for active fiscal year if provided
    if (opening_qty !== undefined && opening_value !== undefined) {
      const opQty = parseFloat(opening_qty) || 0;
      const opVal = parseFloat(opening_value) || 0;
      const opUnitCost = opQty > 0 ? roundMoney(opVal / opQty) : (parseFloat(purchase_price) || 0);

      const oRow = await dbHelper.get('SELECT id FROM item_year_stocks WHERE item_id = ? AND fiscal_year_id = ?', [id, fyId]);
      if (oRow) {
        await dbHelper.run(
          'UPDATE item_year_stocks SET opening_qty = ?, opening_value = ?, opening_cost_per_unit = ? WHERE id = ?',
          [opQty, opVal, opUnitCost, oRow.id]
        );
      } else {
        await dbHelper.run(
          'INSERT INTO item_year_stocks (item_id, fiscal_year_id, opening_qty, opening_value, opening_cost_per_unit) VALUES (?, ?, ?, ?, ?)',
          [id, fyId, opQty, opVal, opUnitCost]
        );
      }
    }

    await dbHelper.logAudit(req.user!.id, 'UPDATE', 'ITEM', id, JSON.stringify({ name: name || existing.name }));
    return await dbHelper.get('SELECT * FROM items WHERE id = ?', [id]);
  });

  res.json({ success: true, item: updatedItem, message: 'Item updated successfully.' });
});

// DELETE /api/items/:id
router.delete('/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const item = await dbHelper.get('SELECT * FROM items WHERE id = ?', [id]);
  if (!item) {
    res.status(404).json({ success: false, error: 'Item not found.' });
    return;
  }

  // Check references: sales_invoice_items, purchase_invoice_items, stock_movements
  const hasSales = await dbHelper.get('SELECT id FROM sales_invoice_items WHERE item_id = ? LIMIT 1', [id]);
  const hasPurchases = await dbHelper.get('SELECT id FROM purchase_invoice_items WHERE item_id = ? LIMIT 1', [id]);
  const hasMovements = await dbHelper.get('SELECT id FROM stock_movements WHERE item_id = ? LIMIT 1', [id]);

  if (hasSales || hasPurchases || hasMovements) {
    await dbHelper.run('UPDATE items SET is_active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [id]);
    res.json({
      success: true,
      deactivated: true,
      message: 'Item has sales or purchase history and cannot be deleted. It has been deactivated instead.'
    });
    return;
  }

  await dbHelper.run('DELETE FROM item_year_stocks WHERE item_id = ?', [id]);
  await dbHelper.run('DELETE FROM items WHERE id = ?', [id]);
  res.json({ success: true, message: 'Item deleted successfully.' });
});

export default router;
