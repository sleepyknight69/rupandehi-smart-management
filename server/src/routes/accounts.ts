import { Router, Request, Response } from 'express';
import { dbHelper } from '../db/connection';
import { requireActiveAdmin } from '../middleware/auth';
import { AccountingService, roundMoney } from '../services/accounting';

const router = Router();

// ==========================================
// ACCOUNT GROUPS
// ==========================================

// GET /api/accounts/groups
router.get('/groups', requireActiveAdmin, async (req: Request, res: Response) => {
  const businessId = req.businessId || 'BIZ-0001';
  const groups = await dbHelper.all(`
    SELECT ag.*, parent.name as parent_name,
      (SELECT COUNT(*) FROM accounts WHERE group_id = ag.id AND (business_id = ? OR business_id IS NULL)) as accounts_count
    FROM account_groups ag
    LEFT JOIN account_groups parent ON ag.parent_id = parent.id
    WHERE ag.business_id = ? OR ag.business_id IS NULL
    ORDER BY ag.nature, ag.name
  `, [businessId, businessId]);
  res.json({ success: true, groups });
});

// POST /api/accounts/groups
router.post('/groups', requireActiveAdmin, async (req: Request, res: Response) => {
  const businessId = req.businessId || 'BIZ-0001';
  const { name, parent_id, nature } = req.body;

  if (!name || !nature) {
    res.status(400).json({ success: false, error: 'Group name and nature (ASSET, LIABILITY, EQUITY, REVENUE, EXPENSE) are required.' });
    return;
  }

  const existing = await dbHelper.get(
    'SELECT id FROM account_groups WHERE LOWER(name) = LOWER(?) AND (business_id = ? OR business_id IS NULL)',
    [name.trim(), businessId]
  );
  if (existing) {
    res.status(400).json({ success: false, error: `Account group '${name}' already exists.` });
    return;
  }

  const result = await dbHelper.run(
    'INSERT INTO account_groups (business_id, name, parent_id, nature, is_system, is_active, created_at) VALUES (?, ?, ?, ?, 0, 1, CURRENT_TIMESTAMP)',
    [businessId, name.trim(), parent_id || null, nature]
  );

  const created = await dbHelper.get('SELECT * FROM account_groups WHERE id = ?', [result.lastInsertRowid]);
  res.json({ success: true, group: created, message: 'Account group created.' });
});

// PUT /api/accounts/groups/:id
router.put('/groups/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const { name, parent_id, nature, is_active } = req.body;

  const group = await dbHelper.get('SELECT * FROM account_groups WHERE id = ?', [id]);
  if (!group) {
    res.status(404).json({ success: false, error: 'Account group not found.' });
    return;
  }

  // Prevent circular parent hierarchy: a group cannot have itself or its descendants as its parent
  if (parent_id) {
    if (parent_id === id) {
      res.status(400).json({ success: false, error: 'An account group cannot be its own parent.' });
      return;
    }

    // Check tree ancestors
    let currentParentId = parent_id;
    while (currentParentId) {
      if (currentParentId === id) {
        res.status(400).json({ success: false, error: 'Circular group hierarchy detected: Cannot set descendant as parent.' });
        return;
      }
      const parentRow = await dbHelper.get('SELECT parent_id FROM account_groups WHERE id = ?', [currentParentId]);
      currentParentId = parentRow ? parentRow.parent_id : null;
    }
  }

  await dbHelper.run(
    'UPDATE account_groups SET name = ?, parent_id = ?, nature = ?, is_active = ? WHERE id = ?',
    [name.trim(), parent_id || null, nature || group.nature, is_active !== undefined ? (is_active ? 1 : 0) : group.is_active, id]
  );

  const updated = await dbHelper.get('SELECT * FROM account_groups WHERE id = ?', [id]);
  res.json({ success: true, group: updated, message: 'Account group updated.' });
});

// ==========================================
// ACCOUNTS MASTER
// ==========================================

