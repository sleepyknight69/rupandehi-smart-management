import { dbHelper, ensureDatabaseExists } from './connection';

export async function runMigrations(): Promise<void> {
  await ensureDatabaseExists();

  // Create tables in dependency order
  const tableDefinitions = [
    // 1. Users
    `CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      username VARCHAR(100) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      email VARCHAR(150),
      email_verified TINYINT(1) NOT NULL DEFAULT 1,
      must_change_password TINYINT(1) NOT NULL DEFAULT 0,
      created_at VARCHAR(50) NOT NULL,
      updated_at VARCHAR(50) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 2. Password Resets
    `CREATE TABLE IF NOT EXISTS password_resets (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      token VARCHAR(255) UNIQUE NOT NULL,
      expires_at VARCHAR(50) NOT NULL,
      used TINYINT(1) NOT NULL DEFAULT 0,
      created_at VARCHAR(50) NOT NULL,
      INDEX idx_pr_user (user_id),
      CONSTRAINT fk_password_resets_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 3. Email Verifications
    `CREATE TABLE IF NOT EXISTS email_verifications (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      token VARCHAR(255) UNIQUE NOT NULL,
      expires_at VARCHAR(50) NOT NULL,
      used TINYINT(1) NOT NULL DEFAULT 0,
      created_at VARCHAR(50) NOT NULL,
      INDEX idx_ev_user (user_id),
      CONSTRAINT fk_email_verif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 4. Sessions
    `CREATE TABLE IF NOT EXISTS sessions (
      id VARCHAR(255) PRIMARY KEY,
      user_id INT NOT NULL,
      expires_at VARCHAR(50) NOT NULL,
      revoked TINYINT(1) NOT NULL DEFAULT 0,
      created_at VARCHAR(50) NOT NULL,
      INDEX idx_sess_user (user_id),
      CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 5. Business Settings
    `CREATE TABLE IF NOT EXISTS business_settings (
      id INT PRIMARY KEY,
      business_name VARCHAR(255) NOT NULL,
      short_name VARCHAR(50) NOT NULL,
      pan_number VARCHAR(50),
      address TEXT,
      country VARCHAR(100) NOT NULL DEFAULT 'Nepal',
      phone VARCHAR(50),
      email VARCHAR(150),
      currency VARCHAR(10) NOT NULL DEFAULT 'NPR',
      timezone VARCHAR(50) NOT NULL DEFAULT 'Asia/Kathmandu',
      date_preference VARCHAR(10) NOT NULL DEFAULT 'BS',
      logo_path VARCHAR(255),
      is_onboarded TINYINT(1) NOT NULL DEFAULT 1,
      allow_negative_stock TINYINT(1) NOT NULL DEFAULT 1,
      sales_invoice_start_number INT DEFAULT 1,
      sales_invoice_prefix VARCHAR(50) DEFAULT 'INV-',
      purchase_start_number INT DEFAULT 1,
      purchase_prefix VARCHAR(50) DEFAULT 'PUR-',
      print_behavior VARCHAR(20) DEFAULT 'ASK',
      fonepay_qr_string TEXT,
      payment_qr_providers TEXT,
      bill_scan_api_key TEXT,
      bill_scan_model VARCHAR(100) DEFAULT 'gemini-3.5-flash-lite',
      bill_scan_endpoint VARCHAR(255) DEFAULT 'https://generativelanguage.googleapis.com/v1beta/openai',
      updated_at VARCHAR(50) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 6. Fiscal Years
    `CREATE TABLE IF NOT EXISTS fiscal_years (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(50) UNIQUE NOT NULL,
      start_date_bs VARCHAR(20) NOT NULL,
      end_date_bs VARCHAR(20) NOT NULL,
      start_date_ad VARCHAR(20) NOT NULL,
      end_date_ad VARCHAR(20) NOT NULL,
      is_closed TINYINT(1) NOT NULL DEFAULT 0,
      reopened_at VARCHAR(50),
      reopened_reason TEXT,
      created_at VARCHAR(50) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 7. Fiscal Year Carry Forwards
    `CREATE TABLE IF NOT EXISTS fiscal_year_carry_forwards (
      id INT AUTO_INCREMENT PRIMARY KEY,
      from_fiscal_year_id INT NOT NULL,
      to_fiscal_year_id INT NOT NULL,
      carried_at VARCHAR(50) NOT NULL,
      carried_by INT,
      status VARCHAR(50) NOT NULL,
      is_stale TINYINT(1) NOT NULL DEFAULT 0,
      summary_json LONGTEXT,
      INDEX idx_fycf_from (from_fiscal_year_id),
      INDEX idx_fycf_to (to_fiscal_year_id),
      CONSTRAINT fk_fycf_from_fy FOREIGN KEY (from_fiscal_year_id) REFERENCES fiscal_years(id),
      CONSTRAINT fk_fycf_to_fy FOREIGN KEY (to_fiscal_year_id) REFERENCES fiscal_years(id),
      CONSTRAINT fk_fycf_user_id FOREIGN KEY (carried_by) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 8. Account Groups
    `CREATE TABLE IF NOT EXISTS account_groups (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(150) NOT NULL UNIQUE,
      parent_id INT,
      nature VARCHAR(20) NOT NULL,
      is_system TINYINT(1) NOT NULL DEFAULT 0,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_at VARCHAR(50) NOT NULL,
      INDEX idx_ag_parent (parent_id),
      CONSTRAINT fk_acc_groups_parent FOREIGN KEY (parent_id) REFERENCES account_groups(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 9. Accounts
    `CREATE TABLE IF NOT EXISTS accounts (
      id INT AUTO_INCREMENT PRIMARY KEY,
      code VARCHAR(50) UNIQUE,
      name VARCHAR(255) NOT NULL UNIQUE,
      alias VARCHAR(255),
      print_name VARCHAR(255),
      group_id INT NOT NULL,
      address TEXT,
      country VARCHAR(100) NOT NULL DEFAULT 'Nepal',
      contact_person VARCHAR(150),
      phone VARCHAR(50),
      whatsapp_number VARCHAR(50),
      email VARCHAR(150),
      pan_number VARCHAR(50),
      bank_name VARCHAR(150),
      bank_account_number VARCHAR(100),
      notes TEXT,
      is_system TINYINT(1) NOT NULL DEFAULT 0,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_at VARCHAR(50) NOT NULL,
      updated_at VARCHAR(50) NOT NULL,
      INDEX idx_accounts_group (group_id),
      INDEX idx_accounts_code (code),
      INDEX idx_accounts_name (name),
      CONSTRAINT fk_accounts_group_id FOREIGN KEY (group_id) REFERENCES account_groups(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 10. Account Year Balances
    `CREATE TABLE IF NOT EXISTS account_year_balances (
      id INT AUTO_INCREMENT PRIMARY KEY,
      account_id INT NOT NULL,
      fiscal_year_id INT NOT NULL,
      opening_balance DOUBLE NOT NULL DEFAULT 0.0,
      opening_balance_type VARCHAR(10) NOT NULL DEFAULT 'DR',
      UNIQUE KEY uq_acc_fy (account_id, fiscal_year_id),
      INDEX idx_ayb_fy (fiscal_year_id),
      CONSTRAINT fk_ayb_acc_id FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE,
      CONSTRAINT fk_ayb_fy_id FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 11. Units
    `CREATE TABLE IF NOT EXISTS units (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(50) NOT NULL UNIQUE,
      symbol VARCHAR(20) NOT NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_at VARCHAR(50) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 12. Item Groups
    `CREATE TABLE IF NOT EXISTS item_groups (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(150) NOT NULL UNIQUE,
      description TEXT,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_at VARCHAR(50) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 13. Items
    `CREATE TABLE IF NOT EXISTS items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      code VARCHAR(50) UNIQUE NOT NULL,
      name VARCHAR(255) NOT NULL,
      alias VARCHAR(255),
      print_name VARCHAR(255),
      item_type VARCHAR(20) NOT NULL DEFAULT 'book',
      item_group_id INT NOT NULL,
      unit_id INT NOT NULL DEFAULT 1,
      isbn VARCHAR(50),
      author VARCHAR(150),
      publisher VARCHAR(150),
      edition VARCHAR(50),
      language VARCHAR(50),
      subject VARCHAR(100),
      grade_class VARCHAR(50),
      description TEXT,
      purchase_price DOUBLE NOT NULL DEFAULT 0.0,
      selling_price DOUBLE NOT NULL DEFAULT 0.0,
      mrp DOUBLE NOT NULL DEFAULT 0.0,
      min_selling_price DOUBLE DEFAULT 0.0,
      default_sales_discount_pct DOUBLE DEFAULT 0.0,
      default_purchase_discount_pct DOUBLE DEFAULT 0.0,
      tax_category VARCHAR(20) NOT NULL DEFAULT 'EXEMPT',
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_at VARCHAR(50) NOT NULL,
      updated_at VARCHAR(50) NOT NULL,
      INDEX idx_items_group (item_group_id),
      INDEX idx_items_unit (unit_id),
      INDEX idx_items_code (code),
      INDEX idx_items_name (name),
      CONSTRAINT fk_items_group_id FOREIGN KEY (item_group_id) REFERENCES item_groups(id) ON DELETE RESTRICT,
      CONSTRAINT fk_items_unit_id FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 14. Item Year Stocks
    `CREATE TABLE IF NOT EXISTS item_year_stocks (
      id INT AUTO_INCREMENT PRIMARY KEY,
      item_id INT NOT NULL,
      fiscal_year_id INT NOT NULL,
      opening_qty DOUBLE NOT NULL DEFAULT 0.0,
      opening_value DOUBLE NOT NULL DEFAULT 0.0,
      opening_cost_per_unit DOUBLE NOT NULL DEFAULT 0.0,
      UNIQUE KEY uq_item_fy (item_id, fiscal_year_id),
      INDEX idx_iys_fy (fiscal_year_id),
      CONSTRAINT fk_iys_item_id FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE,
      CONSTRAINT fk_iys_fy_id FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 15. Sales Invoices
    `CREATE TABLE IF NOT EXISTS sales_invoices (
      id INT AUTO_INCREMENT PRIMARY KEY,
      fiscal_year_id INT NOT NULL,
      invoice_number VARCHAR(50) NOT NULL,
      date_ad VARCHAR(20) NOT NULL,
      date_bs VARCHAR(20) NOT NULL,
      customer_account_id INT NOT NULL,
      payment_mode VARCHAR(30) NOT NULL,
      settlement_account_id INT,
      narration TEXT,
      subtotal DOUBLE NOT NULL DEFAULT 0.0,
      line_discount_total DOUBLE NOT NULL DEFAULT 0.0,
      invoice_discount_pct DOUBLE DEFAULT 0.0,
      invoice_discount_amount DOUBLE DEFAULT 0.0,
      taxable_amount DOUBLE NOT NULL DEFAULT 0.0,
      exempt_amount DOUBLE NOT NULL DEFAULT 0.0,
      vat_amount DOUBLE NOT NULL DEFAULT 0.0,
      rounding_adjustment DOUBLE NOT NULL DEFAULT 0.0,
      total_amount DOUBLE NOT NULL DEFAULT 0.0,
      paid_amount DOUBLE NOT NULL DEFAULT 0.0,
      outstanding_balance DOUBLE NOT NULL DEFAULT 0.0,
      status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
      cancellation_reason TEXT,
      idempotency_key VARCHAR(100) UNIQUE,
      version INT NOT NULL DEFAULT 1,
      created_by INT,
      created_at VARCHAR(50) NOT NULL,
      updated_at VARCHAR(50) NOT NULL,
      cheque_number VARCHAR(100),
      cheque_bank VARCHAR(150),
      cheque_date_bs VARCHAR(20),
      cheque_date_ad VARCHAR(20),
      UNIQUE KEY uq_si_fy_num (fiscal_year_id, invoice_number),
      INDEX idx_sales_fy_date (fiscal_year_id, date_ad),
      INDEX idx_sales_customer (customer_account_id),
      CONSTRAINT fk_sales_inv_fy FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id) ON DELETE RESTRICT,
      CONSTRAINT fk_sales_inv_cust FOREIGN KEY (customer_account_id) REFERENCES accounts(id) ON DELETE RESTRICT,
      CONSTRAINT fk_sales_inv_settle FOREIGN KEY (settlement_account_id) REFERENCES accounts(id) ON DELETE RESTRICT,
      CONSTRAINT fk_sales_inv_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 16. Sales Invoice Items
    `CREATE TABLE IF NOT EXISTS sales_invoice_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      sales_invoice_id INT NOT NULL,
      item_id INT NOT NULL,
      quantity DOUBLE NOT NULL,
      returned_quantity DOUBLE NOT NULL DEFAULT 0.0,
      unit_id INT NOT NULL DEFAULT 1,
      list_price DOUBLE NOT NULL,
      discount_pct DOUBLE DEFAULT 0.0,
      discount_amount DOUBLE DEFAULT 0.0,
      effective_unit_price DOUBLE NOT NULL,
      tax_category VARCHAR(20) NOT NULL DEFAULT 'EXEMPT',
      vat_amount DOUBLE DEFAULT 0.0,
      line_total DOUBLE NOT NULL,
      INDEX idx_sii_inv (sales_invoice_id),
      INDEX idx_sii_item (item_id),
      CONSTRAINT fk_sii_sales_inv FOREIGN KEY (sales_invoice_id) REFERENCES sales_invoices(id) ON DELETE CASCADE,
      CONSTRAINT fk_sii_item_id FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE RESTRICT,
      CONSTRAINT fk_sii_unit_id FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 17. Purchase Invoices
    `CREATE TABLE IF NOT EXISTS purchase_invoices (
      id INT AUTO_INCREMENT PRIMARY KEY,
      fiscal_year_id INT NOT NULL,
      purchase_number VARCHAR(50) NOT NULL,
      supplier_bill_no VARCHAR(100),
      supplier_bill_date VARCHAR(20),
      date_ad VARCHAR(20) NOT NULL,
      date_bs VARCHAR(20) NOT NULL,
      supplier_account_id INT NOT NULL,
      payment_mode VARCHAR(30) NOT NULL,
      settlement_account_id INT,
      narration TEXT,
      subtotal DOUBLE NOT NULL DEFAULT 0.0,
      line_discount_total DOUBLE NOT NULL DEFAULT 0.0,
      invoice_discount_pct DOUBLE DEFAULT 0.0,
      invoice_discount_amount DOUBLE DEFAULT 0.0,
      taxable_amount DOUBLE NOT NULL DEFAULT 0.0,
      exempt_amount DOUBLE NOT NULL DEFAULT 0.0,
      vat_amount DOUBLE NOT NULL DEFAULT 0.0,
      rounding_adjustment DOUBLE NOT NULL DEFAULT 0.0,
      total_amount DOUBLE NOT NULL DEFAULT 0.0,
      paid_amount DOUBLE NOT NULL DEFAULT 0.0,
      outstanding_balance DOUBLE NOT NULL DEFAULT 0.0,
      status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
      cancellation_reason TEXT,
      idempotency_key VARCHAR(100) UNIQUE,
      version INT NOT NULL DEFAULT 1,
      created_by INT,
      created_at VARCHAR(50) NOT NULL,
      updated_at VARCHAR(50) NOT NULL,
      cheque_number VARCHAR(100),
      cheque_bank VARCHAR(150),
      cheque_date_bs VARCHAR(20),
      cheque_date_ad VARCHAR(20),
      UNIQUE KEY uq_pi_fy_num (fiscal_year_id, purchase_number),
      INDEX idx_purchase_fy_date (fiscal_year_id, date_ad),
      INDEX idx_purchase_supplier (supplier_account_id),
      CONSTRAINT fk_purch_inv_fy FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id) ON DELETE RESTRICT,
      CONSTRAINT fk_purch_inv_supp FOREIGN KEY (supplier_account_id) REFERENCES accounts(id) ON DELETE RESTRICT,
      CONSTRAINT fk_purch_inv_settle FOREIGN KEY (settlement_account_id) REFERENCES accounts(id) ON DELETE RESTRICT,
      CONSTRAINT fk_purch_inv_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 18. Purchase Invoice Items
    `CREATE TABLE IF NOT EXISTS purchase_invoice_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      purchase_invoice_id INT NOT NULL,
      item_id INT NOT NULL,
      quantity DOUBLE NOT NULL,
      returned_quantity DOUBLE NOT NULL DEFAULT 0.0,
      unit_id INT NOT NULL DEFAULT 1,
      list_price DOUBLE NOT NULL,
      discount_pct DOUBLE DEFAULT 0.0,
      discount_amount DOUBLE DEFAULT 0.0,
      effective_unit_price DOUBLE NOT NULL,
      tax_category VARCHAR(20) NOT NULL DEFAULT 'EXEMPT',
      vat_amount DOUBLE DEFAULT 0.0,
      line_total DOUBLE NOT NULL,
      INDEX idx_pii_inv (purchase_invoice_id),
      INDEX idx_pii_item (item_id),
      CONSTRAINT fk_pii_purch_inv FOREIGN KEY (purchase_invoice_id) REFERENCES purchase_invoices(id) ON DELETE CASCADE,
      CONSTRAINT fk_pii_item_id FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE RESTRICT,
      CONSTRAINT fk_pii_unit_id FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 19. Sales Returns
    `CREATE TABLE IF NOT EXISTS sales_returns (
      id INT AUTO_INCREMENT PRIMARY KEY,
      fiscal_year_id INT NOT NULL,
      return_number VARCHAR(50) NOT NULL,
      original_invoice_id INT,
      is_manual_reference TINYINT(1) NOT NULL DEFAULT 0,
      manual_reference_reason TEXT,
      date_ad VARCHAR(20) NOT NULL,
      date_bs VARCHAR(20) NOT NULL,
      customer_account_id INT NOT NULL,
      settlement_mode VARCHAR(20) NOT NULL,
      refund_account_id INT,
      reason TEXT NOT NULL,
      total_amount DOUBLE NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'POSTED',
      cancellation_reason TEXT,
      created_by INT,
      created_at VARCHAR(50) NOT NULL,
      updated_at VARCHAR(50) NOT NULL,
      UNIQUE KEY uq_sr_fy_num (fiscal_year_id, return_number),
      INDEX idx_sr_cust (customer_account_id),
      INDEX idx_sr_fy_date (fiscal_year_id, date_ad),
      CONSTRAINT fk_sales_ret_fy FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id) ON DELETE RESTRICT,
      CONSTRAINT fk_sales_ret_orig FOREIGN KEY (original_invoice_id) REFERENCES sales_invoices(id) ON DELETE RESTRICT,
      CONSTRAINT fk_sales_ret_cust FOREIGN KEY (customer_account_id) REFERENCES accounts(id) ON DELETE RESTRICT,
      CONSTRAINT fk_sales_ret_refacc FOREIGN KEY (refund_account_id) REFERENCES accounts(id) ON DELETE RESTRICT,
      CONSTRAINT fk_sales_ret_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 20. Sales Return Items
    `CREATE TABLE IF NOT EXISTS sales_return_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      sales_return_id INT NOT NULL,
      original_item_id INT,
      item_id INT NOT NULL,
      quantity DOUBLE NOT NULL,
      unit_id INT NOT NULL DEFAULT 1,
      unit_price DOUBLE NOT NULL,
      discount_amount DOUBLE DEFAULT 0.0,
      vat_amount DOUBLE DEFAULT 0.0,
      line_total DOUBLE NOT NULL,
      INDEX idx_sri_return (sales_return_id),
      INDEX idx_sri_item (item_id),
      CONSTRAINT fk_sri_sales_ret FOREIGN KEY (sales_return_id) REFERENCES sales_returns(id) ON DELETE CASCADE,
      CONSTRAINT fk_sri_orig_sii FOREIGN KEY (original_item_id) REFERENCES sales_invoice_items(id) ON DELETE RESTRICT,
      CONSTRAINT fk_sri_item_id FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE RESTRICT,
      CONSTRAINT fk_sri_unit_id FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 21. Purchase Returns
    `CREATE TABLE IF NOT EXISTS purchase_returns (
      id INT AUTO_INCREMENT PRIMARY KEY,
      fiscal_year_id INT NOT NULL,
      return_number VARCHAR(50) NOT NULL,
      original_invoice_id INT,
      is_manual_reference TINYINT(1) NOT NULL DEFAULT 0,
      manual_reference_reason TEXT,
      date_ad VARCHAR(20) NOT NULL,
      date_bs VARCHAR(20) NOT NULL,
      supplier_account_id INT NOT NULL,
      settlement_mode VARCHAR(20) NOT NULL,
      refund_account_id INT,
      reason TEXT NOT NULL,
      total_amount DOUBLE NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'POSTED',
      cancellation_reason TEXT,
      created_by INT,
      created_at VARCHAR(50) NOT NULL,
      updated_at VARCHAR(50) NOT NULL,
      UNIQUE KEY uq_pr_fy_num (fiscal_year_id, return_number),
      INDEX idx_pr_supp (supplier_account_id),
      INDEX idx_pr_fy_date (fiscal_year_id, date_ad),
      CONSTRAINT fk_purch_ret_fy FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id) ON DELETE RESTRICT,
      CONSTRAINT fk_purch_ret_orig FOREIGN KEY (original_invoice_id) REFERENCES purchase_invoices(id) ON DELETE RESTRICT,
      CONSTRAINT fk_purch_ret_supp FOREIGN KEY (supplier_account_id) REFERENCES accounts(id) ON DELETE RESTRICT,
      CONSTRAINT fk_purch_ret_refacc FOREIGN KEY (refund_account_id) REFERENCES accounts(id) ON DELETE RESTRICT,
      CONSTRAINT fk_purch_ret_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 22. Purchase Return Items
    `CREATE TABLE IF NOT EXISTS purchase_return_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      purchase_return_id INT NOT NULL,
      original_item_id INT,
      item_id INT NOT NULL,
      quantity DOUBLE NOT NULL,
      unit_id INT NOT NULL DEFAULT 1,
      unit_price DOUBLE NOT NULL,
      discount_amount DOUBLE DEFAULT 0.0,
      vat_amount DOUBLE DEFAULT 0.0,
      line_total DOUBLE NOT NULL,
      INDEX idx_pri_return (purchase_return_id),
      INDEX idx_pri_item (item_id),
      CONSTRAINT fk_pri_purch_ret FOREIGN KEY (purchase_return_id) REFERENCES purchase_returns(id) ON DELETE CASCADE,
      CONSTRAINT fk_pri_orig_pii FOREIGN KEY (original_item_id) REFERENCES purchase_invoice_items(id) ON DELETE RESTRICT,
      CONSTRAINT fk_pri_item_id FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE RESTRICT,
      CONSTRAINT fk_pri_unit_id FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 23. Vouchers
    `CREATE TABLE IF NOT EXISTS vouchers (
      id INT AUTO_INCREMENT PRIMARY KEY,
      fiscal_year_id INT NOT NULL,
      voucher_type VARCHAR(20) NOT NULL,
      voucher_number VARCHAR(50) NOT NULL,
      date_ad VARCHAR(20) NOT NULL,
      date_bs VARCHAR(20) NOT NULL,
      party_account_id INT NOT NULL,
      cash_bank_account_id INT NOT NULL,
      amount DOUBLE NOT NULL,
      payment_method VARCHAR(30) NOT NULL,
      reference_number VARCHAR(100),
      short_narration TEXT,
      long_narration TEXT,
      status VARCHAR(20) NOT NULL DEFAULT 'POSTED',
      cancellation_reason TEXT,
      idempotency_key VARCHAR(100) UNIQUE,
      created_by INT,
      created_at VARCHAR(50) NOT NULL,
      updated_at VARCHAR(50) NOT NULL,
      UNIQUE KEY uq_vouch_fy_type_num (fiscal_year_id, voucher_type, voucher_number),
      INDEX idx_vouchers_fy_type (fiscal_year_id, voucher_type),
      INDEX idx_vouchers_party (party_account_id),
      INDEX idx_vouchers_cash_bank (cash_bank_account_id),
      CONSTRAINT fk_vouchers_fy_id FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id) ON DELETE RESTRICT,
      CONSTRAINT fk_vouchers_party_id FOREIGN KEY (party_account_id) REFERENCES accounts(id) ON DELETE RESTRICT,
      CONSTRAINT fk_vouchers_cb_id FOREIGN KEY (cash_bank_account_id) REFERENCES accounts(id) ON DELETE RESTRICT,
      CONSTRAINT fk_vouchers_user_id FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 24. Voucher Allocations
    `CREATE TABLE IF NOT EXISTS voucher_allocations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      voucher_id INT NOT NULL,
      document_type VARCHAR(30) NOT NULL,
      document_id INT NOT NULL,
      allocated_amount DOUBLE NOT NULL,
      INDEX idx_va_vouch (voucher_id),
      CONSTRAINT fk_va_voucher_id FOREIGN KEY (voucher_id) REFERENCES vouchers(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 25. Stock Movements
    `CREATE TABLE IF NOT EXISTS stock_movements (
      id INT AUTO_INCREMENT PRIMARY KEY,
      fiscal_year_id INT NOT NULL,
      item_id INT NOT NULL,
      date_ad VARCHAR(20) NOT NULL,
      date_bs VARCHAR(20) NOT NULL,
      movement_type VARCHAR(30) NOT NULL,
      reference_type VARCHAR(30) NOT NULL,
      reference_id INT,
      quantity_change DOUBLE NOT NULL,
      unit_cost DOUBLE NOT NULL,
      total_cost DOUBLE NOT NULL,
      balance_qty_after DOUBLE NOT NULL,
      avg_cost_after DOUBLE NOT NULL,
      created_at VARCHAR(50) NOT NULL,
      INDEX idx_sm_fy_item_date (fiscal_year_id, item_id, date_ad),
      CONSTRAINT fk_stock_movements_fy FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id) ON DELETE RESTRICT,
      CONSTRAINT fk_stock_movements_item FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 26. Journal Entries
    `CREATE TABLE IF NOT EXISTS journal_entries (
      id INT AUTO_INCREMENT PRIMARY KEY,
      fiscal_year_id INT NOT NULL,
      entry_number VARCHAR(50) NOT NULL,
      date_ad VARCHAR(20) NOT NULL,
      date_bs VARCHAR(20) NOT NULL,
      reference_type VARCHAR(30) NOT NULL,
      reference_id INT,
      narration TEXT,
      total_debit DOUBLE NOT NULL,
      total_credit DOUBLE NOT NULL,
      is_cancelled TINYINT(1) NOT NULL DEFAULT 0,
      cancellation_reason TEXT,
      created_at VARCHAR(50) NOT NULL,
      INDEX idx_je_fy_date (fiscal_year_id, date_ad),
      CONSTRAINT fk_journal_entries_fy FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 27. Journal Entry Lines
    `CREATE TABLE IF NOT EXISTS journal_entry_lines (
      id INT AUTO_INCREMENT PRIMARY KEY,
      journal_entry_id INT NOT NULL,
      account_id INT NOT NULL,
      debit DOUBLE NOT NULL DEFAULT 0.0,
      credit DOUBLE NOT NULL DEFAULT 0.0,
      narration TEXT,
      INDEX idx_jel_entry (journal_entry_id),
      INDEX idx_jel_account (account_id),
      CONSTRAINT fk_jel_journal_entry FOREIGN KEY (journal_entry_id) REFERENCES journal_entries(id) ON DELETE CASCADE,
      CONSTRAINT fk_jel_account_id FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 28. Audit Logs
    `CREATE TABLE IF NOT EXISTS audit_logs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT,
      action VARCHAR(50) NOT NULL,
      entity_type VARCHAR(50) NOT NULL,
      entity_id VARCHAR(100),
      details TEXT,
      ip_address VARCHAR(50),
      created_at VARCHAR(50) NOT NULL,
      INDEX idx_al_user (user_id),
      INDEX idx_al_created (created_at),
      CONSTRAINT fk_audit_logs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 29. Email Logs
    `CREATE TABLE IF NOT EXISTS email_logs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT,
      recipient VARCHAR(255) NOT NULL,
      subject VARCHAR(255) NOT NULL,
      document_type VARCHAR(50),
      document_id INT,
      status VARCHAR(30) NOT NULL,
      error_message TEXT,
      sent_at VARCHAR(50) NOT NULL,
      INDEX idx_el_user (user_id),
      CONSTRAINT fk_email_logs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 30. Calendar Events
    `CREATE TABLE IF NOT EXISTS calendar_events (
      id INT AUTO_INCREMENT PRIMARY KEY,
      fiscal_year_id INT,
      event_type VARCHAR(30) NOT NULL,
      title VARCHAR(255) NOT NULL,
      description TEXT,
      date_ad VARCHAR(20) NOT NULL,
      date_bs VARCHAR(20) NOT NULL,
      amount DOUBLE DEFAULT 0.0,
      cheque_number VARCHAR(100),
      bank_name VARCHAR(150),
      party_account_id INT,
      status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
      related_document_type VARCHAR(50),
      related_document_id INT,
      created_at VARCHAR(50) NOT NULL,
      updated_at VARCHAR(50) NOT NULL,
      INDEX idx_ce_date_status (date_ad, status),
      INDEX idx_ce_fy (fiscal_year_id),
      INDEX idx_ce_party (party_account_id),
      CONSTRAINT fk_calendar_events_fy FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id) ON DELETE SET NULL,
      CONSTRAINT fk_calendar_events_party FOREIGN KEY (party_account_id) REFERENCES accounts(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 31. Business Documents
    `CREATE TABLE IF NOT EXISTS business_documents (
      id INT AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      category VARCHAR(50) NOT NULL DEFAULT 'GENERAL',
      document_number VARCHAR(100),
      file_name VARCHAR(255) NOT NULL,
      file_path VARCHAR(255) NOT NULL,
      file_size INT NOT NULL,
      mime_type VARCHAR(100) NOT NULL,
      notes TEXT,
      created_by INT,
      created_at VARCHAR(50) NOT NULL,
      updated_at VARCHAR(50) NOT NULL,
      INDEX idx_bd_cat (category),
      CONSTRAINT fk_business_docs_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 32. Financial Notes
    `CREATE TABLE IF NOT EXISTS financial_notes (
      id INT AUTO_INCREMENT PRIMARY KEY,
      fiscal_year_id INT NOT NULL,
      note_type VARCHAR(30) NOT NULL,
      series VARCHAR(50) NOT NULL DEFAULT 'Main',
      voucher_number VARCHAR(50) NOT NULL,
      date_ad VARCHAR(20) NOT NULL,
      date_bs VARCHAR(20) NOT NULL,
      party_account_id INT,
      total_amount DOUBLE NOT NULL,
      related_document_type VARCHAR(30),
      related_document_id INT,
      narration TEXT,
      status VARCHAR(20) NOT NULL DEFAULT 'POSTED',
      cancellation_reason TEXT,
      idempotency_key VARCHAR(100) UNIQUE,
      created_by INT,
      created_at VARCHAR(50) NOT NULL,
      updated_at VARCHAR(50) NOT NULL,
      UNIQUE KEY uq_fn_fy_type_num (fiscal_year_id, note_type, voucher_number),
      INDEX idx_fn_fy_date (fiscal_year_id, date_ad),
      INDEX idx_fn_party (party_account_id),
      CONSTRAINT fk_financial_notes_fy FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id) ON DELETE RESTRICT,
      CONSTRAINT fk_financial_notes_party FOREIGN KEY (party_account_id) REFERENCES accounts(id) ON DELETE SET NULL,
      CONSTRAINT fk_financial_notes_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 33. Financial Note Lines
    `CREATE TABLE IF NOT EXISTS financial_note_lines (
      id INT AUTO_INCREMENT PRIMARY KEY,
      note_id INT NOT NULL,
      line_number INT NOT NULL,
      dc_type VARCHAR(5) NOT NULL,
      account_id INT NOT NULL,
      debit_amount DOUBLE NOT NULL DEFAULT 0.0,
      credit_amount DOUBLE NOT NULL DEFAULT 0.0,
      short_narration TEXT,
      INDEX idx_fnl_note (note_id),
      INDEX idx_fnl_acc (account_id),
      CONSTRAINT fk_fnl_note_id FOREIGN KEY (note_id) REFERENCES financial_notes(id) ON DELETE CASCADE,
      CONSTRAINT fk_fnl_account_id FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 34. Financial Note History
    `CREATE TABLE IF NOT EXISTS financial_note_history (
      id INT AUTO_INCREMENT PRIMARY KEY,
      note_id INT NOT NULL,
      action VARCHAR(50) NOT NULL,
      changed_by INT,
      changes_summary TEXT,
      created_at VARCHAR(50) NOT NULL,
      INDEX idx_fnh_note (note_id),
      CONSTRAINT fk_fnh_note_id FOREIGN KEY (note_id) REFERENCES financial_notes(id) ON DELETE CASCADE,
      CONSTRAINT fk_fnh_user_id FOREIGN KEY (changed_by) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 35. Sales Confirmation Templates
    `CREATE TABLE IF NOT EXISTS sales_confirmation_templates (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      language VARCHAR(20) NOT NULL DEFAULT 'en',
      is_default TINYINT(1) NOT NULL DEFAULT 0,
      title VARCHAR(255) NOT NULL,
      subject VARCHAR(255) NOT NULL,
      greeting VARCHAR(255) NOT NULL,
      body_paragraphs LONGTEXT NOT NULL,
      table_labels LONGTEXT NOT NULL,
      closing_message TEXT NOT NULL,
      signoff_text VARCHAR(255) NOT NULL,
      signatory_label VARCHAR(255) NOT NULL,
      seal_label VARCHAR(255) NOT NULL,
      confirmation_footer_text TEXT,
      created_at VARCHAR(50) NOT NULL,
      updated_at VARCHAR(50) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 36. Sales Confirmations
    `CREATE TABLE IF NOT EXISTS sales_confirmations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      confirmation_number VARCHAR(100) UNIQUE NOT NULL,
      fiscal_year_id INT NOT NULL,
      account_id INT NOT NULL,
      date_ad VARCHAR(20) NOT NULL,
      date_bs VARCHAR(20) NOT NULL,
      customer_name VARCHAR(255) NOT NULL,
      customer_address TEXT,
      customer_pan VARCHAR(50),
      customer_phone VARCHAR(50),
      opening_balance DOUBLE NOT NULL DEFAULT 0.0,
      opening_balance_type VARCHAR(10) NOT NULL DEFAULT 'DR',
      net_sales DOUBLE NOT NULL DEFAULT 0.0,
      closing_balance DOUBLE NOT NULL DEFAULT 0.0,
      closing_balance_type VARCHAR(10) NOT NULL DEFAULT 'DR',
      ledger_opening_balance DOUBLE NOT NULL DEFAULT 0.0,
      ledger_opening_balance_type VARCHAR(10) NOT NULL DEFAULT 'DR',
      ledger_net_sales DOUBLE NOT NULL DEFAULT 0.0,
      ledger_closing_balance DOUBLE NOT NULL DEFAULT 0.0,
      ledger_closing_balance_type VARCHAR(10) NOT NULL DEFAULT 'DR',
      is_manual_override TINYINT(1) NOT NULL DEFAULT 0,
      template_snapshot LONGTEXT NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'SAVED',
      notes TEXT,
      created_by INT,
      created_at VARCHAR(50) NOT NULL,
      updated_at VARCHAR(50) NOT NULL,
      INDEX idx_sc_account_fy (account_id, fiscal_year_id),
      INDEX idx_sc_fy_date (fiscal_year_id, date_ad),
      INDEX idx_sc_created (created_at),
      CONSTRAINT fk_sales_conf_fy FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id) ON DELETE RESTRICT,
      CONSTRAINT fk_sales_conf_acc FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE RESTRICT,
      CONSTRAINT fk_sales_conf_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // ==========================================
    // MULTI-TENANT SAAS PLATFORM TABLES
    // ==========================================

    // 37. Businesses (Tenants)
    `CREATE TABLE IF NOT EXISTS businesses (
      id VARCHAR(50) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      slug VARCHAR(100) UNIQUE NOT NULL,
      business_type VARCHAR(100) NOT NULL,
      owner_name VARCHAR(150) NOT NULL,
      owner_email VARCHAR(150) NOT NULL,
      phone VARCHAR(50),
      address TEXT,
      country VARCHAR(100) NOT NULL DEFAULT 'Nepal',
      pan_number VARCHAR(50),
      currency VARCHAR(10) NOT NULL DEFAULT 'NPR',
      timezone VARCHAR(50) NOT NULL DEFAULT 'Asia/Kathmandu',
      date_preference VARCHAR(10) NOT NULL DEFAULT 'BS',
      logo_path VARCHAR(255),
      status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
      subscription_tier VARCHAR(50) NOT NULL DEFAULT 'STANDARD',
      subscription_status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
      suspended_at VARCHAR(50),
      suspension_reason TEXT,
      deleted_at VARCHAR(50),
      deletion_scheduled_at VARCHAR(50),
      deletion_reason TEXT,
      internal_notes TEXT,
      last_activity_at VARCHAR(50),
      created_at VARCHAR(50) NOT NULL,
      updated_at VARCHAR(50) NOT NULL,
      INDEX idx_biz_status (status),
      INDEX idx_biz_type (business_type)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 38. Master Admins (Platform Operators)
    `CREATE TABLE IF NOT EXISTS master_admins (
      id INT AUTO_INCREMENT PRIMARY KEY,
      email VARCHAR(150) UNIQUE NOT NULL,
      username VARCHAR(100) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      full_name VARCHAR(150) NOT NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      mfa_enabled TINYINT(1) NOT NULL DEFAULT 1,
      mfa_secret VARCHAR(255),
      role VARCHAR(50) NOT NULL DEFAULT 'SUPER_ADMIN',
      last_login_at VARCHAR(50),
      created_at VARCHAR(50) NOT NULL,
      updated_at VARCHAR(50) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 39. Master Admin Sessions
    `CREATE TABLE IF NOT EXISTS master_admin_sessions (
      id VARCHAR(255) PRIMARY KEY,
      admin_id INT NOT NULL,
      expires_at VARCHAR(50) NOT NULL,
      mfa_verified TINYINT(1) NOT NULL DEFAULT 0,
      revoked TINYINT(1) NOT NULL DEFAULT 0,
      created_at VARCHAR(50) NOT NULL,
      INDEX idx_mas_admin (admin_id),
      CONSTRAINT fk_mas_admin FOREIGN KEY (admin_id) REFERENCES master_admins(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 40. Master Admin MFA Codes
    `CREATE TABLE IF NOT EXISTS master_admin_mfa_codes (
      id INT AUTO_INCREMENT PRIMARY KEY,
      admin_id INT NOT NULL,
      code VARCHAR(20) NOT NULL,
      expires_at VARCHAR(50) NOT NULL,
      used TINYINT(1) NOT NULL DEFAULT 0,
      created_at VARCHAR(50) NOT NULL,
      INDEX idx_mamc_admin (admin_id),
      CONSTRAINT fk_mamc_admin FOREIGN KEY (admin_id) REFERENCES master_admins(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 41. Business Memberships
    `CREATE TABLE IF NOT EXISTS business_memberships (
      id INT AUTO_INCREMENT PRIMARY KEY,
      business_id VARCHAR(50) NOT NULL,
      user_id INT NOT NULL,
      role VARCHAR(50) NOT NULL DEFAULT 'OWNER',
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_at VARCHAR(50) NOT NULL,
      updated_at VARCHAR(50) NOT NULL,
      UNIQUE KEY uq_bm_biz_user (business_id, user_id),
      INDEX idx_bm_user (user_id),
      INDEX idx_bm_biz (business_id),
      CONSTRAINT fk_bm_biz FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      CONSTRAINT fk_bm_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 42. Business Invitations
    `CREATE TABLE IF NOT EXISTS business_invitations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      business_id VARCHAR(50) NOT NULL,
      email VARCHAR(150) NOT NULL,
      role VARCHAR(50) NOT NULL DEFAULT 'STAFF',
      invited_by INT,
      token VARCHAR(255) UNIQUE NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
      expires_at VARCHAR(50) NOT NULL,
      created_at VARCHAR(50) NOT NULL,
      INDEX idx_bi_token (token),
      INDEX idx_bi_biz (business_id),
      CONSTRAINT fk_bi_biz FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      CONSTRAINT fk_bi_invited_by FOREIGN KEY (invited_by) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 43. Support Access Sessions (Master Admin support sessions into a tenant)
    `CREATE TABLE IF NOT EXISTS support_sessions (
      id VARCHAR(255) PRIMARY KEY,
      master_admin_id INT NOT NULL,
      business_id VARCHAR(50) NOT NULL,
      reason TEXT NOT NULL,
      token VARCHAR(255) NOT NULL,
      expires_at VARCHAR(50) NOT NULL,
      revoked TINYINT(1) NOT NULL DEFAULT 0,
      created_at VARCHAR(50) NOT NULL,
      INDEX idx_ss_biz (business_id),
      CONSTRAINT fk_ss_admin FOREIGN KEY (master_admin_id) REFERENCES master_admins(id) ON DELETE CASCADE,
      CONSTRAINT fk_ss_biz FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 44. Platform Announcements (Updates, Notices, Advertisements)
    `CREATE TABLE IF NOT EXISTS platform_announcements (
      id INT AUTO_INCREMENT PRIMARY KEY,
      type VARCHAR(50) NOT NULL,
      title VARCHAR(255) NOT NULL,
      content TEXT NOT NULL,
      image_url VARCHAR(255),
      action_label VARCHAR(100),
      action_url VARCHAR(500),
      target_type VARCHAR(50) NOT NULL DEFAULT 'ALL',
      target_payload TEXT,
      start_time VARCHAR(50),
      end_time VARCHAR(50),
      priority VARCHAR(20) NOT NULL DEFAULT 'NORMAL',
      status VARCHAR(20) NOT NULL DEFAULT 'PUBLISHED',
      display_frequency VARCHAR(30) NOT NULL DEFAULT 'ONCE_PER_USER',
      dismissible TINYINT(1) NOT NULL DEFAULT 1,
      version INT NOT NULL DEFAULT 1,
      created_by_admin_id INT,
      created_at VARCHAR(50) NOT NULL,
      updated_at VARCHAR(50) NOT NULL,
      INDEX idx_pa_status (status),
      INDEX idx_pa_priority (priority)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 45. Announcement Dismissals
    `CREATE TABLE IF NOT EXISTS announcement_dismissals (
      id INT AUTO_INCREMENT PRIMARY KEY,
      announcement_id INT NOT NULL,
      user_id INT NOT NULL,
      business_id VARCHAR(50) NOT NULL,
      announcement_version INT NOT NULL DEFAULT 1,
      dismissed_at VARCHAR(50) NOT NULL,
      UNIQUE KEY uq_ad_ann_user_ver (announcement_id, user_id, announcement_version),
      INDEX idx_ad_biz (business_id),
      CONSTRAINT fk_ad_ann FOREIGN KEY (announcement_id) REFERENCES platform_announcements(id) ON DELETE CASCADE,
      CONSTRAINT fk_ad_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 46. Support Tickets
    `CREATE TABLE IF NOT EXISTS support_tickets (
      id INT AUTO_INCREMENT PRIMARY KEY,
      ticket_number VARCHAR(50) UNIQUE NOT NULL,
      business_id VARCHAR(50) NOT NULL,
      user_id INT NOT NULL,
      category VARCHAR(50) NOT NULL,
      priority VARCHAR(20) NOT NULL DEFAULT 'MEDIUM',
      subject VARCHAR(255) NOT NULL,
      description TEXT NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'OPEN',
      assigned_admin_id INT,
      last_activity_at VARCHAR(50) NOT NULL,
      business_unread TINYINT(1) NOT NULL DEFAULT 0,
      admin_unread TINYINT(1) NOT NULL DEFAULT 1,
      created_at VARCHAR(50) NOT NULL,
      updated_at VARCHAR(50) NOT NULL,
      INDEX idx_st_biz (business_id),
      INDEX idx_st_status (status),
      INDEX idx_st_ticket_num (ticket_number),
      CONSTRAINT fk_st_biz FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      CONSTRAINT fk_st_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_st_admin FOREIGN KEY (assigned_admin_id) REFERENCES master_admins(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 47. Support Ticket Messages
    `CREATE TABLE IF NOT EXISTS support_ticket_messages (
      id INT AUTO_INCREMENT PRIMARY KEY,
      ticket_id INT NOT NULL,
      sender_type VARCHAR(20) NOT NULL,
      sender_id INT NOT NULL,
      sender_name VARCHAR(150) NOT NULL,
      message TEXT NOT NULL,
      is_internal_note TINYINT(1) NOT NULL DEFAULT 0,
      attachments_json TEXT,
      created_at VARCHAR(50) NOT NULL,
      INDEX idx_stm_ticket (ticket_id),
      CONSTRAINT fk_stm_ticket FOREIGN KEY (ticket_id) REFERENCES support_tickets(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 48. Support Ticket Attachments
    `CREATE TABLE IF NOT EXISTS support_ticket_attachments (
      id INT AUTO_INCREMENT PRIMARY KEY,
      ticket_id INT NOT NULL,
      message_id INT,
      file_name VARCHAR(255) NOT NULL,
      file_path VARCHAR(255) NOT NULL,
      file_size INT NOT NULL,
      mime_type VARCHAR(100) NOT NULL,
      created_at VARCHAR(50) NOT NULL,
      INDEX idx_sta_ticket (ticket_id),
      CONSTRAINT fk_sta_ticket FOREIGN KEY (ticket_id) REFERENCES support_tickets(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 49. Backup Jobs
    `CREATE TABLE IF NOT EXISTS backup_jobs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      job_type VARCHAR(50) NOT NULL,
      business_id VARCHAR(50),
      status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
      file_path VARCHAR(255),
      file_size BIGINT DEFAULT 0,
      checksum_sha256 VARCHAR(64),
      manifest_json LONGTEXT,
      error_message TEXT,
      download_token VARCHAR(255),
      download_expires_at VARCHAR(50),
      retention_days INT DEFAULT 30,
      created_by_type VARCHAR(30) NOT NULL DEFAULT 'MASTER_ADMIN',
      created_by_id INT,
      started_at VARCHAR(50),
      completed_at VARCHAR(50),
      created_at VARCHAR(50) NOT NULL,
      INDEX idx_bj_status (status),
      INDEX idx_bj_biz (business_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 50. Platform Audit Logs
    `CREATE TABLE IF NOT EXISTS platform_audit_logs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      admin_id INT,
      action VARCHAR(100) NOT NULL,
      entity_type VARCHAR(50) NOT NULL,
      entity_id VARCHAR(100),
      details TEXT,
      ip_address VARCHAR(50),
      created_at VARCHAR(50) NOT NULL,
      INDEX idx_pal_admin (admin_id),
      INDEX idx_pal_created (created_at),
      CONSTRAINT fk_pal_admin FOREIGN KEY (admin_id) REFERENCES master_admins(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 51. Platform Settings
    `CREATE TABLE IF NOT EXISTS platform_settings (
      key_name VARCHAR(100) PRIMARY KEY,
      value LONGTEXT NOT NULL,
      updated_at VARCHAR(50) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 52. AI Conversations
    `CREATE TABLE IF NOT EXISTS ai_conversations (
      id VARCHAR(50) PRIMARY KEY,
      user_id INT NOT NULL,
      business_id VARCHAR(50) NOT NULL,
      title VARCHAR(255) NOT NULL,
      created_at VARCHAR(50) NOT NULL,
      updated_at VARCHAR(50) NOT NULL,
      message_count INT NOT NULL DEFAULT 0,
      INDEX idx_ai_conv_user (user_id),
      INDEX idx_ai_conv_biz (business_id),
      INDEX idx_ai_conv_updated (updated_at),
      CONSTRAINT fk_ai_conv_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_ai_conv_biz FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 53. AI Messages
    `CREATE TABLE IF NOT EXISTS ai_messages (
      id VARCHAR(50) PRIMARY KEY,
      conversation_id VARCHAR(50) NOT NULL,
      role VARCHAR(20) NOT NULL,
      content LONGTEXT NOT NULL,
      metadata JSON,
      created_at VARCHAR(50) NOT NULL,
      INDEX idx_ai_msg_conv (conversation_id),
      INDEX idx_ai_msg_created (created_at),
      CONSTRAINT fk_ai_msg_conv FOREIGN KEY (conversation_id) REFERENCES ai_conversations(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

    // 54. AI Activity Logs
    `CREATE TABLE IF NOT EXISTS ai_activity_logs (
      id VARCHAR(50) PRIMARY KEY,
      user_id INT NOT NULL,
      business_id VARCHAR(50) NOT NULL,
      action VARCHAR(50) NOT NULL,
      entity_id VARCHAR(100),
      details JSON,
      created_at VARCHAR(50) NOT NULL,
      INDEX idx_ai_log_user (user_id),
      INDEX idx_ai_log_biz (business_id),
      INDEX idx_ai_log_created (created_at),
      CONSTRAINT fk_ai_log_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_ai_log_biz FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`

  ];

  for (const ddl of tableDefinitions) {
    await dbHelper.exec(ddl);
  }

  // Safe additive migrations for existing tables
  const safeAddColumn = async (table: string, column: string, definition: string) => {
    try {
      const colCheck = await dbHelper.get<{ c: number }>(`
        SELECT COUNT(*) as c FROM information_schema.COLUMNS 
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?
      `, [table, column]);

      if (!colCheck || colCheck.c === 0) {
        await dbHelper.exec(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition};`);
      }
    } catch (err: any) {
      console.warn(`[RSM Migration Notice] safeAddColumn ${table}.${column}: ${err.message}`);
    }
  };

  await safeAddColumn('business_settings', 'sales_invoice_start_number', 'INT DEFAULT 1');
  await safeAddColumn('business_settings', 'sales_invoice_prefix', "VARCHAR(50) DEFAULT 'INV-'");
  await safeAddColumn('business_settings', 'purchase_start_number', 'INT DEFAULT 1');
  await safeAddColumn('business_settings', 'purchase_prefix', "VARCHAR(50) DEFAULT 'PUR-'");
  await safeAddColumn('business_settings', 'print_behavior', "VARCHAR(20) DEFAULT 'ASK'");
  await safeAddColumn('business_settings', 'fonepay_qr_string', 'TEXT');
  await safeAddColumn('business_settings', 'payment_qr_providers', 'TEXT');
  await safeAddColumn('business_settings', 'bill_scan_api_key', 'TEXT');
  await safeAddColumn('business_settings', 'bill_scan_model', "VARCHAR(100) DEFAULT 'gemini-3.5-flash-lite'");
  await safeAddColumn(
    'business_settings',
    'bill_scan_endpoint',
    "VARCHAR(255) DEFAULT 'https://generativelanguage.googleapis.com/v1beta/openai'"
  );

  await safeAddColumn('sales_invoices', 'cheque_number', 'VARCHAR(100)');
  await safeAddColumn('sales_invoices', 'cheque_bank', 'VARCHAR(150)');
  await safeAddColumn('sales_invoices', 'cheque_date_bs', 'VARCHAR(20)');
  await safeAddColumn('sales_invoices', 'cheque_date_ad', 'VARCHAR(20)');

  await safeAddColumn('purchase_invoices', 'cheque_number', 'VARCHAR(100)');
  await safeAddColumn('purchase_invoices', 'cheque_bank', 'VARCHAR(150)');
  await safeAddColumn('purchase_invoices', 'cheque_date_bs', 'VARCHAR(20)');
  await safeAddColumn('purchase_invoices', 'cheque_date_ad', 'VARCHAR(20)');

  const safeAddIndex = async (table: string, indexName: string, columns: string) => {
    try {
      const idxCheck = await dbHelper.get<{ c: number }>(`
        SELECT COUNT(*) as c FROM information_schema.STATISTICS 
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?
      `, [table, indexName]);

      if (!idxCheck || idxCheck.c === 0) {
        await dbHelper.exec(`ALTER TABLE \`${table}\` ADD INDEX \`${indexName}\` (${columns});`);
      }
    } catch (err: any) {
      console.warn(`[RSM Migration Notice] safeAddIndex ${table}.${indexName}: ${err.message}`);
    }
  };

  const safeDropIndex = async (table: string, indexName: string) => {
    try {
      const idxCheck = await dbHelper.get<{ c: number }>(`
        SELECT COUNT(*) as c FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?
      `, [table, indexName]);
      if (idxCheck && idxCheck.c > 0) {
        await dbHelper.exec(`ALTER TABLE \`${table}\` DROP INDEX \`${indexName}\`;`);
      }
    } catch (err: any) {
      console.warn(`[RSM Migration Notice] safeDropIndex ${table}.${indexName}: ${err.message}`);
    }
  };

  const safeAddUniqueIndex = async (table: string, indexName: string, columns: string) => {
    try {
      const idxCheck = await dbHelper.get<{ c: number }>(`
        SELECT COUNT(*) as c FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?
      `, [table, indexName]);
      if (!idxCheck || idxCheck.c === 0) {
        await dbHelper.exec(`ALTER TABLE \`${table}\` ADD UNIQUE KEY \`${indexName}\` (${columns});`);
      }
    } catch (err: any) {
      console.warn(`[RSM Migration Notice] safeAddUniqueIndex ${table}.${indexName}: ${err.message}`);
    }
  };

  // Add business_id column and index to all operational tables
  const tenantTables = [
    'business_settings',
    'fiscal_years',
    'account_groups',
    'accounts',
    'units',
    'item_groups',
    'items',
    'sales_invoices',
    'purchase_invoices',
    'sales_returns',
    'purchase_returns',
    'vouchers',
    'stock_movements',
    'journal_entries',
    'calendar_events',
    'business_documents',
    'financial_notes',
    'sales_confirmation_templates',
    'sales_confirmations',
    'audit_logs',
    'email_logs'
  ];

  for (const table of tenantTables) {
    await safeAddColumn(table, 'business_id', 'VARCHAR(50)');
    await safeAddIndex(table, `idx_${table}_biz`, '`business_id`');
  }

  // Adjust global unique indexes to tenant-scoped unique indexes
  await safeDropIndex('items', 'code');
  await safeAddUniqueIndex('items', 'uq_items_biz_code', '`business_id`, `code`');

  await safeDropIndex('accounts', 'name');
  await safeDropIndex('accounts', 'code');
  await safeAddUniqueIndex('accounts', 'uq_accounts_biz_name', '`business_id`, `name`');
  await safeAddUniqueIndex('accounts', 'uq_accounts_biz_code', '`business_id`, `code`');

  await safeDropIndex('units', 'name');
  await safeAddUniqueIndex('units', 'uq_units_biz_name', '`business_id`, `name`');

  await safeDropIndex('item_groups', 'name');
  await safeAddUniqueIndex('item_groups', 'uq_item_groups_biz_name', '`business_id`, `name`');

  await safeDropIndex('account_groups', 'name');
  await safeAddUniqueIndex('account_groups', 'uq_account_groups_biz_name', '`business_id`, `name`');

  await safeDropIndex('fiscal_years', 'name');
  await safeAddUniqueIndex('fiscal_years', 'uq_fiscal_years_biz_name', '`business_id`, `name`');

  // Add discount_pct to sales_return_items if missing
  await safeAddColumn('sales_return_items', 'discount_pct', 'DOUBLE DEFAULT 0.0');

  // Add bill-level discount to sales_returns if missing
  await safeAddColumn('sales_returns', 'invoice_discount_pct', 'DOUBLE DEFAULT 0.0');
  await safeAddColumn('sales_returns', 'invoice_discount_amount', 'DOUBLE DEFAULT 0.0');

  // ============================================================
  // EXISTING BUSINESS DATA MIGRATION TO FIRST TENANT (BIZ-0001)
  // ============================================================
  try {
    const existingBiz = await dbHelper.get('SELECT id FROM businesses WHERE id = ?', ['BIZ-0001']);
    const now = new Date().toISOString();
    if (!existingBiz) {
      console.log('[RSM Migration] Migrating existing Rupandehi business into initial tenant BIZ-0001...');
      const settings = await dbHelper.get('SELECT * FROM business_settings WHERE id = 1');
      await dbHelper.run(
        `INSERT INTO businesses (
          id, name, slug, business_type, owner_name, owner_email, phone, address,
          country, pan_number, currency, timezone, date_preference, logo_path,
          status, subscription_tier, subscription_status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 'ENTERPRISE', 'ACTIVE', ?, ?)`,
        [
          'BIZ-0001',
          settings?.business_name || 'New Rupandehi Books and Stationers',
          'new-rupandehi-books',
          'Bookstore & Stationery',
          'Rupandehi Admin',
          settings?.email || 'admin@rupandehibooks.com',
          settings?.phone || '9857020000',
          settings?.address || 'Ward No. 4, Butwal, Rupandehi, Nepal',
          settings?.country || 'Nepal',
          settings?.pan_number || '300670905',
          settings?.currency || 'NPR',
          settings?.timezone || 'Asia/Kathmandu',
          settings?.date_preference || 'BS',
          settings?.logo_path || '/uploads/logo.png',
          now,
          now
        ]
      );
    }

    // Ensure business_settings id 1 has business_id = 'BIZ-0001'
    await dbHelper.run("UPDATE business_settings SET business_id = 'BIZ-0001' WHERE id = 1 AND (business_id IS NULL OR business_id = '')");

    // Ensure existing user (e.g. id = 1 or username = 'Rupandehi') has an explicit OWNER membership in BIZ-0001
    const defaultUser = await dbHelper.get("SELECT id FROM users WHERE username = 'Rupandehi' OR id = 1 LIMIT 1");
    if (defaultUser) {
      const existingMembership = await dbHelper.get(
        "SELECT id FROM business_memberships WHERE business_id = 'BIZ-0001' AND user_id = ?",
        [defaultUser.id]
      );
      if (!existingMembership) {
        await dbHelper.run(
          "INSERT INTO business_memberships (business_id, user_id, role, is_active, created_at, updated_at) VALUES ('BIZ-0001', ?, 'OWNER', 1, ?, ?)",
          [defaultUser.id, now, now]
        );
      }
    }

    // Backfill tenant ownership on all relevant operational tables
    for (const table of tenantTables) {
      await dbHelper.run(`UPDATE \`${table}\` SET business_id = 'BIZ-0001' WHERE business_id IS NULL OR business_id = ''`);
    }

    console.log('[RSM Migration] Tenant BIZ-0001 records and memberships successfully verified.');
  } catch (err: any) {
    console.error('[RSM Migration Error] Failed during tenant migration:', err.message);
  }

  // Seed default Sales Confirmation templates if not present
  try {
    const tmplCount = await dbHelper.get<{ count: number }>('SELECT COUNT(*) as count FROM sales_confirmation_templates');
    if (!tmplCount || tmplCount.count === 0) {
      const now = new Date().toISOString();
      const insertSql = `
        INSERT INTO sales_confirmation_templates (
          name, language, is_default, title, subject, greeting, body_paragraphs,
          table_labels, closing_message, signoff_text, signatory_label, seal_label,
          confirmation_footer_text, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;

      // 1. English Standard
      await dbHelper.run(insertSql, [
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
      ]);

      // 2. Nepali Standard
      await dbHelper.run(insertSql, [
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
      ]);
    }
  } catch (err: any) {
    console.error('Migration sales_confirmation_templates notice:', err.message);
  }
}
