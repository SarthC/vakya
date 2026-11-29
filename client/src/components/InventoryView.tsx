import { useState, useEffect } from 'react';
import { Plus, Package, X } from 'lucide-react';
import PageHeader from './PageHeader';
import type { Product } from '../types/vakya';

interface InventoryViewProps {
  onRefresh: () => void;
}

export default function InventoryView({ onRefresh }: InventoryViewProps) {
  const [products, setProducts] = useState<Product[]>([]);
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

  useEffect(() => { loadProducts(); }, []);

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
    <div className="max-w-7xl mx-auto px-6 py-8">
      <PageHeader eyebrow="INVENTORY PARTITION VIEW" title="Stock Explorer" subtitle="Browse, restock, and manage your store inventory with real-time stock levels." />

      <div className="flex items-center justify-between mb-4">
        <p className="text-[13px] text-[#6B7280]">{products.length} products</p>
        <button onClick={() => setShowAddModal(true)} className="bg-[#0052FF] hover:bg-[#0041CC] text-white font-semibold text-[13px] px-4 py-2 rounded-[3px] inline-flex items-center gap-1.5 transition-colors">
          <Plus size={14} /> Add Product
        </button>
      </div>

      <div className="rounded-[4px] border border-[#E5E7EB] bg-white overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#E5E7EB]">
              {['SKU', 'PRODUCT NAME', 'CATEGORY', 'UNIT', 'PRICE (₹)', 'STOCK', 'STATUS', 'ACTION'].map(h => (
                <th key={h} className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold text-left px-4 py-3">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {products.length === 0 ? (
              <tr><td colSpan={8} className="text-center py-12 text-[14px] text-[#6B7280]">No products found</td></tr>
            ) : products.map(p => (
              <tr key={p.sku} className="border-b border-[#E5E7EB] hover:bg-[#F9FAFB]">
                <td className="px-4 py-3 text-[13px] font-mono text-[#4B5563]">{p.sku}</td>
                <td className="px-4 py-3 text-[14px] font-medium text-[#0A0A0A]">{p.name}</td>
                <td className="px-4 py-3 text-[13px] text-[#6B7280]">{p.category}</td>
                <td className="px-4 py-3 text-[13px] text-[#6B7280]">{p.unit}</td>
                <td className="px-4 py-3 text-[14px] text-[#0A0A0A]">₹{p.price}</td>
                <td className="px-4 py-3 text-[14px] font-semibold text-[#0A0A0A]">{p.stockQty}</td>
                <td className="px-4 py-3">{getStatusBadge(p)}</td>
                <td className="px-4 py-3">
                  <button onClick={() => setRestockSku(p.sku)} className="text-[#0052FF] hover:underline text-[13px] font-medium">Restock</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Add Product Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-[4px] border border-[#E5E7EB] w-[480px] p-6">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-[18px] font-bold text-[#0A0A0A]">Add Product</h3>
              <button onClick={() => setShowAddModal(false)} className="text-[#6B7280] hover:text-[#0A0A0A]"><X size={18} /></button>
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
                  <input type={f.type} value={(newProduct as any)[f.key]} onChange={e => setNewProduct(prev => ({ ...prev, [f.key]: e.target.value }))} className="w-full h-[42px] bg-white border border-[#D1D5DB] focus:border-[#0A0A0A] focus:outline-none rounded-[3px] px-3.5 text-[14px] mt-1" />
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
                    <input type="number" value={(newProduct as any)[f.key]} onChange={e => setNewProduct(prev => ({ ...prev, [f.key]: parseFloat(e.target.value) || 0 }))} className="w-full h-[42px] bg-white border border-[#D1D5DB] focus:border-[#0A0A0A] focus:outline-none rounded-[3px] px-3.5 text-[14px] mt-1" />
                  </div>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => setShowAddModal(false)} className="bg-white border border-[#E5E7EB] hover:bg-[#F9FAFB] text-[#4B5563] font-medium text-[13px] px-4 py-2 rounded-[3px]">Cancel</button>
              <button onClick={handleAddProduct} className="bg-[#0052FF] hover:bg-[#0041CC] text-white font-semibold text-[13px] px-4 py-2 rounded-[3px]">Add Product</button>
            </div>
          </div>
        </div>
      )}

      {/* Restock Modal */}
      {restockSku && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-[4px] border border-[#E5E7EB] w-[360px] p-6">
            <h3 className="text-[18px] font-bold text-[#0A0A0A] mb-4">Restock {restockSku}</h3>
            <label className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold">Add Quantity</label>
            <input type="number" value={restockQty} onChange={e => setRestockQty(e.target.value)} placeholder="e.g. 10" className="w-full h-[42px] bg-white border border-[#D1D5DB] focus:border-[#0A0A0A] focus:outline-none rounded-[3px] px-3.5 text-[14px] mt-1" />
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => { setRestockSku(null); setRestockQty(''); }} className="bg-white border border-[#E5E7EB] hover:bg-[#F9FAFB] text-[#4B5563] font-medium text-[13px] px-4 py-2 rounded-[3px]">Cancel</button>
              <button onClick={handleRestock} className="bg-[#0052FF] hover:bg-[#0041CC] text-white font-semibold text-[13px] px-4 py-2 rounded-[3px]">Restock</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
