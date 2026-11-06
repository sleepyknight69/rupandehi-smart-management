import path from 'path';
import fs from 'fs';
import { db, dbHelper } from '../db/connection';
import { runMigrations } from '../db/schema';
import { seedInitialData } from '../db/seed';

interface UnitJson {
  code: number;
  name: string;
  symbol: string;
}

interface AccountGroupJson {
  code: number;
  name: string;
  parent_code: number;
  parent_name: string;
  nature: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';
}

interface ItemGroupJson {
  code: number;
  name: string;
  parent_code: number;
  parent_name: string;
  description: string;
}

interface AccountJson {
  busy_code: number;
  code: string;
  name: string;
  print_name: string;
  group_code: number;
  group_name: string;
  nature: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';
  address: string;
  station: string;
  phone: string;
  mobile: string;
  contact_person: string;
  pan_number: string;
  email: string;
  whatsapp_number: string;
  country: string;
  opening_balance: number;
  opening_balance_type: 'DR' | 'CR';
}

interface ItemJson {
  busy_code: number;
  code: string;
  name: string;
  print_name: string;
  item_group_code: number;
  item_group_name: string;
  publisher: string;
  item_type: 'book' | 'stationery';
  unit_code: number;
  unit_symbol: string;
  purchase_price: number;
  selling_price: number;
  mrp: number;
  min_selling_price: number;
  tax_category: 'EXEMPT' | 'VAT_13';
  opening_qty: number;
  opening_value: number;
}

