import { useState, useEffect, useCallback } from 'react';
import Navbar from './components/Navbar';
import WorkbenchView from './components/WorkbenchView';
import InventoryView from './components/InventoryView';
import TransactionsView from './components/TransactionsView';
import ExpensesView from './components/ExpensesView';
import KhataView from './components/KhataView';
import MandiRatesView from './components/MandiRatesView';
import type { DashboardSummary, TabName } from './types/vakya';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabName>('workbench');
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [workbenchKey, setWorkbenchKey] = useState(0);

  const fetchDashboard = useCallback(async () => {
    try {
      const res = await fetch('/api/dashboard/summary');
      if (res.ok) {
        setDashboard(await res.json());
      }
    } catch {}
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const handleNewBill = () => {
    setActiveTab('workbench');
    setWorkbenchKey(k => k + 1);
  };

  return (
    <div className="min-h-screen">
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        gmailConnected={dashboard?.gmailConnected ?? false}
        onNewBill={handleNewBill}
      />

      <main>
        <div className={activeTab === 'workbench' ? 'block' : 'hidden'}>
          <WorkbenchView key={workbenchKey} dashboard={dashboard} onRefresh={fetchDashboard} onOpenMandi={() => setActiveTab('mandi')} />
        </div>
        {activeTab === 'mandi' && <MandiRatesView />}
        {activeTab === 'inventory' && <InventoryView onRefresh={fetchDashboard} />}
        {activeTab === 'transactions' && <TransactionsView onRefresh={fetchDashboard} />}
        {activeTab === 'expenses' && <ExpensesView onRefresh={fetchDashboard} />}
        {activeTab === 'khata' && <KhataView onRefresh={fetchDashboard} />}
      </main>
    </div>
  );
}
