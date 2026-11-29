export interface MandiRateRecord {
  id: string;
  market: string;
  district: string;
  state: string;
  commodity: string;
  matchedSku?: string;
  grade: string;
  unit: string;
  minPricePerQuintal: number;
  modalPricePerQuintal: number;
  maxPricePerQuintal: number;
  modalPricePerKg: number;
  estTransportPerQuintal: number;
  estHamaliPerQuintal: number;
  netRealizationPerQuintal: number;
  arrivalDate: string;
  source: 'AGMARKNET_LIVE' | 'APMC_REFERENCE';
}

export interface MandiPricesResponse {
  source: 'AGMARKNET_LIVE' | 'APMC_REFERENCE';
  fetchedAt: string;
  records: MandiRateRecord[];
}

const COMMODITY_SKU_MAP: Array<{ keywords: string[]; sku: string; defaultTransport: number; defaultHamali: number }> = [
  { keywords: ['onion', 'pyaaz', 'kanda'], sku: 'ONION-GRADE-A', defaultTransport: 180, defaultHamali: 45 },
  { keywords: ['wheat', 'gehu', 'lokwan'], sku: 'WHEAT-LOKWAN', defaultTransport: 150, defaultHamali: 40 },
  { keywords: ['tomato', 'tamatar'], sku: 'TOMATO-HYBRID', defaultTransport: 220, defaultHamali: 50 },
  { keywords: ['mango', 'alphonso', 'kesar', 'aam'], sku: 'KESAR-A', defaultTransport: 320, defaultHamali: 60 },
  { keywords: ['soybean', 'soya', 'soyabean'], sku: 'SOYBEAN-FAQ', defaultTransport: 160, defaultHamali: 40 },
];

function inferSkuAndCosts(commodity: string) {
  const lower = commodity.toLowerCase();
  for (const entry of COMMODITY_SKU_MAP) {
    if (entry.keywords.some(k => lower.includes(k))) {
      return entry;
    }
  }
  return { sku: undefined, defaultTransport: 180, defaultHamali: 45 };
}

