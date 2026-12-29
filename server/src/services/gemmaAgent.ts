import { GoogleGenAI } from '@google/genai';
import { AgentLanguage } from './i18n';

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
  productCatalog: any[] = [],
  language: AgentLanguage = 'hi'
): Promise<AgentResponse> {
  const genai = getAI();
  const preferredModel = process.env.GEMMA_MODEL || 'gemma-3-27b-it';
  const candidateModels = resolvedModel
    ? [resolvedModel]
    : Array.from(new Set([preferredModel, 'gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash']));

  if (!genai) {
    return parseFallback(transcript, productCatalog, currentCart, language);
  }

  const languageDirective =
    language === 'en'
      ? 'Respond in clear, natural Indian English for "ttsReply". Example: "Added 100 kg Red Onion for FreshMart Retail Buyer."'
      : language === 'mr'
        ? 'Respond in natural conversational Marathi (Devanagari script) for "ttsReply". Example: "FreshMart Retail Buyer साठी १०० किलो कांदा जोडला आहे."'
        : 'Respond in natural conversational Hindi/Hinglish for "ttsReply". Example: "FreshMart buyer ke liye 100 kilo pyaaz add ho gaya hai."';

  const askPaymentReply =
    language === 'en'
      ? 'Okay, the bill is finalized. Please tell me the payment mode: UPI, Cash, or Credit.'
      : language === 'mr'
        ? 'ठीक आहे, बिल फायनल झाले आहे. पेमेंट मोड सांगा: UPI, रोख की उधार?'
        : 'Ok, bill final ho gaya hai. Payment mode batao.';

  const systemPrompt = `You are Vakya, a multilingual autonomous voice-first FPO (Farmer Producer Organization) & Farmer Market AI assistant for collective produce selling in India. You understand English, Hindi (Devanagari & Hinglish), and Marathi (Devanagari & Roman Marathi) commands seamlessly.

Target Response Language: ${language.toUpperCase()}
${languageDirective}

Aggregated FPO Produce Catalog:
${productCatalog.map(p => `- SKU: ${p.sku}, Name: ${p.name}, Aliases: [${p.aliases.join(', ')}], Price: ${p.price} rupaye/${p.unit}, Stock: ${p.stockQty} ${p.unit}, Substitute: ${p.substituteSku || 'none'}`).join('\n')}

Current Order Cart: ${currentCart.length > 0 ? JSON.stringify(currentCart.map(i => ({ sku: i.sku, name: i.name, qty: i.qty, unit: i.unit }))) : 'Empty'}

Multilingual & Agricultural Unit Conversions (normalize all quantities to kg when the catalog unit is kg):
- "quintal" / "kwintal" / "क्विंटल" = 100 kg (e.g. "2 quintal pyaaz" -> qty: 200)
- "bori" / "gunny bag" / "गोणी" / "पोते" = 50 kg
- "crate" / "क्रेट" = 20 kg
- "kilo" / "kg" / "किलो" = 1 kg
- Hindi/Marathi fractions & numbers:
  - "ek pao" / "paav" / "पाव" = 0.25, "aadha" / "ardha" / "अर्धा" = 0.5, "dedh" / "deed" / "दीड" = 1.5, "dhai" / "adich" / "अडीच" = 2.5
  - "ek"/"एक"=1, "do"/"don"/"दोन"=2, "teen"/"तीन"=3, "char"/"चार"=4, "paanch"/"paach"/"पाच"=5
- Marathi produce aliases: "kanda"/"कांदा" = Onion, "gahu"/"गहू" = Wheat, "tamata"/"टोमॅटो" = Tomato, "amba"/"hapus"/"आंबा"/"हापूस" = Alphonso, "kesar"/"केसर" = Kesar Mango, "soyabean"/"सोयाबीन" = Soybean.

Intent Rules:
1. "CREATE_BILL": Operator/buyer is adding produce lots in English, Hindi, or Marathi. ONLY match produce lots that genuinely exist in the Produce Catalog.
2. "REMOVE_ITEM": Operator wants to remove/cancel an item ("remove onion", "tamatar hatao", "कांदा काढा", "cancel last item"). Set removeSku or removeLast=true.
3. "CLEAR_CART": Reset the whole order ("new order", "clear cart", "naya bill", "नवीन बिल", "सर्व काढा").
4. "ATTACH_CUSTOMER": Operator gives an institutional buyer name or phone.
5. "ASK_PAYMENT_MODE": Operator/buyer says "bill krdo", "finalize bill", "bill final kara", "बिल फायनल करा", "checkout" WITHOUT specifying UPI, Cash/Paid, or Khata. Set ttsReply to "${askPaymentReply}".
6. "CHECKOUT_BILL": Operator/buyer specifies payment mode ("UPI", "Slice", "QR", "paid", "cash", "nagad", "रोख", "khata", "credit", "उधार"). Set paymentMode to "UPI", "CASH", or "KHATA". IMPORTANT: In Marathi/Hindi voice recognition, spoken "UPI" is often transcribed as "यूपीआय", "यू पी आय", "रुपया", or "रूपया" — if the user says any of those for payment mode, ALWAYS set paymentMode to "UPI" (NOT "CASH").
7. "SWAP_SUBSTITUTE": Operator confirms swapping an out-of-stock produce variety with its substitute ("yes add kesar", "haan kesar aam add kar do", "हो केसर आंबा जोडा").
8. "LOG_EXPENSE": Operator logs transport, hamali, mandi fee, or commission costs.
9. "KHATA_PAYMENT": Buyer pays back pending dues / credit.
10. "RESTOCK_ITEM": FPO adds incoming farm produce stock.
11. "STORE_QUERY": EVERYTHING ELSE — act like Google Assistant for farmers & FPOs! Handle greetings ("hi", "hello", "namaste"), help/capability questions ("what can you do?"), thanks, math/unit calculations, farming/crop/storage/grading advice, weather/market tips, or ANY general/conversational question with a warm, helpful, accurate answer in "ttsReply". NEVER reject a non-order question!

CRITICAL TTS RULE:
In "ttsReply" (<= 35 words), NEVER write compact abbreviations like "100g", "5kg", "1L", or "₹240". ALWAYS write full spoken words with spaces like "100 gram", "50 kilo", "1 quintal", "240 rupees" (or "rupaye" / "रुपये") so the speech engine pronounces them naturally.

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
  "ttsReply": "Concise response in ${language.toUpperCase()} (<= 25 words) with full spoken units"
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

  return parseFallback(transcript, productCatalog, currentCart, language);
}

const HINDI_NUMBERS: Record<string, number> = {
  ek: 1,
  एक: 1,
  do: 2,
  don: 2,
  दोन: 2,
  दो: 2,
  teen: 3,
  तीन: 3,
  char: 4,
  chaar: 4,
  चार: 4,
  paanch: 5,
  panch: 5,
  paach: 5,
  पाच: 5,
  पांच: 5,
  chhe: 6,
  saha: 6,
  सहा: 6,
  छह: 6,
  saat: 7,
  सात: 7,
  aath: 8,
  आठ: 8,
  nau: 9,
  nav: 9,
  नऊ: 9,
  नौ: 9,
  das: 10,
  daha: 10,
  दहा: 10,
  दस: 10,
  aadha: 0.5,
  adha: 0.5,
  ardha: 0.5,
  अर्धा: 0.5,
  आधा: 0.5,
  dedh: 1.5,
  deed: 1.5,
  दीड: 1.5,
  डेढ़: 1.5,
  dhai: 2.5,
  adich: 2.5,
  अडीच: 2.5,
  ढाई: 2.5,
  pao: 0.25,
  paav: 0.25,
  पाव: 0.25,
};

function normalizeDigits(text: string): string {
  const devDigits = '०१२३४५६७८९';
  return text.replace(/[०-९]/g, ch => String(devDigits.indexOf(ch)));
}

function parseQty(text: string): number {
  const norm = normalizeDigits(text);
  const digitMatch = norm.match(/(\d+(?:\.\d+)?)/);
  if (digitMatch) return parseFloat(digitMatch[1]);
  const trimmed = norm.trim().toLowerCase();
  for (const [word, val] of Object.entries(HINDI_NUMBERS)) {
    if (trimmed === word || trimmed.includes(word)) return val;
  }
  return 1;
}

function parseFallback(
  transcript: string,
  catalog: any[],
  currentCart: any[] = [],
  language: AgentLanguage = 'hi'
): AgentResponse {
  const lower = normalizeDigits(transcript).toLowerCase().trim();
  const pick = (en: string, hi: string, mr: string) =>
    language === 'en' ? en : language === 'mr' ? mr : hi;

  // 1. Clear cart
  if (
    lower.includes('clear cart') ||
    lower.includes('naya bill') ||
    lower.includes('new order') ||
    lower.includes('sab hatao') ||
    lower.includes('reset bill')
  ) {
    return {
      intent: 'CLEAR_CART',
      customerName: null, customerPhone: null, paymentMode: null,
      items: [], removeSku: null, removeLast: false,
      expense: null, khataPayment: null, restock: null,
      ttsReply: pick(
        'Cart cleared. Let us start a new buyer order.',
        'Cart clear kar diya hai. Naya bill shuru karein.',
        'कार्ट रिकामा केला आहे. नवीन ऑर्डर सुरू करूया.'
      ),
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

  // 3. Checkout / Payment mode via voice (including Marathi/Hindi STT phonetic variants)
  if (
    (/\b(upi|qr|slice|online|rupya|rupyaa)\b/i.test(lower) ||
      /you\s*pay/i.test(lower) ||
      /यूपीआय|यूपीआई|यू\s*पी\s*आय|रुपया|रूपया|क्यू\s*आर|क्यूआर|स्लाईस|स्लाइस|ऑनलाईन|ऑनलाइन/.test(transcript)) &&
    !lower.includes('khata') &&
    !/उधार|खाते|खात्यात/.test(transcript)
  ) {
    return {
      intent: 'CHECKOUT_BILL',
      customerName: null, customerPhone: null, paymentMode: 'UPI',
      items: [], expense: null, khataPayment: null, restock: null,
      ttsReply: pick(
        'Showing Slice UPI QR code. Please scan to pay.',
        'Slice UPI QR code dikha raha hoon. Payment scan karein.',
        'Slice UPI QR कोड दाखवत आहे. कृपया पेमेंट स्कॅन करा.'
      ),
    };
  }
  if (
    /\b(cash|nagad|paid|rokh)\b/i.test(lower) ||
    lower.includes('cash mila') ||
    lower.includes('cash paid') ||
    /रोख|रोकड|नगद|नकद|पेड|कॅश|कैश/.test(transcript)
  ) {
    return {
      intent: 'CHECKOUT_BILL',
      customerName: null, customerPhone: null, paymentMode: 'CASH',
      items: [], expense: null, khataPayment: null, restock: null,
      ttsReply: pick(
        'Order marked as paid.',
        'Bill paid mark kar diya hai.',
        'ऑर्डर पेड म्हणून नोंदवली आहे.'
      ),
    };
  }
  if (
    lower.includes('khata mein') ||
    lower.includes('in khata') ||
    lower.includes('udhaar') ||
    lower.includes('udhar') ||
    lower.includes('add to khata') ||
    lower === 'khata' ||
    /उधार|उधारी|खात्यात|खाते/.test(transcript)
  ) {
    return {
      intent: 'CHECKOUT_BILL',
      customerName: null, customerPhone: null, paymentMode: 'KHATA',
      items: [], expense: null, khataPayment: null, restock: null,
      ttsReply: pick(
        'Order added to buyer credit ledger.',
        'Bill khata mein add kar diya hai.',
        'ऑर्डर खरेदीदाराच्या उधार खात्यात नोंदवली आहे.'
      ),
    };
  }
  if (
    lower.includes('bill final') ||
    lower.includes('bill settle') ||
    lower.includes('settle krdo') ||
    lower.includes('settle kar do') ||
    lower.includes('bill krdo') ||
    lower.includes('bill kar do') ||
    lower.includes('bill kara') ||
    lower.includes('final krdo') ||
    lower.includes('final kar do') ||
    lower.includes('final karo') ||
    lower.includes('final kara') ||
    lower.includes('payment lo') ||
    lower.includes('payment lena') ||
    lower.includes('checkout') ||
    lower.includes('paise lo') ||
    /बिल\s*फायनल|बिल\s*करा|फायनल\s*करा|पेमेंट\s*घ्या/.test(transcript)
  ) {
    return {
      intent: 'ASK_PAYMENT_MODE',
      customerName: null, customerPhone: null, paymentMode: null,
      items: [], expense: null, khataPayment: null, restock: null,
      ttsReply:
        language === 'en'
          ? 'Okay, the bill is finalized. Please tell me the payment mode.'
          : language === 'mr'
            ? 'ठीक आहे, बिल फायनल झाले आहे. पेमेंट मोड सांगा.'
            : 'Ok, bill final ho gaya hai. Payment mode batao.',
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
        const beforeMatch = lower.match(new RegExp(`([^\\s]+)\\s*(quintal|kwintal|bori|crate|kilo|kg|gram|gm|g|litre|l|packet|pack|bag|किलो|किग्रॅ|क्विंटल|बोरी|क्रेट|ग्राम)?\\s*${escaped}`, 'i'));
        const afterMatch = lower.match(new RegExp(`${escaped}\\s*(\\d+(?:\\.\\d+)?)`, 'i'));
        let qty = 1;
        if (beforeMatch) {
          qty = parseQty(beforeMatch[1]);
          const unitWord = (beforeMatch[2] || '').toLowerCase();
          if (unitWord === 'quintal' || unitWord === 'kwintal' || unitWord === 'क्विंटल') qty *= 100;
          else if (unitWord === 'bori' || unitWord === 'बोरी') qty *= 50;
          else if (unitWord === 'crate' || unitWord === 'क्रेट') qty *= 20;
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
      ttsReply: pick(
        `Checking buyer ${customerName || customerPhone}.`,
        `Buyer ${customerName || customerPhone} check kar raha hoon.`,
        `खरेदीदार ${customerName || customerPhone} तपासत आहे.`
      ),
    };
  }

  if (items.length > 0) {
    const joiner = language === 'en' ? ' and ' : language === 'mr' ? ' आणि ' : ' aur ';
    const spokenItems = items
      .map(i => {
        const p = catalog.find(prod => prod.sku === i.matchedSku);
        return `${i.qty} ${p?.unit || ''} ${p?.name || i.matchedSku}`;
      })
      .join(joiner);
    return {
      intent: 'CREATE_BILL',
      customerName,
      customerPhone,
      paymentMode: null,
      items,
      expense: null, khataPayment: null, restock: null,
      ttsReply: pick(
        `Added ${spokenItems}${customerName ? ` for ${customerName}` : ''}.`,
        `${spokenItems} add ho gaya${customerName ? ` ${customerName} ke liye` : ''}.`,
        `${customerName ? `${customerName} साठी ` : ''}${spokenItems} जोडले आहे.`
      ),
    };
  }

  // 10. Conversational / Google-Assistant-style fallback responses
  if (/^(hi+|hello+|hey+|namaste|namaskar|good morning|good afternoon|good evening|नमस्ते|नमस्कार|हॅलो|हेलो)\b/i.test(lower) || /(kaise ho|kasa ahes|कसे आहात|कसा आहेस)/i.test(lower)) {
    return {
      intent: 'STORE_QUERY',
      customerName: null,
      customerPhone: null,
      paymentMode: null,
      items: [],
      expense: null, khataPayment: null, restock: null,
      ttsReply: pick(
        'Hello! I am Vakya, your farming and market assistant. Ask me to add orders, check mandi rates, log expenses, or ask any question.',
        'Namaste! Main Vakya hoon, aapka market aur kheti assistant. Aap order add kar sakte hain, mandi bhav pooch sakte hain, ya koi bhi sawaal pooch sakte hain.',
        'नमस्कार! मी वाक्य आहे, तुमचा बाजार आणि शेती सहाय्यक. तुम्ही ऑर्डर देऊ शकता, बाजारभाव विचारू शकता किंवा कोणताही प्रश्न विचारू शकता.'
      ),
    };
  }

  if (/(what can you do|help|madad|kya kar sakte|काय करू शकतो|features)/i.test(lower)) {
    return {
      intent: 'STORE_QUERY',
      customerName: null,
      customerPhone: null,
      paymentMode: null,
      items: [],
      expense: null, khataPayment: null, restock: null,
      ttsReply: pick(
        'I can create produce orders, check live APMC mandi prices, generate UPI QR codes, log transport costs, track buyer dues, and answer farming questions.',
        'Main produce orders bana sakta hoon, live mandi bhav bata sakta hoon, UPI QR aur PDF bill bhej sakta hoon, aur kheti ke sawaal solve kar sakta hoon.',
        'मी ऑर्डर तयार करू शकतो, लाईव्ह बाजारभाव सांगू शकतो, UPI QR आणि PDF बिल पाठवू शकतो, तसेच शेतीचे प्रश्न सोडवू शकतो.'
      ),
    };
  }

  if (/(thank|thanks|dhanyavaad|shukriya|धन्यवाद|आभारी|bye|goodbye)/i.test(lower)) {
    return {
      intent: 'STORE_QUERY',
      customerName: null,
      customerPhone: null,
      paymentMode: null,
      items: [],
      expense: null, khataPayment: null, restock: null,
      ttsReply: pick(
        'You are welcome! Let me know anytime you need help.',
        'Aapka swagat hai! Jab bhi madad chahiye ho, bas bol dijiye.',
        'तुमचे स्वागत आहे! कधीही मदत लागल्यास फक्त बोला.'
      ),
    };
  }

  const mathMatch = lower.match(/(\d+(?:\.\d+)?)\s*(\+|plus|\-|minus|\*|x|into|times|\/|divided by)\s*(\d+(?:\.\d+)?)/i);
  if (mathMatch) {
    const a = parseFloat(mathMatch[1]);
    const op = mathMatch[2].toLowerCase();
    const b = parseFloat(mathMatch[3]);
    let ans = 0;
    if (op === '+' || op === 'plus') ans = a + b;
    else if (op === '-' || op === 'minus') ans = a - b;
    else if (op === '*' || op === 'x' || op === 'into' || op === 'times') ans = a * b;
    else if (b !== 0) ans = Number((a / b).toFixed(2));
    return {
      intent: 'STORE_QUERY',
      customerName: null,
      customerPhone: null,
      paymentMode: null,
      items: [],
      expense: null, khataPayment: null, restock: null,
      ttsReply: pick(
        `The answer is ${ans}.`,
        `Jawab hai ${ans}.`,
        `उत्तर ${ans} आहे.`
      ),
    };
  }

  const looksLikeOrderAttempt = /\b(add|order|kg|kilo|quintal|bori|crate|chahiye|dya|pahije)\b|(किलो|क्विंटल|बोरी|क्रेट|द्या|पाहिजे)/i.test(lower);

  return {
    intent: 'STORE_QUERY',
    customerName: null,
    customerPhone: null,
    paymentMode: null,
    items: [],
    expense: null, khataPayment: null, restock: null,
    ttsReply: looksLikeOrderAttempt
      ? pick(
          'That produce item was not found in the catalog. Available items include Onion, Potato, Tomato, Wheat, Rice, Mango, and Soybean.',
          'Yeh produce catalog mein nahi mila. Hamare paas Kanda, Batata, Tamatar, Gehu, Chawal, Aam, aur Soybean available hain.',
          'हा माल कॅटलॉगमध्ये सापडला नाही. आमच्याकडे कांदा, बटाटा, टोमॅटो, गहू, तांदूळ, आंबा आणि सोयाबीन उपलब्ध आहेत.'
        )
      : pick(
          'I heard you! You can ask me to add produce orders, check live mandi rates, calculate totals, or ask any farming question.',
          'Maine aapki baat suni! Aap order add karne, mandi bhav dekhne, ya kheti aur market se juda koi bhi sawaal pooch sakte hain.',
          'मी ऐकले! तुम्ही ऑर्डर जोडायला, बाजारभाव तपासायला किंवा शेती आणि बाजाराशी संबंधित कोणताही प्रश्न विचारू शकता.'
        ),
  };
}
