import { db } from './connection';

export function runMigrations(): void {
  db.exec(`
    -- Users table for administrator authentication
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      email TEXT,
      email_verified INTEGER NOT NULL DEFAULT 0,
      must_change_password INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- Password Reset tokens
    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token TEXT UNIQUE NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    -- Email verification tokens
    CREATE TABLE IF NOT EXISTS email_verifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token TEXT UNIQUE NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    -- User sessions
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      revoked INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    -- Business settings & profiles
    CREATE TABLE IF NOT EXISTS business_settings (
      id INTEGER PRIMARY KEY,
      business_name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      pan_number TEXT,
      address TEXT,
      country TEXT NOT NULL DEFAULT 'Nepal',
      phone TEXT,
      email TEXT,
      currency TEXT NOT NULL DEFAULT 'NPR',
      timezone TEXT NOT NULL DEFAULT 'Asia/Kathmandu',
      date_preference TEXT NOT NULL DEFAULT 'BS',
      logo_path TEXT,
      is_onboarded INTEGER NOT NULL DEFAULT 0,
      allow_negative_stock INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    -- Fiscal Year profiles
    CREATE TABLE IF NOT EXISTS fiscal_years (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      start_date_bs TEXT NOT NULL,
      end_date_bs TEXT NOT NULL,
      start_date_ad TEXT NOT NULL,
      end_date_ad TEXT NOT NULL,
      is_closed INTEGER NOT NULL DEFAULT 0,
      reopened_at TEXT,
      reopened_reason TEXT,
      created_at TEXT NOT NULL
    );

    -- Fiscal Year carry-forward tracking
    CREATE TABLE IF NOT EXISTS fiscal_year_carry_forwards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_fiscal_year_id INTEGER NOT NULL REFERENCES fiscal_years(id),
      to_fiscal_year_id INTEGER NOT NULL REFERENCES fiscal_years(id),
      carried_at TEXT NOT NULL,
      carried_by INTEGER REFERENCES users(id),
      status TEXT NOT NULL,
      is_stale INTEGER NOT NULL DEFAULT 0,
      summary_json TEXT
    );

    -- Account groups (hierarchical tree)
    CREATE TABLE IF NOT EXISTS account_groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      parent_id INTEGER REFERENCES account_groups(id) ON DELETE RESTRICT,
      nature TEXT NOT NULL CHECK(nature IN ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE')),
      is_system INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    -- Accounts master
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE,
      name TEXT NOT NULL UNIQUE,
      alias TEXT,
      print_name TEXT,
      group_id INTEGER NOT NULL REFERENCES account_groups(id) ON DELETE RESTRICT,
      address TEXT,
      country TEXT NOT NULL DEFAULT 'Nepal',
      contact_person TEXT,
      phone TEXT,
      whatsapp_number TEXT,
      email TEXT,
      pan_number TEXT,
      bank_name TEXT,
      bank_account_number TEXT,
      notes TEXT,
      is_system INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- Account balances per fiscal year (Opening balance and Dr/Cr)
    CREATE TABLE IF NOT EXISTS account_year_balances (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      fiscal_year_id INTEGER NOT NULL REFERENCES fiscal_years(id) ON DELETE CASCADE,
      opening_balance REAL NOT NULL DEFAULT 0.0,
      opening_balance_type TEXT NOT NULL DEFAULT 'DR' CHECK(opening_balance_type IN ('DR', 'CR')),
      UNIQUE(account_id, fiscal_year_id)
    );

    -- Measurement units
    CREATE TABLE IF NOT EXISTS units (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      symbol TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    -- Item groups
    CREATE TABLE IF NOT EXISTS item_groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      description TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    -- Items master (Books and Stationery)
    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      alias TEXT,
      print_name TEXT,
      item_type TEXT NOT NULL DEFAULT 'book' CHECK(item_type IN ('book', 'stationery')),
      item_group_id INTEGER NOT NULL REFERENCES item_groups(id) ON DELETE RESTRICT,
      unit_id INTEGER NOT NULL DEFAULT 1 REFERENCES units(id) ON DELETE RESTRICT,
      isbn TEXT,
      author TEXT,
      publisher TEXT,
      edition TEXT,
      language TEXT,
      subject TEXT,
      grade_class TEXT,
      description TEXT,
      purchase_price REAL NOT NULL DEFAULT 0.0,
      selling_price REAL NOT NULL DEFAULT 0.0,
      mrp REAL NOT NULL DEFAULT 0.0,
      min_selling_price REAL DEFAULT 0.0,
      default_sales_discount_pct REAL DEFAULT 0.0,
      default_purchase_discount_pct REAL DEFAULT 0.0,
      tax_category TEXT NOT NULL DEFAULT 'EXEMPT' CHECK(tax_category IN ('EXEMPT', 'VAT_13')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- Item opening stock per fiscal year
    CREATE TABLE IF NOT EXISTS item_year_stocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
      fiscal_year_id INTEGER NOT NULL REFERENCES fiscal_years(id) ON DELETE CASCADE,
      opening_qty REAL NOT NULL DEFAULT 0.0,
      opening_value REAL NOT NULL DEFAULT 0.0,
      opening_cost_per_unit REAL NOT NULL DEFAULT 0.0,
      UNIQUE(item_id, fiscal_year_id)
    );

    -- Sales Invoices
    CREATE TABLE IF NOT EXISTS sales_invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fiscal_year_id INTEGER NOT NULL REFERENCES fiscal_years(id) ON DELETE RESTRICT,
      invoice_number TEXT NOT NULL,
      date_ad TEXT NOT NULL,
      date_bs TEXT NOT NULL,
      customer_account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
      payment_mode TEXT NOT NULL CHECK(payment_mode IN ('CREDIT', 'CASH', 'PARTIAL', 'CHEQUE', 'BANK_TRANSFER', 'OTHER')),
      settlement_account_id INTEGER REFERENCES accounts(id) ON DELETE RESTRICT,
      narration TEXT,
      subtotal REAL NOT NULL DEFAULT 0.0,
      line_discount_total REAL NOT NULL DEFAULT 0.0,
      invoice_discount_pct REAL DEFAULT 0.0,
      invoice_discount_amount REAL DEFAULT 0.0,
      taxable_amount REAL NOT NULL DEFAULT 0.0,
      exempt_amount REAL NOT NULL DEFAULT 0.0,
      vat_amount REAL NOT NULL DEFAULT 0.0,
      rounding_adjustment REAL NOT NULL DEFAULT 0.0,
      total_amount REAL NOT NULL DEFAULT 0.0,
      paid_amount REAL NOT NULL DEFAULT 0.0,
      outstanding_balance REAL NOT NULL DEFAULT 0.0,
      status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT', 'POSTED', 'CANCELLED')),
      cancellation_reason TEXT,
      idempotency_key TEXT UNIQUE,
      version INTEGER NOT NULL DEFAULT 1,
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(fiscal_year_id, invoice_number)
    );

    -- Sales Invoice Line Items
    CREATE TABLE IF NOT EXISTS sales_invoice_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sales_invoice_id INTEGER NOT NULL REFERENCES sales_invoices(id) ON DELETE CASCADE,
      item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
      quantity REAL NOT NULL,
      returned_quantity REAL NOT NULL DEFAULT 0.0,
      unit_id INTEGER NOT NULL DEFAULT 1 REFERENCES units(id) ON DELETE RESTRICT,
      list_price REAL NOT NULL,
      discount_pct REAL DEFAULT 0.0,
      discount_amount REAL DEFAULT 0.0,
      effective_unit_price REAL NOT NULL,
      tax_category TEXT NOT NULL DEFAULT 'EXEMPT',
      vat_amount REAL DEFAULT 0.0,
      line_total REAL NOT NULL
    );

    -- Purchase Invoices
    CREATE TABLE IF NOT EXISTS purchase_invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fiscal_year_id INTEGER NOT NULL REFERENCES fiscal_years(id) ON DELETE RESTRICT,
      purchase_number TEXT NOT NULL,
      supplier_bill_no TEXT,
      supplier_bill_date TEXT,
      date_ad TEXT NOT NULL,
      date_bs TEXT NOT NULL,
      supplier_account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
      payment_mode TEXT NOT NULL CHECK(payment_mode IN ('CREDIT', 'CASH', 'PARTIAL', 'CHEQUE', 'BANK_TRANSFER', 'OTHER')),
      settlement_account_id INTEGER REFERENCES accounts(id) ON DELETE RESTRICT,
      narration TEXT,
      subtotal REAL NOT NULL DEFAULT 0.0,
      line_discount_total REAL NOT NULL DEFAULT 0.0,
      invoice_discount_pct REAL DEFAULT 0.0,
      invoice_discount_amount REAL DEFAULT 0.0,
      taxable_amount REAL NOT NULL DEFAULT 0.0,
      exempt_amount REAL NOT NULL DEFAULT 0.0,
      vat_amount REAL NOT NULL DEFAULT 0.0,
      rounding_adjustment REAL NOT NULL DEFAULT 0.0,
      total_amount REAL NOT NULL DEFAULT 0.0,
      paid_amount REAL NOT NULL DEFAULT 0.0,
      outstanding_balance REAL NOT NULL DEFAULT 0.0,
      status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT', 'POSTED', 'CANCELLED')),
      cancellation_reason TEXT,
      idempotency_key TEXT UNIQUE,
      version INTEGER NOT NULL DEFAULT 1,
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(fiscal_year_id, purchase_number)
    );

    -- Purchase Invoice Line Items
    CREATE TABLE IF NOT EXISTS purchase_invoice_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      purchase_invoice_id INTEGER NOT NULL REFERENCES purchase_invoices(id) ON DELETE CASCADE,
      item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
      quantity REAL NOT NULL,
      returned_quantity REAL NOT NULL DEFAULT 0.0,
      unit_id INTEGER NOT NULL DEFAULT 1 REFERENCES units(id) ON DELETE RESTRICT,
      list_price REAL NOT NULL,
      discount_pct REAL DEFAULT 0.0,
      discount_amount REAL DEFAULT 0.0,
      effective_unit_price REAL NOT NULL,
      tax_category TEXT NOT NULL DEFAULT 'EXEMPT',
      vat_amount REAL DEFAULT 0.0,
      line_total REAL NOT NULL
    );

    -- Sales Returns
    CREATE TABLE IF NOT EXISTS sales_returns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fiscal_year_id INTEGER NOT NULL REFERENCES fiscal_years(id) ON DELETE RESTRICT,
      return_number TEXT NOT NULL,
      original_invoice_id INTEGER REFERENCES sales_invoices(id) ON DELETE RESTRICT,
      is_manual_reference INTEGER NOT NULL DEFAULT 0,
      manual_reference_reason TEXT,
      date_ad TEXT NOT NULL,
      date_bs TEXT NOT NULL,
      customer_account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
      settlement_mode TEXT NOT NULL CHECK(settlement_mode IN ('CREDIT_NOTE', 'REFUND')),
      refund_account_id INTEGER REFERENCES accounts(id) ON DELETE RESTRICT,
      reason TEXT NOT NULL,
      total_amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'POSTED' CHECK(status IN ('DRAFT', 'POSTED', 'CANCELLED')),
      cancellation_reason TEXT,
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(fiscal_year_id, return_number)
    );

    -- Sales Return Items
    CREATE TABLE IF NOT EXISTS sales_return_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sales_return_id INTEGER NOT NULL REFERENCES sales_returns(id) ON DELETE CASCADE,
      original_item_id INTEGER REFERENCES sales_invoice_items(id) ON DELETE RESTRICT,
      item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
      quantity REAL NOT NULL,
      unit_id INTEGER NOT NULL DEFAULT 1 REFERENCES units(id) ON DELETE RESTRICT,
      unit_price REAL NOT NULL,
      discount_amount REAL DEFAULT 0.0,
      vat_amount REAL DEFAULT 0.0,
      line_total REAL NOT NULL
    );

    -- Purchase Returns
    CREATE TABLE IF NOT EXISTS purchase_returns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fiscal_year_id INTEGER NOT NULL REFERENCES fiscal_years(id) ON DELETE RESTRICT,
      return_number TEXT NOT NULL,
      original_invoice_id INTEGER REFERENCES purchase_invoices(id) ON DELETE RESTRICT,
      is_manual_reference INTEGER NOT NULL DEFAULT 0,
      manual_reference_reason TEXT,
      date_ad TEXT NOT NULL,
      date_bs TEXT NOT NULL,
      supplier_account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
      settlement_mode TEXT NOT NULL CHECK(settlement_mode IN ('DEBIT_NOTE', 'REFUND')),
      refund_account_id INTEGER REFERENCES accounts(id) ON DELETE RESTRICT,
      reason TEXT NOT NULL,
      total_amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'POSTED' CHECK(status IN ('DRAFT', 'POSTED', 'CANCELLED')),
      cancellation_reason TEXT,
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(fiscal_year_id, return_number)
    );

    -- Purchase Return Items
    CREATE TABLE IF NOT EXISTS purchase_return_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      purchase_return_id INTEGER NOT NULL REFERENCES purchase_returns(id) ON DELETE CASCADE,
      original_item_id INTEGER REFERENCES purchase_invoice_items(id) ON DELETE RESTRICT,
      item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
      quantity REAL NOT NULL,
      unit_id INTEGER NOT NULL DEFAULT 1 REFERENCES units(id) ON DELETE RESTRICT,
      unit_price REAL NOT NULL,
      discount_amount REAL DEFAULT 0.0,
      vat_amount REAL DEFAULT 0.0,
      line_total REAL NOT NULL
    );

    -- Payments & Receipts Vouchers
    CREATE TABLE IF NOT EXISTS vouchers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fiscal_year_id INTEGER NOT NULL REFERENCES fiscal_years(id) ON DELETE RESTRICT,
      voucher_type TEXT NOT NULL CHECK(voucher_type IN ('PAYMENT', 'RECEIPT')),
      voucher_number TEXT NOT NULL,
      date_ad TEXT NOT NULL,
      date_bs TEXT NOT NULL,
      party_account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
      cash_bank_account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
      amount REAL NOT NULL,
      payment_method TEXT NOT NULL CHECK(payment_method IN ('CASH', 'BANK_TRANSFER', 'CHEQUE', 'MOBILE_BANKING', 'OTHER')),
      reference_number TEXT,
      short_narration TEXT,
      long_narration TEXT,
      status TEXT NOT NULL DEFAULT 'POSTED' CHECK(status IN ('POSTED', 'CANCELLED')),
      cancellation_reason TEXT,
      idempotency_key TEXT UNIQUE,
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(fiscal_year_id, voucher_type, voucher_number)
    );

    -- Voucher Invoice Allocations
    CREATE TABLE IF NOT EXISTS voucher_allocations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      voucher_id INTEGER NOT NULL REFERENCES vouchers(id) ON DELETE CASCADE,
      document_type TEXT NOT NULL CHECK(document_type IN ('SALES_INVOICE', 'PURCHASE_INVOICE')),
      document_id INTEGER NOT NULL,
      allocated_amount REAL NOT NULL
    );

    -- Inventory Stock Movements (Perpetual Weighted Average Cost)
    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fiscal_year_id INTEGER NOT NULL REFERENCES fiscal_years(id) ON DELETE RESTRICT,
      item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
      date_ad TEXT NOT NULL,
      date_bs TEXT NOT NULL,
      movement_type TEXT NOT NULL CHECK(movement_type IN ('OPENING', 'PURCHASE', 'PURCHASE_RETURN', 'SALE', 'SALE_RETURN', 'CORRECTION', 'CANCELLATION')),
      reference_type TEXT NOT NULL CHECK(reference_type IN ('SALES_INVOICE', 'PURCHASE_INVOICE', 'SALES_RETURN', 'PURCHASE_RETURN', 'OPENING_STOCK')),
      reference_id INTEGER,
      quantity_change REAL NOT NULL, -- Positive for inward, negative for outward
      unit_cost REAL NOT NULL,
      total_cost REAL NOT NULL,
      balance_qty_after REAL NOT NULL,
      avg_cost_after REAL NOT NULL,
      created_at TEXT NOT NULL
    );

    -- Double-entry Journal Entries
    CREATE TABLE IF NOT EXISTS journal_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fiscal_year_id INTEGER NOT NULL REFERENCES fiscal_years(id) ON DELETE RESTRICT,
      entry_number TEXT NOT NULL,
      date_ad TEXT NOT NULL,
      date_bs TEXT NOT NULL,
      reference_type TEXT NOT NULL CHECK(reference_type IN ('SALES_INVOICE', 'PURCHASE_INVOICE', 'SALES_RETURN', 'PURCHASE_RETURN', 'PAYMENT', 'RECEIPT', 'OPENING_BALANCE', 'CORRECTION')),
      reference_id INTEGER,
      narration TEXT,
      total_debit REAL NOT NULL,
      total_credit REAL NOT NULL,
      is_cancelled INTEGER NOT NULL DEFAULT 0,
      cancellation_reason TEXT,
      created_at TEXT NOT NULL
    );

    -- Double-entry Journal Entry Lines
    CREATE TABLE IF NOT EXISTS journal_entry_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      journal_entry_id INTEGER NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
      debit REAL NOT NULL DEFAULT 0.0,
      credit REAL NOT NULL DEFAULT 0.0,
      narration TEXT
    );

    -- Audit Logs
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id),
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details TEXT,
      ip_address TEXT,
      created_at TEXT NOT NULL
    );

    -- Email Dispatch Logs
    CREATE TABLE IF NOT EXISTS email_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id),
      recipient TEXT NOT NULL,
      subject TEXT NOT NULL,
      document_type TEXT,
      document_id INTEGER,
      status TEXT NOT NULL CHECK(status IN ('SENT', 'FAILED', 'QUEUED_PREVIEW')),
      error_message TEXT,
      sent_at TEXT NOT NULL
    );

    -- Calendar events & cheque clearance reminders
    CREATE TABLE IF NOT EXISTS calendar_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fiscal_year_id INTEGER REFERENCES fiscal_years(id),
      event_type TEXT NOT NULL CHECK(event_type IN ('CHEQUE_REMINDER', 'CUSTOM_EVENT', 'PAYMENT_DUE', 'TASK')),
      title TEXT NOT NULL,
      description TEXT,
      date_ad TEXT NOT NULL,
      date_bs TEXT NOT NULL,
      amount REAL DEFAULT 0.0,
      cheque_number TEXT,
      bank_name TEXT,
      party_account_id INTEGER REFERENCES accounts(id),
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'CLEARED', 'CANCELLED', 'BOUNCED')),
      related_document_type TEXT,
      related_document_id INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- Indexes for high speed querying
    CREATE INDEX IF NOT EXISTS idx_accounts_group ON accounts(group_id);
    CREATE INDEX IF NOT EXISTS idx_items_group ON items(item_group_id);
    CREATE INDEX IF NOT EXISTS idx_items_code ON items(code);
    CREATE INDEX IF NOT EXISTS idx_sales_fy_date ON sales_invoices(fiscal_year_id, date_ad);
    CREATE INDEX IF NOT EXISTS idx_sales_customer ON sales_invoices(customer_account_id);
    CREATE INDEX IF NOT EXISTS idx_purchase_fy_date ON purchase_invoices(fiscal_year_id, date_ad);
    CREATE INDEX IF NOT EXISTS idx_purchase_supplier ON purchase_invoices(supplier_account_id);
    CREATE INDEX IF NOT EXISTS idx_vouchers_fy_type ON vouchers(fiscal_year_id, voucher_type);
    CREATE INDEX IF NOT EXISTS idx_vouchers_party ON vouchers(party_account_id);
    CREATE INDEX IF NOT EXISTS idx_journal_fy_date ON journal_entries(fiscal_year_id, date_ad);
    CREATE INDEX IF NOT EXISTS idx_journal_lines_account ON journal_entry_lines(account_id);
    CREATE INDEX IF NOT EXISTS idx_stock_movements_item ON stock_movements(fiscal_year_id, item_id, date_ad);
    CREATE INDEX IF NOT EXISTS idx_calendar_events_date ON calendar_events(date_ad, status);

    -- Business Documents Repository
    CREATE TABLE IF NOT EXISTS business_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'GENERAL',
      document_number TEXT,
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      mime_type TEXT NOT NULL,
      notes TEXT,
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_business_docs_cat ON business_documents(category);

    -- Financial Adjustment Notes (Debit Note & Credit Note without items)
    CREATE TABLE IF NOT EXISTS financial_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fiscal_year_id INTEGER NOT NULL REFERENCES fiscal_years(id) ON DELETE RESTRICT,
      note_type TEXT NOT NULL CHECK(note_type IN ('CREDIT_NOTE', 'DEBIT_NOTE')),
      series TEXT NOT NULL DEFAULT 'Main',
      voucher_number TEXT NOT NULL,
      date_ad TEXT NOT NULL,
      date_bs TEXT NOT NULL,
      party_account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
      total_amount REAL NOT NULL,
      related_document_type TEXT CHECK(related_document_type IN ('SALES_INVOICE', 'PURCHASE_INVOICE', 'NONE')),
      related_document_id INTEGER,
      narration TEXT,
      status TEXT NOT NULL DEFAULT 'POSTED' CHECK(status IN ('POSTED', 'CANCELLED')),
      cancellation_reason TEXT,
      idempotency_key TEXT UNIQUE,
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(fiscal_year_id, note_type, voucher_number)
    );

    CREATE TABLE IF NOT EXISTS financial_note_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      note_id INTEGER NOT NULL REFERENCES financial_notes(id) ON DELETE CASCADE,
      line_number INTEGER NOT NULL,
      dc_type TEXT NOT NULL CHECK(dc_type IN ('DR', 'CR')),
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
      debit_amount REAL NOT NULL DEFAULT 0.0,
      credit_amount REAL NOT NULL DEFAULT 0.0,
      short_narration TEXT
    );

    CREATE TABLE IF NOT EXISTS financial_note_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      note_id INTEGER NOT NULL REFERENCES financial_notes(id) ON DELETE CASCADE,
      action TEXT NOT NULL,
      changed_by INTEGER REFERENCES users(id),
      changes_summary TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_fn_fy_date ON financial_notes(fiscal_year_id, date_ad);
    CREATE INDEX IF NOT EXISTS idx_fn_party ON financial_notes(party_account_id);
    CREATE INDEX IF NOT EXISTS idx_fn_lines_note ON financial_note_lines(note_id);
    CREATE INDEX IF NOT EXISTS idx_fn_lines_account ON financial_note_lines(account_id);

    -- Sales Confirmation Templates
    CREATE TABLE IF NOT EXISTS sales_confirmation_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'en' CHECK(language IN ('en', 'np', 'mixed')),
      is_default INTEGER NOT NULL DEFAULT 0,
      title TEXT NOT NULL,
      subject TEXT NOT NULL,
      greeting TEXT NOT NULL,
      body_paragraphs TEXT NOT NULL,
      table_labels TEXT NOT NULL,
      closing_message TEXT NOT NULL,
      signoff_text TEXT NOT NULL,
      signatory_label TEXT NOT NULL,
      seal_label TEXT NOT NULL,
      confirmation_footer_text TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- Sales Confirmations Records
    CREATE TABLE IF NOT EXISTS sales_confirmations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      confirmation_number TEXT UNIQUE NOT NULL,
      fiscal_year_id INTEGER NOT NULL REFERENCES fiscal_years(id) ON DELETE RESTRICT,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
      date_ad TEXT NOT NULL,
      date_bs TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_address TEXT,
      customer_pan TEXT,
      customer_phone TEXT,
      opening_balance REAL NOT NULL DEFAULT 0.0,
      opening_balance_type TEXT NOT NULL DEFAULT 'DR' CHECK(opening_balance_type IN ('DR', 'CR')),
      net_sales REAL NOT NULL DEFAULT 0.0,
      closing_balance REAL NOT NULL DEFAULT 0.0,
      closing_balance_type TEXT NOT NULL DEFAULT 'DR' CHECK(closing_balance_type IN ('DR', 'CR')),
      ledger_opening_balance REAL NOT NULL DEFAULT 0.0,
      ledger_opening_balance_type TEXT NOT NULL DEFAULT 'DR',
      ledger_net_sales REAL NOT NULL DEFAULT 0.0,
      ledger_closing_balance REAL NOT NULL DEFAULT 0.0,
      ledger_closing_balance_type TEXT NOT NULL DEFAULT 'DR',
      is_manual_override INTEGER NOT NULL DEFAULT 0,
      template_snapshot TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'SAVED' CHECK(status IN ('DRAFT', 'SAVED', 'SENT', 'CONFIRMED', 'DISPUTED')),
      notes TEXT,
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sc_account_fy ON sales_confirmations(account_id, fiscal_year_id);
    CREATE INDEX IF NOT EXISTS idx_sc_fy_date ON sales_confirmations(fiscal_year_id, date_ad);
    CREATE INDEX IF NOT EXISTS idx_sc_created ON sales_confirmations(created_at);
  `);

  // Safe additive migrations for existing databases
  const safeAlter = (table: string, col: string, def: string) => {
    try {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def};`);
    } catch {}
  };

  safeAlter('business_settings', 'sales_invoice_start_number', 'INTEGER DEFAULT 1');
  safeAlter('business_settings', 'sales_invoice_prefix', "TEXT DEFAULT 'INV-'");
  safeAlter('business_settings', 'purchase_start_number', 'INTEGER DEFAULT 1');
  safeAlter('business_settings', 'purchase_prefix', "TEXT DEFAULT 'PUR-'");
  safeAlter('business_settings', 'print_behavior', "TEXT DEFAULT 'ASK'");

  safeAlter('sales_invoices', 'cheque_number', 'TEXT');
  safeAlter('sales_invoices', 'cheque_bank', 'TEXT');
  safeAlter('sales_invoices', 'cheque_date_bs', 'TEXT');
  safeAlter('sales_invoices', 'cheque_date_ad', 'TEXT');

  safeAlter('purchase_invoices', 'cheque_number', 'TEXT');
  safeAlter('purchase_invoices', 'cheque_bank', 'TEXT');
  safeAlter('purchase_invoices', 'cheque_date_bs', 'TEXT');
  safeAlter('purchase_invoices', 'cheque_date_ad', 'TEXT');

  // Upgrade check constraints for payment_mode if old constraint exists
  try {
    const sInvSql = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'sales_invoices'").get() as any;
    if (sInvSql && sInvSql.sql && sInvSql.sql.includes("CHECK(payment_mode IN ('CREDIT', 'CASH'))")) {
      db.exec("PRAGMA foreign_keys = OFF;");
      db.exec(`
        CREATE TABLE sales_invoices_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          fiscal_year_id INTEGER NOT NULL REFERENCES fiscal_years(id) ON DELETE RESTRICT,
          invoice_number TEXT NOT NULL,
          date_ad TEXT NOT NULL,
          date_bs TEXT NOT NULL,
          customer_account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
          payment_mode TEXT NOT NULL CHECK(payment_mode IN ('CREDIT', 'CASH', 'PARTIAL', 'CHEQUE', 'BANK_TRANSFER', 'OTHER')),
          settlement_account_id INTEGER REFERENCES accounts(id) ON DELETE RESTRICT,
          narration TEXT,
          subtotal REAL NOT NULL DEFAULT 0.0,
          line_discount_total REAL NOT NULL DEFAULT 0.0,
          invoice_discount_pct REAL DEFAULT 0.0,
          invoice_discount_amount REAL DEFAULT 0.0,
          taxable_amount REAL NOT NULL DEFAULT 0.0,
          exempt_amount REAL NOT NULL DEFAULT 0.0,
          vat_amount REAL NOT NULL DEFAULT 0.0,
          rounding_adjustment REAL NOT NULL DEFAULT 0.0,
          total_amount REAL NOT NULL DEFAULT 0.0,
          paid_amount REAL NOT NULL DEFAULT 0.0,
          outstanding_balance REAL NOT NULL DEFAULT 0.0,
          status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT', 'POSTED', 'CANCELLED')),
          cancellation_reason TEXT,
          idempotency_key TEXT UNIQUE,
          version INTEGER NOT NULL DEFAULT 1,
          created_by INTEGER REFERENCES users(id),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          cheque_number TEXT,
          cheque_bank TEXT,
          cheque_date_bs TEXT,
          cheque_date_ad TEXT,
          UNIQUE(fiscal_year_id, invoice_number)
        );
        INSERT INTO sales_invoices_new (
          id, fiscal_year_id, invoice_number, date_ad, date_bs, customer_account_id, payment_mode,
          settlement_account_id, narration, subtotal, line_discount_total, invoice_discount_pct,
          invoice_discount_amount, taxable_amount, exempt_amount, vat_amount, rounding_adjustment,
          total_amount, paid_amount, outstanding_balance, status, cancellation_reason, idempotency_key,
          version, created_by, created_at, updated_at, cheque_number, cheque_bank, cheque_date_bs, cheque_date_ad
        )
        SELECT 
          id, fiscal_year_id, invoice_number, date_ad, date_bs, customer_account_id, payment_mode,
          settlement_account_id, narration, subtotal, line_discount_total, invoice_discount_pct,
          invoice_discount_amount, taxable_amount, exempt_amount, vat_amount, rounding_adjustment,
          total_amount, paid_amount, outstanding_balance, status, cancellation_reason, idempotency_key,
          version, created_by, created_at, updated_at, cheque_number, cheque_bank, cheque_date_bs, cheque_date_ad
        FROM sales_invoices;
        DROP TABLE sales_invoices;
        ALTER TABLE sales_invoices_new RENAME TO sales_invoices;
        CREATE INDEX IF NOT EXISTS idx_sales_fy_date ON sales_invoices(fiscal_year_id, date_ad);
        CREATE INDEX IF NOT EXISTS idx_sales_customer ON sales_invoices(customer_account_id);
      `);
      db.exec("PRAGMA foreign_keys = ON;");
    }
  } catch (err) {
    console.error('Migration sales_invoices check constraint notice:', err);
  }

  try {
    const pInvSql = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'purchase_invoices'").get() as any;
    if (pInvSql && pInvSql.sql && pInvSql.sql.includes("CHECK(payment_mode IN ('CREDIT', 'CASH'))")) {
      db.exec("PRAGMA foreign_keys = OFF;");
      db.exec(`
        CREATE TABLE purchase_invoices_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          fiscal_year_id INTEGER NOT NULL REFERENCES fiscal_years(id) ON DELETE RESTRICT,
          purchase_number TEXT NOT NULL,
          supplier_bill_no TEXT,
          supplier_bill_date TEXT,
          date_ad TEXT NOT NULL,
          date_bs TEXT NOT NULL,
          supplier_account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
          payment_mode TEXT NOT NULL CHECK(payment_mode IN ('CREDIT', 'CASH', 'PARTIAL', 'CHEQUE', 'BANK_TRANSFER', 'OTHER')),
          settlement_account_id INTEGER REFERENCES accounts(id) ON DELETE RESTRICT,
          narration TEXT,
          subtotal REAL NOT NULL DEFAULT 0.0,
          line_discount_total REAL NOT NULL DEFAULT 0.0,
          invoice_discount_pct REAL DEFAULT 0.0,
          invoice_discount_amount REAL DEFAULT 0.0,
          taxable_amount REAL NOT NULL DEFAULT 0.0,
          exempt_amount REAL NOT NULL DEFAULT 0.0,
          vat_amount REAL NOT NULL DEFAULT 0.0,
          rounding_adjustment REAL NOT NULL DEFAULT 0.0,
          total_amount REAL NOT NULL DEFAULT 0.0,
          paid_amount REAL NOT NULL DEFAULT 0.0,
          outstanding_balance REAL NOT NULL DEFAULT 0.0,
          status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT', 'POSTED', 'CANCELLED')),
          cancellation_reason TEXT,
          idempotency_key TEXT UNIQUE,
          version INTEGER NOT NULL DEFAULT 1,
          created_by INTEGER REFERENCES users(id),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          cheque_number TEXT,
          cheque_bank TEXT,
          cheque_date_bs TEXT,
          cheque_date_ad TEXT,
          UNIQUE(fiscal_year_id, purchase_number)
        );
        INSERT INTO purchase_invoices_new (
          id, fiscal_year_id, purchase_number, supplier_bill_no, supplier_bill_date, date_ad, date_bs,
          supplier_account_id, payment_mode, settlement_account_id, narration, subtotal, line_discount_total,
          invoice_discount_pct, invoice_discount_amount, taxable_amount, exempt_amount, vat_amount,
          rounding_adjustment, total_amount, paid_amount, outstanding_balance, status, cancellation_reason,
          idempotency_key, version, created_by, created_at, updated_at, cheque_number, cheque_bank,
          cheque_date_bs, cheque_date_ad
        )
        SELECT 
          id, fiscal_year_id, purchase_number, supplier_bill_no, supplier_bill_date, date_ad, date_bs,
          supplier_account_id, payment_mode, settlement_account_id, narration, subtotal, line_discount_total,
          invoice_discount_pct, invoice_discount_amount, taxable_amount, exempt_amount, vat_amount,
          rounding_adjustment, total_amount, paid_amount, outstanding_balance, status, cancellation_reason,
          idempotency_key, version, created_by, created_at, updated_at, cheque_number, cheque_bank,
          cheque_date_bs, cheque_date_ad
        FROM purchase_invoices;
        DROP TABLE purchase_invoices;
        ALTER TABLE purchase_invoices_new RENAME TO purchase_invoices;
        CREATE INDEX IF NOT EXISTS idx_purchase_fy_date ON purchase_invoices(fiscal_year_id, date_ad);
        CREATE INDEX IF NOT EXISTS idx_purchase_supplier ON purchase_invoices(supplier_account_id);
      `);
      db.exec("PRAGMA foreign_keys = ON;");
    }
  } catch (err) {
    console.error('Migration purchase_invoices check constraint notice:', err);
  }

  // Upgrade check constraints for journal_entries to allow CREDIT_NOTE and DEBIT_NOTE
  try {
    const jrnSql = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'journal_entries'").get() as any;
    if (jrnSql && jrnSql.sql && !jrnSql.sql.includes("'CREDIT_NOTE'")) {
      db.exec("PRAGMA foreign_keys = OFF;");
      db.exec(`
        CREATE TABLE journal_entries_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          fiscal_year_id INTEGER NOT NULL REFERENCES fiscal_years(id) ON DELETE RESTRICT,
          entry_number TEXT NOT NULL,
          date_ad TEXT NOT NULL,
          date_bs TEXT NOT NULL,
          reference_type TEXT NOT NULL CHECK(reference_type IN ('SALES_INVOICE', 'PURCHASE_INVOICE', 'SALES_RETURN', 'PURCHASE_RETURN', 'PAYMENT', 'RECEIPT', 'OPENING_BALANCE', 'CORRECTION', 'CREDIT_NOTE', 'DEBIT_NOTE')),
          reference_id INTEGER,
          narration TEXT,
          total_debit REAL NOT NULL,
          total_credit REAL NOT NULL,
          is_cancelled INTEGER NOT NULL DEFAULT 0,
          cancellation_reason TEXT,
          created_at TEXT NOT NULL
        );
        INSERT INTO journal_entries_new SELECT * FROM journal_entries;
        DROP TABLE journal_entries;
        ALTER TABLE journal_entries_new RENAME TO journal_entries;
        CREATE INDEX IF NOT EXISTS idx_journal_fy_date ON journal_entries(fiscal_year_id, date_ad);
      `);
      db.exec("PRAGMA foreign_keys = ON;");
    }
  } catch (err) {
    console.error('Migration journal_entries check constraint notice:', err);
  }

  // Seed default Sales Confirmation templates if not present
  try {
    const tmplCount = db.prepare("SELECT COUNT(*) as count FROM sales_confirmation_templates").get() as any;
    if (!tmplCount || tmplCount.count === 0) {
      const now = new Date().toISOString();
      const insertTmpl = db.prepare(`
        INSERT INTO sales_confirmation_templates (
          name, language, is_default, title, subject, greeting, body_paragraphs,
          table_labels, closing_message, signoff_text, signatory_label, seal_label,
          confirmation_footer_text, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      // 1. English Standard
      insertTmpl.run(
        'Standard Audit & Balance Confirmation (English)',
        'en',
        1,
        'TRANSACTION & BALANCE CONFIRMATION',
        'Transaction & Balance Confirmation for the F/Y {fiscal_year}.',
        'Dear Sir/Madam,',
        JSON.stringify([
          'In connection with the audit of our financial statements for the fiscal year {fiscal_year}, we request you to kindly confirm the correctness of the transactions and balance of your account as per our books of account detailed below:',
          'Please examine the balance and transactions carefully. If the details stated above agree with your books of account, kindly sign and return this confirmation letter affixed with your official company seal/stamp.',
          'If you find any discrepancy or difference in the figures, please note details of the difference on this letter or attach an account reconciliation statement.'
        ]),
        JSON.stringify({
          opening_balance: '1. Opening Balance as on {fy_start}',
          net_sales: '2. Net Sales during the F/Y {fiscal_year}',
          closing_balance: '3. Closing Balance as on {fy_end}'
        }),
        'Thanking you for your continued cooperation and support.',
        'Yours faithfully,',
        'Authorized Signatory',
        'Company Seal / Stamp',
        'CUSTOMER\'S CONFIRMATION & VERIFICATION\nWe hereby confirm that the above stated transactions and closing balance for the F/Y {fiscal_year} agree with our records.\n(Discrepancy, if any: ____________________________________________________________________)\n\nCustomer Signature & Seal: __________________________     Date: _________________________',
        now,
        now
      );

      // 2. Nepali Standard
      insertTmpl.run(
        'कारोबार तथा बाँकी हिसाब प्रमाणीकरण पत्र (Nepali)',
        'np',
        0,
        'कारोबार तथा बाँकी हिसाब प्रमाणीकरण पत्र',
        'आर्थिक वर्ष {fiscal_year} को कारोबार तथा बाँकी हिसाब प्रमाणीकरण सम्बन्धमा ।',
        'आदरणीय ग्राहक महानुभाव,',
        JSON.stringify([
          'उपरोक्त सम्बन्धमा हाम्रो संस्थाको आर्थिक वर्ष {fiscal_year} को लेखा परीक्षण तथा हिसाब मिलान प्रयोजनका लागि हाम्रो खाता अनुसार यहाँको नाममा रहेको कारोबार तथा बाँकी रकमको विवरण तपसिल बमोजिम रहेको व्यहोरा अनुरोध छ :',
          'तसर्थ, माथि उल्लिखित कारोबार तथा बाँकी मौज्दात यहाँको खाता बही बमोजिम दुरुस्त भएमा यसै पत्रमा आधिकारिक हस्ताक्षर तथा संस्थाको छाप लगाई प्रमाणित गरी फिर्ता पठाइदिनुहुन हार्दिक अनुरोध गर्दछौं ।',
          'यदि यहाँको अभिलेख अनुसार कुनै फरक वा असहमति देखिएमा सोको विवरण यसै पत्रमा उल्लेख गरी वा हिसाब मिलान विवरण (Reconciliation) संलग्न गरी पठाइदिनुहुन अनुरोध छ ।'
        ]),
        JSON.stringify({
          opening_balance: '१. सुरु मौज्दात (Opening Balance)',
          net_sales: '२. आर्थिक वर्ष {fiscal_year} को कुल बिक्री (Net Sales)',
          closing_balance: '३. अन्तिम बाँकी मौज्दात (Closing Balance)'
        }),
        'यहाँको निरन्तर सहयोग तथा सहकार्यका लागि हार्दिक धन्यवाद व्यक्त गर्दछौं ।',
        'भवदीय,',
        'अधिकृत हस्ताक्षरकर्ता',
        'संस्थाको आधिकारिक छाप',
        'ग्राहकको प्रमाणीकरण (Customer\'s Confirmation)\nमाथि उल्लिखित आर्थिक वर्ष {fiscal_year} को कारोबार तथा बाँकी हिसाब हाम्रो अभिलेख अनुसार दुरुस्त रहेको प्रमाणित गर्दछौं ।\n(फरक देखिएको व्यहोरा, भएमा: ______________________________________________________________)\n\nग्राहकको हस्ताक्षर तथा छाप: __________________________     मिति: _________________________',
        now,
        now
      );
    }
  } catch (err) {
    console.error('Migration sales_confirmation_templates notice:', err);
  }
}
