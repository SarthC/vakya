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
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 mb-4 sm:mb-6">
      {cards.map(card => {
        const Icon = card.icon;
        return (
          <div key={card.label} className="rounded-[4px] bg-[#F3F4F4] border-2 border-[#612D53] p-3 sm:p-5">
            <div className="flex items-center justify-between gap-1">
              <p className="text-[9px] sm:text-[11px] uppercase tracking-[0.06em] sm:tracking-[0.08em] text-[#64748B] font-semibold leading-tight">
                {card.label}
              </p>
              <Icon size={14} className="text-[#94A3B8] shrink-0 hidden sm:block" />
            </div>
            <p className="text-[18px] sm:text-[28px] font-bold text-[#2C2C2C] mt-1" style={{ color: card.color }}>
              {card.value}
            </p>
          </div>
        );
      })}
    </div>
  );
}
