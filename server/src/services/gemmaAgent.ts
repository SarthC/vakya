import { GoogleGenAI } from '@google/genai';

export type AgentIntent =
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

export interface AgentResponse {
  intent: AgentIntent;
  customerName: string | null;
  customerPhone: string | null;
  paymentMode: 'UPI' | 'CASH' | 'KHATA' | null;
  items: Array<{ matchedSku: string; qty: number }>;
  removeSku?: string | null;
  removeLast?: boolean;
  expense: { amount: number; category: string; description: string } | null;
  khataPayment: { customerName: string; amount: number } | null;
  restock: { matchedSku: string; addQty: number } | null;
  ttsReply: string;
}

let ai: GoogleGenAI | null = null;

function getAI(): GoogleGenAI | null {
  if (!ai && process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'your_google_ai_studio_api_key') {
    ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return ai;
}

let resolvedModel: string | null = null;

export async function processCommand(
  transcript: string,
  currentCart: any[] = [],
  productCatalog: any[] = []
): Promise<AgentResponse> {
  const genai = getAI();
  const preferredModel = process.env.GEMMA_MODEL || 'gemma-3-27b-it';
  const candidateModels = resolvedModel
    ? [resolvedModel]
    : Array.from(new Set([preferredModel, 'gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash']));

  if (!genai) {
    return parseFallback(transcript, productCatalog, currentCart);
  }

  const systemPrompt = `You are Vakya, an autonomous voice-first FPO (Farmer Producer Organization) & Farmer Market AI assistant for collective produce selling in India. You understand Hinglish, Hindi, and Marathi agricultural commands.

Aggregated FPO Produce Catalog:
${productCatalog.map(p => `- SKU: ${p.sku}, Name: ${p.name}, Aliases: [${p.aliases.join(', ')}], Price: ${p.price} rupaye/${p.unit}, Stock: ${p.stockQty} ${p.unit}, Substitute: ${p.substituteSku || 'none'}`).join('\n')}

Current Order Cart: ${currentCart.length > 0 ? JSON.stringify(currentCart.map(i => ({ sku: i.sku, name: i.name, qty: i.qty, unit: i.unit }))) : 'Empty'}

Agricultural & Hinglish Unit Conversions (normalize all quantities to kg when the catalog unit is kg):
- "quintal" / "kwintal" = 100 kg (e.g. "2 quintal pyaaz" -> qty: 200)
- "bori" / "gunny bag" = 50 kg (e.g. "1 bori gehu" -> qty: 50)
- "crate" = 20 kg (e.g. "2 crate tamatar" -> qty: 40)
- "kilo" / "kg" = 1 kg
- "ek pao" / "paav" = 0.25, "aadha kilo" = 0.5, "dedh kilo" = 1.5, "dhai kilo" = 2.5
- "ek" = 1, "do" = 2, "teen" = 3, "char" = 4, "paanch" = 5

Intent Rules:
1. "CREATE_BILL": FPO operator or buyer is adding produce lots (e.g. "FreshMart buyer ke liye 100 kilo pyaaz, 50 kilo tamatar, aur 20 kilo hapus aam", "2 quintal gehu"). ONLY match produce lots that genuinely exist in the Produce Catalog. Never force-match an unknown commodity to an unrelated SKU.
2. "REMOVE_ITEM": Operator says an item was wrong or wants to remove/cancel it (e.g. "galat hai", "tamatar hatao", "cancel last item", "remove onion"). Set removeSku or removeLast=true.
3. "CLEAR_CART": Operator wants to cancel/reset the whole order ("naya order", "naya bill", "cart clear karo", "sab hatao").
4. "ATTACH_CUSTOMER": Operator gives an institutional buyer name or phone (e.g. "FreshMart Retail Buyer ke naam pe order", "buyer Sahyadri 9123456789").
5. "ASK_PAYMENT_MODE": Operator/buyer says "bill krdo", "bill kar do", "bill settle krdo", "bill settle kar do", "bill final krdo", "bill final kar do", "payment lo", or "checkout" WITHOUT specifying UPI, Cash/Paid, or Khata. Set ttsReply to "Ok, bill final ho gaya hai. Payment mode batao.".
6. "CHECKOUT_BILL": Operator/buyer specifies payment mode ("UPI", "Slice", "QR", "paid", "cash", "nagad", "khata", "in khata", "credit"). Set paymentMode to "UPI", "CASH" (for paid/cash), or "KHATA".
7. "SWAP_SUBSTITUTE": Operator confirms swapping an out-of-stock produce variety with its substitute ("haan kesar aam add kar do").
8. "LOG_EXPENSE": Operator logs transport, hamali (loading/unloading), mandi fee, or commission costs (e.g. "800 rupaye tempo bhada aur 150 rupaye mandi hamali kharch mein likh do" -> total or primary amount with appropriate category).
9. "KHATA_PAYMENT": Buyer pays back pending dues / credit.
10. "RESTOCK_ITEM": FPO adds incoming farm produce stock.
11. "STORE_QUERY": Asking about net farmer realization, gross sales, transport costs, or general question.

CRITICAL TTS RULE:
In "ttsReply" (<= 25 words, natural Hinglish), NEVER write compact abbreviations like "100g", "5kg", "1L", or "₹240". ALWAYS write full spoken words with spaces like "100 gram", "50 kilo", "1 quintal", "240 rupaye" so the speech engine pronounces them naturally.

Respond ONLY with valid JSON (no markdown, no backticks):
{
  "intent": "CREATE_BILL" | "REMOVE_ITEM" | "CLEAR_CART" | "ATTACH_CUSTOMER" | "ASK_PAYMENT_MODE" | "CHECKOUT_BILL" | "SWAP_SUBSTITUTE" | "LOG_EXPENSE" | "KHATA_PAYMENT" | "RESTOCK_ITEM" | "STORE_QUERY",
  "customerName": string | null,
  "customerPhone": string | null,
  "paymentMode": "UPI" | "CASH" | "KHATA" | null,
  "items": [{"matchedSku": "SKU_CODE", "qty": number}],
  "removeSku": string | null,
  "removeLast": boolean,
  "expense": {"amount": number, "category": "TRANSPORT"|"HAMALI"|"MANDI_FEE"|"COMMISSION"|"UTILITY"|"SUPPLIER"|"TEA_SNACKS"|"MISC", "description": "..."} | null,
  "khataPayment": {"customerName": "...", "amount": number} | null,
  "restock": {"matchedSku": "SKU_CODE", "addQty": number} | null,
  "ttsReply": "Concise Hinglish response in <= 25 words with full spoken units"
}`;

  for (const model of candidateModels) {
    try {
      const response = await genai.models.generateContent({
        model,
        contents: `${systemPrompt}\n\nShopkeeper says: "${transcript}"`,
      });

      const text = response.text || '';
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        resolvedModel = model;
        const parsed = JSON.parse(jsonMatch[0]) as AgentResponse;
        return {
          intent: parsed.intent || 'STORE_QUERY',
          customerName: parsed.customerName || null,
          customerPhone: parsed.customerPhone || null,
          paymentMode: parsed.paymentMode || null,
          items: parsed.items || [],
          removeSku: parsed.removeSku || null,
          removeLast: Boolean(parsed.removeLast),
          expense: parsed.expense || null,
          khataPayment: parsed.khataPayment || null,
          restock: parsed.restock || null,
          ttsReply: parsed.ttsReply || 'Command samajh aa gaya.',
        };
      }
    } catch (err: any) {
      if (err?.status === 404) {
        console.warn(`⚠️ Model ${model} not found (404), trying next fallback...`);
        continue;
      }
      console.error(`Gemma/Gemini API error (${model}):`, err);
      break;
    }
  }

  return parseFallback(transcript, productCatalog, currentCart);
}

