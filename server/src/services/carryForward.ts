import { dbHelper } from '../db/connection';
import { AccountingService, roundMoney } from './accounting';
import { InventoryService } from './inventory';

export class CarryForwardService {
  /**
   * Generate preview of carry-forward balances and stock from one year to the next
   */
  static async preview(fromFyId: number, toFyId: number): Promise<{
    fromYear: any;
    toYear: any;
    accounts: Array<{
      accountId: number;
      code: string;
      name: string;
      groupName: string;
      closingBalance: number;
      closingBalanceType: 'DR' | 'CR';
    }>;
    items: Array<{
      itemId: number;
      code: string;
      name: string;
      unitName: string;
      closingQty: number;
      avgCost: number;
      closingValue: number;
    }>;
    existingCarryForward: any;
  }> {
    const fromYear = await dbHelper.get('SELECT * FROM fiscal_years WHERE id = ?', [fromFyId]);
    const toYear = await dbHelper.get('SELECT * FROM fiscal_years WHERE id = ?', [toFyId]);
    if (!fromYear || !toYear) {
      throw new Error('Invalid fiscal year IDs provided.');
    }

    const existingCarryForward = await dbHelper.get(
      'SELECT * FROM fiscal_year_carry_forwards WHERE from_fiscal_year_id = ? AND to_fiscal_year_id = ?',
      [fromFyId, toFyId]
    );

    // 1. Calculate closing balance for all active accounts
    const allAccounts = await dbHelper.all(
      `SELECT a.id, a.code, a.name, ag.name as group_name 
       FROM accounts a 
       JOIN account_groups ag ON a.group_id = ag.id 
       WHERE a.is_active = 1
       ORDER BY ag.nature, a.name`
    );

    const accountPreviews = [];
    for (const acc of allAccounts) {
      const bal = await AccountingService.getAccountBalance(acc.id, fromFyId);
      if (bal.balance > 0) {
        accountPreviews.push({
          accountId: acc.id,
          code: acc.code,
          name: acc.name,
          groupName: acc.group_name,
          closingBalance: bal.balance,
          closingBalanceType: bal.balanceType
        });
      }
    }

    // 2. Calculate closing stock for all active items
    const allItems = await dbHelper.all(
      `SELECT i.id, i.code, i.name, u.symbol as unit_name 
       FROM items i 
       JOIN units u ON i.unit_id = u.id 
       WHERE i.is_active = 1
       ORDER BY i.name`
    );

    const itemPreviews = [];
    const stockMap = await InventoryService.getAllItemsStock(fromFyId);
    for (const item of allItems) {
      const stock = stockMap.get(item.id) || { currentQty: 0, currentValue: 0, avgCost: 0 };
      if (stock.currentQty !== 0 || stock.currentValue !== 0) {
        itemPreviews.push({
          itemId: item.id,
          code: item.code,
          name: item.name,
          unitName: item.unit_name,
          closingQty: stock.currentQty,
          avgCost: stock.avgCost,
          closingValue: stock.currentValue
        });
      }
    }

    return {
      fromYear,
      toYear,
      accounts: accountPreviews,
      items: itemPreviews,
      existingCarryForward
    };
  }

  /**
   * Execute or Reconcile Carry-Forward atomically
   */
  static async execute(fromFyId: number, toFyId: number, userId: number, forceReconcile = false): Promise<{
    accountsCarried: number;
    itemsCarried: number;
  }> {
    const fromYear = await dbHelper.get('SELECT * FROM fiscal_years WHERE id = ?', [fromFyId]);
    const toYear = await dbHelper.get('SELECT * FROM fiscal_years WHERE id = ?', [toFyId]);
    if (!fromYear || !toYear) throw new Error('Invalid fiscal year IDs.');

    if (toYear.is_closed) {
      throw new Error(`Target fiscal year '${toYear.name}' is closed. Closed years reject modifications.`);
    }

    const existing = await dbHelper.get(
      'SELECT id, is_stale FROM fiscal_year_carry_forwards WHERE from_fiscal_year_id = ? AND to_fiscal_year_id = ?',
      [fromFyId, toFyId]
    );

    if (existing && !forceReconcile) {
      throw new Error(
        `Carry-forward has already been performed from '${fromYear.name}' to '${toYear.name}'. Use reconciliation if adjustments are needed.`
      );
    }

    const preview = await this.preview(fromFyId, toFyId);

    return await dbHelper.transaction(async () => {
      // 1. Update account year balances for toFyId
      for (const acc of preview.accounts) {
        const row = await dbHelper.get(
          'SELECT id FROM account_year_balances WHERE account_id = ? AND fiscal_year_id = ?',
          [acc.accountId, toFyId]
        );
        if (row) {
          await dbHelper.run(
            `UPDATE account_year_balances 
             SET opening_balance = ?, opening_balance_type = ? 
             WHERE id = ?`,
            [acc.closingBalance, acc.closingBalanceType, row.id]
          );
        } else {
          await dbHelper.run(
            `INSERT INTO account_year_balances (account_id, fiscal_year_id, opening_balance, opening_balance_type)
             VALUES (?, ?, ?, ?)`,
            [acc.accountId, toFyId, acc.closingBalance, acc.closingBalanceType]
          );
        }
      }

      // 2. Update item opening stocks for toFyId
      for (const item of preview.items) {
        const row = await dbHelper.get(
          'SELECT id FROM item_year_stocks WHERE item_id = ? AND fiscal_year_id = ?',
          [item.itemId, toFyId]
        );
        if (row) {
          await dbHelper.run(
            `UPDATE item_year_stocks 
             SET opening_qty = ?, opening_value = ?, opening_cost_per_unit = ? 
             WHERE id = ?`,
            [item.closingQty, item.closingValue, item.avgCost, row.id]
          );
        } else {
          await dbHelper.run(
            `INSERT INTO item_year_stocks (item_id, fiscal_year_id, opening_qty, opening_value, opening_cost_per_unit)
             VALUES (?, ?, ?, ?, ?)`,
            [item.itemId, toFyId, item.closingQty, item.closingValue, item.avgCost]
          );
        }
      }

      // 3. Record or update carry-forward history
      const now = new Date().toISOString();
      const summaryJson = JSON.stringify({
        accountsCount: preview.accounts.length,
        itemsCount: preview.items.length,
        reconciled: Boolean(forceReconcile)
      });

      if (existing) {
        await dbHelper.run(
          `UPDATE fiscal_year_carry_forwards 
           SET carried_at = ?, carried_by = ?, status = 'RECONCILED', is_stale = 0, summary_json = ? 
           WHERE id = ?`,
          [now, userId, summaryJson, existing.id]
        );
      } else {
        await dbHelper.run(
          `INSERT INTO fiscal_year_carry_forwards 
           (from_fiscal_year_id, to_fiscal_year_id, carried_at, carried_by, status, is_stale, summary_json)
           VALUES (?, ?, ?, ?, 'COMPLETED', 0, ?)`,
          [fromFyId, toFyId, now, userId, summaryJson]
        );
      }

      // 4. Audit Log
      await dbHelper.run(
        `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, created_at)
         VALUES (?, 'CARRY_FORWARD', 'FISCAL_YEAR', ?, ?, ?)`,
        [
          userId,
          String(toFyId),
          JSON.stringify({ fromYear: fromYear.name, toYear: toYear.name, forceReconcile }),
          now
        ]
      );

      return {
        accountsCarried: preview.accounts.length,
        itemsCarried: preview.items.length
      };
    });
  }
}
