const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

console.log('--- Restoring Previous Accounts, Items & Transactions ---');

// 1. Read dump from dc357a9
const dumpPath = path.resolve(process.cwd(), 'dc357a9_dump.json');
if (!fs.existsSync(dumpPath)) {
  console.error('Error: dc357a9_dump.json not found!');
  process.exit(1);
}
const dump = JSON.parse(fs.readFileSync(dumpPath, 'utf8'));

// 2. Backup current database
const dbPath = path.resolve(process.cwd(), 'server/data/rsm.db');
const backupPath = path.resolve(process.cwd(), 'server/data/rsm.db.bak');
fs.copyFileSync(dbPath, backupPath);
console.log(`Database backed up to ${backupPath}`);

const db = new DatabaseSync(dbPath);
db.exec('PRAGMA foreign_keys = OFF;');

// Helper function to insert if not exists
function insertRows(table, rows) {
  if (!rows || rows.length === 0) return 0;
  let count = 0;
  for (const row of rows) {
    const existing = db.prepare(`SELECT id FROM ${table} WHERE id = ?`).get(row.id);
    if (!existing) {
      const keys = Object.keys(row);
      const cols = keys.join(', ');
      const placeholders = keys.map(() => '?').join(', ');
      const values = keys.map(k => row[k]);
      try {
        db.prepare(`INSERT INTO ${table} (${cols}) VALUES (${placeholders})`).run(...values);
        count++;
      } catch (e) {
        if (table === 'accounts' && row.id === 14) {
          try {
            db.prepare(`INSERT INTO accounts (${cols}) VALUES (${placeholders})`).run(
              row.id,
              row.code,
              'Bahumukhi Pustak Pasal , Bhairahawa (ACC-0474)',
              row.alias,
              row.print_name,
              row.group_id,
              row.address,
              row.country,
              row.contact_person,
              row.phone,
              row.whatsapp_number,
              row.email,
              row.pan_number,
              row.bank_name,
              row.bank_account_number,
              row.notes,
              row.is_system,
              row.is_active,
              row.created_at,
              row.updated_at
            );
            count++;
          } catch (e2) {
            console.warn(`Retry account 14 failed:`, e2.message);
          }
        } else {
          console.warn(`Warning inserting into ${table} (id ${row.id}):`, e.message);
        }
      }
    }
  }
  return count;
}

// 3. Restore Accounts
const accountsToRestore = dump.accounts.filter(a => [12, 13, 14, 16, 17, 18, 19].includes(a.id));
const restoredAccs = insertRows('accounts', accountsToRestore);
console.log(`Accounts restored: ${restoredAccs}`);

// 4. Restore Items
const itemsToRestore = dump.items.filter(i => i.id <= 17);
const restoredItems = insertRows('items', itemsToRestore);
console.log(`Items restored: ${restoredItems}`);

// 5. Restore Account Year Balances
const accBalToRestore = dump.account_year_balances.filter(b => [1, 3, 12, 13, 14, 16, 17, 18, 19].includes(b.account_id));
let restoredAccBal = 0;
for (const b of accBalToRestore) {
  const existing = db.prepare('SELECT id FROM account_year_balances WHERE account_id = ? AND fiscal_year_id = ?').get(b.account_id, b.fiscal_year_id);
  if (!existing) {
    try {
      const keys = Object.keys(b);
      db.prepare(`INSERT INTO account_year_balances (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`).run(...keys.map(k => b[k]));
      restoredAccBal++;
    } catch (e) {
      console.warn(`Warning inserting account_year_balances (id ${b.id}):`, e.message);
    }
  } else {
    // If current balance is 0 and dump has non-zero opening balance, restore it
    if (b.opening_balance !== 0) {
      db.prepare('UPDATE account_year_balances SET opening_balance = ?, opening_balance_type = ? WHERE id = ?')
        .run(b.opening_balance, b.opening_balance_type, existing.id);
      restoredAccBal++;
    }
  }
}
console.log(`Account year balances restored/updated: ${restoredAccBal}`);

