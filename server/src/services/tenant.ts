import crypto from 'crypto';
import { dbHelper } from '../db/connection';

export interface CreateBusinessInput {
  name: string;
  businessType: string;
  ownerName: string;
  ownerEmail: string;
  phone?: string;
  address?: string;
  panNumber?: string;
  currency?: string;
  timezone?: string;
  datePreference?: 'BS' | 'AD';
  logoPath?: string;
  initialFiscalYear?: string;
  userId: number;
}

export class TenantService {
  /**
   * Generates a slug from business name, ensuring uniqueness
   */
  static async generateUniqueSlug(name: string): Promise<string> {
    const baseSlug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '') || 'biz';

    let slug = baseSlug;
    let counter = 1;
    while (true) {
      const existing = await dbHelper.get('SELECT id FROM businesses WHERE slug = ?', [slug]);
      if (!existing) return slug;
      counter++;
      slug = `${baseSlug}-${counter}`;
    }
  }

  /**
   * Generates next sequential immutable business ID (e.g. BIZ-0002)
   */
  static async generateNextBusinessId(): Promise<string> {
    const last = await dbHelper.get<{ id: string }>(
      "SELECT id FROM businesses WHERE id LIKE 'BIZ-%' ORDER BY id DESC LIMIT 1"
    );
    if (!last || !last.id) {
      return 'BIZ-0002';
    }
    const match = last.id.match(/^BIZ-(\d+)$/);
    if (match) {
      const nextNum = parseInt(match[1], 10) + 1;
      return `BIZ-${String(nextNum).padStart(4, '0')}`;
    }
    return `BIZ-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  }

  /**
   * Atomically create a new business tenant and initialize all necessary defaults
   */
  static async createBusinessWithDefaults(input: CreateBusinessInput): Promise<{
    businessId: string;
    name: string;
    slug: string;
  }> {
    const businessId = await this.generateNextBusinessId();
    const slug = await this.generateUniqueSlug(input.name);
    const now = new Date().toISOString();

    const currency = input.currency || 'NPR';
    const timezone = input.timezone || 'Asia/Kathmandu';
    const datePreference = input.datePreference || 'BS';
    const fyName = input.initialFiscalYear || '2082/83 BS';

    await dbHelper.transaction(async () => {
      // 1. Create Business
      await dbHelper.run(
        `INSERT INTO businesses (
          id, name, slug, business_type, owner_name, owner_email, phone, address,
          country, pan_number, currency, timezone, date_preference, logo_path,
          status, subscription_tier, subscription_status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Nepal', ?, ?, ?, ?, ?, 'ACTIVE', 'STANDARD', 'ACTIVE', ?, ?)`,
        [
          businessId,
          input.name.trim(),
          slug,
          input.businessType.trim(),
          input.ownerName.trim(),
          input.ownerEmail.trim().toLowerCase(),
          input.phone?.trim() || null,
          input.address?.trim() || null,
          input.panNumber?.trim() || null,
          currency,
          timezone,
          datePreference,
          input.logoPath || null,
          now,
          now
        ]
      );

      // 2. Create Business Settings
      // Generate a unique integer ID for business_settings if needed
      const maxSettings = await dbHelper.get<{ m: number }>('SELECT MAX(id) as m FROM business_settings');
      const settingsId = (maxSettings?.m || 1) + 1;

      await dbHelper.run(
        `INSERT INTO business_settings (
          id, business_id, business_name, short_name, pan_number, address,
          country, phone, email, currency, timezone, date_preference, logo_path,
          is_onboarded, allow_negative_stock, sales_invoice_start_number, sales_invoice_prefix,
          purchase_start_number, purchase_prefix, print_behavior, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'Nepal', ?, ?, ?, ?, ?, ?, 1, 1, 1, 'INV-', 1, 'PUR-', 'ASK', ?)`,
        [
          settingsId,
          businessId,
          input.name.trim(),
          input.name.slice(0, 8).toUpperCase(),
          input.panNumber?.trim() || null,
          input.address?.trim() || null,
          input.phone?.trim() || null,
          input.ownerEmail.trim().toLowerCase(),
          currency,
          timezone,
          datePreference,
          input.logoPath || null,
          now
        ]
      );

      // 3. Create Owner Membership
      await dbHelper.run(
        `INSERT INTO business_memberships (business_id, user_id, role, is_active, created_at, updated_at)
         VALUES (?, ?, 'OWNER', 1, ?, ?)`,
        [businessId, input.userId, now, now]
      );

      // 4. Create Fiscal Year
      await dbHelper.run(
        `INSERT INTO fiscal_years (
          business_id, name, start_date_bs, end_date_bs, start_date_ad, end_date_ad, is_closed, created_at
        ) VALUES (?, ?, '2082-04-01', '2083-03-31', '2025-07-16', '2026-07-15', 0, ?)`,
        [businessId, fyName, now]
      );

      // Also create secondary open year 2083/84 BS
      await dbHelper.run(
        `INSERT INTO fiscal_years (
          business_id, name, start_date_bs, end_date_bs, start_date_ad, end_date_ad, is_closed, created_at
        ) VALUES (?, '2083/84 BS', '2083-04-01', '2084-03-31', '2026-07-16', '2027-07-15', 0, ?)`,
        [businessId, now]
      );

      // 5. Default Account Groups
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
        await dbHelper.run(
          `INSERT INTO account_groups (business_id, name, nature, is_system, is_active, created_at)
           VALUES (?, ?, ?, ?, 1, ?)`,
          [businessId, g.name, g.nature, g.is_system, now]
        );
      }

      // Helper to fetch group ID for this tenant
      const getGroupId = async (gName: string): Promise<number> => {
        const row = await dbHelper.get(
          'SELECT id FROM account_groups WHERE business_id = ? AND name = ?',
          [businessId, gName]
        );
        return row ? row.id : 1;
      };

      // 6. Default System Accounts
      const defaultAccounts = [
        { code: 'ACC-CASH', name: 'Cash in Hand', group: 'Cash-in-hand', is_system: 1 },
        { code: 'ACC-BANK1', name: 'Default Bank Account', group: 'Bank Accounts', is_system: 1 },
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
        const grpId = await getGroupId(a.group);
        await dbHelper.run(
          `INSERT INTO accounts (business_id, code, name, group_id, country, is_system, is_active, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'Nepal', ?, 1, ?, ?)`,
          [businessId, a.code, a.name, grpId, a.is_system, now, now]
        );
      }

      // 7. Default Units
      const defaultUnits = [
        { name: 'Piece', symbol: 'Pcs' },
        { name: 'Set', symbol: 'Set' },
        { name: 'Packet', symbol: 'Pkt' },
        { name: 'Box', symbol: 'Box' },
        { name: 'Dozen', symbol: 'Dzn' },
      ];

      for (const u of defaultUnits) {
        await dbHelper.run(
          'INSERT INTO units (business_id, name, symbol, is_active, created_at) VALUES (?, ?, ?, 1, ?)',
          [businessId, u.name, u.symbol, now]
        );
      }

      // 8. Default Item Groups based on business type
      const defaultItemGroups = input.businessType.toLowerCase().includes('book')
        ? [
            { name: 'Textbooks', description: 'Curriculum & educational books' },
            { name: 'Stationery & Supplies', description: 'Pens, notebooks, paper products' },
            { name: 'General & Reference', description: 'Novels, references, dictionaries' }
          ]
        : [
            { name: 'Primary Merchandise', description: 'Main trade goods & merchandise' },
            { name: 'General Supplies', description: 'Standard wholesale & commercial goods' },
            { name: 'Accessories & Consumables', description: 'Ancillary items and consumables' }
          ];

      for (const ig of defaultItemGroups) {
        await dbHelper.run(
          'INSERT INTO item_groups (business_id, name, description, is_active, created_at) VALUES (?, ?, ?, 1, ?)',
          [businessId, ig.name, ig.description, now]
        );
      }

      // 9. Default Sales Confirmation Template for this business
      await dbHelper.run(
        `INSERT INTO sales_confirmation_templates (
          business_id, name, language, is_default, title, subject, greeting,
          body_paragraphs, table_labels, closing_message, signoff_text,
          signatory_label, seal_label, confirmation_footer_text, created_at, updated_at
        ) VALUES (?, ?, 'en', 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          businessId,
          'Standard Balance Confirmation',
          'TRANSACTION & BALANCE CONFIRMATION',
          'Balance Confirmation for the F/Y {fiscal_year}',
          'Dear Sir/Madam,',
          JSON.stringify([
            'In connection with the audit of our financial statements for the fiscal year {fiscal_year}, we request you to confirm the correctness of the balance and transactions detailed below:',
            'If the statement agrees with your records, please return this letter signed and stamped. If there is any discrepancy, please indicate details.'
          ]),
          JSON.stringify({
            opening_balance: 'Opening Balance',
            net_sales: 'Net Sales during F/Y {fiscal_year}',
            closing_balance: 'Closing Balance'
          }),
          'Thank you for your business.',
          'Yours faithfully,',
          'Authorized Signatory',
          'Company Seal / Stamp',
          'Customer Signature & Seal: __________________________     Date: _________________________',
          now,
          now
        ]
      );

      // Audit log
      await dbHelper.logAudit(
        input.userId,
        'TENANT_CREATED',
        'BUSINESS',
        businessId,
        `Business '${input.name}' created with tenant ID ${businessId}`
      );
    });

    return { businessId, name: input.name, slug };
  }

  /**
   * Reconcile record counts for a tenant
   */
  static async reconcileTenantData(businessId: string): Promise<{
    businessId: string;
    itemsCount: number;
    accountsCount: number;
    salesCount: number;
    purchasesCount: number;
    vouchersCount: number;
    documentsCount: number;
    usersCount: number;
  }> {
    const items = (await dbHelper.get('SELECT COUNT(*) as c FROM items WHERE business_id = ?', [businessId]))?.c || 0;
    const accounts = (await dbHelper.get('SELECT COUNT(*) as c FROM accounts WHERE business_id = ?', [businessId]))?.c || 0;
    const sales = (await dbHelper.get('SELECT COUNT(*) as c FROM sales_invoices WHERE business_id = ?', [businessId]))?.c || 0;
    const purchases = (await dbHelper.get('SELECT COUNT(*) as c FROM purchase_invoices WHERE business_id = ?', [businessId]))?.c || 0;
    const vouchers = (await dbHelper.get('SELECT COUNT(*) as c FROM vouchers WHERE business_id = ?', [businessId]))?.c || 0;
    const documents = (await dbHelper.get('SELECT COUNT(*) as c FROM business_documents WHERE business_id = ?', [businessId]))?.c || 0;
    const users = (await dbHelper.get('SELECT COUNT(*) as c FROM business_memberships WHERE business_id = ?', [businessId]))?.c || 0;

    return {
      businessId,
      itemsCount: items,
      accountsCount: accounts,
      salesCount: sales,
      purchasesCount: purchases,
      vouchersCount: vouchers,
      documentsCount: documents,
      usersCount: users
    };
  }
}
