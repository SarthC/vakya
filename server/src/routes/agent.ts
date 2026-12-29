import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { processCommand } from '../services/gemmaAgent';
import { validateCart } from '../services/stockGuard';
import { fetchMandiPrices } from '../services/mandiService';
import {
  normalizeLanguage,
  getCustomerAddedReply,
  getAskPhoneReply,
  getInvalidPhoneReply,
  getAskEmailReply,
  getInvalidEmailReply,
  getEmailSavedReply,
  getAskCustomerFallback,
  getRealizationSummaryReply,
} from '../services/i18n';
import Product from '../models/Product';
import Customer from '../models/Customer';
import Bill from '../models/Bill';
import Expense from '../models/Expense';
import { isMongoConnected, readStore, writeStore } from '../config/db';

const router = Router();

async function findOrCreateCustomer(customerName: string | null, customerPhone: string | null) {
  if (!customerName && !customerPhone) {
    return { customer: null, created: false };
  }

  let customer: any = null;

  if (isMongoConnected()) {
    if (customerPhone) {
      customer = await Customer.findOne({ phone: customerPhone }).lean();
    }
    if (!customer && customerName) {
      customer = await Customer.findOne({ name: new RegExp(customerName, 'i') }).lean();
    }
    if (!customer && customerName) {
      const generatedPhone = customerPhone || `9000${Date.now().toString().slice(-6)}`;
      const created = await new Customer({
        name: customerName,
        phone: generatedPhone,
        khataBalance: 0,
        updatedAt: new Date(),
      }).save();
      return { customer: created.toObject(), created: true };
    }
  } else {
    const store = readStore();
    if (customerPhone) {
      customer = store.customers.find((c: any) => c.phone === customerPhone);
    }
    if (!customer && customerName) {
      customer = store.customers.find((c: any) =>
        c.name.toLowerCase().includes(customerName.toLowerCase())
      );
    }
    if (!customer && customerName) {
      const newCustomer = {
        _id: uuidv4(),
        name: customerName,
        phone: customerPhone || `9000${Date.now().toString().slice(-6)}`,
        khataBalance: 0,
        updatedAt: new Date().toISOString(),
      };
      store.customers.push(newCustomer);
      writeStore(store);
      return { customer: newCustomer, created: true };
    }
  }

  return { customer, created: false };
}

function parseSpokenEmail(text: string): string | null {
  const normalized = text
    .toLowerCase()
    .replace(/\b(at the rate|at)\b/g, '@')
    .replace(/\b(dot|point)\b/g, '.')
    .replace(/\s*@\s*/g, '@')
    .replace(/\s*\.\s*/g, '.')
    .replace(/\s+/g, '');
  const match = normalized.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
  return match ? match[0].toLowerCase() : null;
}

