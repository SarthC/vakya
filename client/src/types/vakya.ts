export interface Product {
  _id?: string;
  sku: string;
  name: string;
  aliases: string[];
  category: string;
  unit: string;
  price: number;
  stockQty: number;
  lowStockThreshold: number;
  substituteSku?: string;
}

export interface Customer {
  _id?: string;
  name: string;
  phone: string;
  email?: string;
  khataBalance: number;
  updatedAt: string;
}

export interface BillItem {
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

export interface Bill {
  _id?: string;
  billNumber: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  emailReceiptSent?: boolean;
  emailReceiptError?: string;
  items: BillItem[];
  billSubtotal: number;
  previousKhata: number;
  grandTotal: number;
  paymentMode: 'UPI' | 'CASH' | 'KHATA';
  status: 'PENDING_PAYMENT' | 'PAID' | 'KHATA_LOGGED';
  utrNumber?: string;
  upiUri?: string;
  whatsappLink?: string;
  createdAt: string;
}

export interface Expense {
  _id?: string;
  amount: number;
  category: 'TRANSPORT' | 'UTILITY' | 'SUPPLIER' | 'TEA_SNACKS' | 'MISC';
  description: string;
  createdAt: string;
}

export interface AgentResponse {
  intent:
  | 'CREATE_BILL'
  | 'REMOVE_ITEM'
  | 'CLEAR_CART'
  | 'ATTACH_CUSTOMER'
  | 'ASK_PAYMENT_MODE'
  | 'CHECKOUT_BILL'
  | 'SWAP_SUBSTITUTE'
  | 'LOG_EXPENSE'
  | 'KHATA_PAYMENT'
  | 'RESTOCK_ITEM'
  | 'STORE_QUERY';
  customerName?: string | null;
  customerPhone?: string | null;
  customerEmail?: string | null;
  customerCreated?: boolean;
  customerStepNext?: 'PHONE' | 'EMAIL' | 'DONE';
  paymentMode?: 'UPI' | 'CASH' | 'KHATA' | null;
  items?: Array<{ matchedSku: string; qty: number }>;
  removeSku?: string | null;
  removeLast?: boolean;
  expense?: { amount: number; category: string; description: string } | null;
  khataPayment?: { customerName: string; amount: number } | null;
  restock?: { matchedSku: string; addQty: number } | null;
  ttsReply: string;
  validatedCart?: BillItem[];
  billSubtotal?: number;
  previousKhata?: number;
  grandTotal?: number;
}

export interface DashboardSummary {
  todaySales: number;
  todayExpenses: number;
  netProfit: number;
  pendingKhata: number;
  gmailConnected: boolean;
}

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

export type AgentLanguage = 'en' | 'hi' | 'mr';

export type TabName = 'workbench' | 'mandi' | 'inventory' | 'transactions' | 'expenses' | 'khata';
