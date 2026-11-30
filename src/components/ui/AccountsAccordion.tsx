'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Edit2, Trash2, Plus, Building2, RefreshCw } from 'lucide-react';
import { Account } from '@/types/database';

interface AccountsAccordionProps {
  accounts: Account[];
  onAddClick: () => void;
  onEditClick: (account: Account) => void;
  onDeleteClick: (account: Account) => void;
  onRecalculateClick?: () => void;
  isRecalculating?: boolean;
  isSensitiveVisible?: boolean;
}

export function AccountsAccordion({
  accounts,
  onAddClick,
  onEditClick,
  onDeleteClick,
  onRecalculateClick,
  isRecalculating = false,
  isSensitiveVisible = true
}: AccountsAccordionProps) {
  const [expanded, setExpanded] = useState(false);

  const totalBalance = accounts.reduce((sum, acc) => sum + (Number(acc.active_balance) || 0), 0);

  return (
    <div className="glass-panel overflow-hidden transition-all duration-400 ease-[cubic-bezier(0.25,1,0.5,1)] flex flex-col">
      {/* Header (Fisso in alto) */}
      <div
        className="p-5 flex items-center justify-between cursor-pointer hover:bg-[rgba(255,255,255,0.02)] transition-colors active:bg-[rgba(255,255,255,0.04)] sticky top-0 z-10 bg-[rgba(13,13,13,0.95)] backdrop-blur-md border-b border-[rgba(255,255,255,0.05)]"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-center gap-3 text-white">
          <div className={`p-1 rounded-md transition-colors ${expanded ? 'bg-[rgba(0,210,255,0.1)] text-[var(--color-brand-accent)]' : 'bg-[rgba(255,255,255,0.05)] text-[var(--color-brand-secondary)]'}`}>
            {expanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
          </div>
          <span className="font-bold tracking-wide text-base">Bank Accounts</span>
        </div>
        <div className="flex items-center gap-3">
          {onRecalculateClick && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onRecalculateClick();
              }}
              disabled={isRecalculating}
              className="px-3 py-1.5 rounded-lg border border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.1)] text-white hover:text-white transition-all flex items-center gap-1.5 text-xs font-semibold disabled:opacity-50"
              title="Ricalcola saldi da saldo iniziale e transazioni"
            >
              <RefreshCw size={13} className={isRecalculating ? 'animate-spin text-[var(--color-brand-accent)]' : ''} />
              <span>{isRecalculating ? 'Syncing...' : 'Sync Balance'}</span>
            </button>
          )}
          <div className="flex flex-col items-end">
            <span className={`font-bold text-white text-[15px] transition-all duration-500 ${!isSensitiveVisible ? 'blur-sm select-none opacity-50' : ''}`}>
              €{totalBalance.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </div>
      </div>

      {/* Expanded Content (Scorrevole) */}
      <div
        className={`transition-all duration-400 ease-[cubic-bezier(0.25,1,0.5,1)] ${expanded ? 'opacity-100 flex flex-col' : 'max-h-0 opacity-0 pointer-events-none overflow-hidden'
          }`}
      >
        {/* Lista conti scrollabile */}
        <div className="p-4 flex flex-col gap-3 bg-[rgba(0,0,0,0.15)] inner-shadow max-h-[380px] overflow-y-auto custom-scrollbar">
          {accounts.map((account) => (
            <div
              key={account.id}
              className="group flex flex-col p-4 rounded-xl bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.03)] hover:border-[rgba(255,255,255,0.1)] hover:bg-[rgba(255,255,255,0.04)] transition-all duration-300 relative overflow-hidden shrink-0"
            >
              {/* Subtle accent line on hover */}
              <div className="absolute left-0 top-0 bottom-0 w-[2px] bg-[var(--color-brand-accent)] opacity-0 group-hover:opacity-100 transition-opacity" />

              <div className="flex items-center justify-between">
                <div className="flex flex-col gap-1">
                  <span className={`text-sm font-semibold text-white drop-shadow-sm flex items-center gap-1.5 transition-all duration-500 ${!isSensitiveVisible ? 'blur-sm select-none opacity-50' : ''}`}>
                    <Building2 size={14} className="text-[var(--color-brand-secondary)]" />
                    {account.name}
                  </span>
                  <span className="text-[11px] font-medium tracking-wide text-[var(--color-brand-secondary)]">
                    {account.currency || 'EUR'}
                  </span>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`font-bold text-white text-[15px] transition-all duration-500 ${!isSensitiveVisible ? 'blur-sm select-none opacity-50' : ''}`}>
                    {account.currency === 'USD' ? '$' : '€'}
                    {Number(account.active_balance || 0).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              {/* Actions always visible as requested */}
              <div className="flex items-center justify-end gap-2 mt-3 transition-all duration-300">
                <button
                  onClick={(e) => { e.stopPropagation(); onEditClick(account); }}
                  className="px-3 py-1.5 rounded-lg bg-[rgba(255,255,255,0.05)] active:bg-[rgba(255,255,255,0.1)] text-[var(--color-brand-secondary)] active:text-white transition-colors flex items-center gap-1.5 text-xs font-semibold"
                >
                  <Edit2 size={12} />
                  <span>Edit</span>
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); onDeleteClick(account); }}
                  className="px-3 py-1.5 rounded-lg bg-[rgba(240,90,100,0.05)] active:bg-[rgba(240,90,100,0.15)] text-[var(--color-brand-secondary)] active:text-[#F05A64] transition-colors flex items-center gap-1.5 text-xs font-semibold"
                >
                  <Trash2 size={12} />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          ))}

          <button
            onClick={onAddClick}
            className="w-full mt-2 py-4 rounded-xl border border-dashed border-[rgba(255,255,255,0.15)] text-[var(--color-brand-secondary)] hover:text-white hover:border-[rgba(255,255,255,0.3)] hover:bg-[rgba(255,255,255,0.02)] transition-all duration-300 flex items-center justify-center gap-2 text-sm font-bold tracking-wide uppercase shrink-0"
          >
            <Plus size={16} />
            <span>Add New Account</span>
          </button>
        </div>
      </div>
    </div>
  );
}
