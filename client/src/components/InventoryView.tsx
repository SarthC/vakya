import { useState, useEffect } from 'react';
import { Plus, Package, X, TrendingUp, Clock, RefreshCw } from 'lucide-react';
import PageHeader from './PageHeader';
import type { Product } from '../types/vakya';

interface InventoryViewProps {
  onRefresh: () => void;
}

interface TimeSlotSummary {
  slotId: number;
  name: string;
  short: string;
  isCurrent: boolean;
  totalPredictedUnits: number;
  topProducts: Array<{ sku: string; name: string; category: string; qty: number }>;
}

interface ProductForecast {
  sku: string;
  name: string;
  category: string;
  unit: string;
  currentStock: number;
  currentSlotQty: number;
  predictedDailyQty: number;
  peakTimeSlot: string;
  peakSlotShort: string;
  peakMultiplier: number;
  daysUntilStockout: number;
  recommendedReorderQty: number;
  urgency: 'CRITICAL' | 'HIGH' | 'NORMAL';
  slotBreakdown: Record<string, number>;
}

interface DemandForecastResponse {
  modelInfo: {
    algorithm: string;
    trainingSamples: number;
    r2Score: number;
    currentSlot: string;
    generatedAt: string;
  };
  timeSlotSummary: TimeSlotSummary[];
  predictions: ProductForecast[];
}

