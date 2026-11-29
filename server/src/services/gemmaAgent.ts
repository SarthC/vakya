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

  const systemPrompt = `You are Vakya, an autonomous voice-first AI cashier for an Indian Kirana store. You understand Hinglish (Hindi+English) commands.

Product Catalog:
${productCatalog.map(p => `- SKU: ${p.sku}, Name: ${p.name}, Aliases: [${p.aliases.join(', ')}], Price: ${p.price} rupaye, Stock: ${p.stockQty} ${p.unit}, Substitute: ${p.substituteSku || 'none'}`).join('\n')}

Current Cart: ${currentCart.length > 0 ? JSON.stringify(currentCart.map(i => ({ sku: i.sku, name: i.name, qty: i.qty, unit: i.unit }))) : 'Empty'}

Hinglish Unit Conversions:
- "ek pao" / "paav" = 0.25
- "aadha kilo" = 0.5
- "dedh kilo" = 1.5
- "dhai kilo" = 2.5
- "ek" = 1, "do" = 2, "teen" = 3, "char" = 4, "paanch" = 5

Intent Rules:
1. "CREATE_BILL": Shopkeeper is adding items (e.g. "do kilo atta", "100g sugar", "Ramesh ke liye 2 chini aur 3 maggi"). ONLY match items that genuinely exist in the Product Catalog. Never force-match an unknown product (like juice) to an unrelated product.
2. "REMOVE_ITEM": Shopkeeper says an item was wrong or wants to remove/cancel it (e.g. "galat hai", "sugar hatao", "cancel last item", "remove maggi"). Set removeSku or removeLast=true.
3. "CLEAR_CART": Shopkeeper wants to cancel/reset the whole cart ("naya bill", "cart clear karo", "sab hatao").
4. "ATTACH_CUSTOMER": Shopkeeper gives a customer name or phone for the bill (e.g. "Ramesh ke naam pe bill", "customer Priya 9876543210", "bill Amit ka hai").
5. "ASK_PAYMENT_MODE": Shopkeeper/customer says "bill final krdo", "bill final kar do", "payment lo", "payment lena hai", or "checkout" WITHOUT specifying UPI, Cash/Paid, or Khata. Set ttsReply to "Ok, bill final ho gaya hai. Payment mode batao.".
6. "CHECKOUT_BILL": Shopkeeper/customer specifies payment mode ("UPI", "Slice", "QR", "paid", "cash", "nagad", "khata", "in khata"). Set paymentMode to "UPI", "CASH" (for paid/cash), or "KHATA".
6. "SWAP_SUBSTITUTE": Shopkeeper confirms swapping an out-of-stock item with its substitute ("haan nutralite add kar do").
7. "LOG_EXPENSE": Shopkeeper logs a shop expense.
8. "KHATA_PAYMENT": Customer pays back old khata dues.
9. "RESTOCK_ITEM": Shopkeeper adds stock.
10. "STORE_QUERY": Asking about profit, sales, or general question.

CRITICAL TTS RULE:
In "ttsReply" (<= 25 words, natural Hinglish), NEVER write compact abbreviations like "100g", "5kg", "1L", or "₹240". ALWAYS write full spoken words with spaces like "100 gram", "5 kilo", "1 litre", "240 rupaye" so the speech engine pronounces them naturally.

Respond ONLY with valid JSON (no markdown, no backticks):
{
  "intent": "CREATE_BILL" | "REMOVE_ITEM" | "CLEAR_CART" | "ATTACH_CUSTOMER" | "ASK_PAYMENT_MODE" | "CHECKOUT_BILL" | "SWAP_SUBSTITUTE" | "LOG_EXPENSE" | "KHATA_PAYMENT" | "RESTOCK_ITEM" | "STORE_QUERY",
  "customerName": string | null,
  "customerPhone": string | null,
  "paymentMode": "UPI" | "CASH" | "KHATA" | null,
  "items": [{"matchedSku": "SKU_CODE", "qty": number}],
  "removeSku": string | null,
  "removeLast": boolean,
  "expense": {"amount": number, "category": "TRANSPORT"|"UTILITY"|"SUPPLIER"|"TEA_SNACKS"|"MISC", "description": "..."} | null,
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
  if (lower.includes('kharch') || lower.includes('expense') || lower.includes('bhada') || lower.includes('bijli')) {
    const amountMatch = lower.match(/(\d+)\s*(rupay|rupee|rs|₹)?/);
    let category = 'MISC';
    if (lower.includes('tempo') || lower.includes('bhada') || lower.includes('transport')) category = 'TRANSPORT';
    else if (lower.includes('bijli') || lower.includes('bill') || lower.includes('light')) category = 'UTILITY';
    else if (lower.includes('chai') || lower.includes('tea') || lower.includes('snack')) category = 'TEA_SNACKS';
    else if (lower.includes('supplier') || lower.includes('maal')) category = 'SUPPLIER';

    return {
      intent: 'LOG_EXPENSE',
      customerName: null, customerPhone: null, paymentMode: null,
      items: [],
      expense: { amount: amountMatch ? parseInt(amountMatch[1]) : 0, category, description: transcript },
      khataPayment: null, restock: null,
      ttsReply: `${amountMatch ? amountMatch[1] + ' rupaye ' : ''}expense log ho gaya hai.`,
    };
  }

  // 5. Profit/query keywords
  if (lower.includes('profit') || lower.includes('kitna hua') || lower.includes('summary') || lower.includes('status')) {
    return {
      intent: 'STORE_QUERY',
      customerName: null, customerPhone: null, paymentMode: null,
      items: [], expense: null, khataPayment: null, restock: null,
      ttsReply: 'Store summary check kar raha hoon.',
    };
  }

  // 6. Substitute swap
  if (lower.includes('haan') && (lower.includes('add kar') || lower.includes('swap') || lower.includes('nutralite'))) {
    return {
      intent: 'SWAP_SUBSTITUTE',
      customerName: null, customerPhone: null, paymentMode: null,
      items: [{ matchedSku: 'NUTRALITE-100G', qty: 1 }],
      expense: null, khataPayment: null, restock: null,
      ttsReply: 'Nutralite Butter 100 gram add kar diya hai.',
    };
  }

  // 7. Khata payment
  if (lower.includes('khata') && (lower.includes('payment') || lower.includes('bhugtan') || lower.includes('jama'))) {
    const amountMatch = lower.match(/(\d+)/);
    const nameMatch = lower.match(/(ramesh|priya|\b[a-z]+\b)/i);
    return {
      intent: 'KHATA_PAYMENT',
      customerName: nameMatch ? nameMatch[1] : null,
      customerPhone: null, paymentMode: null, items: [],
      expense: null,
      khataPayment: { customerName: nameMatch?.[1] || 'Unknown', amount: amountMatch ? parseInt(amountMatch[1]) : 0 },
      restock: null,
      ttsReply: 'Khata payment note kar liya hai.',
    };
  }

  // 8. Extract customer name & phone
  let customerName: string | null = null;
  const phoneMatch = lower.match(/\b(\d{10})\b/);
  const customerPhone = phoneMatch ? phoneMatch[1] : null;

  const namePatterns = [
    /([a-zA-Z]+(?:\s+[a-zA-Z]+)?)\s+ke\s+naam/i,
    /([a-zA-Z]+)\s+ke\s+liye/i,
    /customer\s+([a-zA-Z]+(?:\s+[a-zA-Z]+)?)/i,
    /([a-zA-Z]+)\s+ka\s+bill/i,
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

  // 9. Match products from catalog
  const items: Array<{ matchedSku: string; qty: number }> = [];
  for (const product of catalog) {
    const allNames = [product.name.toLowerCase(), ...product.aliases.map((a: string) => a.toLowerCase())];
    for (const alias of allNames) {
      if (lower.includes(alias)) {
        const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const beforeMatch = lower.match(new RegExp(`([\\w.]+)\\s*(?:kilo|kg|gram|g|litre|l|packet|pack|bag)?\\s*${escaped}`, 'i'));
        const afterMatch = lower.match(new RegExp(`${escaped}\\s*(\\d+(?:\\.\\d+)?)`, 'i'));
        let qty = 1;
        if (beforeMatch) {
          qty = parseQty(beforeMatch[1]);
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
