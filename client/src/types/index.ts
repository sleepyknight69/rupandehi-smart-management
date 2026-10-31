export type DatePreference = 'BS' | 'AD';

export interface User {
  id: number;
  username: string;
  email: string | null;
  emailVerified: boolean;
  mustChangePassword: boolean;
}

export interface BusinessSettings {
  id: number;
  business_name: string;
  short_name: string;
  pan_number: string | null;
  address: string | null;
  country: string;
  phone: string | null;
  email: string | null;
  currency: string;
  timezone: string;
  date_preference: DatePreference;
  logo_path: string | null;
  is_onboarded: number;
  allow_negative_stock: number;
  sales_invoice_prefix?: string;
  sales_invoice_start_number?: number;
  purchase_prefix?: string;
  purchase_start_number?: number;
  print_behavior?: 'ASK' | 'AUTO_PRINT' | 'DO_NOT_PRINT';
}

export interface FiscalYear {
  id: number;
  name: string;
  start_date_bs: string;
  end_date_bs: string;
  start_date_ad: string;
  end_date_ad: string;
  is_closed: number;
  reopened_at?: string | null;
  reopened_reason?: string | null;
  sales_count?: number;
  purchase_count?: number;
  voucher_count?: number;
  carry_forward_status?: string | null;
  carry_forward_stale?: number;
}

export interface AccountGroup {
  id: number;
  name: string;
  parent_id: number | null;
  parent_name?: string | null;
  nature: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';
  is_system: number;
  is_active: number;
  accounts_count?: number;
}

export interface Account {
  id: number;
  code: string;
  name: string;
  alias: string | null;
  print_name: string | null;
  group_id: number;
  group_name?: string;
  group_nature?: string;
  address: string | null;
  country: string;
  contact_person: string | null;
  phone: string | null;
  whatsapp_number: string | null;
  email: string | null;
  pan_number: string | null;
  bank_name: string | null;
  bank_account_number: string | null;
  notes: string | null;
  is_active: number;
  is_system: number;
  currentBalance?: number;
  currentBalanceType?: 'DR' | 'CR';
  openingBalance?: number;
  openingBalanceType?: 'DR' | 'CR';
}

export interface Unit {
  id: number;
  name: string;
  symbol: string;
  is_active: number;
}

export interface ItemGroup {
  id: number;
  name: string;
  description: string | null;
  is_active: number;
  items_count?: number;
}

export interface Item {
  id: number;
  code: string;
  name: string;
  alias: string | null;
  print_name: string | null;
  item_type: 'BOOK' | 'STATIONERY' | 'book' | 'stationery';
  item_group_id: number;
  group_name?: string;
  unit_id: number;
  unit_name?: string;
  unit_symbol?: string;
  isbn: string | null;
  author: string | null;
  publisher: string | null;
  edition: string | null;
  language: string | null;
  subject: string | null;
  grade_class?: string | null;
  class_grade?: string | null;
  description: string | null;
  purchase_price: number;
  selling_price: number;
  mrp: number;
  min_selling_price: number;
  default_sales_discount_pct?: number;
  default_sales_discount_percent?: number;
  default_purchase_discount_pct?: number;
  default_purchase_discount_percent?: number;
  tax_category: 'EXEMPT' | 'TAXABLE' | 'VAT_13';
  tax_rate?: number;
  is_active: number;
  currentStock?: number;
  stockValue?: number;
  avgCost?: number;
  opening_qty?: number;
  opening_value?: number;
}

export interface StockMovement {
  id: number;
  fiscal_year_id: number;
  item_id: number;
  date_ad: string;
  date_bs: string;
  movement_type: 'INWARD' | 'OUTWARD';
  reference_type: string;
  reference_id: number;
  quantity: number;
  unit_cost: number;
  running_qty: number;
  running_valuation: number;
  created_at: string;
}

export interface SalesInvoiceItem {
  id?: number;
  itemId: number;
  item_id?: number;
  item_name?: string;
  item_code?: string;
  unit_id?: number;
  unit_symbol?: string;
  quantity: number;
  returned_quantity?: number;
  list_price: number;
  discount_pct: number;
  discount_amount: number;
  effective_unit_price: number;
  tax_category: string;
  vat_amount: number;
  line_total: number;
}

