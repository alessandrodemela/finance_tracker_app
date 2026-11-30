'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { Account, Category, Transaction, BudgetCategory } from '@/types/database';
import { getLocalDateString } from '@/lib/utils';
import { financeService } from '@/lib/financeService';

export const triggerRefresh = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('finance_tracker_refresh'));
  }
};

export function useAccounts() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchAccounts = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('accounts')
      .select('*')
      .order('name');
    
    if (error) {
      console.error('[useAccounts] Supabase error:', JSON.stringify(error, null, 2), error);
    }
    
    if (!error && data) {
      // Filter out deleted accounts on the client side to avoid schema errors if deleted_at is missing in DB
      const validAccounts = data.filter(a => !a.deleted_at);
      setAccounts(validAccounts);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchAccounts();
    const handleRefresh = () => fetchAccounts();
    window.addEventListener('finance_tracker_refresh', handleRefresh);
    return () => window.removeEventListener('finance_tracker_refresh', handleRefresh);
  }, []);

  const addAccount = async (name: string, initialBalance: number, currency: string = 'EUR') => {
    const { data, error } = await supabase
      .from('accounts')
      .insert([{
        name,
        initial_balance: initialBalance,
        active_balance: initialBalance,
        currency
      }])
      .select();
    
    if (error) console.error('Error adding account:', error);
    if (!error) fetchAccounts();
    return { data, error };
  };

  const updateAccount = async (id: string, updates: Partial<Account>) => {
    // If initial_balance is being changed, persist it first then recalculate active_balance
    if (typeof updates.initial_balance === 'number') {
      const { error: initError } = await supabase
        .from('accounts')
        .update({ initial_balance: updates.initial_balance, ...( updates.name !== undefined ? { name: updates.name } : {}), ...(updates.currency !== undefined ? { currency: updates.currency } : {}) })
        .eq('id', id);

      if (initError) {
        console.error('Error updating initial_balance:', initError);
        return { data: null, error: initError };
      }

      try {
        const newActiveBalance = await financeService.recalculateAccountBalance(id);
        await fetchAccounts();
        return { data: [{ id, active_balance: newActiveBalance }], error: null };
      } catch (err: unknown) {
        const error = err instanceof Error ? { message: err.message } : { message: 'Unknown error' };
        return { data: null, error };
      }
    }

    // Default: update fields directly (name, currency, active_balance)
    const { data, error } = await supabase
      .from('accounts')
      .update(updates)
      .eq('id', id)
      .select();
    
    if (!error) fetchAccounts();
    return { data, error };
  };

  const deleteAccount = async (id: string) => {
    const { error } = await supabase
      .from('accounts')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id);
    
    if (!error) fetchAccounts();
    return { error };
  };

  return { accounts, loading, addAccount, updateAccount, deleteAccount, refreshAccounts: fetchAccounts };
}

export function useCategories(type?: 'income' | 'expense') {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchCategories() {
      let query = supabase
        .from('categories')
        .select('*')
        .order('name');
      
      if (type) {
        query = query.eq('type', type);
      }
      
      const { data, error } = await query;
      
      if (error) console.error('[useCategories] Supabase error:', JSON.stringify(error, null, 2), error);
      if (!error && data) {
        const formatted = data.map((cat: Category) => ({
          ...cat,
          name: cat.name.charAt(0).toUpperCase() + cat.name.slice(1)
        }));
        setCategories(formatted);
      }
      setLoading(false);
    }
    fetchCategories();
    const handleRefresh = () => fetchCategories();
    window.addEventListener('finance_tracker_refresh', handleRefresh);
    return () => window.removeEventListener('finance_tracker_refresh', handleRefresh);
  }, [type]);

  return { categories, loading };
}

export function useBudgetCategories() {
  const [budgetCategories, setBudgetCategories] = useState<BudgetCategory[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchBudgetCategories() {
      const { data, error } = await supabase
        .from('budget_categories')
        .select('*')
        .order('name');
      
      if (error) console.error('[useBudgetCategories] Supabase error:', JSON.stringify(error, null, 2), error);
      if (!error && data) {
        const formatted = data.map((cat: BudgetCategory) => ({
          ...cat,
          name: cat.name.charAt(0).toUpperCase() + cat.name.slice(1)
        }));
        setBudgetCategories(formatted);
      }
      setLoading(false);
    }
    fetchBudgetCategories();
    const handleRefresh = () => fetchBudgetCategories();
    window.addEventListener('finance_tracker_refresh', handleRefresh);
    return () => window.removeEventListener('finance_tracker_refresh', handleRefresh);
  }, []);

  return { budgetCategories, loading, setBudgetCategories };
}

