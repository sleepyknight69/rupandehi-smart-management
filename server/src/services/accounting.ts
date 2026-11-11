import { dbHelper } from '../db/connection';

export interface JournalLineInput {
  accountId: number;
  debit: number;
  credit: number;
  narration?: string;
}

export interface PostJournalInput {
  fiscalYearId: number;
  entryNumber: string;
  dateAd: string;
  dateBs: string;
  referenceType: 'SALES_INVOICE' | 'PURCHASE_INVOICE' | 'SALES_RETURN' | 'PURCHASE_RETURN' | 'PAYMENT' | 'RECEIPT' | 'OPENING_BALANCE' | 'CORRECTION' | 'CREDIT_NOTE' | 'DEBIT_NOTE';
  referenceId: number;
  narration?: string;
  lines: JournalLineInput[];
}

export const roundMoney = (amount: number): number => {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
};

export class AccountingService {
  /**
   * Helper to fetch system account ID by code
   */
  static async getSystemAccountId(code: string): Promise<number> {
    const acc = await dbHelper.get('SELECT id FROM accounts WHERE code = ?', [code]);
    if (!acc) {
      throw new Error(`Required system account with code '${code}' not found.`);
    }
    return acc.id;
  }

  /**
   * Create and post balanced double-entry journal entry atomically
   */
  static async postJournalEntry(input: PostJournalInput): Promise<number> {
    let totalDebit = 0;
    let totalCredit = 0;

    for (const line of input.lines) {
      line.debit = roundMoney(line.debit);
      line.credit = roundMoney(line.credit);
      totalDebit += line.debit;
      totalCredit += line.credit;
    }

    totalDebit = roundMoney(totalDebit);
    totalCredit = roundMoney(totalCredit);

    const diff = roundMoney(totalDebit - totalCredit);
    if (Math.abs(diff) > 0) {
      // If tiny rounding discrepancy (<= 0.05), adjust via Rounding Off account
      if (Math.abs(diff) <= 0.05) {
        const roundingAccId = await this.getSystemAccountId('ACC-RND');
        if (diff > 0) {
          // Credits need addition
          input.lines.push({
            accountId: roundingAccId,
            debit: 0,
            credit: Math.abs(diff),
            narration: 'Automatic fractional rounding adjustment'
          });
          totalCredit = roundMoney(totalCredit + Math.abs(diff));
        } else {
          // Debits need addition
          input.lines.push({
            accountId: roundingAccId,
            debit: Math.abs(diff),
            credit: 0,
            narration: 'Automatic fractional rounding adjustment'
          });
          totalDebit = roundMoney(totalDebit + Math.abs(diff));
        }
      } else {
        throw new Error(`Double-entry unbalanced error: Total Debits (NPR ${totalDebit}) must equal Total Credits (NPR ${totalCredit}). Difference: NPR ${diff}`);
      }
    }

    // Insert journal entry header
    const res = await dbHelper.run(
      `INSERT INTO journal_entries 
       (fiscal_year_id, entry_number, date_ad, date_bs, reference_type, reference_id, narration, total_debit, total_credit, is_cancelled, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, CURRENT_TIMESTAMP)`,
      [
        input.fiscalYearId,
        input.entryNumber,
        input.dateAd,
        input.dateBs,
        input.referenceType,
        input.referenceId,
        input.narration || null,
        totalDebit,
        totalCredit
      ]
    );

    const journalEntryId = Number(res.lastInsertRowid);

    // Insert lines
    for (const line of input.lines) {
      if (line.debit === 0 && line.credit === 0) continue;
      await dbHelper.run(
        `INSERT INTO journal_entry_lines (journal_entry_id, account_id, debit, credit, narration)
         VALUES (?, ?, ?, ?, ?)`,
        [journalEntryId, line.accountId, line.debit, line.credit, line.narration || null]
      );
    }

    return journalEntryId;
  }

  /**
   * Cancel an existing journal entry (by reference type and reference ID)
   */
  static async cancelJournalEntry(referenceType: string, referenceId: number, reason: string): Promise<void> {
    const existing = await dbHelper.get(
      'SELECT id FROM journal_entries WHERE reference_type = ? AND reference_id = ? AND is_cancelled = 0',
      [referenceType, referenceId]
    );
    if (!existing) return;

    await dbHelper.run(
      `UPDATE journal_entries SET is_cancelled = 1, cancellation_reason = ? WHERE id = ?`,
      [reason, existing.id]
    );
  }

