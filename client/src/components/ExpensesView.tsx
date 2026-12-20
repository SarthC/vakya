import { useState, useEffect } from 'react';
import { Plus, X } from 'lucide-react';
import PageHeader from './PageHeader';
import type { Expense } from '../types/vakya';

interface ExpensesViewProps {
  onRefresh: () => void;
}

const CATEGORIES = ['TRANSPORT', 'HAMALI', 'MANDI_FEE', 'COMMISSION', 'UTILITY', 'SUPPLIER', 'TEA_SNACKS', 'MISC'] as const;

const categoryColors: Record<string, { bg: string; text: string }> = {
  TRANSPORT: { bg: 'bg-[#DBEAFE]', text: 'text-[#1E40AF]' },
  HAMALI: { bg: 'bg-[#E0E7FF]', text: 'text-[#3730A3]' },
  MANDI_FEE: { bg: 'bg-[#FEF3C7]', text: 'text-[#92400E]' },
  COMMISSION: { bg: 'bg-[#FCE7F3]', text: 'text-[#9D174D]' },
  UTILITY: { bg: 'bg-[#FEF3C7]', text: 'text-[#92400E]' },
  SUPPLIER: { bg: 'bg-[#E0E7FF]', text: 'text-[#3730A3]' },
  TEA_SNACKS: { bg: 'bg-[#FCE7F3]', text: 'text-[#9D174D]' },
  MISC: { bg: 'bg-[#F3F4F6]', text: 'text-[#374151]' },
};