export interface SalesInvoice {
  id: number;
  fiscal_year_id: number;
  invoice_number: string;
  date_ad: string;
  date_bs: string;
  customer_account_id: number;
  customer_name?: string;
  customer_phone?: string;
  customer_pan?: string;
  customer_address?: string;
  payment_mode: 'CREDIT' | 'CASH' | 'CHEQUE' | 'PARTIAL';
  settlement_account_id?: number | null;
  settlement_account_name?: string | null;
  narration: string | null;
  subtotal: number;
  line_discount_total: number;
  invoice_discount_pct: number;
  invoice_discount_amount: number;
  taxable_amount: number;
  exempt_amount: number;
  vat_amount: number;
  rounding_adjustment: number;
  total_amount: number;
  paid_amount: number;
  outstanding_balance: number;
  status: 'DRAFT' | 'POSTED' | 'CANCELLED';
  cheque_number?: string | null;
  cheque_bank?: string | null;
  cheque_date_bs?: string | null;
  cheque_date_ad?: string | null;
  cancellation_reason?: string | null;
  items?: SalesInvoiceItem[];
  items_count?: number;
  total_qty?: number;
}

export interface PurchaseInvoiceItem {
  id?: number;
  itemId: number;
  item_id?: number;
  item_name?: string;
  item_code?: string;
  unit_id?: number;
  unit_symbol?: string;
  quantity: number;
  returned_quantity?: number;
  list_price: number;
  discount_pct: number;
  discount_amount: number;
  effective_unit_price: number;
  tax_category: string;
  vat_amount: number;
  line_total: number;
}

export interface PurchaseInvoice {
  id: number;
  fiscal_year_id: number;
  purchase_number: string;
  supplier_bill_no: string | null;
  supplier_bill_date: string | null;
  date_ad: string;
  date_bs: string;
  supplier_account_id: number;
  supplier_name?: string;
  supplier_phone?: string;
  supplier_pan?: string;
  supplier_address?: string;
  payment_mode: 'CREDIT' | 'CASH' | 'CHEQUE' | 'PARTIAL';
  settlement_account_id?: number | null;
  settlement_account_name?: string | null;
  narration: string | null;
  subtotal: number;
  line_discount_total: number;
  invoice_discount_pct: number;
  invoice_discount_amount: number;
  taxable_amount: number;
  exempt_amount: number;
  vat_amount: number;
  rounding_adjustment: number;
  total_amount: number;
  paid_amount: number;
  outstanding_balance: number;
  status: 'DRAFT' | 'POSTED' | 'CANCELLED';
  cheque_number?: string | null;
  cheque_bank?: string | null;
  cheque_date_bs?: string | null;
  cheque_date_ad?: string | null;
  cancellation_reason?: string | null;
  items?: PurchaseInvoiceItem[];
  items_count?: number;
  total_qty?: number;
}

export interface SalesReturn {
  id: number;
  fiscal_year_id: number;
  return_number: string;
  original_invoice_id: number | null;
  original_invoice_number?: string | null;
  is_manual_reference: number;
  manual_reference_reason: string | null;
  date_ad: string;
  date_bs: string;
  customer_account_id: number;
  customer_name?: string;
  settlement_mode: 'CREDIT_NOTE' | 'REFUND';
  refund_account_id: number | null;
  reason: string;
  total_amount: number;
  status: 'POSTED' | 'CANCELLED';
  return_qty?: number;
}

export interface PurchaseReturn {
  id: number;
  fiscal_year_id: number;
  return_number: string;
  original_invoice_id: number | null;
  original_purchase_number?: string | null;
  is_manual_reference: number;
  manual_reference_reason: string | null;
  date_ad: string;
  date_bs: string;
  supplier_account_id: number;
  supplier_name?: string;
  settlement_mode: 'DEBIT_NOTE' | 'REFUND';
  refund_account_id: number | null;
  reason: string;
  total_amount: number;
  status: 'POSTED' | 'CANCELLED';
  return_qty?: number;
}

export interface Voucher {
  id: number;
  fiscal_year_id: number;
  voucher_type: 'PAYMENT' | 'RECEIPT';
  voucher_number: string;
  date_ad: string;
  date_bs: string;
  party_account_id: number;
  party_name?: string;
  cash_bank_account_id: number;
  cash_bank_name?: string;
  amount: number;
  payment_method: string;
  reference_number: string | null;
  short_narration: string | null;
  long_narration: string | null;
  status: 'POSTED' | 'CANCELLED';
  allocated_total?: number;
  unallocatedAmount?: number;
}

