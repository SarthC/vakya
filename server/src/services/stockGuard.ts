import { AgentLanguage, getLowStockWarning, getOutOfStockWarning } from './i18n';

export interface CartItem {
  matchedSku: string;
  qty: number;
}

export interface ValidatedItem {
  sku: string;
  name: string;
  qty: number;
  unit: string;
  unitPrice: number;
  total: number;
  stockStatus: 'OK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
  availableQty: number;
  substituteSku?: string;
  substituteName?: string;
}

export interface ValidatedCart {
  items: ValidatedItem[];
  billSubtotal: number;
  previousKhata: number;
  grandTotal: number;
  ttsOverride?: string;
}

export function validateCart(
  requestedItems: CartItem[],
  products: any[],
  customerKhata: number = 0,
  language: AgentLanguage = 'hi'
): ValidatedCart {
  const items: ValidatedItem[] = [];
  const ttsWarnings: string[] = [];

  for (const req of requestedItems) {
    const product = products.find(p => p.sku === req.matchedSku);
    if (!product) continue;

    if (product.stockQty === 0) {
      // OUT OF STOCK
      let substituteName: string | undefined;
      if (product.substituteSku) {
        const sub = products.find(p => p.sku === product.substituteSku);
        if (sub) substituteName = sub.name;
      }
      items.push({
        sku: product.sku,
        name: product.name,
        qty: 0,
        unit: product.unit,
        unitPrice: product.price,
        total: 0,
        stockStatus: 'OUT_OF_STOCK',
        availableQty: 0,
        substituteSku: product.substituteSku,
        substituteName,
      });
      ttsWarnings.push(getOutOfStockWarning(language, product.name, substituteName));
    } else if (product.stockQty < req.qty) {
      // LOW STOCK — clamp
      items.push({
        sku: product.sku,
        name: product.name,
        qty: product.stockQty,
        unit: product.unit,
        unitPrice: product.price,
        total: product.stockQty * product.price,
        stockStatus: 'LOW_STOCK',
        availableQty: product.stockQty,
      });
      ttsWarnings.push(getLowStockWarning(language, product.name, product.stockQty, product.unit));
    } else {
      // OK
      items.push({
        sku: product.sku,
        name: product.name,
        qty: req.qty,
        unit: product.unit,
        unitPrice: product.price,
        total: req.qty * product.price,
        stockStatus: 'OK',
        availableQty: product.stockQty,
      });
    }
  }

  const billSubtotal = items.reduce((sum, item) => sum + item.total, 0);
  const grandTotal = billSubtotal + customerKhata;

  return {
    items,
    billSubtotal,
    previousKhata: customerKhata,
    grandTotal,
    ttsOverride: ttsWarnings.length > 0 ? ttsWarnings.join(' ') : undefined,
  };
}
