import { useState, useEffect, useCallback } from 'react';
import { RefreshCw, TrendingUp, Calculator, MapPin } from 'lucide-react';
import PageHeader from './PageHeader';
import type { MandiPricesResponse, MandiRateRecord } from '../types/vakya';

export default function MandiRatesView() {
  const [data, setData] = useState<MandiPricesResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [commodityFilter, setCommodityFilter] = useState('ALL');
  const [marketSearch, setMarketSearch] = useState('');

  // Net Realization Comparator state
  const [calcCommodity, setCalcCommodity] = useState('Onion');
  const [calcQtyQuintal, setCalcQtyQuintal] = useState('10');
  const [buyerOfferPerKg, setBuyerOfferPerKg] = useState('24');
  const [fpoTransportTotal, setFpoTransportTotal] = useState('800');
  const [fpoHamaliTotal, setFpoHamaliTotal] = useState('150');

  const fetchRates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/mandi/prices');
      if (res.ok) {
        const json: MandiPricesResponse = await res.json();
        setData(json);
        if (json.records.length > 0) {
          setCalcCommodity(prev =>
            json.records.some(r => r.commodity === prev) ? prev : json.records[0].commodity
          );
        }
      }
    } catch {
      // ignore network error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRates();
  }, [fetchRates]);

  const records: MandiRateRecord[] = data?.records || [];
  const commodities = ['ALL', ...Array.from(new Set(records.map(r => r.commodity)))];

  const filteredRecords = records.filter(r => {
    const matchesCommodity = commodityFilter === 'ALL' || r.commodity === commodityFilter;
    const q = marketSearch.trim().toLowerCase();
    const matchesMarket =
      !q || r.market.toLowerCase().includes(q) || r.district.toLowerCase().includes(q) || r.state.toLowerCase().includes(q);
    return matchesCommodity && matchesMarket;
  });

  // Net Realization comparison for selected commodity
  const matchingMandis = records.filter(r => r.commodity === calcCommodity);
  const bestMandi =
    matchingMandis.length > 0
      ? matchingMandis.reduce((best, cur) =>
          cur.netRealizationPerQuintal > best.netRealizationPerQuintal ? cur : best
        )
      : null;

  const qtyQ = Math.max(0, parseFloat(calcQtyQuintal) || 0);
  const offerKg = Math.max(0, parseFloat(buyerOfferPerKg) || 0);
  const fpoGross = qtyQ * 100 * offerKg;
  const fpoCosts = (parseFloat(fpoTransportTotal) || 0) + (parseFloat(fpoHamaliTotal) || 0);
  const fpoNet = fpoGross - fpoCosts;
  const bestMandiNetTotal = bestMandi ? bestMandi.netRealizationPerQuintal * qtyQ : 0;
  const advantage = fpoNet - bestMandiNetTotal;

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-8">
      <PageHeader
        eyebrow="MANDILENS PRICE INTELLIGENCE"
        title="Mandi Prices & Net Realization"
        subtitle="Compare live/reference APMC mandi rates by market, grade, and date, and estimate true net farmer realization after transport and hamali."
      />

      {/* Top Controls & Source Badge */}
      <div className="rounded-[4px] bg-[#F3F4F4] border-2 border-[#612D53] p-3 sm:p-4 mb-4 sm:mb-6 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto">
          <select
            value={commodityFilter}
            onChange={e => setCommodityFilter(e.target.value)}
            className="h-[34px] sm:h-[38px] border-2 border-[#2C2C2C] rounded-[3px] px-2.5 sm:px-3 text-[12px] sm:text-[13px] bg-[#F3F4F4] text-[#2C2C2C] font-medium w-full sm:w-auto"
          >
            {commodities.map(c => (
              <option key={c} value={c}>
                {c === 'ALL' ? 'All Commodities' : c}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={marketSearch}
            onChange={e => setMarketSearch(e.target.value)}
            placeholder="Filter APMC market or district..."
            className="h-[34px] sm:h-[38px] border-2 border-[#2C2C2C] rounded-[3px] px-2.5 sm:px-3 text-[12px] sm:text-[13px] w-full sm:w-64"
          />
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <span
            className={`text-[10px] sm:text-[11px] uppercase tracking-[0.06em] font-semibold px-2 sm:px-2.5 py-1 rounded-[3px] border ${
              data?.source === 'AGMARKNET_LIVE'
                ? 'bg-[#DCFCE7] text-[#166534] border-[#BBF7D0]'
                : 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]'
            }`}
          >
            {data?.source === 'AGMARKNET_LIVE' ? 'AGMARKNET LIVE API' : 'APMC REFERENCE FEED'}
          </span>

          <button
            onClick={fetchRates}
            disabled={loading}
            className="bg-[#2C2C2C] hover:bg-[#262626] disabled:opacity-50 text-white font-semibold text-[11px] sm:text-[13px] px-3 sm:px-4 py-1.5 sm:py-2 rounded-[3px] inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh Rates
          </button>
        </div>
      </div>

      {/* Net Realization Estimator */}
      <div className="rounded-[4px] bg-[#F3F4F4] border-2 border-[#612D53] p-3 sm:p-5 mb-4 sm:mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 mb-3 sm:mb-4">
          <div className="flex items-center gap-2">
            <Calculator size={15} className="text-[#853953] shrink-0" />
            <h2 className="text-[12px] sm:text-[14px] font-bold text-[#2C2C2C] uppercase tracking-[0.04em]">
              Net Realization Estimator (FPO Direct vs. Nearest APMC)
            </h2>
          </div>
          <span className="text-[10px] sm:text-[11px] text-[#6B7280]">
            Indicative comparison only — not a guaranteed price
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3 mb-3 sm:mb-4">
          <div className="col-span-2 lg:col-span-1">
            <label className="block text-[10px] sm:text-[11px] uppercase tracking-wider text-[#64748B] font-semibold mb-1">
              Commodity
            </label>
            <select
              value={calcCommodity}
              onChange={e => setCalcCommodity(e.target.value)}
              className="w-full h-[34px] sm:h-[38px] border-2 border-[#2C2C2C] rounded-[3px] px-2.5 text-[12px] sm:text-[13px] bg-[#F3F4F4]"
            >
              {Array.from(new Set(records.map(r => r.commodity))).map(c => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] sm:text-[11px] uppercase tracking-wider text-[#64748B] font-semibold mb-1">
              Lot Size (Quintals)
            </label>
            <input
              type="number"
              value={calcQtyQuintal}
              onChange={e => setCalcQtyQuintal(e.target.value)}
              className="w-full h-[34px] sm:h-[38px] border-2 border-[#2C2C2C] rounded-[3px] px-2.5 sm:px-3 text-[12px] sm:text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[10px] sm:text-[11px] uppercase tracking-wider text-[#64748B] font-semibold mb-1">
              Buyer Offer (₹/kg)
            </label>
            <input
              type="number"
              value={buyerOfferPerKg}
              onChange={e => setBuyerOfferPerKg(e.target.value)}
              className="w-full h-[34px] sm:h-[38px] border-2 border-[#2C2C2C] rounded-[3px] px-2.5 sm:px-3 text-[12px] sm:text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[10px] sm:text-[11px] uppercase tracking-wider text-[#64748B] font-semibold mb-1">
              Tempo Bhada (₹)
            </label>
            <input
              type="number"
              value={fpoTransportTotal}
              onChange={e => setFpoTransportTotal(e.target.value)}
              className="w-full h-[34px] sm:h-[38px] border-2 border-[#2C2C2C] rounded-[3px] px-2.5 sm:px-3 text-[12px] sm:text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[10px] sm:text-[11px] uppercase tracking-wider text-[#64748B] font-semibold mb-1">
              Mandi Hamali (₹)
            </label>
            <input
              type="number"
              value={fpoHamaliTotal}
              onChange={e => setFpoHamaliTotal(e.target.value)}
              className="w-full h-[34px] sm:h-[38px] border-2 border-[#2C2C2C] rounded-[3px] px-2.5 sm:px-3 text-[12px] sm:text-[13px]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 sm:gap-4 pt-3 border-t border-[#612D53]">
          <div className="rounded-[4px] bg-[#F8FAFC] border border-[#E2E8F0] p-3 sm:p-3.5">
            <p className="text-[10px] sm:text-[11px] uppercase tracking-wider text-[#64748B] font-semibold">
              FPO DIRECT NET REALIZATION
            </p>
            <p className="text-[18px] sm:text-[22px] font-bold text-[#166534] mt-0.5">
              ₹{Math.round(fpoNet).toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] sm:text-[12px] text-[#64748B] mt-0.5">
              Gross ₹{Math.round(fpoGross).toLocaleString('en-IN')} − ₹{Math.round(fpoCosts).toLocaleString('en-IN')} costs
            </p>
          </div>

          <div className="rounded-[4px] bg-[#F8FAFC] border border-[#E2E8F0] p-3 sm:p-3.5">
            <p className="text-[10px] sm:text-[11px] uppercase tracking-wider text-[#64748B] font-semibold">
              BEST APMC NET ({bestMandi?.market || 'N/A'})
            </p>
            <p className="text-[18px] sm:text-[22px] font-bold text-[#2C2C2C] mt-0.5">
              ₹{Math.round(bestMandiNetTotal).toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] sm:text-[12px] text-[#64748B] mt-0.5">
              {bestMandi
                ? `Modal ₹${bestMandi.modalPricePerQuintal}/q − ₹${bestMandi.estTransportPerQuintal + bestMandi.estHamaliPerQuintal}/q mandi costs`
                : 'Select commodity'}
            </p>
          </div>

          <div className="rounded-[4px] bg-[#F8FAFC] border border-[#E2E8F0] p-3 sm:p-3.5">
            <p className="text-[10px] sm:text-[11px] uppercase tracking-wider text-[#64748B] font-semibold">
              COLLECTIVE SELLING DELTA
            </p>
            <p className={`text-[18px] sm:text-[22px] font-bold mt-0.5 ${advantage >= 0 ? 'text-[#166534]' : 'text-[#853953]'}`}>
              {advantage >= 0 ? '+' : ''}₹{Math.round(advantage).toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] sm:text-[12px] text-[#64748B] mt-0.5">
              {advantage >= 0 ? 'FPO direct sale yields higher net income' : 'Nearby APMC yields higher net income'}
            </p>
          </div>
        </div>
      </div>

      {/* Mobile Card List (< md) */}
      <div className="md:hidden space-y-2.5">
        {filteredRecords.length === 0 ? (
          <div className="rounded-[4px] border-2 border-[#612D53] bg-[#F3F4F4] p-8 text-center text-[12px] text-[#6B7280]">
            No mandi records match your filter.
          </div>
        ) : (
          filteredRecords.map(r => (
            <div key={r.id} className="rounded-[4px] border-2 border-[#612D53] bg-[#F3F4F4] p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[13px] font-semibold text-[#2C2C2C]">
                    <MapPin size={12} className="text-[#853953] shrink-0" />
                    <span className="truncate">{r.market}</span>
                  </div>
                  <p className="text-[11px] text-[#6B7280] pl-4">
                    {r.district ? `${r.district}, ` : ''}{r.state}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span className="inline-flex items-center gap-1 font-mono text-[13px] font-bold text-[#166534]">
                    <TrendingUp size={12} />₹{r.netRealizationPerQuintal.toLocaleString('en-IN')}/q
                  </span>
                  <p className="text-[10px] text-[#6B7280]">Net Realization</p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#F3F4F6]">
                <div className="min-w-0">
                  <span className="text-[12px] font-semibold text-[#2C2C2C]">{r.commodity}</span>
                  <span className="ml-1.5 inline-block text-[10px] bg-[#F3F4F6] text-[#374151] px-1.5 py-0.5 rounded-[2px]">
                    {r.grade}
                  </span>
                </div>
                <div className="text-right font-mono text-[12px] text-[#2C2C2C] shrink-0">
                  <strong>₹{r.modalPricePerQuintal.toLocaleString('en-IN')}/q</strong>{' '}
                  <span className="text-[11px] text-[#6B7280]">(₹{r.modalPricePerKg}/kg)</span>
                </div>
              </div>

              <div className="flex items-center justify-between text-[10px] text-[#6B7280]">
                <span className="font-mono">
                  Range ₹{r.minPricePerQuintal.toLocaleString('en-IN')}–₹{r.maxPricePerQuintal.toLocaleString('en-IN')}
                </span>
                <span className="text-[#991B1B] font-mono">
                  −₹{r.estTransportPerQuintal + r.estHamaliPerQuintal}/q costs
                </span>
                <span>{r.arrivalDate}</span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop Mandi Rates Table (>= md) */}
      <div className="hidden md:block rounded-[4px] border-2 border-[#612D53] bg-[#F3F4F4] overflow-x-auto">
        <table className="w-full min-w-[780px]">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#612D53]">
              {[
                'MARKET',
                'COMMODITY & GRADE',
                'MIN / MODAL / MAX (₹/QUINTAL)',
                'MODAL (₹/KG)',
                'EST. TRANSPORT & HAMALI',
                'NET REALIZATION / Q',
                'DATE',
              ].map(h => (
                <th
                  key={h}
                  className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold text-left px-4 py-3"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredRecords.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-12 text-[14px] text-[#6B7280]">
                  No mandi records match your filter.
                </td>
              </tr>
            ) : (
              filteredRecords.map(r => (
                <tr key={r.id} className="border-b border-[#612D53] hover:bg-[#F3F4F4]">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 text-[14px] font-semibold text-[#2C2C2C]">
                      <MapPin size={13} className="text-[#853953]" />
                      {r.market}
                    </div>
                    <p className="text-[11px] text-[#6B7280] pl-5">
                      {r.district ? `${r.district}, ` : ''}{r.state}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-[14px] font-medium text-[#2C2C2C]">{r.commodity}</p>
                    <span className="inline-block text-[11px] bg-[#F3F4F6] text-[#374151] px-2 py-0.5 rounded-[2px] mt-0.5">
                      {r.grade} • {r.unit}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-[13px] text-[#374151]">
                    ₹{r.minPricePerQuintal.toLocaleString('en-IN')} /{' '}
                    <strong className="text-[#2C2C2C]">₹{r.modalPricePerQuintal.toLocaleString('en-IN')}</strong> / ₹
                    {r.maxPricePerQuintal.toLocaleString('en-IN')}
                  </td>
                  <td className="px-4 py-3 font-mono text-[14px] font-semibold text-[#2C2C2C]">
                    ₹{r.modalPricePerKg}/kg
                  </td>
                  <td className="px-4 py-3 text-[13px] text-[#991B1B] font-mono">
                    −₹{r.estTransportPerQuintal + r.estHamaliPerQuintal}/q
                    <span className="block text-[11px] text-[#6B7280]">
                      (₹{r.estTransportPerQuintal} bhada + ₹{r.estHamaliPerQuintal} hamali)
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1 font-mono text-[14px] font-bold text-[#166534]">
                      <TrendingUp size={13} />
                      ₹{r.netRealizationPerQuintal.toLocaleString('en-IN')}/q
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[12px] text-[#6B7280]">{r.arrivalDate}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