  /**
   * Get current account balance for a given fiscal year.
   * Considers opening balance for that fiscal year plus all non-cancelled journal entry lines.
   */
  static async getAccountBalance(accountId: number, fiscalYearId: number): Promise<{
    balance: number;
    balanceType: 'DR' | 'CR';
    openingBalance: number;
    openingBalanceType: 'DR' | 'CR';
    totalDebit: number;
    totalCredit: number;
  }> {
    // 1. Get Opening Balance for fiscal year
    const obRow = await dbHelper.get(
      'SELECT opening_balance, opening_balance_type FROM account_year_balances WHERE account_id = ? AND fiscal_year_id = ?',
      [accountId, fiscalYearId]
    );

    const openingBalance = obRow ? roundMoney(obRow.opening_balance) : 0;
    const openingBalanceType = (obRow ? obRow.opening_balance_type : 'DR') as 'DR' | 'CR';

    // 2. Sum journal movements for this fiscal year
    const movements = await dbHelper.get(
      `SELECT 
         COALESCE(SUM(jel.debit), 0) as total_debit,
         COALESCE(SUM(jel.credit), 0) as total_credit
       FROM journal_entry_lines jel
       JOIN journal_entries je ON jel.journal_entry_id = je.id
       WHERE jel.account_id = ? 
         AND je.fiscal_year_id = ?
         AND je.is_cancelled = 0`,
      [accountId, fiscalYearId]
    );

    const totalDebit = roundMoney(movements?.total_debit || 0);
    const totalCredit = roundMoney(movements?.total_credit || 0);

    // Compute net balance (positive = DR, negative = CR)
    let net = (openingBalanceType === 'DR' ? openingBalance : -openingBalance) + totalDebit - totalCredit;
    net = roundMoney(net);

    return {
      balance: Math.abs(net),
      balanceType: net >= 0 ? 'DR' : 'CR',
      openingBalance,
      openingBalanceType,
      totalDebit,
      totalCredit
    };
  }

  /**
   * High-performance batch method: Fetch current balances for ALL accounts in a fiscal year
   * in just 2 queries instead of 2N queries (avoiding timeouts on cloud databases).
   */
  static async getAllAccountsBalance(fiscalYearId: number): Promise<Map<number, {
    balance: number;
    balanceType: 'DR' | 'CR';
    openingBalance: number;
    openingBalanceType: 'DR' | 'CR';
  }>> {
    // 1. Get all opening balances for this fiscal year
    const obRows = await dbHelper.all(
      'SELECT account_id, opening_balance, opening_balance_type FROM account_year_balances WHERE fiscal_year_id = ?',
      [fiscalYearId]
    );

    // 2. Sum journal movements for this fiscal year grouped by account_id
    const movements = await dbHelper.all(
      `SELECT 
         jel.account_id,
         COALESCE(SUM(jel.debit), 0) as total_debit,
         COALESCE(SUM(jel.credit), 0) as total_credit
       FROM journal_entry_lines jel
       JOIN journal_entries je ON jel.journal_entry_id = je.id
       WHERE je.fiscal_year_id = ?
         AND je.is_cancelled = 0
       GROUP BY jel.account_id`,
      [fiscalYearId]
    );

    const resultMap = new Map<number, {
      balance: number;
      balanceType: 'DR' | 'CR';
      openingBalance: number;
      openingBalanceType: 'DR' | 'CR';
    }>();

    for (const ob of obRows) {
      const opBal = roundMoney(Number(ob.opening_balance) || 0);
      const opType = (ob.opening_balance_type || 'DR') as 'DR' | 'CR';
      resultMap.set(ob.account_id, {
        balance: opBal,
        balanceType: opType,
        openingBalance: opBal,
        openingBalanceType: opType
      });
    }

    const movMap = new Map<number, { debit: number; credit: number }>();
    for (const m of movements) {
      movMap.set(m.account_id, {
        debit: roundMoney(Number(m.total_debit) || 0),
        credit: roundMoney(Number(m.total_credit) || 0)
      });
    }

    const allAccountIds = new Set([...resultMap.keys(), ...movMap.keys()]);
    for (const accId of allAccountIds) {
      const ob = resultMap.get(accId) || {
        balance: 0,
        balanceType: 'DR' as const,
        openingBalance: 0,
        openingBalanceType: 'DR' as const
      };
      const mov = movMap.get(accId) || { debit: 0, credit: 0 };

      let net = (ob.openingBalanceType === 'DR' ? ob.openingBalance : -ob.openingBalance) + mov.debit - mov.credit;
      net = roundMoney(net);

      resultMap.set(accId, {
        balance: Math.abs(net),
        balanceType: net >= 0 ? 'DR' : 'CR',
        openingBalance: ob.openingBalance,
        openingBalanceType: ob.openingBalanceType
      });
    }

    return resultMap;
  }

  /**
   * Safe document number generator scoped to fiscal year and document type
   */
  static async generateDocumentNumber(prefix: string, fiscalYearId: number, tableName: string, column: string): Promise<string> {
    const fy = await dbHelper.get('SELECT name FROM fiscal_years WHERE id = ?', [fiscalYearId]);
    const fySlug = fy ? fy.name.replace(/[^0-9]/g, '').slice(0, 4) : '2082';

    const row = await dbHelper.get(
      `SELECT ${column} FROM ${tableName} 
       WHERE fiscal_year_id = ? AND ${column} LIKE ? 
       ORDER BY id DESC LIMIT 1`,
      [fiscalYearId, `${prefix}-${fySlug}-%`]
    );

    let nextSeq = 1;
    if (row && row[column]) {
      const parts = row[column].split('-');
      const lastSeq = parseInt(parts[parts.length - 1], 10);
      if (!isNaN(lastSeq)) {
        nextSeq = lastSeq + 1;
      }
    }

    let cand = `${prefix}-${fySlug}-${String(nextSeq).padStart(4, '0')}`;
    while (await dbHelper.get(`SELECT id FROM ${tableName} WHERE fiscal_year_id = ? AND ${column} = ?`, [fiscalYearId, cand])) {
      nextSeq++;
      cand = `${prefix}-${fySlug}-${String(nextSeq).padStart(4, '0')}`;
    }

    return cand;
  }
}