export default function ExpensesView({ onRefresh }: ExpensesViewProps) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [summary, setSummary] = useState({ todaySales: 0, todayExpenses: 0, netProfit: 0 });
  const [showAddModal, setShowAddModal] = useState(false);
  const [newExpense, setNewExpense] = useState({ amount: 0, category: 'MISC' as string, description: '' });

  const load = async () => {
    try {
      const [expRes, sumRes] = await Promise.all([
        fetch('/api/expenses'),
        fetch('/api/expenses/summary'),
      ]);
      setExpenses(await expRes.json());
      setSummary(await sumRes.json());
    } catch {}
  };

  useEffect(() => { load(); }, []);

  const handleAdd = async () => {
    try {
      await fetch('/api/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newExpense),
      });
      setShowAddModal(false);
      setNewExpense({ amount: 0, category: 'MISC', description: '' });
      load();
      onRefresh();
    } catch {}
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) +
      ' ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-8">
      <PageHeader eyebrow="FPO COST & REALIZATION TRACKER" title="Transport & Mandi Costs" subtitle="Track tempo bhada, hamali, and mandi fees to compute transparent net farmer realization." />

      {/* P&L Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-4 mb-4 sm:mb-6">
        {[
          { label: 'GROSS PRODUCE SALES', value: summary.todaySales, color: '#166534' },
          { label: 'TRANSPORT & MANDI COSTS', value: summary.todayExpenses, color: '#991B1B' },
          { label: 'NET FARMER REALIZATION', value: summary.netProfit, color: summary.netProfit >= 0 ? '#166534' : '#991B1B' },
        ].map(card => (
          <div key={card.label} className="rounded-[4px] bg-[#F3F4F4] border-2 border-[#612D53] p-3 sm:p-5">
            <p className="text-[10px] sm:text-[11px] uppercase tracking-[0.08em] text-[#64748B] font-semibold">{card.label}</p>
            <p className="text-[20px] sm:text-[28px] font-bold mt-1" style={{ color: card.color }}>₹{card.value.toLocaleString('en-IN')}</p>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between mb-3 sm:mb-4">
        <p className="text-[12px] sm:text-[13px] text-[#6B7280]">{expenses.length} expenses logged</p>
        <button onClick={() => setShowAddModal(true)} className="bg-[#612D53] hover:bg-[#853953] text-white font-semibold text-[11px] sm:text-[13px] px-3 sm:px-4 py-1.5 sm:py-2 rounded-[3px] inline-flex items-center gap-1 transition-colors">
          <Plus size={13} /> Log Expense
        </button>
      </div>

      {/* Mobile Expense Cards (< md) */}
      <div className="md:hidden space-y-2.5">
        {expenses.length === 0 ? (
          <div className="rounded-[4px] border-2 border-[#612D53] bg-[#F3F4F4] p-8 text-center text-[12px] text-[#6B7280]">No expenses logged</div>
        ) : expenses.map((exp, idx) => {
          const cat = categoryColors[exp.category] || categoryColors.MISC;
          return (
            <div key={exp._id || idx} className="rounded-[4px] border-2 border-[#612D53] bg-[#F3F4F4] p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className={`${cat.bg} ${cat.text} text-[10px] font-semibold px-2 py-0.5 rounded-[3px]`}>{exp.category.replace('_', ' ')}</span>
                <span className="text-[14px] font-bold text-[#991B1B]">₹{exp.amount}</span>
              </div>
              <p className="text-[12px] text-[#2C2C2C]">{exp.description}</p>
              <p className="text-[10px] text-[#6B7280]">{formatDate(exp.createdAt)}</p>
            </div>
          );
        })}
      </div>

      <div className="hidden md:block rounded-[4px] border-2 border-[#612D53] bg-[#F3F4F4] overflow-x-auto">
        <table className="w-full min-w-[540px]">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#612D53]">
              {['DATE', 'CATEGORY', 'DESCRIPTION', 'AMOUNT (₹)'].map(h => (
                <th key={h} className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold text-left px-4 py-3">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {expenses.length === 0 ? (
              <tr><td colSpan={4} className="text-center py-12 text-[14px] text-[#6B7280]">No expenses logged</td></tr>
            ) : expenses.map((exp, idx) => {
              const cat = categoryColors[exp.category] || categoryColors.MISC;
              return (
                <tr key={exp._id || idx} className="border-b border-[#612D53] hover:bg-[#F3F4F4]">
                  <td className="px-4 py-3 text-[13px] text-[#6B7280]">{formatDate(exp.createdAt)}</td>
                  <td className="px-4 py-3">
                    <span className={`${cat.bg} ${cat.text} text-[12px] px-2.5 py-1 rounded-[3px]`}>{exp.category.replace('_', ' ')}</span>
                  </td>
                  <td className="px-4 py-3 text-[14px] text-[#2C2C2C]">{exp.description}</td>
                  <td className="px-4 py-3 text-[14px] font-semibold text-[#991B1B]">₹{exp.amount}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Add Expense Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-[#F3F4F4] rounded-[4px] border-2 border-[#612D53] w-full max-w-[420px] p-5 sm:p-6">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-[18px] font-bold text-[#2C2C2C]">Log Expense</h3>
              <button onClick={() => setShowAddModal(false)} className="text-[#6B7280] hover:text-[#2C2C2C]"><X size={18} /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold">Amount (₹)</label>
                <input type="number" value={newExpense.amount || ''} onChange={e => setNewExpense(p => ({ ...p, amount: parseFloat(e.target.value) || 0 }))} className="w-full h-[42px] bg-[#F3F4F4] border-2 border-[#2C2C2C] focus:border-[#2C2C2C] focus:outline-none rounded-[3px] px-3.5 text-[14px] mt-1" />
              </div>
              <div>
                <label className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold">Category</label>
                <select value={newExpense.category} onChange={e => setNewExpense(p => ({ ...p, category: e.target.value }))} className="w-full h-[42px] bg-[#F3F4F4] border-2 border-[#2C2C2C] focus:border-[#2C2C2C] focus:outline-none rounded-[3px] px-3.5 text-[14px] mt-1">
                  {CATEGORIES.map(c => <option key={c} value={c}>{c.replace('_', ' ')}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold">Description</label>
                <input type="text" value={newExpense.description} onChange={e => setNewExpense(p => ({ ...p, description: e.target.value }))} className="w-full h-[42px] bg-[#F3F4F4] border-2 border-[#2C2C2C] focus:border-[#2C2C2C] focus:outline-none rounded-[3px] px-3.5 text-[14px] mt-1" />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => setShowAddModal(false)} className="bg-[#F3F4F4] border-2 border-[#612D53] hover:bg-[#F3F4F4] text-[#4B5563] font-medium text-[13px] px-4 py-2 rounded-[3px]">Cancel</button>
              <button onClick={handleAdd} className="bg-[#612D53] hover:bg-[#853953] text-white font-semibold text-[13px] px-4 py-2 rounded-[3px]">Log Expense</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
