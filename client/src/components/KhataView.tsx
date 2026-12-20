import { useState, useEffect } from 'react';
import { Plus, X } from 'lucide-react';
import PageHeader from './PageHeader';
import type { Customer } from '../types/vakya';

interface KhataViewProps {
  onRefresh: () => void;
}

export default function KhataView({ onRefresh }: KhataViewProps) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [paymentPhone, setPaymentPhone] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [newCustomer, setNewCustomer] = useState({ name: '', phone: '' });

  const load = async () => {
    try {
      const res = await fetch('/api/customers');
      setCustomers(await res.json());
    } catch {}
  };

  useEffect(() => { load(); }, []);

  const handleAddCustomer = async () => {
    if (!newCustomer.name || !newCustomer.phone) return;
    try {
      await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newCustomer),
      });
      setShowAddModal(false);
      setNewCustomer({ name: '', phone: '' });
      load();
      onRefresh();
    } catch {}
  };

  const handleRepayment = async () => {
    if (!paymentPhone || !paymentAmount) return;
    try {
      await fetch(`/api/customers/${paymentPhone}/repayment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: parseFloat(paymentAmount) }),
      });
      setPaymentPhone(null);
      setPaymentAmount('');
      load();
      onRefresh();
    } catch {}
  };

  const totalKhata = customers.reduce((sum, c) => sum + (c.khataBalance || 0), 0);

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      <PageHeader eyebrow="BUYER CREDIT & DUES LEDGER" title="Buyer Dues Ledger" subtitle="Manage institutional buyer credit accounts, outstanding balances, and repayments." />

      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 sm:mb-4">
        <div className="flex items-center gap-3">
          <p className="text-[12px] sm:text-[13px] text-[#6B7280]">{customers.length} buyers</p>
          <span className="text-[12px] sm:text-[13px] font-semibold text-[#991B1B]">Total Pending: ₹{totalKhata.toLocaleString('en-IN')}</span>
        </div>
        <button onClick={() => setShowAddModal(true)} className="bg-[#612D53] hover:bg-[#853953] text-white font-semibold text-[11px] sm:text-[13px] px-3 sm:px-4 py-1.5 sm:py-2 rounded-[3px] inline-flex items-center gap-1 transition-colors">
          <Plus size={13} /> New Buyer
        </button>
      </div>

      {/* Mobile Buyer Dues Cards (< md) */}
      <div className="md:hidden space-y-2.5">
        {customers.length === 0 ? (
          <div className="rounded-[4px] border-2 border-[#612D53] bg-[#F3F4F4] p-8 text-center text-[12px] text-[#6B7280]">No customers found</div>
        ) : customers.map(cust => (
          <div key={cust._id || cust.phone} className="rounded-[4px] border-2 border-[#612D53] bg-[#F3F4F4] p-3 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#2C2C2C] truncate">{cust.name}</p>
                <p className="text-[11px] text-[#6B7280]">{cust.phone}</p>
              </div>
              <div className="shrink-0">
                {cust.khataBalance > 0 ? (
                  <span className="text-[14px] font-bold text-[#991B1B]">₹{cust.khataBalance}</span>
                ) : (
                  <span className="bg-[#DCFCE7] text-[#166534] text-[11px] px-2 py-0.5 rounded-[3px]">Clear</span>
                )}
              </div>
            </div>
            <div className="flex items-center justify-between pt-1.5 border-t border-[#F3F4F6] text-[11px]">
              <span className="text-[#6B7280]">{formatDate(cust.updatedAt)}</span>
              {cust.khataBalance > 0 && (
                <button onClick={() => setPaymentPhone(cust.phone)} className="text-[#612D53] hover:underline font-semibold">Record Payment</button>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="hidden md:block rounded-[4px] border-2 border-[#612D53] bg-[#F3F4F4] overflow-x-auto">
        <table className="w-full min-w-[580px]">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#612D53]">
              {['CUSTOMER', 'PHONE', 'OUTSTANDING (₹)', 'LAST UPDATED', 'ACTION'].map(h => (
                <th key={h} className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold text-left px-4 py-3">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {customers.length === 0 ? (
              <tr><td colSpan={5} className="text-center py-12 text-[14px] text-[#6B7280]">No customers found</td></tr>
            ) : customers.map(cust => (
              <tr key={cust._id || cust.phone} className="border-b border-[#612D53] hover:bg-[#F3F4F4]">
                <td className="px-4 py-3 text-[14px] font-medium text-[#2C2C2C]">{cust.name}</td>
                <td className="px-4 py-3 text-[13px] text-[#6B7280]">{cust.phone}</td>
                <td className="px-4 py-3">
                  {cust.khataBalance > 0 ? (
                    <span className="text-[14px] font-semibold text-[#991B1B]">₹{cust.khataBalance}</span>
                  ) : (
                    <span className="bg-[#DCFCE7] text-[#166534] text-[12px] px-2.5 py-1 rounded-[3px]">Clear</span>
                  )}
                </td>
                <td className="px-4 py-3 text-[13px] text-[#6B7280]">{formatDate(cust.updatedAt)}</td>
                <td className="px-4 py-3">
                  {cust.khataBalance > 0 && (
                    <button onClick={() => setPaymentPhone(cust.phone)} className="text-[#612D53] hover:underline text-[13px] font-medium">Record Payment</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Add Customer Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-[#F3F4F4] rounded-[4px] border-2 border-[#612D53] w-full max-w-[400px] p-5 sm:p-6">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-[18px] font-bold text-[#2C2C2C]">New Customer</h3>
              <button onClick={() => setShowAddModal(false)} className="text-[#6B7280] hover:text-[#2C2C2C]"><X size={18} /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold">Name</label>
                <input type="text" value={newCustomer.name} onChange={e => setNewCustomer(p => ({ ...p, name: e.target.value }))} className="w-full h-[42px] bg-[#F3F4F4] border-2 border-[#2C2C2C] focus:border-[#2C2C2C] focus:outline-none rounded-[3px] px-3.5 text-[14px] mt-1" />
              </div>
              <div>
                <label className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold">Phone</label>
                <input type="tel" value={newCustomer.phone} onChange={e => setNewCustomer(p => ({ ...p, phone: e.target.value }))} className="w-full h-[42px] bg-[#F3F4F4] border-2 border-[#2C2C2C] focus:border-[#2C2C2C] focus:outline-none rounded-[3px] px-3.5 text-[14px] mt-1" />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => setShowAddModal(false)} className="bg-[#F3F4F4] border-2 border-[#612D53] hover:bg-[#F3F4F4] text-[#4B5563] font-medium text-[13px] px-4 py-2 rounded-[3px]">Cancel</button>
              <button onClick={handleAddCustomer} className="bg-[#612D53] hover:bg-[#853953] text-white font-semibold text-[13px] px-4 py-2 rounded-[3px]">Add Customer</button>
            </div>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      {paymentPhone && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-[#F3F4F4] rounded-[4px] border-2 border-[#612D53] w-[360px] p-6">
            <h3 className="text-[18px] font-bold text-[#2C2C2C] mb-4">Record Khata Payment</h3>
            <p className="text-[13px] text-[#6B7280] mb-3">
              Customer: {customers.find(c => c.phone === paymentPhone)?.name} ({paymentPhone})
            </p>
            <label className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold">Payment Amount (₹)</label>
            <input type="number" value={paymentAmount} onChange={e => setPaymentAmount(e.target.value)} className="w-full h-[42px] bg-[#F3F4F4] border-2 border-[#2C2C2C] focus:border-[#2C2C2C] focus:outline-none rounded-[3px] px-3.5 text-[14px] mt-1" />
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => { setPaymentPhone(null); setPaymentAmount(''); }} className="bg-[#F3F4F4] border-2 border-[#612D53] hover:bg-[#F3F4F4] text-[#4B5563] font-medium text-[13px] px-4 py-2 rounded-[3px]">Cancel</button>
              <button onClick={handleRepayment} className="bg-[#853953] hover:bg-[#612D53] text-white font-semibold text-[13px] px-4 py-2 rounded-[3px]">Record Payment</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
