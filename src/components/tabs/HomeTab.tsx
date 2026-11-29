'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { useTransactions, useBudgetCategories, useAccountBalances, useAccounts } from '@/hooks/useData';
// import { useDate } from '@/context/DateContext'; // Removed as no longer needed for recent transactions filter
import { Account } from '@/types/database';

import { BalanceHero } from '@/components/ui/BalanceHero';
import { NetWorthTimeRange, TimeRange } from '@/components/ui/NetWorthTimeRange';
import { AccountsAccordion } from '@/components/ui/AccountsAccordion';
import { RecentTransactions } from '@/components/ui/RecentTransactions';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { showToast, showConfirm } from '@/components/ui/GlobalUI';

interface HomeTabProps {
  isSensitiveVisible?: boolean;
}

export function HomeTab({ isSensitiveVisible = true }: HomeTabProps) {
  const { transactions: recentTransactions, loading: txLoading } = useTransactions(3);
  const { budgetCategories, loading: catLoading } = useBudgetCategories();
  const { accounts, addAccount, updateAccount, deleteAccount } = useAccounts();
  const { history, current: currentBalances } = useAccountBalances('2000-01-01');

  // Local State
  const [activeRange, setActiveRange] = useState<TimeRange>('MTD');
  const [showAccountForm, setShowAccountForm] = useState(false);
  const [editingAccount, setEditingAccount] = useState<string | null>(null);
  const [accountForm, setAccountForm] = useState({ name: '', balance: '', initialBalance: '', currency: 'EUR' });

  // Calculations
  const totalBalance = useMemo(() => {
    return Object.values(currentBalances).reduce((sum, b) => sum + b, 0);
  }, [currentBalances]);

  // Chart Data Processing
  const processedData = useMemo(() => {
    if (history.length === 0) return [];
    const base = [...history];
    const lastPoint = base[base.length - 1];
    if (Math.abs(lastPoint.amount - totalBalance) > 1) {
      base.push({
        ...lastPoint,
        name: 'Today',
        fullDate: new Date().toISOString().split('T')[0],
        amount: totalBalance,
      });
    }
    return base;
  }, [history, totalBalance]);

  const chartData = useMemo(() => {
    if (processedData.length === 0) return [];
    const now = new Date();
    let filterDate: Date;

    switch (activeRange) {
      case '7D': filterDate = new Date(now.setDate(now.getDate() - 7)); break;
      case '1M': filterDate = new Date(now.setMonth(now.getMonth() - 1)); break;
      case '1Y': filterDate = new Date(now.setFullYear(now.getFullYear() - 1)); break;
      case 'MTD': filterDate = new Date(now.getFullYear(), now.getMonth(), 1); break;
      case 'YTD': filterDate = new Date(now.getFullYear(), 0, 1); break;
      case 'MAX': return processedData;
      default: return processedData;
    }
    return processedData.filter(d => new Date(d.fullDate || d.name) >= filterDate);
  }, [processedData, activeRange]);


  // Handlers
  const handleAddAccount = () => {
    setEditingAccount(null);
    setAccountForm({ name: '', balance: '', initialBalance: '', currency: 'EUR' });
    setShowAccountForm(true);
  };

  const handleEditAccount = (acc: Account) => {
    setEditingAccount(acc.id);
    setAccountForm({
      name: acc.name,
      balance: acc.active_balance.toString(),
      initialBalance: acc.initial_balance.toString(),
      currency: acc.currency || 'EUR'
    });
    setShowAccountForm(true);
  };

  const handleDeleteAccount = (acc: Account) => {
    showConfirm(`Are you sure you want to delete ${acc.name}?`, async () => {
      await deleteAccount(acc.id);
    });
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();

    if (editingAccount) {
      const initialVal = parseFloat(accountForm.initialBalance.replace(',', '.'));
      const hasInitialChange = !isNaN(initialVal);

      const { error } = await updateAccount(editingAccount, {
        name: accountForm.name,
        currency: accountForm.currency,
        // If initial balance was provided, pass it — useData will recalculate active_balance automatically
        ...(hasInitialChange ? { initial_balance: initialVal } : {}),
      });
      if (error) showToast('Error updating account: ' + (error as { message: string }).message, 'error');
      else {
        showToast('Account updated — balance recalculated!', 'success');
        setShowAccountForm(false);
      }
    } else {
      const val = parseFloat(accountForm.balance.replace(',', '.')) || 0;
      const { error } = await addAccount(accountForm.name, val, accountForm.currency);
      if (error) showToast('Error adding account: ' + (error as { message: string }).message, 'error');
      else setShowAccountForm(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 w-full max-w-2xl mx-auto pb-6 animate-in slide-in-from-bottom-[10px] fade-in duration-500">

      {/* 1. Hero Section */}
      <BalanceHero totalBalance={totalBalance} isVisible={isSensitiveVisible} />

      {/* 2. Time Range Selector + Chart */}
      <NetWorthTimeRange
        chartData={chartData}
        selectedRange={activeRange}
        onRangeChange={setActiveRange}
        isSensitiveVisible={isSensitiveVisible}
      />

      {/* 3. Bank Accounts Accordion (Restored) */}
      <AccountsAccordion
        accounts={accounts}
        onAddClick={handleAddAccount}
        onEditClick={handleEditAccount}
        onDeleteClick={handleDeleteAccount}
        isSensitiveVisible={isSensitiveVisible}
      />

      {/* Account Form Modal (Restored) */}
      {showAccountForm && (
        <div className="glass-panel p-5 mt-[-10px] animate-in slide-in-from-top-2 fade-in relative z-0 border border-[rgba(255,255,255,0.1)]">
          <form onSubmit={handleSaveAccount} className="flex flex-col gap-4">
            <h3 className="text-heading-3 text-white">{editingAccount ? 'Edit Account' : 'New Account'}</h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <Input
                  label="Account Name"
                  placeholder="e.g. Main Checking"
                  value={accountForm.name}
                  onChange={e => setAccountForm({ ...accountForm, name: e.target.value })}
                  required
                />
              </div>
              {editingAccount ? (
                // EDIT MODE: show Initial Balance (recalculates active_balance on save)
                <>
                  <div className="col-span-2">
                    <Input
                      label="Initial Balance (opening balance — active balance will be recalculated)"
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      placeholder={accountForm.initialBalance || '0.00'}
                      value={accountForm.initialBalance}
                      onChange={e => setAccountForm({ ...accountForm, initialBalance: e.target.value })}
                    />
                  </div>
                  <div className="col-span-2 text-xs text-[var(--color-brand-secondary)] -mt-2 px-1">
                    💡 Changing the opening balance will automatically recalculate the current balance based on all your transactions.
                  </div>
                </>
              ) : (
                // CREATE MODE: show balance directly (becomes both initial and active)
                <Input
                  label="Opening Balance"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  placeholder="0.00"
                  value={accountForm.balance}
                  onChange={e => setAccountForm({ ...accountForm, balance: e.target.value })}
                  required
                />
              )}
              <Input
                label="Currency"
                placeholder="EUR"
                value={accountForm.currency}
                onChange={e => setAccountForm({ ...accountForm, currency: e.target.value })}
                required
              />
            </div>
            <div className="flex justify-end gap-2 mt-2">
              <Button variant="ghost" type="button" onClick={() => setShowAccountForm(false)}>
                Cancel
              </Button>
              <Button type="submit">
                {editingAccount ? 'Save Changes' : 'Create Account'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* 4. Quick Actions */}
      <div className="flex flex-col gap-3 mt-4">
        <Link href="/add" className="w-full relative group">
          <div className="absolute inset-0 bg-gradient-to-r from-[var(--color-brand-accent)] to-[#10B981] rounded-xl blur opacity-30 group-hover:opacity-50 transition-opacity"></div>
          <Button fullWidth className="relative bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] text-white active:bg-[rgba(255,255,255,0.1)] py-4 rounded-xl gap-2 font-bold text-[15px] shadow-xl active:scale-[0.98] transition-all touch-manipulation">
            <span>Add Transaction</span>
          </Button>
        </Link>
      </div>

      {/* 5. Recent Transactions */}
      {txLoading || catLoading ? (
        <div className="glass-panel p-6 flex justify-center items-center text-[var(--color-brand-secondary)] text-sm font-medium">
          Loading transactions...
        </div>
      ) : (
        <RecentTransactions
          transactions={recentTransactions}
          categories={budgetCategories}
          onOpenAll={() => {
            window.location.href = '/transactions';
          }}
        />
      )}

    </div>
  );
}