function getTodayFormatted(): string {
  return new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getReferenceMandiRates(): MandiRateRecord[] {
  const today = getTodayFormatted();
  const raw = [
    {
      id: 'pune-onion',
      market: 'Pune APMC (Gultekdi)',
      district: 'Pune',
      state: 'Maharashtra',
      commodity: 'Red Onion',
      matchedSku: 'ONION-GRADE-A',
      grade: 'Grade A',
      minPricePerQuintal: 2150,
      modalPricePerQuintal: 2400,
      maxPricePerQuintal: 2650,
      estTransportPerQuintal: 180,
      estHamaliPerQuintal: 45,
    },
    {
      id: 'lasalgaon-onion',
      market: 'Lasalgaon APMC',
      district: 'Nashik',
      state: 'Maharashtra',
      commodity: 'Red Onion',
      matchedSku: 'ONION-GRADE-A',
      grade: 'Grade A',
      minPricePerQuintal: 2250,
      modalPricePerQuintal: 2520,
      maxPricePerQuintal: 2780,
      estTransportPerQuintal: 260,
      estHamaliPerQuintal: 50,
    },
    {
      id: 'vashi-onion',
      market: 'Vashi APMC (Mumbai)',
      district: 'Thane',
      state: 'Maharashtra',
      commodity: 'Red Onion',
      matchedSku: 'ONION-GRADE-A',
      grade: 'Grade A',
      minPricePerQuintal: 2350,
      modalPricePerQuintal: 2680,
      maxPricePerQuintal: 2900,
      estTransportPerQuintal: 340,
      estHamaliPerQuintal: 65,
    },
    {
      id: 'lasalgaon-wheat',
      market: 'Lasalgaon APMC',
      district: 'Nashik',
      state: 'Maharashtra',
      commodity: 'Lokwan Wheat',
      matchedSku: 'WHEAT-LOKWAN',
      grade: 'Grade A',
      minPricePerQuintal: 3000,
      modalPricePerQuintal: 3200,
      maxPricePerQuintal: 3450,
      estTransportPerQuintal: 150,
      estHamaliPerQuintal: 40,
    },
    {
      id: 'pune-wheat',
      market: 'Pune APMC (Gultekdi)',
      district: 'Pune',
      state: 'Maharashtra',
      commodity: 'Lokwan Wheat',
      matchedSku: 'WHEAT-LOKWAN',
      grade: 'Grade A',
      minPricePerQuintal: 3050,
      modalPricePerQuintal: 3280,
      maxPricePerQuintal: 3500,
      estTransportPerQuintal: 190,
      estHamaliPerQuintal: 45,
    },
    {
      id: 'narayangaon-tomato',
      market: 'Narayangaon APMC',
      district: 'Pune',
      state: 'Maharashtra',
      commodity: 'Hybrid Tomato',
      matchedSku: 'TOMATO-HYBRID',
      grade: 'Crate / FAQ',
      minPricePerQuintal: 1500,
      modalPricePerQuintal: 1800,
      maxPricePerQuintal: 2100,
      estTransportPerQuintal: 210,
      estHamaliPerQuintal: 50,
    },
    {
      id: 'vashi-tomato',
      market: 'Vashi APMC (Mumbai)',
      district: 'Thane',
      state: 'Maharashtra',
      commodity: 'Hybrid Tomato',
      matchedSku: 'TOMATO-HYBRID',
      grade: 'Crate / Grade A',
      minPricePerQuintal: 1700,
      modalPricePerQuintal: 2050,
      maxPricePerQuintal: 2350,
      estTransportPerQuintal: 320,
      estHamaliPerQuintal: 60,
    },
    {
      id: 'vashi-alphonso',
      market: 'Vashi APMC (Mumbai)',
      district: 'Thane',
      state: 'Maharashtra',
      commodity: 'Ratnagiri Alphonso',
      matchedSku: 'ALPHONSO-A',
      grade: 'Grade A',
      minPricePerQuintal: 10500,
      modalPricePerQuintal: 12000,
      maxPricePerQuintal: 13800,
      estTransportPerQuintal: 380,
      estHamaliPerQuintal: 70,
    },
    {
      id: 'junagadh-kesar',
      market: 'Junagadh APMC',
      district: 'Junagadh',
      state: 'Gujarat',
      commodity: 'Kesar Mango',
      matchedSku: 'KESAR-A',
      grade: 'Grade A',
      minPricePerQuintal: 8500,
      modalPricePerQuintal: 9500,
      maxPricePerQuintal: 10800,
      estTransportPerQuintal: 350,
      estHamaliPerQuintal: 60,
    },
    {
      id: 'latur-soybean',
      market: 'Latur APMC',
      district: 'Latur',
      state: 'Maharashtra',
      commodity: 'Soybean',
      matchedSku: 'SOYBEAN-FAQ',
      grade: 'FAQ Grade',
      minPricePerQuintal: 4350,
      modalPricePerQuintal: 4600,
      maxPricePerQuintal: 4820,
      estTransportPerQuintal: 170,
      estHamaliPerQuintal: 40,
    },
  ];

  return raw.map(r => ({
    ...r,
    unit: 'Quintal (100 kg)',
    modalPricePerKg: Number((r.modalPricePerQuintal / 100).toFixed(2)),
    netRealizationPerQuintal: r.modalPricePerQuintal - r.estTransportPerQuintal - r.estHamaliPerQuintal,
    arrivalDate: today,
    source: 'APMC_REFERENCE' as const,
  }));
}

let cachedResponse: { data: MandiPricesResponse; expiresAt: number } | null = null;

export async function fetchMandiPrices(filters?: {
  commodity?: string;
  market?: string;
}): Promise<MandiPricesResponse> {
  const now = Date.now();
  let baseData: MandiPricesResponse;

  if (cachedResponse && cachedResponse.expiresAt > now) {
    baseData = cachedResponse.data;
  } else {
    const apiKey = process.env.DATA_GOV_API_KEY;
    let liveRecords: MandiRateRecord[] | null = null;

    if (apiKey && apiKey.trim()) {
      try {
        const url = `https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?api-key=${encodeURIComponent(
          apiKey.trim()
        )}&format=json&limit=30&filters[state.keyword]=Maharashtra`;

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timeout);

        if (res.ok) {
          const json: any = await res.json();
          if (Array.isArray(json.records) && json.records.length > 0) {
            liveRecords = json.records.map((rec: any, idx: number) => {
              const minP = Number(rec.min_price) || 0;
              const modalP = Number(rec.modal_price) || 0;
              const maxP = Number(rec.max_price) || 0;
              const { sku, defaultTransport, defaultHamali } = inferSkuAndCosts(rec.commodity || '');
              return {
                id: `live-${idx}-${rec.market || 'apmc'}`,
                market: rec.market || 'APMC Market',
                district: rec.district || '',
                state: rec.state || 'Maharashtra',
                commodity: rec.commodity || 'Produce',
                matchedSku: sku,
                grade: rec.grade || rec.variety || 'FAQ',
                unit: 'Quintal (100 kg)',
                minPricePerQuintal: minP,
                modalPricePerQuintal: modalP,
                maxPricePerQuintal: maxP,
                modalPricePerKg: Number((modalP / 100).toFixed(2)),
                estTransportPerQuintal: defaultTransport,
                estHamaliPerQuintal: defaultHamali,
                netRealizationPerQuintal: modalP - defaultTransport - defaultHamali,
                arrivalDate: rec.arrival_date || getTodayFormatted(),
                source: 'AGMARKNET_LIVE' as const,
              };
            });
          }
        }
      } catch (err) {
        console.warn('⚠️ Live Agmarknet fetch failed, using APMC reference rates:', err);
      }
    }

    if (!liveRecords) {
      try {
        const commoditiesToFetch = ['Onion', 'Wheat', 'Tomato', 'Mango', 'Soybean'];
        const results = await Promise.all(
          commoditiesToFetch.map(async comm => {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 7000);
            try {
              const url = `https://mandi-api.onrender.com/v1/prices?state=Maharashtra&commodity=${encodeURIComponent(comm)}`;
              const res = await fetch(url, { signal: controller.signal });
              if (!res.ok) return [];
              const json: any = await res.json();
              if (!json?.success || !Array.isArray(json.data)) return [];
              // Take top 4 latest unique markets per commodity
              const seen = new Set<string>();
              const picked: any[] = [];
              for (const rec of json.data) {
                const key = `${rec.market}-${rec.variety}`;
                if (seen.has(key)) continue;
                seen.add(key);
                picked.push(rec);
                if (picked.length >= 4) break;
              }
              return picked;
            } finally {
              clearTimeout(timeout);
            }
          })
        );

        const flat = results.flat();
        if (flat.length > 0) {
          liveRecords = flat.map((rec: any, idx: number) => {
            const minP = Number(rec.min_price) || 0;
            const modalP = Number(rec.modal_price) || 0;
            const maxP = Number(rec.max_price) || 0;
            const { sku, defaultTransport, defaultHamali } = inferSkuAndCosts(rec.commodity || '');
            return {
              id: `live-mandi-${rec.id || idx}`,
              market: String(rec.market || 'APMC Market').trim(),
              district: String(rec.district || '').trim(),
              state: String(rec.state || 'Maharashtra').trim(),
              commodity: String(rec.commodity || 'Produce').trim(),
              matchedSku: sku,
              grade: rec.variety && rec.variety !== 'Other' ? `${rec.variety} (${rec.grade || 'Local'})` : rec.grade || 'Local',
              unit: 'Quintal (100 kg)',
              minPricePerQuintal: minP,
              modalPricePerQuintal: modalP,
              maxPricePerQuintal: maxP,
              modalPricePerKg: Number((modalP / 100).toFixed(2)),
              estTransportPerQuintal: defaultTransport,
              estHamaliPerQuintal: defaultHamali,
              netRealizationPerQuintal: modalP - defaultTransport - defaultHamali,
              arrivalDate: rec.arrival_date || getTodayFormatted(),
              source: 'AGMARKNET_LIVE' as const,
            };
          });
        }
      } catch (err) {
        console.warn('⚠️ Keyless live mandi API fetch failed, using APMC reference rates:', err);
      }
    }

    baseData = {
      source: liveRecords ? 'AGMARKNET_LIVE' : 'APMC_REFERENCE',
      fetchedAt: new Date().toISOString(),
      records: liveRecords || getReferenceMandiRates(),
    };

    cachedResponse = {
      data: baseData,
      expiresAt: now + 5 * 60 * 1000, // 5 min cache
    };
  }

  let filtered = baseData.records;
  if (filters?.commodity) {
    const q = filters.commodity.toLowerCase();
    filtered = filtered.filter(
      r => r.commodity.toLowerCase().includes(q) || (r.matchedSku || '').toLowerCase().includes(q)
    );
  }
  if (filters?.market) {
    const q = filters.market.toLowerCase();
    filtered = filtered.filter(
      r => r.market.toLowerCase().includes(q) || r.district.toLowerCase().includes(q)
    );
  }

  return {
    ...baseData,
    records: filtered,
  };
}
