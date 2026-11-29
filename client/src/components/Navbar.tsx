import React from 'react';
import { Mic, Package, FileText, Receipt, Users, TrendingUp } from 'lucide-react';
import type { TabName } from '../types/vakya';

interface NavbarProps {
  activeTab: TabName;
  setActiveTab: (tab: TabName) => void;
  gmailConnected: boolean;
  onNewBill: () => void;
}

const tabs: Array<{ id: TabName; label: string; icon: React.ElementType }> = [
  { id: 'workbench', label: 'FPO Market Desk', icon: Mic },
  { id: 'mandi', label: 'Mandi Prices', icon: TrendingUp },
  { id: 'inventory', label: 'Produce Lots', icon: Package },
  { id: 'transactions', label: 'Buyer Orders', icon: FileText },
  { id: 'expenses', label: 'Costs & Realization', icon: Receipt },
  { id: 'khata', label: 'Buyer Dues', icon: Users },
];

export default function Navbar({ activeTab, setActiveTab, gmailConnected, onNewBill }: NavbarProps) {
  return (
    <nav className="h-16 bg-white border-b border-[#E5E7EB] flex items-center justify-between px-6 sticky top-0 z-50">
      {/* Left: Brand */}
      <div className="flex items-center gap-2.5">
        <div className="w-[22px] h-[22px] bg-[#0A0A0A] rounded-[4px]" />
        <span className="text-[16px] font-bold text-[#0A0A0A]">Vakya</span>
        <span className="text-[10px] uppercase tracking-widest text-[#6B7280] font-medium">AGRI MARKET OS</span>
      </div>

      {/* Center: Nav Tabs */}
      <div className="flex items-center gap-1">
        {tabs.map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] text-[13px] transition-colors ${
                isActive
                  ? 'bg-[#FEF2F2] text-[#DC2626] font-semibold'
                  : 'text-[#4B5563] hover:bg-[#F9FAFB] font-medium'
              }`}
            >
              <Icon size={15} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Right: Status + CTA */}
      <div className="flex items-center gap-3">
        <span className="bg-[#0A0A0A] text-white text-[12px] font-medium px-3 py-1.5 rounded-[3px] inline-flex items-center gap-2">
          <span
            className={`w-[7px] h-[7px] rounded-full ${
              gmailConnected ? 'bg-[#22C55E]' : 'bg-[#EF4444]'
            }`}
          />
          {gmailConnected ? 'Gmail Sync Active' : 'Gmail Disconnected'}
        </span>
        <button
          onClick={onNewBill}
          className="bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-[13px] px-4 py-2 rounded-[3px] transition-colors"
        >
          New Buyer Order
        </button>
      </div>
    </nav>
  );
}
