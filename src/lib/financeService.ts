import { supabase } from './supabase';
import { Transaction, MonthlySummary, BudgetVariance, Account } from '@/types/database';

export const financeService = {
  /**
   * Calculates the current balance for all accounts based on initial_balance and transactions.
   */
  async getAccountBalances(): Promise<(Account & { current_balance: number })[]> {
    const { data: accounts, error: accError } = await supabase.from('accounts').select('*');
    if (accError) throw accError;

    const { data: transactions, error: txError } = await supabase.from('transactions').select('*');
    if (txError) throw txError;

    return accounts.map(account => {
      let balance = Number(account.initial_balance);
      
      transactions.forEach(tx => {
        const amount = Number(tx.amount);
        if (tx.type === 'income' && tx.account_id === account.id) {
          balance += amount;
        } else if (tx.type === 'expense' && tx.account_id === account.id) {
          balance -= amount;
        } else if (tx.type === 'transfer') {
          if (tx.from_account_id === account.id) balance -= amount;
          if (tx.to_account_id === account.id) balance += amount;
        }
      });

      return { ...account, current_balance: balance };
    });
  },

  /**
   * Returns a summary for a specific month (YYYY-MM).
   */
  async getMonthlySummary(month: string): Promise<MonthlySummary> {
    const startDate = `${month}-01`;
    // End of month is tricky in SQL, but we can filter by date range
    const { data: txs, error } = await supabase
      .from('transactions')
      .select('amount, type')
      .gte('date', startDate)
      .lt('date', this.nextMonth(month));

    if (error) throw error;

    let total_income = 0;
    let total_expenses = 0;

    txs.forEach(tx => {
      if (tx.type === 'income') total_income += Number(tx.amount);
      if (tx.type === 'expense') total_expenses += Number(tx.amount);
    });

    const net = total_income - total_expenses;
    const savings_rate = total_income > 0 ? (net / total_income) * 100 : 0;

    return { total_income, total_expenses, net, savings_rate };
  },

  /**
   * Compares budgeted amount vs actual spent for a specific month.
   */
  async getBudgetVsActual(month: string): Promise<BudgetVariance[]> {
    const { data: budgets, error: bError } = await supabase
      .from('budgets')
      .select('*, budget_categories(name)')
      .eq('month', month);

    if (bError) throw bError;

    const { data: txs, error: tError } = await supabase
      .from('transactions')
      .select('amount, budget_category_id')
      .eq('type', 'expense')
      .gte('date', `${month}-01`)
      .lt('date', this.nextMonth(month));

    if (tError) throw tError;

    // Aggregate actuals by category
    const actuals = txs.reduce((acc: Record<string, number>, tx) => {
      if (tx.budget_category_id) {
        acc[tx.budget_category_id] = (acc[tx.budget_category_id] || 0) + Number(tx.amount);
      }
      return acc;
    }, {});

    interface BudgetRowWithCategory {
      budget_category_id: string;
      amount: number | string;
      budget_categories?: { name: string } | null;
    }

    return (budgets as BudgetRowWithCategory[]).map((b) => {
      const actual = actuals[b.budget_category_id] || 0;
      return {
        budget_category_id: b.budget_category_id,
        budget_category_name: b.budget_categories?.name || 'Unknown',
        budgeted: Number(b.amount),
        actual,
        variance: Number(b.amount) - actual
      };
    });
  },

  /**
   * Aggregate totals for a specific year.
   */
  async getAnnualSummary(year: string): Promise<Record<string, { income: number; expense: number; net: number }>> {
    const { data, error } = await supabase
      .from('transactions')
      .select('amount, type, date')
      .gte('date', `${year}-01-01`)
      .lte('date', `${year}-12-31`);

    if (error) throw error;

    const months = Array.from({ length: 12 }, (_, i) => {
      const m = (i + 1).toString().padStart(2, '0');
      return `${year}-${m}`;
    });

    const summary: Record<string, { income: number; expense: number; net: number }> = {};
    months.forEach(m => {
      summary[m] = { income: 0, expense: 0, net: 0 };
    });

    data.forEach(tx => {
      const m = tx.date.slice(0, 7);
      if (summary[m]) {
        if (tx.type === 'income') summary[m].income += Number(tx.amount);
        if (tx.type === 'expense') summary[m].expense += Number(tx.amount);
        summary[m].net = summary[m].income - summary[m].expense;
      }
    });

    return summary;
  },

  async recordTransaction(tx: Omit<Transaction, 'id' | 'created_at'>) {
    // Input validation
    if (!tx.type || !['income', 'expense', 'transfer'].includes(tx.type)) throw new Error('Invalid transaction type');
    if (!tx.amount || !isFinite(Number(tx.amount)) || Number(tx.amount) <= 0) throw new Error('Invalid amount: must be a positive number');
    if (!tx.date) throw new Error('Date is required');
    if (tx.type !== 'transfer' && !tx.account_id) throw new Error('account_id is required for non-transfer transactions');
    if (tx.type !== 'transfer' && !tx.category_id) throw new Error('category_id is required for non-transfer transactions');
    if (tx.type === 'transfer' && (!tx.from_account_id || !tx.to_account_id)) throw new Error('from_account_id and to_account_id required for transfers');
    if (tx.type === 'transfer' && tx.from_account_id === tx.to_account_id) throw new Error('Cannot transfer to the same account');

    const { data: newTx, error: txError } = await supabase
      .from('transactions')
      .insert([tx])
      .select()
      .single();

    if (txError) throw txError;

    await this.recalculateAccounts(this.getAffectedAccountIds(newTx));

    return newTx;
  },

  async recordTransactionsBulk(txs: Omit<Transaction, 'id' | 'created_at'>[]) {
    if (txs.length === 0) return [];

    for (const tx of txs) {
      if (!tx.type || !['income', 'expense', 'transfer'].includes(tx.type)) throw new Error('Invalid transaction type');
      if (!tx.amount || !isFinite(Number(tx.amount)) || Number(tx.amount) <= 0) throw new Error('Invalid amount: must be a positive number');
      if (!tx.date) throw new Error('Date is required');
      if (tx.type !== 'transfer' && !tx.account_id) throw new Error('account_id is required for non-transfer transactions');
      if (tx.type !== 'transfer' && !tx.category_id) throw new Error('category_id is required for non-transfer transactions');
      if (tx.type === 'transfer' && (!tx.from_account_id || !tx.to_account_id)) throw new Error('from_account_id and to_account_id required for transfers');
      if (tx.type === 'transfer' && tx.from_account_id === tx.to_account_id) throw new Error('Cannot transfer to the same account');
    }

    const { data: inserted, error: txError } = await supabase
      .from('transactions')
      .insert(txs)
      .select();

    if (txError) throw txError;

    const affectedIds = new Set<string>();
    (inserted ?? []).forEach(row => {
      this.getAffectedAccountIds(row).forEach(id => affectedIds.add(id));
    });

    await this.recalculateAccounts(affectedIds);

    return inserted ?? [];
  },

  async updateTransaction(oldTx: Transaction, newTxData: Omit<Transaction, 'id' | 'created_at'>) {
    // 1. Update transaction first so balances always reflect committed DB state
    const { data: updated, error: updateTxError } = await supabase
      .from('transactions')
      .update(newTxData)
      .eq('id', oldTx.id)
      .select()
      .single();

    if (updateTxError) throw updateTxError;

    // 2. Recalculate all accounts touched by either the old or new transaction
    const affectedIds = new Set<string>([
      ...this.getAffectedAccountIds(oldTx),
      ...this.getAffectedAccountIds(updated),
    ]);
    await this.recalculateAccounts(affectedIds);

    return updated;
  },

  async deleteTransaction(tx: Transaction) {
    if (!tx.id) throw new Error('Transaction id is required');

    // 1. Delete transaction and read back the deleted row's account references
    const { data: deleted, error: delError } = await supabase
      .from('transactions')
      .delete()
      .eq('id', tx.id)
      .select('account_id, from_account_id, to_account_id')
      .maybeSingle();

    if (delError) throw delError;

    // 2. Recalculate all accounts that were involved (from DB row or fallback to passed tx)
    const affectedIds = new Set<string>([
      ...this.getAffectedAccountIds(tx),
      ...(deleted ? this.getAffectedAccountIds(deleted) : []),
    ]);
    await this.recalculateAccounts(affectedIds);
  },

  getAffectedAccountIds(tx: Partial<Pick<Transaction, 'account_id' | 'from_account_id' | 'to_account_id'>>): string[] {
    const ids: string[] = [];
    if (tx.account_id) ids.push(tx.account_id);
    if (tx.from_account_id) ids.push(tx.from_account_id);
    if (tx.to_account_id) ids.push(tx.to_account_id);
    return ids;
  },

  async recalculateAccounts(accountIds: Iterable<string>): Promise<void> {
    const uniqueIds = Array.from(new Set(Array.from(accountIds).filter(Boolean)));
    for (const accountId of uniqueIds) {
      await this.recalculateAccountBalance(accountId);
    }
  },

  async recalculateAllAccountBalances(): Promise<void> {
    const { data: accounts, error } = await supabase
      .from('accounts')
      .select('id, deleted_at');

    if (error) throw error;

    const activeIds = (accounts ?? [])
      .filter(a => !a.deleted_at)
      .map(a => a.id);

    await this.recalculateAccounts(activeIds);
  },

  /**
   * Recalculates and writes active_balance for a given account as:
   *   active_balance = initial_balance + sum(transactions)
   * Paginates through all transactions so >1000 rows are never truncated.
   */
  async recalculateAccountBalance(accountId: string): Promise<number> {
    if (!accountId) throw new Error('recalculateAccountBalance: accountId is required');

    // Fetch the account
    const { data: account, error: accError } = await supabase
      .from('accounts')
      .select('initial_balance')
      .eq('id', accountId)
      .single();

    if (accError) throw accError;
    if (!account) throw new Error(`Account ${accountId} not found`);

    // Fetch ALL transactions for this account in pages of 1000
    const pageSize = 1000;
    let from = 0;
    let balance = Number(account.initial_balance) || 0;

    while (true) {
      const { data: transactions, error: txError } = await supabase
        .from('transactions')
        .select('amount, type, account_id, from_account_id, to_account_id')
        .or(`account_id.eq.${accountId},from_account_id.eq.${accountId},to_account_id.eq.${accountId}`)
        .range(from, from + pageSize - 1);

      if (txError) throw txError;
      if (!transactions || transactions.length === 0) break;

      transactions.forEach(tx => {
        const amount = Number(tx.amount);
        if (tx.type === 'income' && tx.account_id === accountId) {
          balance += amount;
        } else if (tx.type === 'expense' && tx.account_id === accountId) {
          balance -= amount;
        } else if (tx.type === 'transfer') {
          if (tx.from_account_id === accountId) balance -= amount;
          if (tx.to_account_id === accountId) balance += amount;
        }
      });

      if (transactions.length < pageSize) break;
      from += pageSize;
    }

    balance = Math.round(balance * 100) / 100;

    const { error: updateError } = await supabase
      .from('accounts')
      .update({ active_balance: balance })
      .eq('id', accountId);

    if (updateError) throw updateError;

    return balance;
  },

  /**
   * Adjusts an account's active_balance by the given amount.
   * Uses a direct read+update since the RPC function is not deployed yet.
   */
  async adjustAccountBalance(accountId: string, amount: number) {
    if (!accountId) throw new Error('adjustAccountBalance: accountId is required');
    if (!isFinite(amount)) throw new Error('adjustAccountBalance: amount must be a finite number');

    // Read current balance
    const { data: account, error: readError } = await supabase
      .from('accounts')
      .select('active_balance')
      .eq('id', accountId)
      .single();

    if (readError) throw readError;
    if (!account) throw new Error(`Account ${accountId} not found`);

    const newBalance = Number(account.active_balance) + amount;

    const { error: updateError } = await supabase
      .from('accounts')
      .update({ active_balance: newBalance })
      .eq('id', accountId);

    if (updateError) throw updateError;
  },

  nextMonth(month: string): string {
    const [year, m] = month.split('-').map(Number);
    const nextM = m === 12 ? 1 : m + 1;
    const nextY = m === 12 ? year + 1 : year;
    return `${nextY}-${nextM.toString().padStart(2, '0')}-01`;
  }
};
