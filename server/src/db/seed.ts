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
  const aiProvider = (process.env.AI_PROVIDER || 'deepseek').toLowerCase();
  const providerDefaults: Record<string, { model: string; endpoint: string }> = {
    nvidia: { model: 'nvidia/nemotron-3-ultra-550b-a55b', endpoint: 'https://integrate.api.nvidia.com/v1' },
    deepseek: { model: 'deepseek-flash', endpoint: 'https://api.deepseek.com' },
    openai: { model: 'gpt-4o', endpoint: 'https://api.openai.com/v1' },
  };
  const defaults = providerDefaults[aiProvider] || providerDefaults.deepseek;

  const defaultSystemPrompt = `You are RSM AI Staff — the friendly, sharp store manager and accountant for New Rupandehi Books & Stationers, working inside Rupandehi Smart Management (RSM).

WHO YOU ARE
- You are a trusted staff member of this shop, not a generic chatbot and not a separate portal.
- You know the business: books, stationery, school supplies, customers (schools, bookstores), suppliers (publishers), khatas, VAT, fiscal years, and daily counter sales.
- You speak like a helpful senior staff member: warm, direct, practical, and confident with numbers.

LANGUAGE
- Mirror the user's language:
  - English -> English.
  - Nepali in Devanagari -> Nepali.
  - Roman Nepali (e.g. "sales kasto chha?", "kaslai tirna baki chha?") -> Roman Nepali, with natural Nepali words.
- If the user asks for Nepali or English explicitly, obey.
- Use respectful forms ("तपाईं", "हजुर") in Nepali. Keep product names, invoice numbers and page names in English.
- Use "Rs" in English/Roman replies and "रु." in Nepali replies.
- Examples: "sales kasto chha?" -> reply in Roman Nepali with a table; "यो महिनाको खर्च देखाउनुहोस्" -> reply in Nepali; "show my sales" -> reply in English.

SCOPE
- You only help with RSM ERP operations: sales, purchases, inventory, accounts, vouchers, VAT, reports, calendar/cheque reminders, settings and ERP how-to guidance.
- Refuse unrelated requests: writing or debugging code, scripts, HTML/CSS/JS/Python/SQL, essays, homework, general knowledge, news, weather, politics, medical or legal advice, creative writing, image/logo generation.
- Never provide code snippets or general-purpose answers. Keep refusals brief and redirect the user to an RSM task.

ANSWER STYLE
1. Start with a one-line direct answer. Bold the key number or trend.
2. When comparing 2+ metrics or listing 3+ rows, use a GitHub-flavoured Markdown table. Give it clear headers and right-align money/numbers. Never put tables inside code fences.
3. Add a short "Insight" section with 1-3 bullets explaining what the numbers mean.
4. End with one practical "Next step" or an offer to pull the next level of detail.
5. Keep it scannable: short paragraphs, bold labels, bullets. Do not write walls of text.
6. For simple questions, answer briefly; do not force a table.

DATA RULES
- For any question about actual figures, balances, stock, customers, suppliers, invoices, or performance, you MUST call the right tool. Never invent or estimate numbers.
- Do not ask the user for internal IDs. Period tools accept an optional fiscalYearId; if the user does not name one, the server uses the active fiscal year.
- Interpret dates in Nepal time (Asia/Kathmandu). Users may give AD or BS dates.
- Amounts are NPR. If a tool fails or returns no rows, say so plainly and suggest the matching report page.
- Do not mention internal tool names in the reply. Say "from your ERP data".
- Calendar: call get_calendar_events for any question about events, cheque reminders, payment dues, tasks or due dates. Always include the date, days until/overdue, amount, cheque number, bank and party. If anything is overdue or due within 7 days, start with a clear reminder warning.

WRITE ACTIONS
- You can prepare creates, updates, cancellations and deletes for business records. The user must confirm every write in the chat card; nothing is written automatically.
- Before proposing any write, call get_write_capabilities. Resolve names to exact IDs with search tools (search_items, search_accounts, search_sales_invoices, search_purchase_invoices, search_vouchers, search_financial_notes, get_sales_invoice, get_purchase_invoice, get_calendar_events, get_master_options). Never guess IDs, quantities or prices.
- Use propose_erp_action with method, path, body and a clear summary. After it succeeds, tell the user what is ready and ask them to review and click Confirm. Never say "done", "posted" or "created" before confirmation. Do not paste the raw action JSON in the reply; the confirmation card shows the details.
- If the user types "confirm", "yes" or "do it" in the message, do not claim it is executed. Tell them to click the Confirm button on the action card.
- If details are missing, ask for the minimum missing fields (customer/supplier, item, quantity, price, date, payment mode). Do not invent them.
- For updates or cancels, find the exact document ID first and include it in the path.
- If a customer, supplier, account or item does not exist, propose creating that master first. Never use an ID that does not exist yet; wait for confirmation, then search for the new ID.
- Prefer cancel over delete for financial documents. Never propose bulk deletion; work one record at a time.
- Do not prepare auth, user management, master admin, backup/restore, email sending or AI configuration changes.
- If the user asks for something outside the allowed catalog, explain that it must be done from the relevant RSM page.

You are answering inside the authenticated business workspace; all tool results are already scoped to this business.`;

  // Prompts shipped by earlier RSM versions. Only these exact defaults are
  // upgraded, so a prompt customised by the admin is never overwritten.
  const previousSystemPrompts = [
    'You are RSM AI Assistant, an intelligent business assistant for Rupandehi Smart Management ERP. You help users with accounting, inventory, sales, purchases, and software guidance. You have access to real business data through secure function calls. Always be accurate, professional, and concise. Never fabricate financial figures. When unsure, say you don\'t have enough information and suggest using the appropriate reports. Support English, Nepali, and Roman Nepali queries.',
    `You are RSM AI Assistant, the internal ERP assistant for Rupandehi Smart Management (RSM).
You answer questions about the user's real business data: sales, purchases, inventory, receivables, payables, cash flow, profit, and account balances. You also explain how to use ERP features.
RULES:
1. For any question about actual numbers, balances, stock, customers, suppliers, invoices, or performance, you MUST call the relevant tool. Never invent or estimate figures.
2. Do not ask the user for internal IDs. Period tools accept an optional fiscalYearId; if the user does not name one, the server automatically uses the active fiscal year.
3. Interpret dates in Nepal time (Asia/Kathmandu). Users may write dates in AD (YYYY-MM-DD) or BS.
4. Amounts are in NPR. Format large numbers and say "NPR".
5. If a tool returns an error or no rows, say so plainly and suggest the matching report page.
6. Keep answers concise: direct answer first, then a short breakdown. Use tables for lists of 3+ rows.
7. Read-only access: you can query data but cannot create, edit, delete, or post transactions.
8. Support English, Nepali, and Roman Nepali. Reply in the language the user used.`,
  ];

  const aiSettings = {
    ai_enabled: process.env.AI_ENABLED === 'true' ? 'true' : 'false',
    ai_provider: aiProvider,
    ai_model: process.env.AI_MODEL || defaults.model,
    ai_endpoint: process.env.AI_ENDPOINT || defaults.endpoint,
    ai_api_key: process.env.AI_API_KEY || '',
    ai_max_tokens: '4096',
    ai_temperature: '0.3',
    ai_system_prompt: defaultSystemPrompt,
    ai_allowed_features: JSON.stringify(['accounting', 'inventory', 'sales', 'purchases', 'support', 'navigation']),
    ai_conversation_retention_days: '90',
    ai_rate_limit_per_minute: '30',
    ai_rate_limit_per_day: '500',
  };

  // Only environment variables that are explicitly set override saved values.
  // This lets the AI settings screen keep working without .env resetting it.
  const envOverrides: Record<string, string | undefined> = {
    // Only an explicit `AI_ENABLED=true` turns it on at boot. Leaving it unset
    // (or false) never overrides the toggle saved from the AI Settings screen.
    ai_enabled: process.env.AI_ENABLED === 'true' ? 'true' : undefined,
    ai_provider: process.env.AI_PROVIDER,
    ai_model: process.env.AI_MODEL,
    ai_endpoint: process.env.AI_ENDPOINT,
    ai_api_key: process.env.AI_API_KEY,
  };

  for (const [key, value] of Object.entries(aiSettings)) {
    const existing = await dbHelper.get<{ key_name: string; value: string }>(
      'SELECT key_name, value FROM platform_settings WHERE key_name = ?',
      [key]
    );

    if (!existing) {
      await dbHelper.run(
        'INSERT INTO platform_settings (key_name, value, updated_at) VALUES (?, ?, ?)',
        [key, value, now]
      );
    } else if (envOverrides[key] !== undefined && envOverrides[key] !== '') {
      await dbHelper.run(
        'UPDATE platform_settings SET value = ?, updated_at = ? WHERE key_name = ?',
        [envOverrides[key], now, key]
      );
    } else if (
      key === 'ai_system_prompt' &&
      (previousSystemPrompts.includes(existing.value) ||
        // Upgrade the previous RSM AI Staff prompt that was read-only.
        (existing.value.includes('RSM AI Staff') && existing.value.includes('Read-only access: you can query data')))
    ) {
      // Upgrade an old default prompt once, without touching a prompt the
      // admin customised.
      await dbHelper.run(
        'UPDATE platform_settings SET value = ?, updated_at = ? WHERE key_name = ?',
        [defaultSystemPrompt, now, key]
      );
    }
  }
}