router.post('/command', async (req: Request, res: Response) => {
  try {
    const { transcript, currentCart, paymentMode, customerStep, pendingCustomerName, pendingCustomerPhone, language: rawLang } = req.body;
    const language = normalizeLanguage(rawLang);

    if (!transcript) {
      return res.status(400).json({ error: 'Transcript is required' });
    }

    // Get product catalog early so we don't mistake a produce order for a buyer name
    let products: any[];
    if (isMongoConnected()) {
      products = await Product.find().lean();
    } else {
      products = readStore().products;
    }

    const lowerTranscript = transcript.toLowerCase();
    const looksLikeProduceOrder =
      /\b(kg|kilo|quintal|kwintal|bori|crate|gram|gm|bag|packet)\b|(किलो|क्विंटल|बोरी|क्रेट|ग्राम)/i.test(lowerTranscript) ||
      products.some(
        (p: any) =>
          lowerTranscript.includes(String(p.name || '').toLowerCase()) ||
          (Array.isArray(p.aliases) && p.aliases.some((a: string) => lowerTranscript.includes(a.toLowerCase())))
      );

    // Handle 2-step customer onboarding: Step 1 (Name) -> Step 2 (Phone)
    if (customerStep === 'NAME' && !looksLikeProduceOrder) {
      const digitsOnly = transcript.replace(/[\s-]/g, '');
      const phoneMatch = digitsOnly.match(/(\d{10})/);
      const cleanedName = transcript
        .replace(/[\d\s-]{10,}/g, '')
        .replace(/\b(mera|naam|customer|name|hai|ji|sir)\b/gi, '')
        .trim();

      const formattedName = cleanedName
        ? cleanedName
            .split(/\s+/)
            .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
            .join(' ')
        : 'Walk-in';

      if (phoneMatch) {
        const { customer, created } = await findOrCreateCustomer(formattedName, phoneMatch[1]);
        const khata = customer?.khataBalance || 0;
        const hasEmail = Boolean(customer?.email);
        const ttsReply = hasEmail
          ? getCustomerAddedReply(language, customer.name, created, khata)
          : getAskEmailReply(language, customer.name);
        return res.json({
          intent: 'ATTACH_CUSTOMER',
          customerName: customer?.name || formattedName,
          customerPhone: customer?.phone || phoneMatch[1],
          customerEmail: customer?.email || null,
          previousKhata: khata,
          customerCreated: created,
          customerStepNext: hasEmail ? 'DONE' : 'EMAIL',
          items: [],
          ttsReply,
        });
      }

      return res.json({
        intent: 'ATTACH_CUSTOMER',
        customerName: formattedName,
        customerPhone: null,
        previousKhata: 0,
        customerStepNext: 'PHONE',
        items: [],
        ttsReply: getAskPhoneReply(language, formattedName),
      });
    }

    if (customerStep === 'PHONE') {
      const digitsOnly = transcript.replace(/[\s-]/g, '');
      const phoneMatch = digitsOnly.match(/(\d{10})/);
      const isSkip = /\b(skip|nahi|no|chhodo|nako)\b/i.test(transcript);

      if (!phoneMatch && !isSkip) {
        return res.json({
          intent: 'ATTACH_CUSTOMER',
          customerName: pendingCustomerName || null,
          customerPhone: null,
          previousKhata: 0,
          customerStepNext: 'PHONE',
          items: [],
          ttsReply: getInvalidPhoneReply(language),
        });
      }

      const nameToUse = pendingCustomerName || 'Walk-in';
      const phoneToUse = phoneMatch ? phoneMatch[1] : null;
      const { customer, created } = await findOrCreateCustomer(nameToUse, phoneToUse);
      const khata = customer?.khataBalance || 0;
      const hasEmail = Boolean(customer?.email);

      const ttsReply = hasEmail
        ? getCustomerAddedReply(language, customer.name, created, khata)
        : getAskEmailReply(language, customer.name);

      return res.json({
        intent: 'ATTACH_CUSTOMER',
        customerName: customer?.name || nameToUse,
        customerPhone: customer?.phone || phoneToUse,
        customerEmail: customer?.email || null,
        previousKhata: khata,
        customerCreated: created,
        customerStepNext: hasEmail ? 'DONE' : 'EMAIL',
        items: [],
        ttsReply,
      });
    }

    if (customerStep === 'EMAIL' && !looksLikeProduceOrder) {
      const isSkip = /\b(skip|nahi|no|chhodo|nako)\b/i.test(transcript);
      if (isSkip) {
        return res.json({
          intent: 'ATTACH_CUSTOMER',
          customerName: pendingCustomerName || null,
          customerPhone: pendingCustomerPhone || null,
          customerEmail: null,
          customerStepNext: 'DONE',
          items: [],
          ttsReply: getCustomerAddedReply(language, pendingCustomerName || 'Buyer', false, 0),
        });
      }

      const email = parseSpokenEmail(transcript);
      if (!email) {
        return res.json({
          intent: 'ATTACH_CUSTOMER',
          customerName: pendingCustomerName || null,
          customerPhone: pendingCustomerPhone || null,
          customerEmail: null,
          customerStepNext: 'EMAIL',
          items: [],
          ttsReply: getInvalidEmailReply(language),
        });
      }

      if (isMongoConnected()) {
        if (pendingCustomerPhone) {
          await Customer.findOneAndUpdate({ phone: pendingCustomerPhone }, { email, updatedAt: new Date() });
        } else if (pendingCustomerName) {
          await Customer.findOneAndUpdate({ name: new RegExp(pendingCustomerName, 'i') }, { email, updatedAt: new Date() });
        }
      } else {
        const store = readStore();
        const cust = store.customers.find(
          (c: any) =>
            (pendingCustomerPhone && c.phone === pendingCustomerPhone) ||
            (pendingCustomerName && c.name.toLowerCase().includes(pendingCustomerName.toLowerCase()))
        );
        if (cust) {
          cust.email = email;
          cust.updatedAt = new Date().toISOString();
          writeStore(store);
        }
      }

      return res.json({
        intent: 'ATTACH_CUSTOMER',
        customerName: pendingCustomerName || null,
        customerPhone: pendingCustomerPhone || null,
        customerEmail: email,
        customerStepNext: 'DONE',
        items: [],
        ttsReply: getEmailSavedReply(language, email),
      });
    }

    // Process through Gemma agent
    const agentResponse = await processCommand(transcript, currentCart, products, language);

    // 1. ATTACH_CUSTOMER: find or auto-create customer and report Khata status
    if (agentResponse.intent === 'ATTACH_CUSTOMER') {
      const { customer, created } = await findOrCreateCustomer(
        agentResponse.customerName,
        agentResponse.customerPhone
      );

      if (!customer) {
        return res.json({
          ...agentResponse,
          ttsReply: getAskCustomerFallback(language),
        });
      }

      const khataBalance = customer.khataBalance || 0;
      const ttsReply = getCustomerAddedReply(language, customer.name, created, khataBalance);

      return res.json({
        ...agentResponse,
        customerName: customer.name,
        customerPhone: customer.phone,
        previousKhata: khataBalance,
        customerCreated: created,
        ttsReply,
      });
    }

    // 2. STORE_QUERY: answer live mandi price queries or P&L realization queries
    if (
      agentResponse.intent === 'STORE_QUERY' &&
      transcript.toLowerCase().match(/mandi|bhav|rate|price|बाजारभाव|भाव|दर/)
    ) {
      const lowerT = transcript.toLowerCase();
      let commodityFilter: string | undefined;
      if (/onion|pyaaz|kanda|कांदा/.test(lowerT)) commodityFilter = 'onion';
      else if (/wheat|gehu|gahu|गहू/.test(lowerT)) commodityFilter = 'wheat';
      else if (/tomato|tamatar|टोमॅटो/.test(lowerT)) commodityFilter = 'tomato';
      else if (/mango|aam|alphonso|kesar|आंबा/.test(lowerT)) commodityFilter = 'mango';
      else if (/soybean|soya|सोयाबीन/.test(lowerT)) commodityFilter = 'soybean';

      const mandiData = await fetchMandiPrices({ commodity: commodityFilter });
      const top = mandiData.records[0];
      if (top) {
        const reply =
          language === 'en'
            ? `${top.market} modal rate for ${top.commodity} (${top.grade}) is ${top.modalPricePerQuintal} rupees per quintal, or ${top.modalPricePerKg} rupees per kilo.`
            : language === 'mr'
              ? `${top.market} मध्ये ${top.commodity} चा दर ${top.modalPricePerQuintal} रुपये प्रति क्विंटल म्हणजेच ${top.modalPricePerKg} रुपये किलो आहे.`
              : `${top.market} mein ${top.commodity} ka mandi bhav ${top.modalPricePerQuintal} rupaye quintal, yaani ${top.modalPricePerKg} rupaye kilo hai.`;
        return res.json({
          ...agentResponse,
          ttsReply: reply,
        });
      }
    }

    if (agentResponse.intent === 'STORE_QUERY' && transcript.toLowerCase().match(/profit|realization|bikri|sales|utpanna|nafa|कमाई|विक्री|aaj ka|today's|net/)) {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      let todaySales = 0;
      let todayExpenses = 0;

      if (isMongoConnected()) {
        const paidBills = await Bill.find({ status: 'PAID', createdAt: { $gte: todayStart } }).lean();
        todaySales = paidBills.reduce((sum, b: any) => sum + (b.billSubtotal || 0), 0);
        const expenses = await Expense.find({ createdAt: { $gte: todayStart } }).lean();
        todayExpenses = expenses.reduce((sum, e: any) => sum + e.amount, 0);
      } else {
        const store = readStore();
        const todayMs = todayStart.getTime();
        todaySales = store.bills
          .filter((b: any) => b.status === 'PAID' && new Date(b.createdAt).getTime() >= todayMs)
          .reduce((sum: number, b: any) => sum + (b.billSubtotal || 0), 0);
        todayExpenses = store.expenses
          .filter((e: any) => new Date(e.createdAt).getTime() >= todayMs)
          .reduce((sum: number, e: any) => sum + e.amount, 0);
      }

      const netProfit = todaySales - todayExpenses;
      return res.json({
        ...agentResponse,
        ttsReply: getRealizationSummaryReply(language, todaySales, todayExpenses, netProfit),
      });
    }

    // 3. CREATE_BILL or SWAP_SUBSTITUTE: validate cart and optionally attach/create customer
    if (
      (agentResponse.intent === 'CREATE_BILL' || agentResponse.intent === 'SWAP_SUBSTITUTE') &&
      agentResponse.items.length > 0
    ) {
      let customerKhata = 0;
      let customerCreated = false;

      if (agentResponse.customerName || agentResponse.customerPhone) {
        const result = await findOrCreateCustomer(
          agentResponse.customerName,
          agentResponse.customerPhone
        );
        if (result.customer) {
          customerKhata = result.customer.khataBalance || 0;
          agentResponse.customerName = result.customer.name;
          agentResponse.customerPhone = result.customer.phone;
          customerCreated = result.created;
        }
      }

      const validatedCart = validateCart(agentResponse.items, products, customerKhata, language);

      if (validatedCart.ttsOverride) {
        agentResponse.ttsReply = validatedCart.ttsOverride;
      }

      return res.json({
        ...agentResponse,
        validatedCart: validatedCart.items,
        billSubtotal: validatedCart.billSubtotal,
        previousKhata: validatedCart.previousKhata,
        grandTotal: validatedCart.grandTotal,
        customerCreated,
        paymentMode: paymentMode || agentResponse.paymentMode,
      });
    }

    return res.json(agentResponse);
  } catch (err: any) {
    console.error('Agent command error:', err);
    return res.status(500).json({ error: err.message || 'Internal server error' });
  }
});

export default router;