// 6. Restore Item Year Stocks
const itemStockToRestore = dump.item_year_stocks.filter(s => s.item_id <= 17);
let restoredItemStocks = 0;
for (const s of itemStockToRestore) {
  const existing = db.prepare('SELECT id FROM item_year_stocks WHERE item_id = ? AND fiscal_year_id = ?').get(s.item_id, s.fiscal_year_id);
  if (!existing) {
    const keys = Object.keys(s);
    db.prepare(`INSERT INTO item_year_stocks (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`).run(...keys.map(k => s[k]));
    restoredItemStocks++;
  } else {
    if (s.opening_qty !== 0) {
      db.prepare('UPDATE item_year_stocks SET opening_qty = ?, opening_value = ?, opening_cost_per_unit = ? WHERE id = ?')
        .run(s.opening_qty, s.opening_value, s.opening_cost_per_unit, existing.id);
      restoredItemStocks++;
    }
  }
}
console.log(`Item year stocks restored/updated: ${restoredItemStocks}`);

// 7. Restore Transactions: Sales Invoices, Items, Purchase Invoices, Items, Vouchers
const restoredSales = insertRows('sales_invoices', dump.sales_invoices);
console.log(`Sales invoices restored: ${restoredSales}`);

const restoredSalesItems = insertRows('sales_invoice_items', dump.sales_invoice_items);
console.log(`Sales invoice line items restored: ${restoredSalesItems}`);

const restoredPurchases = insertRows('purchase_invoices', dump.purchase_invoices);
console.log(`Purchase invoices restored: ${restoredPurchases}`);

const restoredPurchaseItems = insertRows('purchase_invoice_items', dump.purchase_invoice_items);
console.log(`Purchase invoice line items restored: ${restoredPurchaseItems}`);

const restoredVouchers = insertRows('vouchers', dump.vouchers);
console.log(`Vouchers restored: ${restoredVouchers}`);

const restoredStockMov = insertRows('stock_movements', dump.stock_movements);
console.log(`Stock movements restored: ${restoredStockMov}`);

const restoredJournals = insertRows('journal_entries', dump.journal_entries);
console.log(`Journal entries restored: ${restoredJournals}`);

const restoredJournalLines = insertRows('journal_entry_lines', dump.journal_entry_lines);
console.log(`Journal entry lines restored: ${restoredJournalLines}`);

db.close();

// 8. Now update data/imported_masters/accounts.json and accounts.csv
const accountsJsonPath = path.resolve(process.cwd(), 'data/imported_masters/accounts.json');
const accountsCsvPath = path.resolve(process.cwd(), 'data/imported_masters/accounts.csv');
const accountsData = JSON.parse(fs.readFileSync(accountsJsonPath, 'utf8'));