export function useTransactions(limit = 10, startDate?: string, endDate?: string) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchTransactions() {
      setLoading(true);
      let query = supabase
        .from('transactions')
        .select('*')
        .order('date', { ascending: false });
      
      if (startDate) {
        query = query.gte('date', startDate);
      }
      if (endDate) {
        query = query.lte('date', endDate);
      }

      if (limit > 0 && !startDate && !endDate) {
        query = query.limit(limit);
      }

      const { data, error } = await query;
      
      if (error) console.error('[useTransactions] Supabase error:', JSON.stringify(error, null, 2), error);
      if (!error && data) setTransactions(data);
      setLoading(false);
    }
    fetchTransactions();
    const handleRefresh = () => fetchTransactions();
    window.addEventListener('finance_tracker_refresh', handleRefresh);
    return () => window.removeEventListener('finance_tracker_refresh', handleRefresh);
  }, [limit, startDate, endDate]);

  return { transactions, loading };
}

export function useBudgets(month: string) {
  const [budgets, setBudgets] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchBudgets() {
      setLoading(true);
      const { data, error } = await supabase
        .from('budgets')
        .select('*')
        .eq('month', month);
      
      if (!error && data) {
        const bMap: Record<string, number> = {};
        data.forEach((b: any) => {
          bMap[b.budget_category_id] = Number(b.amount);
        });
        setBudgets(bMap);
      } else {
        setBudgets({});
      }
      setLoading(false);
    }
    fetchBudgets();
    const handleRefresh = () => fetchBudgets();
    window.addEventListener('finance_tracker_refresh', handleRefresh);
    return () => window.removeEventListener('finance_tracker_refresh', handleRefresh);
  }, [month]);

  const saveBudget = async (budgetCategoryId: string, amount: number) => {
    // 1. Check if budget already exists for this month/category
    const { data: existing } = await supabase
      .from('budgets')
      .select('id')
      .eq('month', month)
      .eq('budget_category_id', budgetCategoryId)
      .single();
    
    let result;
    if (existing) {
      // 2a. Update
      result = await supabase
        .from('budgets')
        .update({ amount })
        .eq('id', existing.id);
    } else {
      // 2b. Insert
      result = await supabase
        .from('budgets')
        .insert({ 
          month, 
          budget_category_id: budgetCategoryId, 
          amount 
        });
    }
    
    const { error } = result;
    
    if (error) {
      console.error('Error saving budget:', error);
    } else {
      setBudgets(prev => ({ ...prev, [budgetCategoryId]: amount }));
    }
    return { error };
  };

  return { budgets, loading, saveBudget };
}

export function useAnnualSummary(year: number) {
  const [data, setData] = useState<{
    monthlyData: any[];
    categoryData: { name: string; value: number }[];
  }>({ monthlyData: [], categoryData: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchAnnualData() {
      setLoading(true);
      
      const { data: cats } = await supabase.from('categories').select('id, name');
      const { data: bgtCats } = await supabase.from('budget_categories').select('id, name');
      
      const excludeIds = new Set<string>();
      const tagKeywords = ['valutazione', 'investment', 'titoli', 'gain', 'loss', 'scalable'];
      
      const catMap: Record<string, string> = {};
      
      cats?.forEach(c => {
        if (tagKeywords.some(k => c.name.toLowerCase().includes(k))) excludeIds.add(c.id);
        catMap[c.id] = c.name;
      });
      bgtCats?.forEach(c => {
        if (tagKeywords.some(k => c.name.toLowerCase().includes(k))) excludeIds.add(c.id);
        catMap[c.id] = c.name;
      });

      const { data: transactions, error } = await supabase
        .from('transactions')
        .select('*')
        .gte('date', `${year}-01-01`)
        .lte('date', `${year}-12-31`);
      
      if (!error && transactions) {
        const monthlyData = Array.from({ length: 12 }, (_, i) => ({
          month: i + 1,
          monthName: new Date(year, i).toLocaleString('en-US', { month: 'long' }),
          income: 0,
          expense: 0,
          net: 0,
          savingsRate: 0
        }));

        const spendingMap: Record<string, number> = {};

        transactions.forEach((tx: Transaction) => {
          if (tx.category_id && excludeIds.has(tx.category_id)) return;
          if (tx.budget_category_id && excludeIds.has(tx.budget_category_id)) return;

          const m = new Date(tx.date).getMonth();
          const amount = Number(tx.amount);

          if (tx.type === 'income') {
            monthlyData[m].income += amount;
          } else if (tx.type === 'expense') {
            monthlyData[m].expense += amount;
            
            // Track category distribution
            const catId = tx.budget_category_id || tx.category_id || 'unassigned';
            const catName = catMap[catId] || 'Misc';
            spendingMap[catName] = (spendingMap[catName] || 0) + amount;
          }
        });

        monthlyData.forEach(m => {
          m.net = m.income - m.expense;
          m.savingsRate = m.income > 0 ? (m.net / m.income) * 100 : 0;
        });

        const categoryData = Object.entries(spendingMap)
          .map(([name, value]) => ({ name: name.charAt(0).toUpperCase() + name.slice(1), value }))
          .sort((a, b) => b.value - a.value);

        setData({ monthlyData, categoryData });
      }
      setLoading(false);
    }
    fetchAnnualData();
    const handleRefresh = () => fetchAnnualData();
    window.addEventListener('finance_tracker_refresh', handleRefresh);
    return () => window.removeEventListener('finance_tracker_refresh', handleRefresh);
  }, [year]);

  return { ...data, loading };
}