export default function InventoryView({ onRefresh }: InventoryViewProps) {
  const [subTab, setSubTab] = useState<'stock' | 'forecast'>('stock');
  const [products, setProducts] = useState<Product[]>([]);
  const [forecast, setForecast] = useState<DemandForecastResponse | null>(null);
  const [loadingForecast, setLoadingForecast] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [restockSku, setRestockSku] = useState<string | null>(null);
  const [restockQty, setRestockQty] = useState('');
  const [newProduct, setNewProduct] = useState({ sku: '', name: '', category: '', unit: 'piece', price: 0, stockQty: 0, lowStockThreshold: 5, aliases: '' });

  const loadProducts = async () => {
    try {
      const res = await fetch('/api/inventory');
      setProducts(await res.json());
    } catch {}
  };

  const loadForecast = async () => {
    setLoadingForecast(true);
    try {
      const res = await fetch('/api/inventory/demand-forecast');
      if (res.ok) {
        setForecast(await res.json());
      }
    } catch {}
    setLoadingForecast(false);
  };

  useEffect(() => { loadProducts(); }, []);

  useEffect(() => {
    if (subTab === 'forecast' && !forecast) {
      loadForecast();
    }
  }, [subTab, forecast]);

  const handleQuickReorder = async (sku: string, qty: number) => {
    if (qty <= 0) return;
    try {
      await fetch(`/api/inventory/${sku}/restock`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ addQty: qty }),
      });
      await loadProducts();
      await loadForecast();
      onRefresh();
    } catch {}
  };

  const handleAddProduct = async () => {
    try {
      await fetch('/api/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...newProduct, aliases: newProduct.aliases.split(',').map(a => a.trim()).filter(Boolean) }),
      });
      setShowAddModal(false);
      setNewProduct({ sku: '', name: '', category: '', unit: 'piece', price: 0, stockQty: 0, lowStockThreshold: 5, aliases: '' });
      loadProducts();
      onRefresh();
    } catch {}
  };

  const handleRestock = async () => {
    if (!restockSku || !restockQty) return;
    try {
      await fetch(`/api/inventory/${restockSku}/restock`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ addQty: parseInt(restockQty) }),
      });
      setRestockSku(null);
      setRestockQty('');
      loadProducts();
      onRefresh();
    } catch {}
  };

  const getStatusBadge = (product: Product) => {
    if (product.stockQty === 0)
      return <span className="bg-[#FEE2E2] text-[#991B1B] border border-[#FECACA] text-[12px] px-2.5 py-1 rounded-[3px]">Out of Stock</span>;
    if (product.stockQty <= product.lowStockThreshold)
      return <span className="bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-[12px] px-2.5 py-1 rounded-[3px]">Low Stock</span>;
    return <span className="bg-[#DCFCE7] text-[#166534] border border-[#BBF7D0] text-[12px] px-2.5 py-1 rounded-[3px]">In Stock</span>;
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-8">
      <PageHeader eyebrow="FPO PRODUCE LOT INVENTORY" title="Produce Lots & Forecast" subtitle="Browse aggregated farm lots, restock mandi arrivals, and predict buyer demand using Python ML." />

      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex flex-wrap gap-1.5 sm:gap-2">
          <button
            onClick={() => setSubTab('stock')}
            className={`inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-[3px] text-[11px] sm:text-[13px] font-semibold transition-colors ${
              subTab === 'stock'
                ? 'bg-[#853953] text-white'
                : 'bg-[#F3F4F4] text-[#111827] border-2 border-[#612D53] hover:bg-[#F3F4F4]'
            }`}
          >
            <Package size={13} /> Stock Explorer ({products.length})
          </button>
          <button
            onClick={() => setSubTab('forecast')}
            className={`inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-[3px] text-[11px] sm:text-[13px] font-semibold transition-colors ${
              subTab === 'forecast'
                ? 'bg-[#853953] text-white'
                : 'bg-[#F3F4F4] text-[#111827] border-2 border-[#612D53] hover:bg-[#F3F4F4]'
            }`}
          >
            <TrendingUp size={13} /> Demand Forecast
          </button>
        </div>

        {subTab === 'stock' ? (
          <button onClick={() => setShowAddModal(true)} className="bg-[#612D53] hover:bg-[#853953] text-white font-semibold text-[11px] sm:text-[13px] px-3 sm:px-4 py-1.5 sm:py-2 rounded-[3px] inline-flex items-center gap-1 transition-colors">
            <Plus size={13} /> Add Product
          </button>
        ) : (
          <button onClick={loadForecast} disabled={loadingForecast} className="bg-[#2C2C2C] hover:bg-[#2C2C2C] disabled:opacity-50 text-white font-semibold text-[11px] sm:text-[13px] px-3 sm:px-4 py-1.5 sm:py-2 rounded-[3px] inline-flex items-center gap-1 transition-colors">
            <RefreshCw size={13} className={loadingForecast ? 'animate-spin' : ''} /> Re-run Model
          </button>
        )}
      </div>

      {subTab === 'forecast' ? (
        <div className="space-y-6">
          {loadingForecast && !forecast ? (
            <div className="rounded-[4px] border-2 border-[#612D53] bg-[#F3F4F4] p-12 flex flex-col items-center justify-center gap-3">
              <div className="w-8 h-8 rounded-full border-2 border-[#612D53] border-t-[#853953] animate-spin" />
              <p className="text-[13px] text-[#6B7280]">Running scikit-learn RandomForestRegressor on store history...</p>
            </div>
          ) : forecast ? (
            <>
              {/* Model Telemetry Bar */}
              <div className="rounded-[4px] border-2 border-[#612D53] bg-[#F3F4F4] px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-6 text-[13px]">
                  <span><strong className="text-[#2C2C2C]">Model:</strong> <span className="text-[#4B5563]">{forecast.modelInfo.algorithm}</span></span>
                  <span><strong className="text-[#2C2C2C]">R² Score:</strong> <span className="text-[#166534] font-semibold">{forecast.modelInfo.r2Score}</span></span>
                  <span><strong className="text-[#2C2C2C]">Training Samples:</strong> <span className="text-[#4B5563]">{forecast.modelInfo.trainingSamples}</span></span>
                </div>
                <span className="bg-[#F3F4F4] text-[#853953] border border-[#FECACA] text-[12px] font-semibold px-2.5 py-1 rounded-[3px] inline-flex items-center gap-1.5">
                  <Clock size={12} /> Active Slot: {forecast.modelInfo.currentSlot}
                </span>
              </div>

              {/* 4 Time-of-Day Peak Cards */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                {forecast.timeSlotSummary.map(slot => (
                  <div
                    key={slot.slotId}
                    className={`rounded-[4px] bg-[#F3F4F4] p-4 border ${
                      slot.isCurrent ? 'border-[#853953]' : 'border-[#612D53]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-[11px] uppercase tracking-[0.06em] font-bold text-[#64748B]">{slot.name}</p>
                      {slot.isCurrent && (
                        <span className="bg-[#853953] text-white text-[10px] font-bold px-2 py-0.5 rounded-[3px]">NOW</span>
                      )}
                    </div>
                    <p className="text-[22px] font-bold text-[#2C2C2C] mb-3">{slot.totalPredictedUnits} <span className="text-[12px] font-normal text-[#6B7280]">units est.</span></p>
                    <div className="space-y-1.5 border-t border-[#612D53] pt-2.5">
                      <p className="text-[10px] uppercase tracking-[0.06em] text-[#64748B] font-semibold">TOP SURGING ITEMS</p>
                      {slot.topProducts.map(tp => (
                        <div key={tp.sku} className="flex items-center justify-between text-[12px]">
                          <span className="text-[#2C2C2C] truncate pr-2">{tp.name}</span>
                          <span className="font-semibold text-[#853953] shrink-0">{tp.qty}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Product Demand & Reorder Table */}
              <div className="rounded-[4px] border-2 border-[#612D53] bg-[#F3F4F4] overflow-hidden">
                <table className="w-full">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-[#612D53]">
                      {['PRODUCT', 'STOCK', 'PEAK DEMAND TIME', 'DAILY EST.', 'STOCKOUT IN', 'URGENCY', 'ACTION'].map(h => (
                        <th key={h} className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold text-left px-4 py-3">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {forecast.predictions.map(item => (
                      <tr key={item.sku} className="border-b border-[#612D53] hover:bg-[#F3F4F4]">
                        <td className="px-4 py-3">
                          <div className="text-[14px] font-medium text-[#2C2C2C]">{item.name}</div>
                          <div className="text-[11px] text-[#6B7280]">{item.category}</div>
                        </td>
                        <td className="px-4 py-3 text-[14px] font-semibold text-[#2C2C2C]">
                          {item.currentStock} {item.unit}
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-[13px] font-medium text-[#2C2C2C]">{item.peakTimeSlot}</div>
                          <div className="text-[11px] text-[#853953] font-semibold">{item.peakMultiplier}x surge vs avg</div>
                        </td>
                        <td className="px-4 py-3 text-[14px] text-[#2C2C2C]">
                          {item.predictedDailyQty} {item.unit}/day
                        </td>
                        <td className="px-4 py-3 text-[13px] text-[#4B5563]">
                          {item.daysUntilStockout} days
                        </td>
                        <td className="px-4 py-3">
                          {item.urgency === 'CRITICAL' && (
                            <span className="bg-[#FEE2E2] text-[#991B1B] border border-[#FECACA] text-[11px] font-semibold px-2.5 py-1 rounded-[3px]">CRITICAL</span>
                          )}
                          {item.urgency === 'HIGH' && (
                            <span className="bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-[11px] font-semibold px-2.5 py-1 rounded-[3px]">HIGH</span>
                          )}
                          {item.urgency === 'NORMAL' && (
                            <span className="bg-[#DCFCE7] text-[#166534] border border-[#BBF7D0] text-[11px] font-semibold px-2.5 py-1 rounded-[3px]">NORMAL</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {item.recommendedReorderQty > 0 ? (
                            <button
                              onClick={() => handleQuickReorder(item.sku, item.recommendedReorderQty)}
                              className="bg-[#612D53] hover:bg-[#853953] text-white text-[12px] font-semibold px-3 py-1.5 rounded-[3px] transition-colors"
                            >
                              Restock +{item.recommendedReorderQty}
                            </button>
                          ) : (
                            <span className="text-[12px] text-[#166534] font-medium">Stock OK</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
        </div>
      ) : (
      <>
        {/* Mobile Stock Cards (< md) */}
        <div className="md:hidden space-y-2.5">
          {products.length === 0 ? (
            <div className="rounded-[4px] border-2 border-[#612D53] bg-[#F3F4F4] p-8 text-center text-[12px] text-[#6B7280]">
              No products found
            </div>
          ) : products.map(p => (
            <div key={p.sku} className="rounded-[4px] border-2 border-[#612D53] bg-[#F3F4F4] p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#2C2C2C] truncate">{p.name}</p>
                  <p className="text-[10px] font-mono text-[#6B7280]">{p.sku} • {p.category}</p>
                </div>
                <div className="shrink-0">{getStatusBadge(p)}</div>
              </div>
              <div className="flex items-center justify-between pt-1.5 border-t border-[#F3F4F6] text-[12px]">
                <span>
                  <strong className="text-[#2C2C2C]">₹{p.price}</strong>
                  <span className="text-[#6B7280]">/{p.unit}</span>
                  <span className="mx-2 text-[#D1D5DB]">|</span>
                  <span className="font-semibold text-[#2C2C2C]">{p.stockQty} {p.unit}</span>
                </span>
                <button
                  onClick={() => setRestockSku(p.sku)}
                  className="text-[#612D53] hover:underline text-[12px] font-semibold"
                >
                  Restock
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Stock Table (>= md) */}
        <div className="hidden md:block rounded-[4px] border-2 border-[#612D53] bg-[#F3F4F4] overflow-x-auto">
          <table className="w-full min-w-[720px]">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#612D53]">
              {['SKU', 'PRODUCT NAME', 'CATEGORY', 'UNIT', 'PRICE (₹)', 'STOCK', 'STATUS', 'ACTION'].map(h => (
                <th key={h} className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold text-left px-4 py-3">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {products.length === 0 ? (
              <tr><td colSpan={8} className="text-center py-12 text-[14px] text-[#6B7280]">No products found</td></tr>
            ) : products.map(p => (
              <tr key={p.sku} className="border-b border-[#612D53] hover:bg-[#F3F4F4]">
                <td className="px-4 py-3 text-[13px] font-mono text-[#4B5563]">{p.sku}</td>
                <td className="px-4 py-3 text-[14px] font-medium text-[#2C2C2C]">{p.name}</td>
                <td className="px-4 py-3 text-[13px] text-[#6B7280]">{p.category}</td>
                <td className="px-4 py-3 text-[13px] text-[#6B7280]">{p.unit}</td>
                <td className="px-4 py-3 text-[14px] text-[#2C2C2C]">₹{p.price}</td>
                <td className="px-4 py-3 text-[14px] font-semibold text-[#2C2C2C]">{p.stockQty}</td>
                <td className="px-4 py-3">{getStatusBadge(p)}</td>
                <td className="px-4 py-3">
                  <button onClick={() => setRestockSku(p.sku)} className="text-[#612D53] hover:underline text-[13px] font-medium">Restock</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </>
      )}

      {/* Add Product Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-[#F3F4F4] rounded-[4px] border-2 border-[#612D53] w-full max-w-[480px] p-5 sm:p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-[18px] font-bold text-[#2C2C2C]">Add Product</h3>
              <button onClick={() => setShowAddModal(false)} className="text-[#6B7280] hover:text-[#2C2C2C]"><X size={18} /></button>
            </div>
            <div className="space-y-3">
              {[
                { label: 'SKU', key: 'sku', type: 'text' },
                { label: 'Product Name', key: 'name', type: 'text' },
                { label: 'Category', key: 'category', type: 'text' },
                { label: 'Unit', key: 'unit', type: 'text' },
                { label: 'Aliases (comma-separated)', key: 'aliases', type: 'text' },
              ].map(f => (
                <div key={f.key}>
                  <label className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold">{f.label}</label>
                  <input type={f.type} value={(newProduct as any)[f.key]} onChange={e => setNewProduct(prev => ({ ...prev, [f.key]: e.target.value }))} className="w-full h-[42px] bg-[#F3F4F4] border-2 border-[#2C2C2C] focus:border-[#2C2C2C] focus:outline-none rounded-[3px] px-3.5 text-[14px] mt-1" />
                </div>
              ))}
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: 'Price (₹)', key: 'price' },
                  { label: 'Stock Qty', key: 'stockQty' },
                  { label: 'Low Threshold', key: 'lowStockThreshold' },
                ].map(f => (
                  <div key={f.key}>
                    <label className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold">{f.label}</label>
                    <input type="number" value={(newProduct as any)[f.key]} onChange={e => setNewProduct(prev => ({ ...prev, [f.key]: parseFloat(e.target.value) || 0 }))} className="w-full h-[42px] bg-[#F3F4F4] border-2 border-[#2C2C2C] focus:border-[#2C2C2C] focus:outline-none rounded-[3px] px-3.5 text-[14px] mt-1" />
                  </div>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => setShowAddModal(false)} className="bg-[#F3F4F4] border-2 border-[#612D53] hover:bg-[#F3F4F4] text-[#4B5563] font-medium text-[13px] px-4 py-2 rounded-[3px]">Cancel</button>
              <button onClick={handleAddProduct} className="bg-[#612D53] hover:bg-[#853953] text-white font-semibold text-[13px] px-4 py-2 rounded-[3px]">Add Product</button>
            </div>
          </div>
        </div>
      )}

      {/* Restock Modal */}
      {restockSku && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-[#F3F4F4] rounded-[4px] border-2 border-[#612D53] w-[360px] p-6">
            <h3 className="text-[18px] font-bold text-[#2C2C2C] mb-4">Restock {restockSku}</h3>
            <label className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold">Add Quantity</label>
            <input type="number" value={restockQty} onChange={e => setRestockQty(e.target.value)} placeholder="e.g. 10" className="w-full h-[42px] bg-[#F3F4F4] border-2 border-[#2C2C2C] focus:border-[#2C2C2C] focus:outline-none rounded-[3px] px-3.5 text-[14px] mt-1" />
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => { setRestockSku(null); setRestockQty(''); }} className="bg-[#F3F4F4] border-2 border-[#612D53] hover:bg-[#F3F4F4] text-[#4B5563] font-medium text-[13px] px-4 py-2 rounded-[3px]">Cancel</button>
              <button onClick={handleRestock} className="bg-[#612D53] hover:bg-[#853953] text-white font-semibold text-[13px] px-4 py-2 rounded-[3px]">Restock</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