const accountsToAdd = [
  {
    busy_code: 2145,
    code: 'ACC-2145',
    name: 'Lumbini Pustak Pasal',
    print_name: 'Lumbini Pustak Pasal',
    group_code: 116,
    group_name: 'Sundry Debtors',
    nature: 'ASSET',
    address: 'Butwal',
    station: 'Butwal',
    phone: '',
    mobile: '',
    contact_person: '',
    pan_number: '',
    email: '',
    whatsapp_number: '',
    country: 'Nepal',
    opening_balance: 25000,
    opening_balance_type: 'DR'
  },
  {
    busy_code: 3742,
    code: 'ACC-3742',
    name: 'Tilottama Books',
    print_name: 'Tillottama books',
    group_code: 116,
    group_name: 'Sundry Debtors',
    nature: 'ASSET',
    address: 'Tilottama, Rupandehi',
    station: 'Tilottama',
    phone: '',
    mobile: '',
    contact_person: '',
    pan_number: '',
    email: '',
    whatsapp_number: '',
    country: 'Nepal',
    opening_balance: 0,
    opening_balance_type: 'DR'
  },
  {
    busy_code: 474,
    code: 'CUST-0474',
    name: 'Bahumukhi Pustak Pasal , Bhairahawa',
    print_name: 'Bahumukhi Pustak Pasal , Bhairahawa',
    group_code: 116,
    group_name: 'Sundry Debtors',
    nature: 'ASSET',
    address: 'Bhairahawa',
    station: 'Bhairahawa',
    phone: '',
    mobile: '',
    contact_person: '',
    pan_number: '',
    email: '',
    whatsapp_number: '',
    country: 'Nepal',
    opening_balance: 0,
    opening_balance_type: 'DR'
  },
  {
    busy_code: 993460,
    code: 'ACC-993460',
    name: 'Bahumukhi Pustak Pasal, Bhairahawa',
    print_name: 'Bahumukhi Pustak Pasal, Bhairahawa',
    group_code: 116,
    group_name: 'Sundry Debtors',
    nature: 'ASSET',
    address: 'Bhairahawa',
    station: 'Bhairahawa',
    phone: '',
    mobile: '',
    contact_person: '',
    pan_number: '',
    email: '',
    whatsapp_number: '',
    country: 'Nepal',
    opening_balance: 26001,
    opening_balance_type: 'DR'
  },
  {
    busy_code: 86374,
    code: 'ACC-86374',
    name: 'Dreamland Publication',
    print_name: 'Dreamland Publication',
    group_code: 117,
    group_name: 'Sundry Creditors',
    nature: 'LIABILITY',
    address: 'Kathmandu',
    station: 'Kathmandu',
    phone: '',
    mobile: '',
    contact_person: '',
    pan_number: '',
    email: '',
    whatsapp_number: '',
    country: 'Nepal',
    opening_balance: 790000,
    opening_balance_type: 'CR'
  },
  {
    busy_code: 60959,
    code: 'ACC-60959',
    name: 'Nepal Bank',
    print_name: 'Nepal Bank',
    group_code: 112,
    group_name: 'Bank Accounts',
    nature: 'ASSET',
    address: 'Butwal',
    station: 'Butwal',
    phone: '',
    mobile: '',
    contact_person: '',
    pan_number: '',
    email: '',
    whatsapp_number: '',
    country: 'Nepal',
    opening_balance: 0,
    opening_balance_type: 'DR'
  },
  {
    busy_code: 22946,
    code: 'ACC-22946',
    name: 'Everest Bank',
    print_name: 'Everest Bank',
    group_code: 112,
    group_name: 'Bank Accounts',
    nature: 'ASSET',
    address: 'Butwal',
    station: 'Butwal',
    phone: '',
    mobile: '',
    contact_person: '',
    pan_number: '',
    email: '',
    whatsapp_number: '',
    country: 'Nepal',
    opening_balance: 0,
    opening_balance_type: 'DR'
  }
];

for (const a of accountsToAdd) {
  if (!accountsData.some(x => x.code === a.code)) {
    accountsData.push(a);
  }
}
fs.writeFileSync(accountsJsonPath, JSON.stringify(accountsData, null, 2));