export function useAccountBalances(startDate: string = '2024-01-01') {
  const [data, setData] = useState<{
    history: any[];
    current: Record<string, number>;
  }>({ history: [], current: {} });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function calculateBalances() {
      setLoading(true);
      
      const { data: accountsData } = await supabase.from('accounts').select('*');

      // Fetch ALL transactions, newest first — walk backwards from today's known-correct active_balance
      const { data: allTransactions, error } = await supabase
        .from('transactions')
        .select('*')
        .order('date', { ascending: false });

      if (error) console.error('[useAccountBalances] transactions error:', JSON.stringify(error, null, 2), error);
      if (!accountsData) console.error('[useAccountBalances] accounts returned null — check schema/permissions');
      if (!error && allTransactions && accountsData) {
        const activeAccounts = accountsData.filter(acc => !acc.deleted_at);
        const currentBalances: Record<string, number> = {};
        let netWorthToday = 0;

        activeAccounts.forEach(acc => {
          currentBalances[acc.id] = Number(acc.active_balance);
          netWorthToday += Number(acc.active_balance);
        });

        // Walk backwards through all transactions.
        // Record the net worth BEFORE undoing each transaction = state at start of that day.
        // This correctly handles multiple transactions on the same date.
        const balanceByDate: Record<string, number> = {};
        let runningTotal = netWorthToday;

        allTransactions.forEach((tx: Transaction) => {
          // Save state BEFORE undoing this transaction = balance at start of this day
          balanceByDate[tx.date] = runningTotal;
          
          const amt = Number(tx.amount);
          if (tx.type === 'income') {
            runningTotal -= amt;
          } else if (tx.type === 'expense') {
            runningTotal += amt;
          }
          // transfers: net worth conserved (from_account - to_account + = 0), skip
        });

        const dates = Object.keys(balanceByDate).sort();

        // Build history filtered from startDate onwards
        const history = dates
          .filter(date => date >= startDate)
          .map(date => ({
            name: date.slice(5),
            amount: balanceByDate[date],
            fullDate: date,
          }));

        // Always add today as last point with the real value
        const today = getLocalDateString();
        if (today >= startDate && !balanceByDate[today]) {
          history.push({ name: today.slice(5), amount: netWorthToday, fullDate: today });
        }

        // If no points in range, show the last known value before startDate
        if (history.length === 0) {
          const lastDateBefore = dates.filter(d => d < startDate).pop();
          const startBalance = lastDateBefore ? balanceByDate[lastDateBefore] : netWorthToday;
          history.push({ name: startDate.slice(5), amount: startBalance, fullDate: startDate });
        }

        setData({ history, current: currentBalances });
      }
      setLoading(false);
    }
    calculateBalances();
    const handleRefresh = () => calculateBalances();
    window.addEventListener('finance_tracker_refresh', handleRefresh);
    return () => window.removeEventListener('finance_tracker_refresh', handleRefresh);
  }, [startDate]);

  return { ...data, loading };
}

