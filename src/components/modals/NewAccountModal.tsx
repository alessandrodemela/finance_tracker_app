'use client';

import React, { useState, useEffect } from 'react';
import { X, Save, Wallet, Euro, Type, CircleDollarSign } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { showToast } from '@/components/ui/GlobalUI';

interface NewAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function NewAccountModal({ isOpen, onClose, onSuccess }: NewAccountModalProps) {
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    name: '',
    initial_balance: '',
    currency: 'EUR',
  });

  useEffect(() => {
    if (!isOpen) {
      setFormData({
        name: '',
        initial_balance: '',
        currency: 'EUR',
      });
      setSubmitted(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.initial_balance) return;

    setLoading(true);
    const balanceNum = Math.round(parseFloat(formData.initial_balance.replace(',', '.')) * 100) / 100;

    try {
      const { error } = await supabase
        .from('accounts')
        .insert([{ 
          name: formData.name, 
          initial_balance: balanceNum,
          active_balance: balanceNum, // Initial active_balance matches initial_balance
          currency: formData.currency
        }]);

      if (error) throw error;
      
      setSubmitted(true);
      if (onSuccess) onSuccess();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error occurred';
      showToast('Error: ' + message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
      <div
        className="absolute inset-0 bg-black/80 backdrop-blur-md animate-in fade-in duration-500"
        onClick={onClose}
      />

      <div className={cn(
        "relative w-full max-w-xl bg-[#0D0D0D] border border-white/10 rounded-[2.5rem] shadow-[0_0_100px_rgba(0,0,0,0.8)] overflow-hidden animate-in zoom-in-95 duration-500",
        submitted && "py-20 px-10 text-center"
      )}>

        {submitted ? (
          <div className="flex flex-col items-center gap-8">
            <div className="w-24 h-24 bg-[var(--color-brand-success)]/10 text-[var(--color-brand-success)] rounded-full flex items-center justify-center shadow-[0_0_50px_rgba(16,185,129,0.1)] border border-[var(--color-brand-success)]/20">
              <Save size={40} />
            </div>
            <div className="flex flex-col gap-2">
              <h1 className="text-3xl font-bold text-white tracking-tight">ACCOUNT CREATED</h1>
              <p className="text-[var(--color-brand-secondary)] text-sm font-medium">New financial source added</p>
            </div>
            <Button onClick={onClose} fullWidth className="py-4 rounded-xl font-bold bg-white text-black hover:bg-white/90 shadow-2xl transition-all">
              Close
            </Button>
          </div>
        ) : (
          <div className="p-8 sm:p-10">
            <div className="flex items-center justify-between mb-8">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center">
                  <Wallet size={20} className="text-white" />
                </div>
                <h2 className="text-white font-bold text-lg">New Account</h2>
              </div>
              <button onClick={onClose} className="p-2 text-white/40 hover:text-white transition-colors">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Account Name */}
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-[var(--color-brand-secondary)] uppercase tracking-wider flex items-center gap-2">
                  <Type size={12} /> Account Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Revolut, Main Bank, Cash"
                  autoFocus
                  required
                  className="w-full bg-white/5 border border-white/10 rounded-xl py-3 px-4 text-base font-medium text-white outline-none focus:border-white/20 transition-all"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
              </div>

              {/* Initial Balance */}
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-[var(--color-brand-secondary)] uppercase tracking-wider flex items-center gap-2">
                  <Euro size={12} /> Opening Balance
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    required
                    className="w-full bg-white/5 border border-white/10 rounded-xl py-3 px-4 pl-10 text-base font-mono font-medium text-white outline-none focus:border-white/20 transition-all"
                    value={formData.initial_balance}
                    onChange={(e) => setFormData({ ...formData, initial_balance: e.target.value })}
                  />
                  <Euro className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                </div>
              </div>

              {/* Currency Selector */}
              <div className="flex flex-col gap-2 opacity-60 pointer-events-none">
                <label className="text-xs font-bold text-[var(--color-brand-secondary)] uppercase tracking-wider flex items-center gap-2">
                  <CircleDollarSign size={12} /> Currency
                </label>
                <div className="w-full bg-white/5 border border-white/10 rounded-xl py-3 px-4 text-sm font-medium text-white">
                  EUR - Euro
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-3 rounded-xl font-bold text-sm bg-white/5 border border-white/10 text-white hover:bg-white/10 transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-[2] py-3 rounded-xl font-bold text-sm bg-white text-black hover:bg-white/90 shadow-lg transition-all active:scale-[0.98] disabled:opacity-50"
                >
                  {loading ? 'Processing...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
