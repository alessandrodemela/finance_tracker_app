'use client';

import React, { useState, useEffect } from 'react';
import { X, Save, Wallet, Euro, Type, CircleDollarSign } from 'lucide-react';
import { Account } from '@/types/database';
import { Button } from '@/components/ui/Button';

interface EditAccountModalProps {
  isOpen: boolean;
  account: Account | null;
  onClose: () => void;
  onSave: (id: string, data: { name: string; currency: string; initial_balance?: number }) => Promise<{ error?: unknown }>;
}

export function EditAccountModal({ isOpen, account, onClose, onSave }: EditAccountModalProps) {
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    initialBalance: '',
    currency: 'EUR',
  });

  useEffect(() => {
    if (isOpen && account) {
      setFormData({
        name: account.name,
        initialBalance: account.initial_balance.toString(),
        currency: account.currency || 'EUR',
      });
    }
    if (!isOpen) {
      setLoading(false);
    }
  }, [isOpen, account]);

  if (!isOpen || !account) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name) return;

    setLoading(true);
    const initialVal = parseFloat(formData.initialBalance.replace(',', '.'));

    const { error } = await onSave(account.id, {
      name: formData.name,
      currency: formData.currency,
      ...(isFinite(initialVal) ? { initial_balance: initialVal } : {}),
    });

    setLoading(false);
    if (!error) onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
      <div
        className="absolute inset-0 bg-black/80 backdrop-blur-md animate-in fade-in duration-500"
        onClick={onClose}
      />

      <div className="relative w-full max-w-xl bg-[#0D0D0D] border border-white/10 rounded-[2.5rem] shadow-[0_0_100px_rgba(0,0,0,0.8)] overflow-hidden animate-in zoom-in-95 duration-500">
        <div className="p-10">
          {/* Header */}
          <div className="flex items-center justify-between mb-12">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center">
                <Wallet size={20} className="text-white" />
              </div>
              <h2 className="text-white font-black text-lg uppercase tracking-tighter">Edit Account</h2>
            </div>
            <button onClick={onClose} className="p-2 text-white/40 hover:text-white transition-colors">
              <X size={20} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-10">
            {/* Account Name */}
            <div className="flex flex-col gap-4">
              <span className="text-[10px] font-black text-[var(--color-brand-secondary)] uppercase tracking-[0.4em] flex items-center gap-2">
                <Type size={12} /> Account Name
              </span>
              <input
                type="text"
                placeholder="e.g. Revolut, Main Bank, Cash"
                autoFocus
                required
                className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 px-6 text-lg font-bold text-white outline-none focus:border-white/20 transition-all"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />
            </div>

            {/* Opening Balance */}
            <div className="flex flex-col gap-4">
              <span className="text-[10px] font-black text-[var(--color-brand-secondary)] uppercase tracking-[0.4em] flex items-center gap-2">
                <Euro size={12} /> Opening Balance
              </span>
              <div className="relative">
                <input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 px-6 pl-12 text-lg font-mono font-bold text-white outline-none focus:border-white/20 transition-all"
                  value={formData.initialBalance}
                  onChange={(e) => setFormData({ ...formData, initialBalance: e.target.value })}
                />
                <Euro className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20" />
              </div>
              <p className="text-[10px] font-bold text-[var(--color-brand-secondary)] uppercase tracking-[0.2em] -mt-1">
                💡 Changing this will auto-recalculate the current balance
              </p>
            </div>

            {/* Currency (read-only) */}
            <div className="flex flex-col gap-4 opacity-50 pointer-events-none">
              <span className="text-[10px] font-black text-[var(--color-brand-secondary)] uppercase tracking-[0.4em] flex items-center gap-2">
                <CircleDollarSign size={12} /> Currency
              </span>
              <div className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 px-6 text-sm font-bold text-white">
                EUR - Euro
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-4 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-5 rounded-2xl font-black uppercase tracking-[0.2em] text-[10px] bg-white/5 border border-white/10 text-white hover:bg-white/10 transition-all shadow-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-[2] py-5 rounded-2xl font-black uppercase tracking-[0.2em] text-[10px] bg-white text-black hover:bg-white/90 shadow-[0_20px_40px_rgba(255,255,255,0.05)] transition-all active:scale-[0.98]"
              >
                {loading ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