export interface AuditLog {
  id: number;
  user_id: number | null;
  username?: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: string | null;
  ip_address: string | null;
  created_at: string;
}

export interface CalendarEvent {
  id: number;
  fiscal_year_id?: number | null;
  event_type: 'CHEQUE_REMINDER' | 'CUSTOM_EVENT' | 'PAYMENT_DUE' | 'TASK';
  title: string;
  description?: string | null;
  date_ad: string;
  date_bs: string;
  amount?: number;
  cheque_number?: string | null;
  bank_name?: string | null;
  party_account_id?: number | null;
  party_name?: string | null;
  party_phone?: string | null;
  status: 'PENDING' | 'CLEARED' | 'CANCELLED' | 'BOUNCED';
  related_document_type?: string | null;
  related_document_id?: number | null;
  created_at?: string;
  updated_at?: string;
}

export type FinancialNoteType = 'CREDIT_NOTE' | 'DEBIT_NOTE';

export interface FinancialNoteLine {
  id?: number;
  note_id?: number;
  lineNumber: number;
  line_number?: number;
  dcType: 'DR' | 'CR';
  dc_type?: 'DR' | 'CR';
  accountId: number;
  account_id?: number;
  account_name?: string;
  account_code?: string;
  group_name?: string;
  group_nature?: string;
  debitAmount: number;
  debit_amount?: number;
  creditAmount: number;
  credit_amount?: number;
  shortNarration?: string;
  short_narration?: string | null;
}

export interface FinancialNoteHistory {
  id: number;
  note_id: number;
  action: string;
  changed_by?: number;
  changed_by_name?: string;
  changes_summary?: string;
  created_at: string;
}

export interface FinancialNote {
  id: number;
  fiscal_year_id: number;
  note_type: FinancialNoteType;
  series: string;
  voucher_number: string;
  date_ad: string;
  date_bs: string;
  party_account_id?: number | null;
  party_name?: string | null;
  party_code?: string | null;
  party_phone?: string | null;
  party_address?: string | null;
  party_pan?: string | null;
  total_amount: number;
  related_document_type?: 'SALES_INVOICE' | 'PURCHASE_INVOICE' | 'NONE' | null;
  related_document_id?: number | null;
  related_document_number?: string | null;
  related_document_total?: number | null;
  narration?: string | null;
  status: 'POSTED' | 'CANCELLED';
  cancellation_reason?: string | null;
  line_count?: number;
  created_by?: number;
  created_by_name?: string;
  created_at: string;
  updated_at: string;
  lines?: FinancialNoteLine[];
  history?: FinancialNoteHistory[];
}

export interface SalesConfirmationTemplate {
  id?: number;
  name: string;
  language: 'en' | 'np' | 'mixed';
  is_default?: boolean | number;
  title: string;
  subject: string;
  greeting: string;
  body_paragraphs: string[];
  table_labels: {
    opening_balance: string;
    net_sales: string;
    closing_balance: string;
  };
  closing_message: string;
  signoff_text: string;
  signatory_label: string;
  seal_label: string;
  confirmation_footer_text?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface SalesConfirmation {
  id: number;
  confirmation_number: string;
  fiscal_year_id: number;
  fiscal_year_name?: string;
  account_id: number;
  account_code?: string;
  date_ad: string;
  date_bs: string;
  customer_name: string;
  customer_address?: string | null;
  customer_pan?: string | null;
  customer_phone?: string | null;
  opening_balance: number;
  opening_balance_type: 'DR' | 'CR';
  net_sales: number;
  closing_balance: number;
  closing_balance_type: 'DR' | 'CR';
  ledger_opening_balance: number;
  ledger_opening_balance_type: 'DR' | 'CR';
  ledger_net_sales: number;
  ledger_closing_balance: number;
  ledger_closing_balance_type: 'DR' | 'CR';
  is_manual_override: number | boolean;
  template_snapshot?: string;
  template?: SalesConfirmationTemplate;
  status: 'DRAFT' | 'SAVED' | 'SENT' | 'CONFIRMED' | 'DISPUTED';
  notes?: string | null;
  created_by?: number;
  created_by_name?: string;
  created_at: string;
  updated_at: string;
}

