import bcrypt from 'bcryptjs';
import { dbHelper } from './connection';

export async function seedInitialData(): Promise<void> {
  const now = new Date().toISOString();

  // 1. One-time Administrator Bootstrap
  const existingUser = await dbHelper.get('SELECT * FROM users WHERE username = ?', ['Rupandehi']);
  let defaultUserId = existingUser?.id;
  if (!existingUser) {
    const passwordHash = await bcrypt.hash('Shriamsh', 10);
    const uRes = await dbHelper.run(
      `INSERT INTO users (username, password_hash, email, email_verified, must_change_password, created_at, updated_at)
       VALUES (?, ?, 'admin@rupandehibooks.com', 1, 0, ?, ?)`,
      ['Rupandehi', passwordHash, now, now]
    );
    defaultUserId = uRes.lastInsertRowid;
  }

  // 1b. Master Admin (Platform Operator) Bootstrap
  const existingMasterAdmin = await dbHelper.get('SELECT id FROM master_admins LIMIT 1');
  if (!existingMasterAdmin) {
    const adminEmail = process.env.MASTER_ADMIN_EMAIL || 'masteradmin@platform.local';
    const adminUsername = process.env.MASTER_ADMIN_USERNAME || 'masteradmin';
    const adminPassword = process.env.MASTER_ADMIN_PASSWORD || 'MasterAdmin2026!PlatformSecure';
    const adminHash = await bcrypt.hash(adminPassword, 10);
    await dbHelper.run(
      `INSERT INTO master_admins (email, username, password_hash, full_name, is_active, mfa_enabled, role, created_at, updated_at)
       VALUES (?, ?, ?, 'Platform Master Operator', 1, 0, 'SUPER_ADMIN', ?, ?)`,
      [adminEmail, adminUsername, adminHash, now, now]
    );
    console.log(`[RSM Bootstrap] Master Admin initialized: ${adminEmail} / ${adminUsername}`);
  }

  // 1c. Ensure Tenant BIZ-0001 & Owner Membership
  const existingTenant = await dbHelper.get('SELECT id FROM businesses WHERE id = ?', ['BIZ-0001']);
  if (!existingTenant) {
    await dbHelper.run(
      `INSERT INTO businesses (
        id, name, slug, business_type, owner_name, owner_email, phone, address,
        country, pan_number, currency, timezone, date_preference, logo_path,
        status, subscription_tier, subscription_status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 'ENTERPRISE', 'ACTIVE', ?, ?)`,
      [
        'BIZ-0001',
        'New Rupandehi Books and Stationers',
        'new-rupandehi-books',
        'Bookstore & Stationery',
        'Rupandehi Admin',
        'admin@rupandehibooks.com',
        '9857020000',
        'Ward No. 4, Butwal, Rupandehi, Nepal',
        'Nepal',
        '300670905',
        'NPR',
        'Asia/Kathmandu',
        'BS',
        '/uploads/logo.png',
        now,
        now
      ]
    );
  }

  if (defaultUserId) {
    const membership = await dbHelper.get(
      "SELECT id FROM business_memberships WHERE business_id = 'BIZ-0001' AND user_id = ?",
      [defaultUserId]
    );
    if (!membership) {
      await dbHelper.run(
        "INSERT INTO business_memberships (business_id, user_id, role, is_active, created_at, updated_at) VALUES ('BIZ-0001', ?, 'OWNER', 1, ?, ?)",
        [defaultUserId, now, now]
      );
    }
  }

  // 2. Default Business Settings
  const existingSettings = await dbHelper.get('SELECT * FROM business_settings WHERE id = 1');
  if (!existingSettings) {
    await dbHelper.run(
      `INSERT INTO business_settings 
       (id, business_name, short_name, pan_number, address, country, phone, email, currency, timezone, date_preference, logo_path, is_onboarded, allow_negative_stock, updated_at)
       VALUES (1, ?, ?, ?, ?, 'Nepal', ?, ?, 'NPR', 'Asia/Kathmandu', 'BS', '/uploads/logo.png', 1, 1, ?)`,
      [
        'New Rupandehi Books and Stationers',
        'RSM',
        '300670905',
        'Ward No. 4, Butwal, Rupandehi, Nepal',
        '9857020000',
        'admin@rupandehibooks.com',
        now
      ]
    );
  }

  // Always ensure production readiness: never force onboarding or block negative stock
  await dbHelper.run('UPDATE business_settings SET is_onboarded = 1, allow_negative_stock = 1 WHERE id = 1');
  await dbHelper.run('UPDATE users SET must_change_password = 0, email_verified = 1');

  // 3. Default Fiscal Year (2082/83 BS)
  const existingFY = await dbHelper.get('SELECT * FROM fiscal_years WHERE name = ?', ['2082/83 BS']);
  let fyId = existingFY?.id;
  if (!existingFY) {
    const result = await dbHelper.run(
      `INSERT INTO fiscal_years (name, start_date_bs, end_date_bs, start_date_ad, end_date_ad, is_closed, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?)`,
      ['2082/83 BS', '2082-04-01', '2083-03-31', '2025-07-16', '2026-07-15', now]
    );
    fyId = result.lastInsertRowid;
  }

  // Also create current fiscal year 2083/84 BS so user can test switching or carry forward!
  const existingFY2 = await dbHelper.get('SELECT * FROM fiscal_years WHERE name = ?', ['2083/84 BS']);
  if (!existingFY2) {
    await dbHelper.run(
      `INSERT INTO fiscal_years (name, start_date_bs, end_date_bs, start_date_ad, end_date_ad, is_closed, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?)`,
      ['2083/84 BS', '2083-04-01', '2084-03-31', '2026-07-16', '2027-07-15', now]
    );
  }

  // 4. Default Account Groups
  const defaultGroups = [
    { name: 'Sundry Debtors', nature: 'ASSET', is_system: 1 },
    { name: 'Sundry Creditors', nature: 'LIABILITY', is_system: 1 },
    { name: 'Cash-in-hand', nature: 'ASSET', is_system: 1 },
    { name: 'Bank Accounts', nature: 'ASSET', is_system: 1 },
    { name: 'Sales Accounts', nature: 'REVENUE', is_system: 1 },
    { name: 'Purchase Accounts', nature: 'EXPENSE', is_system: 1 },
    { name: 'Duties and Taxes', nature: 'LIABILITY', is_system: 1 },
    { name: 'Discount Allowed', nature: 'EXPENSE', is_system: 1 },
    { name: 'Discount Received', nature: 'REVENUE', is_system: 1 },
    { name: 'Rounding Off', nature: 'EXPENSE', is_system: 1 },
    { name: 'Direct Expenses', nature: 'EXPENSE', is_system: 0 },
    { name: 'Indirect Expenses', nature: 'EXPENSE', is_system: 0 },
  ];

  for (const g of defaultGroups) {
    const exists = await dbHelper.get('SELECT id FROM account_groups WHERE name = ?', [g.name]);
    if (!exists) {
      await dbHelper.run(
        `INSERT INTO account_groups (name, nature, is_system, is_active, created_at)
         VALUES (?, ?, ?, 1, ?)`,
        [g.name, g.nature, g.is_system, now]
      );
    }
  }

  // Helper to get group ID
  const getGroupId = async (name: string): Promise<number> => {
    const row = await dbHelper.get('SELECT id FROM account_groups WHERE name = ?', [name]);
    return row ? row.id : 1;
  };

  // 5. System Accounts
  const defaultAccounts = [
    { code: 'ACC-CASH', name: 'Cash in Hand', group: 'Cash-in-hand', is_system: 1 },
    { code: 'ACC-BANK1', name: 'Nabil Bank Ltd.', group: 'Bank Accounts', is_system: 1 },
    { code: 'ACC-SALES', name: 'Sales Account', group: 'Sales Accounts', is_system: 1 },
    { code: 'ACC-PURCH', name: 'Purchase Account', group: 'Purchase Accounts', is_system: 1 },
    { code: 'ACC-SRTN', name: 'Sales Return Account', group: 'Sales Accounts', is_system: 1 },
    { code: 'ACC-PRTN', name: 'Purchase Return Account', group: 'Purchase Accounts', is_system: 1 },
    { code: 'ACC-VAT-OUT', name: 'Output VAT 13%', group: 'Duties and Taxes', is_system: 1 },
    { code: 'ACC-VAT-IN', name: 'Input VAT 13%', group: 'Duties and Taxes', is_system: 1 },
    { code: 'ACC-DISC-ALW', name: 'Discount Allowed', group: 'Discount Allowed', is_system: 1 },
    { code: 'ACC-DISC-REC', name: 'Discount Received', group: 'Discount Received', is_system: 1 },
    { code: 'ACC-RND', name: 'Rounding Adjustment', group: 'Rounding Off', is_system: 1 },
  ];

  for (const a of defaultAccounts) {
    const exists = await dbHelper.get('SELECT id FROM accounts WHERE code = ? OR name = ?', [a.code, a.name]);
    if (!exists) {
      const grpId = await getGroupId(a.group);
      await dbHelper.run(
        `INSERT INTO accounts (code, name, group_id, country, is_system, is_active, created_at, updated_at)
         VALUES (?, ?, ?, 'Nepal', ?, 1, ?, ?)`,
        [a.code, a.name, grpId, a.is_system, now, now]
      );
    }
  }

  // 6. Default Units
  const defaultUnits = [
    { name: 'Piece', symbol: 'Pcs' },
    { name: 'Set', symbol: 'Set' },
    { name: 'Packet', symbol: 'Pkt' },
    { name: 'Box', symbol: 'Box' },
    { name: 'Dozen', symbol: 'Dzn' },
  ];

  for (const u of defaultUnits) {
    const exists = await dbHelper.get('SELECT id FROM units WHERE name = ?', [u.name]);
    if (!exists) {
      await dbHelper.run(`INSERT INTO units (name, symbol, is_active, created_at) VALUES (?, ?, 1, ?)`, [u.name, u.symbol, now]);
    }
  }

  // 7. Default Item Groups
  const defaultItemGroups = [
    { name: 'School Textbooks', description: 'Curriculum books for Grade 1 to 10' },
    { name: 'Higher Secondary & College', description: 'Class 11, 12, BBS, BBA textbooks' },
    { name: 'Stationery & Notebooks', description: 'Registers, copies, pens, paper' },
    { name: 'General & Reference Books', description: 'Dictionaries, literature, guides' },
  ];

  for (const ig of defaultItemGroups) {
    const exists = await dbHelper.get('SELECT id FROM item_groups WHERE name = ?', [ig.name]);
    if (!exists) {
      await dbHelper.run(`INSERT INTO item_groups (name, description, is_active, created_at) VALUES (?, ?, 1, ?)`, [ig.name, ig.description, now]);
    }
  }

  // 8. Auto-synchronize master records (upsert missing accounts, items, groups, units)
  const currentItemCount = (await dbHelper.get('SELECT COUNT(*) as c FROM items'))?.c || 0;
  const currentAccCount = (await dbHelper.get('SELECT COUNT(*) as c FROM accounts'))?.c || 0;
  if ((currentItemCount < 586 || currentAccCount < 454) && !(global as any).__RSM_IMPORTING_BUSY__) {
    (global as any).__RSM_IMPORTING_BUSY__ = true;
    try {
      console.log(`[RSM Bootstrap] Auto-syncing complete masters (found ${currentItemCount} items, ${currentAccCount} accounts)...`);
      const { importBusyMasters } = await import('../scripts/importBusyMasters');
      await importBusyMasters();
      console.log('[RSM Bootstrap] Master records auto-sync completed.');
    } catch (e: any) {
      console.warn('[RSM Bootstrap] Notice: Could not auto-sync masters during seed:', e.message);
    } finally {
      (global as any).__RSM_IMPORTING_BUSY__ = false;
    }
  }

  // 9. Default AI Assistant Configuration
  const aiProvider = process.env.AI_PROVIDER || 'nvidia';
  const providerDefaults: Record<string, { model: string; endpoint: string }> = {
    nvidia: { model: 'nvidia/nemotron-3-ultra-550b-a55b', endpoint: 'https://integrate.api.nvidia.com/v1' },
    deepseek: { model: 'deepseek-chat', endpoint: 'https://api.deepseek.com/v1' },
    openai: { model: 'gpt-4o', endpoint: 'https://api.openai.com/v1' },
  };
  const defaults = providerDefaults[aiProvider] || providerDefaults.nvidia;

  const aiSettings = {
    ai_enabled: 'false',
    ai_provider: aiProvider,
    ai_model: process.env.AI_MODEL || defaults.model,
    ai_endpoint: process.env.AI_ENDPOINT || defaults.endpoint,
    ai_api_key: process.env.AI_API_KEY || '',
    ai_max_tokens: '4096',
    ai_temperature: '0.3',
    ai_system_prompt: 'You are RSM AI Assistant, an intelligent business assistant for Rupandehi Smart Management ERP. You help users with accounting, inventory, sales, purchases, and software guidance. You have access to real business data through secure function calls. Always be accurate, professional, and concise. Never fabricate financial figures. When unsure, say you don\'t have enough information and suggest using the appropriate reports. Support English, Nepali, and Roman Nepali queries.',
    ai_allowed_features: JSON.stringify(['accounting', 'inventory', 'sales', 'purchases', 'support', 'navigation']),
    ai_conversation_retention_days: '90',
    ai_rate_limit_per_minute: '30',
    ai_rate_limit_per_day: '500',
  };

  for (const [key, value] of Object.entries(aiSettings)) {
    const existing = await dbHelper.get('SELECT key_name FROM platform_settings WHERE key_name = ?', [key]);
    if (!existing) {
      await dbHelper.run(
        'INSERT INTO platform_settings (key_name, value, updated_at) VALUES (?, ?, ?)',
        [key, value, now]
      );
    } else if ((key === 'ai_api_key' || key === 'ai_model' || key === 'ai_endpoint') && value && value !== '') {
      // Always update API key, model, and endpoint from environment variables if provided
      await dbHelper.run(
        'UPDATE platform_settings SET value = ?, updated_at = ? WHERE key_name = ?',
        [value, now, key]
      );
    }
  }
}