// Regenerate accounts.csv
const accHeaders = ['busy_code','code','name','print_name','group_code','group_name','nature','address','station','phone','mobile','contact_person','pan_number','email','whatsapp_number','country','opening_balance','opening_balance_type'];
const accCsvLines = [accHeaders.join(',')];
for (const a of accountsData) {
  const line = accHeaders.map(h => {
    let val = (a[h] !== undefined && a[h] !== null) ? String(a[h]) : '';
    if (val.includes(',') || val.includes('"') || val.includes('\n')) {
      val = `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  }).join(',');
  accCsvLines.push(line);
}
fs.writeFileSync(accountsCsvPath, accCsvLines.join('\n'));
console.log(`accounts.json and accounts.csv updated (total accounts: ${accountsData.length})`);

// 9. Update data/imported_masters/items.json and items.csv
const itemsJsonPath = path.resolve(process.cwd(), 'data/imported_masters/items.json');
const itemsCsvPath = path.resolve(process.cwd(), 'data/imported_masters/items.csv');
const itemsData = JSON.parse(fs.readFileSync(itemsJsonPath, 'utf8'));

const itemsToAdd = [
  {
    busy_code: 9001,
    code: 'TEST-BOOK-1',
    name: 'Physics Grade 11',
    print_name: 'Physics Grade 11',
    item_group_code: 1185,
    item_group_name: 'School Textbooks',
    publisher: 'Heritage',
    item_type: 'book',
    unit_code: 1093,
    unit_symbol: 'Pcs.',
    purchase_price: 200,
    selling_price: 300,
    mrp: 320,
    min_selling_price: 0,
    tax_category: 'EXEMPT',
    opening_qty: 15,
    opening_value: 2250
  },
  {
    busy_code: 57286,
    code: 'ITM-57286',
    name: 'Pioneer Chemistry',
    print_name: 'Pioneer Chemistry',
    item_group_code: 1185,
    item_group_name: 'School Textbooks',
    publisher: 'Pioneer',
    item_type: 'book',
    unit_code: 1093,
    unit_symbol: 'Pcs.',
    purchase_price: 0,
    selling_price: 0,
    mrp: 0,
    min_selling_price: 0,
    tax_category: 'EXEMPT',
    opening_qty: 0,
    opening_value: 0
  },
  {
    busy_code: 61516,
    code: 'ITM-61516',
    name: 'pio bio',
    print_name: 'pio bio',
    item_group_code: 1185,
    item_group_name: 'School Textbooks',
    publisher: 'Pioneer',
    item_type: 'book',
    unit_code: 1093,
    unit_symbol: 'Pcs.',
    purchase_price: 813,
    selling_price: 813,
    mrp: 813,
    min_selling_price: 0,
    tax_category: 'EXEMPT',
    opening_qty: 0,
    opening_value: 0
  },
  {
    busy_code: 70567,
    code: 'ITM-70567',
    name: 'Pioneer Biology - 11',
    print_name: 'Pioneer Biology - 11',
    item_group_code: 1185,
    item_group_name: 'School Textbooks',
    publisher: 'Pioneer',
    item_type: 'book',
    unit_code: 1093,
    unit_symbol: 'Pcs.',
    purchase_price: 845,
    selling_price: 845,
    mrp: 845,
    min_selling_price: 0,
    tax_category: 'EXEMPT',
    opening_qty: 0,
    opening_value: 0
  }
];

for (const itm of itemsToAdd) {
  if (!itemsData.some(x => x.code === itm.code)) {
    itemsData.push(itm);
  }
}
fs.writeFileSync(itemsJsonPath, JSON.stringify(itemsData, null, 2));

// Regenerate items.csv
const itmHeaders = ['busy_code','code','name','print_name','item_group_code','item_group_name','publisher','item_type','unit_code','unit_symbol','purchase_price','selling_price','mrp','min_selling_price','tax_category','opening_qty','opening_value'];
const itmCsvLines = [itmHeaders.join(',')];
for (const itm of itemsData) {
  const line = itmHeaders.map(h => {
    let val = (itm[h] !== undefined && itm[h] !== null) ? String(itm[h]) : '';
    if (val.includes(',') || val.includes('"') || val.includes('\n')) {
      val = `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  }).join(',');
  itmCsvLines.push(line);
}
fs.writeFileSync(itemsCsvPath, itmCsvLines.join('\n'));
console.log(`items.json and items.csv updated (total items: ${itemsData.length})`);

// 10. Copy files to server/data/imported_masters
const serverDir = path.resolve(process.cwd(), 'server/data/imported_masters');
if (fs.existsSync(serverDir)) {
  fs.copyFileSync(accountsJsonPath, path.join(serverDir, 'accounts.json'));
  fs.copyFileSync(accountsCsvPath, path.join(serverDir, 'accounts.csv'));
  fs.copyFileSync(itemsJsonPath, path.join(serverDir, 'items.json'));
  fs.copyFileSync(itemsCsvPath, path.join(serverDir, 'items.csv'));
  console.log('Mirrored to server/data/imported_masters successfully.');
}

console.log('=== All Previous Masters, Invoices, Vouchers and Balances Restored! ===');
