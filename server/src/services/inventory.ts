import { dbHelper } from '../db/connection';
import { roundMoney } from './accounting';

export interface RecordMovementInput {
  fiscalYearId: number;
  itemId: number;
  dateAd: string;
  dateBs: string;
  movementType: 'OPENING' | 'PURCHASE' | 'PURCHASE_RETURN' | 'SALE' | 'SALE_RETURN' | 'CORRECTION' | 'CANCELLATION';
  referenceType: 'SALES_INVOICE' | 'PURCHASE_INVOICE' | 'SALES_RETURN' | 'PURCHASE_RETURN' | 'OPENING_STOCK';
  referenceId?: number;
  quantityChange: number; // positive = inward, negative = outward
  unitCost: number;
}

export class InventoryService {
  /**
   * Get current stock and weighted average cost for an item in a fiscal year
   */
  static async getItemStock(itemId: number, fiscalYearId: number): Promise<{
    openingQty: number;
    openingValue: number;
    openingCostPerUnit: number;
    inwardQty: number;
    inwardValue: number;
    outwardQty: number;
    outwardValue: number;
    currentQty: number;
    currentValue: number;
    avgCost: number;
  }> {
    // 1. Get Opening stock from item_year_stocks
    const op = await dbHelper.get(
      'SELECT opening_qty, opening_value, opening_cost_per_unit FROM item_year_stocks WHERE item_id = ? AND fiscal_year_id = ?',
      [itemId, fiscalYearId]
    );

    const openingQty = op ? op.opening_qty : 0;
    const openingValue = op ? roundMoney(op.opening_value) : 0;
    const openingCostPerUnit = op ? op.opening_cost_per_unit : 0;

    // 2. Fetch movements in chronological order
    const movements = await dbHelper.all(
      `SELECT quantity_change, unit_cost, total_cost 
       FROM stock_movements 
       WHERE item_id = ? AND fiscal_year_id = ?
       ORDER BY date_ad ASC, id ASC`,
      [itemId, fiscalYearId]
    );

    let runningQty = openingQty;
    let runningVal = openingValue;
    let runningAvg = runningQty > 0 ? runningVal / runningQty : openingCostPerUnit;

    let inwardQty = 0;
    let inwardValue = 0;
    let outwardQty = 0;
    let outwardValue = 0;

    for (const m of movements) {
      if (m.quantity_change > 0) {
        // Inward
        inwardQty += m.quantity_change;
        inwardValue += m.total_cost;
        const newQty = runningQty + m.quantity_change;
        const newVal = (runningQty * runningAvg) + m.total_cost;
        runningQty = newQty;
        runningVal = newVal;
        runningAvg = runningQty > 0 ? runningVal / runningQty : m.unit_cost;
      } else {
        // Outward
        const outQty = Math.abs(m.quantity_change);
        outwardQty += outQty;
        const outCost = outQty * runningAvg;
        outwardValue += outCost;
        runningQty = runningQty - outQty;
        runningVal = runningQty * runningAvg;
      }
    }

    return {
      openingQty,
      openingValue,
      openingCostPerUnit,
      inwardQty,
      inwardValue: roundMoney(inwardValue),
      outwardQty,
      outwardValue: roundMoney(outwardValue),
      currentQty: roundMoney(runningQty),
      currentValue: roundMoney(Math.max(0, runningVal)),
      avgCost: roundMoney(runningAvg)
    };
  }