const HINDI_NUMBERS: Record<string, number> = {
  ek: 1,
  do: 2,
  teen: 3,
  char: 4,
  chaar: 4,
  paanch: 5,
  panch: 5,
  chhe: 6,
  saat: 7,
  aath: 8,
  nau: 9,
  das: 10,
  aadha: 0.5,
  adha: 0.5,
  dedh: 1.5,
  dhai: 2.5,
  pao: 0.25,
  paav: 0.25,
};

function parseQty(text: string): number {
  const digitMatch = text.match(/\b(\d+(?:\.\d+)?)\b/);
  if (digitMatch) return parseFloat(digitMatch[1]);
  for (const [word, val] of Object.entries(HINDI_NUMBERS)) {
    if (new RegExp(`\\b${word}\\b`, 'i').test(text)) return val;
  }
  return 1;
}

function parseFallback(transcript: string, catalog: any[], currentCart: any[] = []): AgentResponse {
  const lower = transcript.toLowerCase().trim();

  // 1. Clear cart
  if (lower.includes('clear cart') || lower.includes('naya bill') || lower.includes('sab hatao') || lower.includes('reset bill')) {
    return {
      intent: 'CLEAR_CART',
      customerName: null, customerPhone: null, paymentMode: null,
      items: [], removeSku: null, removeLast: false,
      expense: null, khataPayment: null, restock: null,
      ttsReply: 'Cart clear kar diya hai. Naya bill shuru karein.',
    };
  }

  // 2. Remove / cancel wrong item
  if (
    lower.includes('hatao') || lower.includes('remove') || lower.includes('galat') ||
    lower.includes('cancel last') || lower.includes('delete')
  ) {
    let matchedRemoveSku: string | null = null;
    for (const product of catalog) {
      const names = [product.name.toLowerCase(), ...product.aliases.map((a: string) => a.toLowerCase())];
      if (names.some(n => lower.includes(n))) {
        matchedRemoveSku = product.sku;
        break;
      }
    }
    const lastItem = currentCart[currentCart.length - 1];
    const targetName = matchedRemoveSku
      ? catalog.find(p => p.sku === matchedRemoveSku)?.name
      : lastItem?.name;

    return {
      intent: 'REMOVE_ITEM',
      customerName: null, customerPhone: null, paymentMode: null,
      items: [],
      removeSku: matchedRemoveSku,
      removeLast: !matchedRemoveSku,
      expense: null, khataPayment: null, restock: null,
      ttsReply: targetName ? `${targetName} cart se hata diya hai.` : 'Aakhri item hata diya hai.',
    };
  }

  // 3. Checkout / Payment mode via voice
  if (
    /\b(upi|qr|slice)\b/i.test(lower) &&
    !lower.includes('khata')
  ) {
    return {
      intent: 'CHECKOUT_BILL',
      customerName: null, customerPhone: null, paymentMode: 'UPI',
      items: [], expense: null, khataPayment: null, restock: null,
      ttsReply: 'Slice UPI QR code dikha raha hoon. Payment scan karein.',
    };
  }
  if (
    /\b(cash|nagad|paid)\b/i.test(lower) ||
    lower.includes('cash mila') ||
    lower.includes('cash paid')
  ) {
    return {
      intent: 'CHECKOUT_BILL',
      customerName: null, customerPhone: null, paymentMode: 'CASH',
      items: [], expense: null, khataPayment: null, restock: null,
      ttsReply: 'Bill paid mark kar diya hai.',
    };
  }
  if (
    lower.includes('khata mein') ||
    lower.includes('in khata') ||
    lower.includes('udhaar') ||
    lower.includes('add to khata') ||
    lower === 'khata'
  ) {
    return {
      intent: 'CHECKOUT_BILL',
      customerName: null, customerPhone: null, paymentMode: 'KHATA',
      items: [], expense: null, khataPayment: null, restock: null,
      ttsReply: 'Bill khata mein add kar diya hai.',
    };
  }
  if (
    lower.includes('bill final') ||
    lower.includes('bill settle') ||
    lower.includes('settle krdo') ||
    lower.includes('settle kar do') ||
    lower.includes('bill krdo') ||
    lower.includes('bill kar do') ||
    lower.includes('final krdo') ||
    lower.includes('final kar do') ||
    lower.includes('final karo') ||
    lower.includes('payment lo') ||
    lower.includes('payment lena') ||
    lower.includes('checkout') ||
    lower.includes('paise lo')
  ) {
    return {
      intent: 'ASK_PAYMENT_MODE',
      customerName: null, customerPhone: null, paymentMode: null,
      items: [], expense: null, khataPayment: null, restock: null,
      ttsReply: 'Ok, bill final ho gaya hai. Payment mode batao.',
    };
  }

  // 4. Expense keywords
  if (
    lower.includes('kharch') ||
    lower.includes('expense') ||
    lower.includes('bhada') ||
    lower.includes('hamali') ||
    lower.includes('mandi') ||
    lower.includes('bijli')
  ) {
    const amountMatches = [...lower.matchAll(/(\d+)\s*(?:rupay|rupee|rs|₹)?/g)];
    const totalAmount = amountMatches.reduce((sum, m) => sum + parseInt(m[1], 10), 0);
    let category = 'MISC';
    if (lower.includes('tempo') || lower.includes('bhada') || lower.includes('transport')) category = 'TRANSPORT';
    else if (lower.includes('hamali')) category = 'HAMALI';
    else if (lower.includes('mandi')) category = 'MANDI_FEE';
    else if (lower.includes('bijli') || lower.includes('bill') || lower.includes('light')) category = 'UTILITY';
    else if (lower.includes('chai') || lower.includes('tea') || lower.includes('snack')) category = 'TEA_SNACKS';
    else if (lower.includes('supplier') || lower.includes('maal')) category = 'SUPPLIER';

    return {
      intent: 'LOG_EXPENSE',
      customerName: null, customerPhone: null, paymentMode: null,
      items: [],
      expense: { amount: totalAmount, category, description: transcript },
      khataPayment: null, restock: null,
      ttsReply: `${totalAmount > 0 ? totalAmount + ' rupaye ' : ''}transport aur mandi kharch log ho gaya hai.`,
    };
  }

  // 5. Profit / Net Realization query keywords
  if (lower.includes('profit') || lower.includes('realization') || lower.includes('kitna hua') || lower.includes('summary') || lower.includes('status')) {
    return {
      intent: 'STORE_QUERY',
      customerName: null, customerPhone: null, paymentMode: null,
      items: [], expense: null, khataPayment: null, restock: null,
      ttsReply: 'FPO market summary check kar raha hoon.',
    };
  }

  // 6. Substitute swap
  if (lower.includes('haan') && (lower.includes('add kar') || lower.includes('swap') || lower.includes('kesar'))) {
    return {
      intent: 'SWAP_SUBSTITUTE',
      customerName: null, customerPhone: null, paymentMode: null,
      items: [{ matchedSku: 'KESAR-A', qty: 20 }],
      expense: null, khataPayment: null, restock: null,
      ttsReply: 'Junagadh Kesar Mango Grade A add kar diya hai.',
    };
  }

  // 7. Khata payment
  if (lower.includes('khata') && (lower.includes('payment') || lower.includes('bhugtan') || lower.includes('jama'))) {
    const amountMatch = lower.match(/(\d+)/);
    const nameMatch = lower.match(/(freshmart|sahyadri|\b[a-z]+\b)/i);
    return {
      intent: 'KHATA_PAYMENT',
      customerName: nameMatch ? nameMatch[1] : null,
      customerPhone: null, paymentMode: null, items: [],
      expense: null,
      khataPayment: { customerName: nameMatch?.[1] || 'Unknown', amount: amountMatch ? parseInt(amountMatch[1]) : 0 },
      restock: null,
      ttsReply: 'Buyer dues payment note kar liya hai.',
    };
  }

  // 8. Extract buyer name & phone
  let customerName: string | null = null;
  const phoneMatch = lower.match(/\b(\d{10})\b/);
  const customerPhone = phoneMatch ? phoneMatch[1] : null;

  const namePatterns = [
    /([a-zA-Z]+(?:\s+[a-zA-Z]+)?)\s+(?:buyer\s+)?ke\s+naam/i,
    /([a-zA-Z]+(?:\s+[a-zA-Z]+)?)\s+(?:buyer\s+)?ke\s+liye/i,
    /(?:customer|buyer)\s+([a-zA-Z]+(?:\s+[a-zA-Z]+)?)/i,
    /([a-zA-Z]+)\s+ka\s+(?:bill|order)/i,
  ];
  for (const pattern of namePatterns) {
    const match = lower.match(pattern);
    if (match) {
      customerName = match[1]
        .split(' ')
        .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
      break;
    }
  }

  // 9. Match products from catalog with agricultural unit support
  const items: Array<{ matchedSku: string; qty: number }> = [];
  for (const product of catalog) {
    const allNames = [product.name.toLowerCase(), ...product.aliases.map((a: string) => a.toLowerCase())];
    for (const alias of allNames) {
      if (lower.includes(alias)) {
        const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const beforeMatch = lower.match(new RegExp(`([\\w.]+)\\s*(quintal|kwintal|bori|crate|kilo|kg|gram|g|litre|l|packet|pack|bag)?\\s*${escaped}`, 'i'));
        const afterMatch = lower.match(new RegExp(`${escaped}\\s*(\\d+(?:\\.\\d+)?)`, 'i'));
        let qty = 1;
        if (beforeMatch) {
          qty = parseQty(beforeMatch[1]);
          const unitWord = (beforeMatch[2] || '').toLowerCase();
          if (unitWord === 'quintal' || unitWord === 'kwintal') qty *= 100;
          else if (unitWord === 'bori') qty *= 50;
          else if (unitWord === 'crate') qty *= 20;
        } else if (afterMatch) {
          qty = parseFloat(afterMatch[1]);
        }
        if (!items.find(i => i.matchedSku === product.sku)) {
          items.push({ matchedSku: product.sku, qty });
        }
        break;
      }
    }
  }

  // Attach customer only if no items matched
  if (items.length === 0 && (customerName || customerPhone)) {
    return {
      intent: 'ATTACH_CUSTOMER',
      customerName,
      customerPhone,
      paymentMode: null,
      items: [],
      expense: null, khataPayment: null, restock: null,
      ttsReply: `Customer ${customerName || customerPhone} check kar raha hoon.`,
    };
  }

  if (items.length > 0) {
    const spokenItems = items
      .map(i => {
        const p = catalog.find(prod => prod.sku === i.matchedSku);
        return `${i.qty} ${p?.unit || ''} ${p?.name || i.matchedSku}`;
      })
      .join(' aur ');
    return {
      intent: 'CREATE_BILL',
      customerName,
      customerPhone,
      paymentMode: null,
      items,
      expense: null, khataPayment: null, restock: null,
      ttsReply: `${spokenItems} add ho gaya${customerName ? ` ${customerName} ke liye` : ''}.`,
    };
  }

  return {
    intent: 'STORE_QUERY',
    customerName: null,
    customerPhone: null,
    paymentMode: null,
    items: [],
    expense: null, khataPayment: null, restock: null,
    ttsReply: 'Yeh product catalog mein nahi mila. Kripya dobara bolein ya manually add karein.',
  };
}
