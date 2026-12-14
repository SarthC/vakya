import { DollarSign, TrendingDown, TrendingUp, Wallet } from 'lucide-react';

interface KpiStripProps {
  todaySales: number;
  todayExpenses: number;
  netProfit: number;
  pendingKhata: number;
}

const formatCurrency = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

export default function KpiStrip({ todaySales, todayExpenses, netProfit, pendingKhata }: KpiStripProps) {
  const cards = [
    { label: 'GROSS PRODUCE SALES', value: formatCurrency(todaySales), icon: DollarSign, color: '#166534' },
    { label: 'TRANSPORT & MANDI COSTS', value: formatCurrency(todayExpenses), icon: TrendingDown, color: '#991B1B' },
    { label: 'NET FARMER REALIZATION', value: formatCurrency(netProfit), icon: TrendingUp, color: netProfit >= 0 ? '#166534' : '#991B1B' },
    { label: 'PENDING BUYER DUES', value: formatCurrency(pendingKhata), icon: Wallet, color: '#92400E' },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
      {cards.map(card => {
        const Icon = card.icon;
        return (
          <div key={card.label} className="rounded-[4px] bg-white border border-[#E5E7EB] p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] uppercase tracking-[0.08em] text-[#64748B] font-semibold">
                {card.label}
              </p>
              <Icon size={16} className="text-[#94A3B8]" />
            </div>
            <p className="text-[24px] sm:text-[28px] font-bold text-[#0A0A0A] mt-1" style={{ color: card.color }}>
              {card.value}
            </p>
          </div>
        );
      })}
    </div>
  );
}