  /**
   * High-performance batch method: Fetch current stock and WAC for ALL items in a fiscal year
   * in just 2 queries instead of 2N queries.
   */
  static async getAllItemsStock(fiscalYearId: number): Promise<Map<number, {
    openingQty: number;
    openingValue: number;
    openingCostPerUnit: number;
    inwardQty: number;
    inwardValue: number;
    outwardQty: number;
    outwardValue: number;
    currentQty: number;
    currentValue: number;
    avgCost: number;
  }>> {
    const yearStocks = await dbHelper.all(
      'SELECT item_id, opening_qty, opening_value, opening_cost_per_unit FROM item_year_stocks WHERE fiscal_year_id = ?',
      [fiscalYearId]
    );

    const movements = await dbHelper.all(
      `SELECT item_id, quantity_change, unit_cost, total_cost 
       FROM stock_movements 
       WHERE fiscal_year_id = ?
       ORDER BY date_ad ASC, id ASC`,
      [fiscalYearId]
    );

    const resultMap = new Map<number, {
      openingQty: number;
      openingValue: number;
      openingCostPerUnit: number;
      inwardQty: number;
      inwardValue: number;
      outwardQty: number;
      outwardValue: number;
      currentQty: number;
      currentValue: number;
      avgCost: number;
    }>();

    for (const op of yearStocks) {
      const opQty = Number(op.opening_qty) || 0;
      const opVal = roundMoney(Number(op.opening_value) || 0);
      const opCost = Number(op.opening_cost_per_unit) || 0;
      const avg = opQty > 0 ? opVal / opQty : opCost;

      resultMap.set(op.item_id, {
        openingQty: opQty,
        openingValue: opVal,
        openingCostPerUnit: opCost,
        inwardQty: 0,
        inwardValue: 0,
        outwardQty: 0,
        outwardValue: 0,
        currentQty: opQty,
        currentValue: Math.max(0, opVal),
        avgCost: avg
      });
    }

    for (const m of movements) {
      let s = resultMap.get(m.item_id);
      if (!s) {
        s = {
          openingQty: 0,
          openingValue: 0,
          openingCostPerUnit: 0,
          inwardQty: 0,
          inwardValue: 0,
          outwardQty: 0,
          outwardValue: 0,
          currentQty: 0,
          currentValue: 0,
          avgCost: 0
        };
        resultMap.set(m.item_id, s);
      }

      const qChange = Number(m.quantity_change) || 0;
      const tCost = Number(m.total_cost) || 0;
      const uCost = Number(m.unit_cost) || 0;

      if (qChange > 0) {
        s.inwardQty += qChange;
        s.inwardValue += tCost;
        const newQty = s.currentQty + qChange;
        const newVal = (s.currentQty * s.avgCost) + tCost;
        s.currentQty = newQty;
        s.currentValue = newVal;
        s.avgCost = s.currentQty > 0 ? s.currentValue / s.currentQty : uCost;
      } else {
        const outQty = Math.abs(qChange);
        s.outwardQty += outQty;
        const outCost = outQty * s.avgCost;
        s.outwardValue += outCost;
        s.currentQty = s.currentQty - outQty;
        s.currentValue = s.currentQty * s.avgCost;
      }
    }

    for (const [, v] of resultMap.entries()) {
      v.inwardValue = roundMoney(v.inwardValue);
      v.outwardValue = roundMoney(v.outwardValue);
      v.currentQty = roundMoney(v.currentQty);
      v.currentValue = roundMoney(Math.max(0, v.currentValue));
      v.avgCost = roundMoney(v.avgCost);
    }

    return resultMap;
  }

  /**
   * Record a stock movement atomically with perpetual weighted average costing
   */
  static async recordMovement(input: RecordMovementInput): Promise<number> {
    const item = await dbHelper.get('SELECT id, name, code, purchase_price FROM items WHERE id = ?', [input.itemId]);
    if (!item) {
      throw new Error(`Item ID ${input.itemId} not found.`);
    }

    // Check negative stock setting
    const settings = await dbHelper.get('SELECT allow_negative_stock FROM business_settings WHERE id = 1');
    const allowNegative = Boolean(settings?.allow_negative_stock);

    const currentStock = await this.getItemStock(input.itemId, input.fiscalYearId);

    let balanceQtyAfter = 0;
    let avgCostAfter = 0;
    let totalCost = 0;

    if (input.quantityChange > 0) {
      // Inward movement (Purchase or Sales Return)
      totalCost = roundMoney(input.quantityChange * input.unitCost);
      balanceQtyAfter = roundMoney(currentStock.currentQty + input.quantityChange);

      const totalPoolVal = (currentStock.currentQty * currentStock.avgCost) + totalCost;
      avgCostAfter = balanceQtyAfter > 0 ? roundMoney(totalPoolVal / balanceQtyAfter) : input.unitCost;
    } else {
      // Outward movement (Sale or Purchase Return)
      const outQty = Math.abs(input.quantityChange);
      if (!allowNegative && currentStock.currentQty < outQty) {
        throw new Error(
          `Insufficient stock for item "${item.name}" (Code: ${item.code}). Current available: ${currentStock.currentQty}, requested: ${outQty}.`
        );
      }

      balanceQtyAfter = roundMoney(currentStock.currentQty - outQty);
      avgCostAfter = currentStock.avgCost > 0 ? currentStock.avgCost : (item.purchase_price || input.unitCost);
      totalCost = roundMoney(outQty * avgCostAfter);
    }

    const res = await dbHelper.run(
      `INSERT INTO stock_movements 
       (fiscal_year_id, item_id, date_ad, date_bs, movement_type, reference_type, reference_id, quantity_change, unit_cost, total_cost, balance_qty_after, avg_cost_after, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [
        input.fiscalYearId,
        input.itemId,
        input.dateAd,
        input.dateBs,
        input.movementType,
        input.referenceType,
        input.referenceId || null,
        input.quantityChange,
        input.unitCost,
        totalCost,
        balanceQtyAfter,
        avgCostAfter
      ]
    );

    return Number(res.lastInsertRowid);
  }

  /**
   * Cancel / delete movements associated with a document (when reversing/cancelling)
   */
  static async deleteMovementsForDocument(referenceType: string, referenceId: number): Promise<void> {
    await dbHelper.run(
      'DELETE FROM stock_movements WHERE reference_type = ? AND reference_id = ?',
      [referenceType, referenceId]
    );
  }
}
