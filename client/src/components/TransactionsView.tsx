import { useState, useEffect } from 'react';
import PageHeader from './PageHeader';
import type { Bill } from '../types/vakya';

interface TransactionsViewProps {
  onRefresh: () => void;
}

export default function TransactionsView({ onRefresh }: TransactionsViewProps) {
  const [bills, setBills] = useState<Bill[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch('/api/bills');
        setBills(await res.json());
      } catch {}
    };
    load();
  }, []);

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) +
      ' ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  };

  const getPaymentBadge = (mode: string) => {
    switch (mode) {
      case 'UPI': return <span className="bg-[#DCFCE7] text-[#166534] text-[12px] px-2.5 py-1 rounded-[3px]">UPI</span>;
      case 'CASH': return <span className="bg-[#F3F4F6] text-[#374151] text-[12px] px-2.5 py-1 rounded-[3px]">CASH</span>;
      case 'KHATA': return <span className="bg-[#FEF3C7] text-[#92400E] text-[12px] px-2.5 py-1 rounded-[3px]">KHATA</span>;
      default: return <span className="text-[12px] text-[#6B7280]">{mode}</span>;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PAID': return <span className="bg-[#DCFCE7] text-[#166534] border border-[#BBF7D0] text-[12px] px-2.5 py-1 rounded-[3px]">PAID</span>;
      case 'PENDING_PAYMENT': return <span className="bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-[12px] px-2.5 py-1 rounded-[3px]">PENDING</span>;
      case 'KHATA_LOGGED': return <span className="bg-[#FEE2E2] text-[#991B1B] border border-[#FECACA] text-[12px] px-2.5 py-1 rounded-[3px]">KHATA</span>;
      default: return <span className="text-[12px] text-[#6B7280]">{status}</span>;
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-8">
      <PageHeader eyebrow="COLLECTIVE SELLING & ORDER LEDGER" title="Buyer Orders & Receipts" subtitle="View all institutional buyer orders, payment statuses, UTR verifications, and credit records." />

      {/* Mobile Card List (< md) */}
      <div className="md:hidden space-y-2.5">
        {bills.length === 0 ? (
          <div className="rounded-[4px] border-2 border-[#612D53] bg-[#F3F4F4] p-8 text-center text-[12px] text-[#6B7280]">
            No transactions found
          </div>
        ) : bills.map(bill => (
          <div key={bill._id || bill.billNumber} className="rounded-[4px] border-2 border-[#612D53] bg-[#F3F4F4] p-3 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#2C2C2C] truncate">{bill.customerName}</p>
                <p className="text-[11px] font-mono text-[#6B7280]">{bill.billNumber}</p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-[14px] font-bold text-[#2C2C2C]">₹{bill.grandTotal}</p>
                <div className="mt-0.5">{getStatusBadge(bill.status)}</div>
              </div>
            </div>
            <p className="text-[11px] text-[#4B5563] line-clamp-2">
              {bill.items.map(i => `${i.name} × ${i.qty}`).join(', ')}
            </p>
            <div className="flex items-center justify-between pt-1.5 border-t border-[#F3F4F6] text-[11px] text-[#6B7280]">
              <div>{getPaymentBadge(bill.paymentMode)}</div>
              <span>{formatDate(bill.createdAt)}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop Table (>= md) */}
      <div className="hidden md:block rounded-[4px] border-2 border-[#612D53] bg-[#F3F4F4] overflow-x-auto">
        <table className="w-full min-w-[700px]">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#612D53]">
              {['BILL ID', 'CUSTOMER', 'ITEMS', 'AMOUNT (₹)', 'PAYMENT', 'STATUS', 'DATE'].map(h => (
                <th key={h} className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold text-left px-4 py-3">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {bills.length === 0 ? (
              <tr><td colSpan={7} className="text-center py-12 text-[14px] text-[#6B7280]">No transactions found</td></tr>
            ) : bills.map(bill => (
              <tr key={bill._id || bill.billNumber} className="border-b border-[#612D53] hover:bg-[#F3F4F4]">
                <td className="px-4 py-3 text-[13px] font-mono text-[#4B5563]">{bill.billNumber}</td>
                <td className="px-4 py-3 text-[14px] text-[#2C2C2C]">{bill.customerName}</td>
                <td className="px-4 py-3 text-[13px] text-[#6B7280]">
                  {bill.items.map(i => `${i.name} × ${i.qty}`).join(', ')}
                </td>
                <td className="px-4 py-3 text-[14px] font-semibold text-[#2C2C2C]">₹{bill.grandTotal}</td>
                <td className="px-4 py-3">{getPaymentBadge(bill.paymentMode)}</td>
                <td className="px-4 py-3">{getStatusBadge(bill.status)}</td>
                <td className="px-4 py-3 text-[13px] text-[#6B7280]">{formatDate(bill.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