export async function importBusyMasters(): Promise<void> {
  console.log('--- Starting BUSY Masters Import ---');

  // Ensure database migrations and base seed exist
  await runMigrations();
  await seedInitialData();

  const candidateDirs = [
    path.resolve(__dirname, '../../../data/imported_masters'),
    path.resolve(__dirname, '../../data/imported_masters'),
    path.resolve(__dirname, '../data/imported_masters'),
    path.resolve(process.cwd(), 'data/imported_masters'),
    path.resolve(process.cwd(), 'server/data/imported_masters'),
    path.resolve(process.cwd(), '../data/imported_masters')
  ];

  let dataDir = candidateDirs.find(d => fs.existsSync(d) && fs.existsSync(path.join(d, 'items.json')));
  if (!dataDir) {
    throw new Error(`Imported masters data directory not found in candidate paths: ${candidateDirs.join(', ')}`);
  }
  console.log(`Using master data source: ${dataDir}`);

  const unitsData: UnitJson[] = JSON.parse(fs.readFileSync(path.join(dataDir, 'units.json'), 'utf8'));
  const accountGroupsData: AccountGroupJson[] = JSON.parse(fs.readFileSync(path.join(dataDir, 'account_groups.json'), 'utf8'));
  const itemGroupsData: ItemGroupJson[] = JSON.parse(fs.readFileSync(path.join(dataDir, 'item_groups.json'), 'utf8'));
  const accountsData: AccountJson[] = JSON.parse(fs.readFileSync(path.join(dataDir, 'accounts.json'), 'utf8'));
  const itemsData: ItemJson[] = JSON.parse(fs.readFileSync(path.join(dataDir, 'items.json'), 'utf8'));

  const now = new Date().toISOString();

  // All Fiscal Years
  const fiscalYears = await dbHelper.all('SELECT id, name FROM fiscal_years');
  console.log(`Configuring across ${fiscalYears.length} fiscal years...`);

  await dbHelper.transaction(async () => {
    // 0. Remove any old test transactions & non-busy dummy records
    console.log('Clearing old test transaction vouchers and invoices...');
    await db.exec('DELETE FROM stock_movements;');
    await db.exec('DELETE FROM sales_return_items;');
    await db.exec('DELETE FROM sales_returns;');
    await db.exec('DELETE FROM purchase_return_items;');
    await db.exec('DELETE FROM purchase_returns;');
    await db.exec('DELETE FROM sales_invoice_items;');
    await db.exec('DELETE FROM purchase_invoice_items;');
    await db.exec('DELETE FROM sales_invoices;');
    await db.exec('DELETE FROM purchase_invoices;');
    await db.exec('DELETE FROM voucher_allocations;');
    await db.exec('DELETE FROM vouchers;');
    await db.exec('DELETE FROM journal_entry_lines;');
    await db.exec('DELETE FROM journal_entries;');
    await db.exec('DELETE FROM financial_note_history;');
    await db.exec('DELETE FROM financial_note_lines;');
    await db.exec('DELETE FROM financial_notes;');
    await db.exec('DELETE FROM sales_confirmations;');
    await db.exec('DELETE FROM calendar_events;');

    // Remove old test items that are not in items.json
    const busyItemCodes = new Set(itemsData.map(i => i.code));
    const allDbItems = await dbHelper.all('SELECT id, code FROM items');
    for (const dbi of allDbItems) {
      if (!busyItemCodes.has(dbi.code)) {
        await db.exec(`DELETE FROM item_year_stocks WHERE item_id = ${dbi.id};`);
        await db.exec(`DELETE FROM items WHERE id = ${dbi.id};`);
      }
    }

    // Remove old dummy accounts that are not in accounts.json and not system
    const busyAccountCodes = new Set(accountsData.map(a => a.code));
    const allDbAccounts = await dbHelper.all('SELECT id, code, is_system FROM accounts');
    for (const dba of allDbAccounts) {
      if (!dba.is_system && !busyAccountCodes.has(dba.code)) {
        await db.exec(`DELETE FROM account_year_balances WHERE account_id = ${dba.id};`);
        await db.exec(`DELETE FROM accounts WHERE id = ${dba.id};`);
      }
    }

    // 1. Units
    console.log(`Importing ${unitsData.length} units...`);
    const unitSymbolMap = new Map<string, number>();
    const unitCodeMap = new Map<number, number>();

    for (const u of unitsData) {
      let existing = await dbHelper.get('SELECT id FROM units WHERE LOWER(name) = LOWER(?) OR LOWER(symbol) = LOWER(?)', [u.name, u.symbol]);
      let unitId: number;
      if (!existing) {
        const res = await dbHelper.run(
          'INSERT INTO units (name, symbol, is_active, created_at) VALUES (?, ?, 1, ?)',
          [u.name, u.symbol, now]
        );
        unitId = Number(res.lastInsertRowid);
      } else {
        unitId = existing.id;
      }
      unitSymbolMap.set(u.symbol.toLowerCase(), unitId);
      unitCodeMap.set(u.code, unitId);
    }

    const defaultUnitId = unitSymbolMap.get('pcs.') || unitSymbolMap.get('pcs') || 1;

    // 2. Account Groups
    console.log(`Importing ${accountGroupsData.length} account groups...`);
    const accGroupBusyMap = new Map<number, number>();

    // First insert root groups (parent_code === 0)
    for (const g of accountGroupsData.filter(x => x.parent_code === 0)) {
      let existing = await dbHelper.get('SELECT id FROM account_groups WHERE LOWER(name) = LOWER(?)', [g.name]);
      let grpId: number;
      if (!existing) {
        const res = await dbHelper.run(
          'INSERT INTO account_groups (name, parent_id, nature, is_system, is_active, created_at) VALUES (?, NULL, ?, 0, 1, ?)',
          [g.name, g.nature, now]
        );
        grpId = Number(res.lastInsertRowid);
      } else {
        grpId = existing.id;
        await dbHelper.run('UPDATE account_groups SET nature = ? WHERE id = ?', [g.nature, grpId]);
      }
      accGroupBusyMap.set(g.code, grpId);
    }

    // Next insert child groups
    for (const g of accountGroupsData.filter(x => x.parent_code !== 0)) {
      const parentDbId = accGroupBusyMap.get(g.parent_code) || null;
      let existing = await dbHelper.get('SELECT id FROM account_groups WHERE LOWER(name) = LOWER(?)', [g.name]);
      let grpId: number;
      if (!existing) {
        const res = await dbHelper.run(
          'INSERT INTO account_groups (name, parent_id, nature, is_system, is_active, created_at) VALUES (?, ?, ?, 0, 1, ?)',
          [g.name, parentDbId, g.nature, now]
        );
        grpId = Number(res.lastInsertRowid);
      } else {
        grpId = existing.id;
        await dbHelper.run('UPDATE account_groups SET parent_id = ?, nature = ? WHERE id = ?', [parentDbId, g.nature, grpId]);
      }
      accGroupBusyMap.set(g.code, grpId);
    }

    const sundryDebtorsGrp = (await dbHelper.get("SELECT id FROM account_groups WHERE name = 'Sundry Debtors'"))?.id || 1;

    // 3. Accounts
    console.log(`Importing ${accountsData.length} accounts...`);
    let accountsInserted = 0;
    let accountsUpdated = 0;

    for (const a of accountsData) {
      const groupId = accGroupBusyMap.get(a.group_code) || sundryDebtorsGrp;
      
      let fullAddr = a.address;
      if (a.station && !fullAddr.toLowerCase().includes(a.station.toLowerCase())) {
        fullAddr = fullAddr ? `${fullAddr}, ${a.station}` : a.station;
      }

      const existing = await dbHelper.get('SELECT id, is_system FROM accounts WHERE code = ? OR LOWER(name) = LOWER(?)', [a.code, a.name]);

      let accId: number;
      if (existing) {
        accId = existing.id;
        await dbHelper.run(
          `UPDATE accounts SET 
            code = ?, name = ?, alias = ?, print_name = ?, group_id = ?, address = ?, country = 'Nepal',
            contact_person = ?, phone = ?, whatsapp_number = ?, email = ?, pan_number = ?,
            is_active = 1, updated_at = ?
           WHERE id = ?`,
          [
            a.code,
            a.name,
            String(a.busy_code),
            a.print_name || a.name,
            groupId,
            fullAddr || null,
            a.contact_person || null,
            a.phone || a.mobile || null,
            a.whatsapp_number || a.mobile || null,
            a.email || null,
            a.pan_number || null,
            now,
            accId
          ]
        );
        accountsUpdated++;
      } else {
        const res = await dbHelper.run(
          `INSERT INTO accounts 
            (code, name, alias, print_name, group_id, address, country, contact_person, phone, whatsapp_number, email, pan_number, is_system, is_active, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 'Nepal', ?, ?, ?, ?, ?, 0, 1, ?, ?)`,
          [
            a.code,
            a.name,
            String(a.busy_code),
            a.print_name || a.name,
            groupId,
            fullAddr || null,
            a.contact_person || null,
            a.phone || a.mobile || null,
            a.whatsapp_number || a.mobile || null,
            a.email || null,
            a.pan_number || null,
            now,
            now
          ]
        );
        accId = Number(res.lastInsertRowid);
        accountsInserted++;
      }

      // Fresh opening balance: 0.00 across all fiscal years
      for (const fy of fiscalYears) {
        const existingBal = await dbHelper.get('SELECT id FROM account_year_balances WHERE account_id = ? AND fiscal_year_id = ?', [accId, fy.id]);
        if (!existingBal) {
          await dbHelper.run(
            "INSERT INTO account_year_balances (account_id, fiscal_year_id, opening_balance, opening_balance_type) VALUES (?, ?, 0.0, 'DR')",
            [accId, fy.id]
          );
        } else {
          await dbHelper.run(
            "UPDATE account_year_balances SET opening_balance = 0.0, opening_balance_type = 'DR' WHERE id = ?",
            [existingBal.id]
          );
        }
      }
    }
    console.log(`Accounts: ${accountsInserted} inserted, ${accountsUpdated} updated.`);

    // 4. Item Groups
    console.log(`Importing ${itemGroupsData.length} item groups...`);
    const itmGroupBusyMap = new Map<number, number>();

    for (const ig of itemGroupsData) {
      let existing = await dbHelper.get('SELECT id FROM item_groups WHERE LOWER(name) = LOWER(?)', [ig.name]);
      let igId: number;
      if (!existing) {
        const res = await dbHelper.run(
          'INSERT INTO item_groups (name, description, is_active, created_at) VALUES (?, ?, 1, ?)',
          [ig.name, ig.description || null, now]
        );
        igId = Number(res.lastInsertRowid);
      } else {
        igId = existing.id;
        await dbHelper.run('UPDATE item_groups SET description = ? WHERE id = ?', [ig.description || null, igId]);
      }
      itmGroupBusyMap.set(ig.code, igId);
    }

    const defaultItemGroupId = (await dbHelper.get("SELECT id FROM item_groups WHERE name = 'General'"))?.id ||
                              (await dbHelper.get('SELECT id FROM item_groups ORDER BY id ASC LIMIT 1'))?.id || 1;

    // 5. Items
    console.log(`Importing ${itemsData.length} items...`);
    let itemsInserted = 0;
    let itemsUpdated = 0;

    for (const itm of itemsData) {
      const itmGroupId = itmGroupBusyMap.get(itm.item_group_code) || defaultItemGroupId;
      const unitId = unitCodeMap.get(itm.unit_code) || defaultUnitId;

      const existing = await dbHelper.get('SELECT id FROM items WHERE code = ? OR LOWER(name) = LOWER(?)', [itm.code, itm.name]);

      let itmDbId: number;
      if (existing) {
        itmDbId = existing.id;
        await dbHelper.run(
          `UPDATE items SET 
            code = ?, name = ?, print_name = ?, item_type = 'book', item_group_id = ?, unit_id = ?,
            publisher = ?, purchase_price = ?, selling_price = ?, mrp = ?, min_selling_price = ?,
            tax_category = 'EXEMPT', is_active = 1, updated_at = ?
           WHERE id = ?`,
          [
            itm.code,
            itm.name,
            itm.print_name || itm.name,
            itmGroupId,
            unitId,
            itm.publisher || null,
            itm.purchase_price || 0.0,
            itm.selling_price || 0.0,
            itm.mrp || 0.0,
            itm.min_selling_price || 0.0,
            now,
            itmDbId
          ]
        );
        itemsUpdated++;
      } else {
        const res = await dbHelper.run(
          `INSERT INTO items 
            (code, name, print_name, item_type, item_group_id, unit_id, publisher, purchase_price, selling_price, mrp, min_selling_price, tax_category, is_active, created_at, updated_at)
           VALUES (?, ?, ?, 'book', ?, ?, ?, ?, ?, ?, ?, 'EXEMPT', 1, ?, ?)`,
          [
            itm.code,
            itm.name,
            itm.print_name || itm.name,
            itmGroupId,
            unitId,
            itm.publisher || null,
            itm.purchase_price || 0.0,
            itm.selling_price || 0.0,
            itm.mrp || 0.0,
            itm.min_selling_price || 0.0,
            now,
            now
          ]
        );
        itmDbId = Number(res.lastInsertRowid);
        itemsInserted++;
      }

      // Fresh opening stock: 0.00 across all fiscal years
      for (const fy of fiscalYears) {
        const existingStock = await dbHelper.get('SELECT id FROM item_year_stocks WHERE item_id = ? AND fiscal_year_id = ?', [itmDbId, fy.id]);
        if (!existingStock) {
          await dbHelper.run(
            'INSERT INTO item_year_stocks (item_id, fiscal_year_id, opening_qty, opening_value, opening_cost_per_unit) VALUES (?, ?, 0.0, 0.0, 0.0)',
            [itmDbId, fy.id]
          );
        } else {
          await dbHelper.run(
            'UPDATE item_year_stocks SET opening_qty = 0.0, opening_value = 0.0, opening_cost_per_unit = 0.0 WHERE id = ?',
            [existingStock.id]
          );
        }
      }
    }
    console.log(`Items: ${itemsInserted} inserted, ${itemsUpdated} updated.`);

    // Zero out any remaining balances on system accounts
    await dbHelper.run("UPDATE account_year_balances SET opening_balance = 0.0, opening_balance_type = 'DR'");
    await dbHelper.run('UPDATE item_year_stocks SET opening_qty = 0.0, opening_value = 0.0, opening_cost_per_unit = 0.0');
  });

  console.log('--- BUSY Masters Import Completed Successfully! ---');
}

// Allow direct CLI execution: tsx src/scripts/importBusyMasters.ts
if (require.main === module || process.argv[1]?.includes('importBusyMasters')) {
  importBusyMasters()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Import failed:', err);
      process.exit(1);
    });
}
