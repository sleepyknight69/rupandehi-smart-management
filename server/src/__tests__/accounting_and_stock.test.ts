import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { dbHelper, closeDatabase } from '../db/connection';
import { runMigrations } from '../db/schema';
import { seedInitialData } from '../db/seed';
import { AccountingService, roundMoney } from '../services/accounting';
import { InventoryService } from '../services/inventory';
import { adToBs, bsToAd, isValidBsDate, isDateInFiscalYear } from '../services/nepaliDate';
import { CarryForwardService } from '../services/carryForward';

describe('RSM Core Accounting & Inventory Engine Tests', () => {
  before(async () => {
    await runMigrations();
    await seedInitialData();
    await dbHelper.run('UPDATE business_settings SET allow_negative_stock = 0 WHERE id = 1');
  });

  after(async () => {
    await closeDatabase();
  });

  describe('1. Bikram Sambat Date Conversion & Month Validation', () => {
    it('accurately validates BS months and variable lengths', () => {
      // Ashadh 32 in 2083 is valid
      assert.strictEqual(isValidBsDate('2083-03-32'), true);
      // Shrawan 32 in 2083 is invalid (Shrawan has 31 days)
      assert.strictEqual(isValidBsDate('2083-04-32'), false);
      // Month 13 is invalid
      assert.strictEqual(isValidBsDate('2083-13-01'), false);
      // Day 0 is invalid
      assert.strictEqual(isValidBsDate('2083-01-00'), false);
    });

    it('accurately converts between AD and BS (exact roundtrip)', () => {
      const bs = '2083-03-32';
      const ad = bsToAd(bs);
      assert.strictEqual(ad, '2026-07-16');
      const convertedBack = adToBs(ad);
      assert.strictEqual(convertedBack, '2083-03-32'); // Exact round-trip preservation
    });

    it('validates transaction dates against fiscal year boundaries', async () => {
      const fy = await dbHelper.get('SELECT * FROM fiscal_years WHERE name = ?', ['2082/83 BS']);
      assert.ok(fy);
      assert.strictEqual(isDateInFiscalYear('2025-08-01', fy.start_date_ad, fy.end_date_ad), true);
      assert.strictEqual(isDateInFiscalYear('2024-01-01', fy.start_date_ad, fy.end_date_ad), false);
    });
  });

  describe('2. Double-Entry Accounting Balances', () => {
    it('enforces Debits === Credits for every posted journal entry', async () => {
      const fy = await dbHelper.get('SELECT id FROM fiscal_years LIMIT 1');
      const cashAcc = await AccountingService.getSystemAccountId('ACC-CASH');
      const salesAcc = await AccountingService.getSystemAccountId('ACC-SALES');

      const entryId = await AccountingService.postJournalEntry({
        fiscalYearId: fy.id,
        entryNumber: 'TEST-JRN-001',
        dateAd: '2025-08-15',
        dateBs: '2082-04-30',
        referenceType: 'OPENING_BALANCE',
        referenceId: 999,
        narration: 'Test balanced entry',
        lines: [
          { accountId: cashAcc, debit: 5000, credit: 0 },
          { accountId: salesAcc, debit: 0, credit: 5000 }
        ]
      });

      assert.ok(entryId > 0);

      const entry = await dbHelper.get('SELECT total_debit, total_credit FROM journal_entries WHERE id = ?', [entryId]);
      assert.strictEqual(entry.total_debit, 5000);
      assert.strictEqual(entry.total_credit, 5000);
    });

    it('rejects unbalanced entries exceeding fractional rounding', async () => {
      const fy = await dbHelper.get('SELECT id FROM fiscal_years LIMIT 1');
      const cashAcc = await AccountingService.getSystemAccountId('ACC-CASH');
      const salesAcc = await AccountingService.getSystemAccountId('ACC-SALES');

      await assert.rejects(async () => {
        await AccountingService.postJournalEntry({
          fiscalYearId: fy.id,
          entryNumber: 'TEST-UNBALANCED',
          dateAd: '2025-08-15',
          dateBs: '2082-04-30',
          referenceType: 'OPENING_BALANCE',
          referenceId: 998,
          lines: [
            { accountId: cashAcc, debit: 5000, credit: 0 },
            { accountId: salesAcc, debit: 0, credit: 4000 } // NPR 1000 mismatch!
          ]
        });
      }, /unbalanced error/);
    });
  });

  describe('3. Perpetual Weighted Average Cost (WAC) & Negative Stock Prevention', () => {
    it('calculates weighted average cost on inward purchases', async () => {
      const fy = await dbHelper.get('SELECT id FROM fiscal_years LIMIT 1');
      const unit = await dbHelper.get('SELECT id FROM units LIMIT 1');
      const grp = await dbHelper.get('SELECT id FROM item_groups LIMIT 1');

      const itemCode = `TEST-BOOK-${Date.now()}`;
      // Create test item
      const itemRes = await dbHelper.run(
        `INSERT INTO items (code, name, item_type, item_group_id, unit_id, purchase_price, selling_price, mrp, created_at, updated_at)
         VALUES (?, 'Physics Grade 11', 'book', ?, ?, 200, 300, 320, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        [itemCode, grp.id, unit.id]
      );
      const itemId = Number(itemRes.lastInsertRowid);

      // Inward 1: 10 units @ NPR 100 = NPR 1000 (avg = 100)
      await InventoryService.recordMovement({
        fiscalYearId: fy.id,
        itemId,
        dateAd: '2025-08-01',
        dateBs: '2082-04-16',
        movementType: 'PURCHASE',
        referenceType: 'PURCHASE_INVOICE',
        referenceId: 101,
        quantityChange: 10,
        unitCost: 100
      });

      let stock = await InventoryService.getItemStock(itemId, fy.id);
      assert.strictEqual(stock.currentQty, 10);
      assert.strictEqual(stock.avgCost, 100);
      assert.strictEqual(stock.currentValue, 1000);

      // Inward 2: 10 units @ NPR 200 = NPR 2000
      // Pool = 1000 + 2000 = 3000 for 20 units -> WAC = NPR 150
      await InventoryService.recordMovement({
        fiscalYearId: fy.id,
        itemId,
        dateAd: '2025-08-05',
        dateBs: '2082-04-20',
        movementType: 'PURCHASE',
        referenceType: 'PURCHASE_INVOICE',
        referenceId: 102,
        quantityChange: 10,
        unitCost: 200
      });

      stock = await InventoryService.getItemStock(itemId, fy.id);
      assert.strictEqual(stock.currentQty, 20);
      assert.strictEqual(stock.avgCost, 150);
      assert.strictEqual(stock.currentValue, 3000);

      // Outward 1: Sell 5 units -> remaining = 15 units, avg cost remains 150
      await InventoryService.recordMovement({
        fiscalYearId: fy.id,
        itemId,
        dateAd: '2025-08-10',
        dateBs: '2082-04-25',
        movementType: 'SALE',
        referenceType: 'SALES_INVOICE',
        referenceId: 201,
        quantityChange: -5,
        unitCost: 150
      });

      stock = await InventoryService.getItemStock(itemId, fy.id);
      assert.strictEqual(stock.currentQty, 15);
      assert.strictEqual(stock.avgCost, 150);
      assert.strictEqual(stock.currentValue, 2250);
    });

    it('blocks negative stock by default with actionable error message', async () => {
      await dbHelper.run('UPDATE business_settings SET allow_negative_stock = 0 WHERE id = 1');
      const fy = await dbHelper.get('SELECT id FROM fiscal_years LIMIT 1');
      const item = await dbHelper.get('SELECT id, name, code FROM items WHERE code LIKE ? ORDER BY id DESC LIMIT 1', ['TEST-BOOK-%']);

      // Attempt to sell 50 units when only 15 exist
      await assert.rejects(async () => {
        await InventoryService.recordMovement({
          fiscalYearId: fy.id,
          itemId: item.id,
          dateAd: '2025-08-12',
          dateBs: '2082-04-27',
          movementType: 'SALE',
          referenceType: 'SALES_INVOICE',
          referenceId: 202,
          quantityChange: -50,
          unitCost: 150
        });
      }, /Insufficient stock for item/);
      await dbHelper.run('UPDATE business_settings SET allow_negative_stock = 1 WHERE id = 1');
    });
  });

  describe('4. Fiscal Year Carry-Forward & Reopen Audit', () => {
    it('generates a preview and carries forward closing balances & stock to next year', async () => {
      await dbHelper.run('DELETE FROM fiscal_year_carry_forwards');
      const fy1 = await dbHelper.get('SELECT id FROM fiscal_years WHERE name = ?', ['2082/83 BS']);
      const fy2 = await dbHelper.get('SELECT id FROM fiscal_years WHERE name = ?', ['2083/84 BS']);

      const preview = await CarryForwardService.preview(fy1.id, fy2.id);
      assert.ok(preview);
      assert.strictEqual(preview.fromYear.name, '2082/83 BS');
      assert.strictEqual(preview.toYear.name, '2083/84 BS');

      // Execute carry forward
      const result = await CarryForwardService.execute(fy1.id, fy2.id, 1, false);
      assert.ok(result);

      // Duplicate carry-forward without reconcile must fail
      await assert.rejects(async () => {
        await CarryForwardService.execute(fy1.id, fy2.id, 1, false);
      }, /already been performed/);

      // Reconcile with forceReconcile = true should succeed
      const recResult = await CarryForwardService.execute(fy1.id, fy2.id, 1, true);
      assert.ok(recResult);
    });
  });
});
