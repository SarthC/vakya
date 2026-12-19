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
    <header className="bg-[#F3F4F4] border-b border-[#E5E7EB] sticky top-0 z-50">
      <div className="h-12 sm:h-16 flex items-center justify-between px-3 sm:px-6 gap-2">
        {/* Left: Brand */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="w-[18px] h-[18px] sm:w-[22px] sm:h-[22px] bg-[#2C2C2C] rounded-[4px] shrink-0" />
          <span className="text-[14px] sm:text-[16px] font-bold text-[#2C2C2C]">Vakya</span>
          <span className="hidden sm:inline text-[10px] uppercase tracking-widest text-[#6B7280] font-medium whitespace-nowrap">
            AGRI MARKET OS
          </span>
        </div>

        {/* Center: Desktop Nav Tabs */}
        <div className="hidden lg:flex items-center gap-1">
          {tabs.map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-[4px] text-[13px] whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-[#F3F4F4] text-[#853953] font-semibold'
                    : 'text-[#4B5563] hover:bg-[#F3F4F4] font-medium'
                }`}
              >
                <Icon size={15} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Right: Status + CTA */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <span
            title={gmailConnected ? 'Gmail Sync Active' : 'Gmail Disconnected'}
            className="bg-[#2C2C2C] text-white text-[10px] sm:text-[12px] font-medium px-2 sm:px-3 py-1 sm:py-1.5 rounded-[3px] inline-flex items-center gap-1.5 sm:gap-2"
          >
            <span
              className={`w-[6px] h-[6px] sm:w-[7px] sm:h-[7px] rounded-full shrink-0 ${
                gmailConnected ? 'bg-[#22C55E]' : 'bg-[#EF4444]'
              }`}
            />
            <span className="hidden sm:inline">{gmailConnected ? 'Gmail Sync Active' : 'Gmail Disconnected'}</span>
            <span className="sm:hidden">Gmail</span>
          </span>
          <button
            onClick={onNewBill}
            className="bg-[#853953] hover:bg-[#612D53] text-white font-semibold text-[11px] sm:text-[13px] px-2.5 sm:px-4 py-1 sm:py-2 rounded-[3px] transition-colors whitespace-nowrap"
          >
            New Order
          </button>
        </div>
      </div>

      {/* Mobile / Tablet Scrollable Nav Tabs */}
      <div className="flex lg:hidden items-center gap-1 overflow-x-auto px-2.5 py-1.5 border-t border-[#F3F4F6] bg-[#F3F4F4]">
        {tabs.map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-[11px] whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'bg-[#F3F4F4] text-[#853953] font-semibold'
                  : 'text-[#4B5563] hover:bg-[#F3F4F4] font-medium'
              }`}
            >
              <Icon size={12} />
              {tab.label}
            </button>
          );
        })}
      </div>
    </header>
  );
}