// GET /api/accounts
router.get('/', requireActiveAdmin, async (req: Request, res: Response) => {
  const fiscalYearId = parseInt(req.query.fiscalYearId as string, 10) || 1;
  const search = (req.query.search as string || '').trim().toLowerCase();
  const groupId = req.query.groupId ? parseInt(req.query.groupId as string, 10) : null;
  const nature = req.query.nature as string;
  const isActive = req.query.isActive !== undefined ? req.query.isActive === 'true' : null;

  const businessId = req.businessId || 'BIZ-0001';
  let sql = `
    SELECT a.*, ag.name as group_name, ag.nature as group_nature,
      ayb.opening_balance, ayb.opening_balance_type
    FROM accounts a
    LEFT JOIN account_groups ag ON a.group_id = ag.id
    LEFT JOIN account_year_balances ayb ON ayb.account_id = a.id AND ayb.fiscal_year_id = ?
    WHERE (a.business_id = ? OR a.business_id IS NULL)
  `;
  const params: any[] = [fiscalYearId, businessId];

  if (search) {
    sql += ' AND (LOWER(a.name) LIKE ? OR LOWER(a.code) LIKE ? OR LOWER(COALESCE(a.phone, "")) LIKE ? OR LOWER(COALESCE(a.contact_person, "")) LIKE ?)';
    const term = `%${search}%`;
    params.push(term, term, term, term);
  }

  if (groupId) {
    sql += ' AND a.group_id = ?';
    params.push(groupId);
  }

  if (nature) {
    sql += ' AND ag.nature = ?';
    params.push(nature);
  }

  if (isActive !== null) {
    sql += ' AND a.is_active = ?';
    params.push(isActive ? 1 : 0);
  }

  sql += ' ORDER BY a.name ASC';

  try {
    const rows = await dbHelper.all(sql, params);

    // High-performance batch balance computation (2 queries total instead of 2N queries)
    const balanceMap = await AccountingService.getAllAccountsBalance(fiscalYearId);

    const accountsWithBalance = rows.map((acc) => {
      const bal = balanceMap.get(acc.id) || {
        balance: acc.opening_balance ? roundMoney(Number(acc.opening_balance)) : 0,
        balanceType: (acc.opening_balance_type || 'DR') as 'DR' | 'CR',
        openingBalance: acc.opening_balance ? roundMoney(Number(acc.opening_balance)) : 0,
        openingBalanceType: (acc.opening_balance_type || 'DR') as 'DR' | 'CR'
      };
      return {
        ...acc,
        currentBalance: bal.balance,
        currentBalanceType: bal.balanceType,
        openingBalance: bal.openingBalance,
        openingBalanceType: bal.openingBalanceType
      };
    });

    res.json({ success: true, accounts: accountsWithBalance });
  } catch (err: any) {
    console.error('[RSM Accounts Query Error]', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/accounts/:id
router.get('/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const fiscalYearId = parseInt(req.query.fiscalYearId as string, 10) || 1;

  const account = await dbHelper.get(
    `SELECT a.*, ag.name as group_name, ag.nature as group_nature,
       ayb.opening_balance, ayb.opening_balance_type
     FROM accounts a
     JOIN account_groups ag ON a.group_id = ag.id
     LEFT JOIN account_year_balances ayb ON ayb.account_id = a.id AND ayb.fiscal_year_id = ?
     WHERE a.id = ?`,
    [fiscalYearId, id]
  );

  if (!account) {
    res.status(404).json({ success: false, error: 'Account not found.' });
    return;
  }

  const balance = await AccountingService.getAccountBalance(id, fiscalYearId);

  // Outstanding sales invoices (if debtor)
  const outstandingSales = await dbHelper.all(
    `SELECT id, invoice_number, date_bs, total_amount, paid_amount, outstanding_balance, status 
     FROM sales_invoices 
     WHERE customer_account_id = ? AND fiscal_year_id = ? AND status = 'POSTED' AND outstanding_balance > 0
     ORDER BY date_ad ASC`,
    [id, fiscalYearId]
  );

  // Outstanding purchase invoices (if creditor)
  const outstandingPurchases = await dbHelper.all(
    `SELECT id, purchase_number, date_bs, total_amount, paid_amount, outstanding_balance, status 
     FROM purchase_invoices 
     WHERE supplier_account_id = ? AND fiscal_year_id = ? AND status = 'POSTED' AND outstanding_balance > 0
     ORDER BY date_ad ASC`,
    [id, fiscalYearId]
  );

  // Recent vouchers
  const recentVouchers = await dbHelper.all(
    `SELECT v.*, cash.name as cash_bank_name 
     FROM vouchers v 
     JOIN accounts cash ON v.cash_bank_account_id = cash.id 
     WHERE v.party_account_id = ? AND v.fiscal_year_id = ? AND v.status = 'POSTED' 
     ORDER BY v.date_ad DESC, v.id DESC LIMIT 10`,
    [id, fiscalYearId]
  );

  res.json({
    success: true,
    account: {
      ...account,
      currentBalance: balance.balance,
      currentBalanceType: balance.balanceType,
      openingBalance: balance.openingBalance,
      openingBalanceType: balance.openingBalanceType
    },
    outstandingSales,
    outstandingPurchases,
    recentVouchers
  });
});

// POST /api/accounts
router.post('/', requireActiveAdmin, async (req: Request, res: Response) => {
  const {
    code,
    name,
    alias,
    print_name,
    group_id,
    opening_balance = req.body.openingBalance,
    opening_balance_type = req.body.openingBalanceType,
    address,
    country,
    contact_person = req.body.contactPerson,
    phone,
    whatsapp_number,
    email,
    pan_number = req.body.panNumber,
    bank_name,
    bank_account_number,
    notes,
    fiscalYearId
  } = req.body;

  let resolvedGroupId = group_id || req.body.groupId;
  if (!name) {
    res.status(400).json({ success: false, error: 'Account name is required.' });
    return;
  }

  if (!resolvedGroupId) {
    const isSupp = (code && code.includes('SUPP')) || (name && /publish|station|supplier/i.test(name));
    const fallbackGrp = isSupp
      ? await dbHelper.get("SELECT id FROM account_groups WHERE LOWER(name) LIKE '%creditor%' OR nature = 'LIABILITY' LIMIT 1")
      : await dbHelper.get("SELECT id FROM account_groups WHERE LOWER(name) LIKE '%debtor%' OR nature = 'ASSET' LIMIT 1");
    resolvedGroupId = fallbackGrp?.id || 1;
  }

  const businessId = req.businessId || 'BIZ-0001';
  const existing = await dbHelper.get(
    'SELECT id FROM accounts WHERE LOWER(name) = LOWER(?) AND (business_id = ? OR business_id IS NULL)',
    [name.trim(), businessId]
  );
  if (existing) {
    res.status(400).json({ success: false, error: `An account named '${name}' already exists.` });
    return;
  }

  const normalizedPan = String(pan_number || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  if (normalizedPan) {
    const panExisting = await dbHelper.get<{ id: number; name: string }>(
      `SELECT id, name
       FROM accounts
       WHERE (business_id = ? OR business_id IS NULL)
         AND REPLACE(REPLACE(UPPER(COALESCE(pan_number, '')), ' ', ''), '-', '') = ?
       LIMIT 1`,
      [businessId, normalizedPan]
    );
    if (panExisting) {
      res.status(409).json({
        success: false,
        error: `An account with PAN ${pan_number} already exists: ${panExisting.name}. Use that account instead of creating a duplicate.`,
        existingAccountId: panExisting.id
      });
      return;
    }
  }

  const now = new Date().toISOString();
  const accCode = code ? code.trim() : `ACC-${Date.now().toString().slice(-6)}`;
  const opBal = parseFloat(opening_balance) || 0;
  const opType = opening_balance_type === 'CR' ? 'CR' : 'DR';
  const fyId = parseInt(fiscalYearId, 10) || 1;

  const resultAcc = await dbHelper.transaction(async () => {
    const resRun = await dbHelper.run(
      `INSERT INTO accounts 
       (business_id, code, name, alias, print_name, group_id, address, country, contact_person, phone, whatsapp_number, email, pan_number, bank_name, bank_account_number, notes, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [
        businessId,
        accCode,
        name.trim(),
        alias || null,
        (print_name && print_name.trim()) ? print_name.trim() : name.trim(),
        resolvedGroupId,
        address || null,
        country || 'Nepal',
        contact_person || null,
        phone || null,
        whatsapp_number || null,
        email || null,
        pan_number || null,
        bank_name || null,
        bank_account_number || null,
        notes || null,
        now,
        now
      ]
    );

    const accountId = Number(resRun.lastInsertRowid);

    // Opening balance record for selected fiscal year
    await dbHelper.run(
      `INSERT INTO account_year_balances (account_id, fiscal_year_id, opening_balance, opening_balance_type)
       VALUES (?, ?, ?, ?)`,
      [accountId, fyId, opBal, opType]
    );

    await dbHelper.logAudit(req.user!.id, 'CREATE', 'ACCOUNT', accountId, JSON.stringify({ name, group_id, opBal, opType }));

    return await dbHelper.get('SELECT * FROM accounts WHERE id = ?', [accountId]);
  });

  res.json({ success: true, account: resultAcc, message: 'Account created successfully.' });
});

// PUT /api/accounts/:id
router.put('/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const {
    code,
    name,
    alias,
    print_name,
    group_id,
    opening_balance,
    opening_balance_type,
    address,
    country,
    contact_person,
    phone,
    whatsapp_number,
    email,
    pan_number,
    bank_name,
    bank_account_number,
    notes,
    is_active,
    fiscalYearId
  } = req.body;

  const existing = await dbHelper.get('SELECT * FROM accounts WHERE id = ?', [id]);
  if (!existing) {
    res.status(404).json({ success: false, error: 'Account not found.' });
    return;
  }

  // Check duplicate name
  if (name && name.trim().toLowerCase() !== existing.name.toLowerCase()) {
    const dup = await dbHelper.get('SELECT id FROM accounts WHERE LOWER(name) = LOWER(?) AND id != ?', [name.trim(), id]);
    if (dup) {
      res.status(400).json({ success: false, error: `An account named '${name}' already exists.` });
      return;
    }
  }

  const now = new Date().toISOString();
  const fyId = parseInt(fiscalYearId, 10) || 1;

  const updatedAcc = await dbHelper.transaction(async () => {
    await dbHelper.run(
      `UPDATE accounts 
       SET code = ?, name = ?, alias = ?, print_name = ?, group_id = ?, address = ?, country = ?, 
           contact_person = ?, phone = ?, whatsapp_number = ?, email = ?, pan_number = ?, 
           bank_name = ?, bank_account_number = ?, notes = ?, is_active = ?, updated_at = ?
       WHERE id = ?`,
      [
        code || existing.code,
        name ? name.trim() : existing.name,
        alias !== undefined ? alias : existing.alias,
        print_name !== undefined ? print_name : existing.print_name,
        group_id || existing.group_id,
        address !== undefined ? address : existing.address,
        country || existing.country,
        contact_person !== undefined ? contact_person : existing.contact_person,
        phone !== undefined ? phone : existing.phone,
        whatsapp_number !== undefined ? whatsapp_number : existing.whatsapp_number,
        email !== undefined ? email : existing.email,
        pan_number !== undefined ? pan_number : existing.pan_number,
        bank_name !== undefined ? bank_name : existing.bank_name,
        bank_account_number !== undefined ? bank_account_number : existing.bank_account_number,
        notes !== undefined ? notes : existing.notes,
        is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active,
        now,
        id
      ]
    );

    // Update opening balance for active year if provided
    if (opening_balance !== undefined) {
      const opBal = parseFloat(opening_balance) || 0;
      const opType = opening_balance_type === 'CR' ? 'CR' : 'DR';

      const obRow = await dbHelper.get('SELECT id FROM account_year_balances WHERE account_id = ? AND fiscal_year_id = ?', [id, fyId]);
      if (obRow) {
        await dbHelper.run(
          'UPDATE account_year_balances SET opening_balance = ?, opening_balance_type = ? WHERE id = ?',
          [opBal, opType, obRow.id]
        );
      } else {
        await dbHelper.run(
          'INSERT INTO account_year_balances (account_id, fiscal_year_id, opening_balance, opening_balance_type) VALUES (?, ?, ?, ?)',
          [id, fyId, opBal, opType]
        );
      }
    }

    await dbHelper.logAudit(req.user!.id, 'UPDATE', 'ACCOUNT', id, JSON.stringify({ name: name || existing.name }));
    return await dbHelper.get('SELECT * FROM accounts WHERE id = ?', [id]);
  });

  res.json({ success: true, account: updatedAcc, message: 'Account updated successfully.' });
});

// DELETE /api/accounts/:id
router.delete('/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const account = await dbHelper.get('SELECT * FROM accounts WHERE id = ?', [id]);
  if (!account) {
    res.status(404).json({ success: false, error: 'Account not found.' });
    return;
  }

  if (account.is_system) {
    res.status(400).json({ success: false, error: 'System accounts cannot be deleted or deactivated.' });
    return;
  }

  // Check references: sales_invoices, purchase_invoices, vouchers, journal_entry_lines
  const hasSales = await dbHelper.get('SELECT id FROM sales_invoices WHERE customer_account_id = ? LIMIT 1', [id]);
  const hasPurchases = await dbHelper.get('SELECT id FROM purchase_invoices WHERE supplier_account_id = ? LIMIT 1', [id]);
  const hasVouchers = await dbHelper.get('SELECT id FROM vouchers WHERE party_account_id = ? OR cash_bank_account_id = ? LIMIT 1', [id, id]);
  const hasJournals = await dbHelper.get('SELECT id FROM journal_entry_lines WHERE account_id = ? LIMIT 1', [id]);

  if (hasSales || hasPurchases || hasVouchers || hasJournals) {
    await dbHelper.run('UPDATE accounts SET is_active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [id]);
    res.json({
      success: true,
      deactivated: true,
      message: 'Account has transaction history and cannot be deleted. It has been deactivated instead.'
    });
    return;
  }

  // Clean delete if completely unreferenced
  await dbHelper.run('DELETE FROM account_year_balances WHERE account_id = ?', [id]);
  await dbHelper.run('DELETE FROM accounts WHERE id = ?', [id]);
  res.json({ success: true, message: 'Account deleted successfully.' });
});

export default router;
