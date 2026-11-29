import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { processCommand } from '../services/gemmaAgent';
import { validateCart } from '../services/stockGuard';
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

router.post('/command', async (req: Request, res: Response) => {
  try {
    const { transcript, currentCart, paymentMode, customerStep, pendingCustomerName } = req.body;

    if (!transcript) {
      return res.status(400).json({ error: 'Transcript is required' });
    }

    // Handle 2-step customer onboarding: Step 1 (Name) -> Step 2 (Phone)
    if (customerStep === 'NAME') {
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
        const ttsReply = created
          ? `Naya customer ${customer.name} add ho gaya hai, koi purana khata nahi hai. Ab products bataiye.`
          : khata > 0
            ? `${customer.name} mil gaye, inka ${khata} rupaye purana khata baaki hai. Ab products bataiye.`
            : `${customer.name} mil gaye, koi purana khata baaki nahi hai. Ab products bataiye.`;
        return res.json({
          intent: 'ATTACH_CUSTOMER',
          customerName: customer?.name || formattedName,
          customerPhone: customer?.phone || phoneMatch[1],
          previousKhata: khata,
          customerCreated: created,
          customerStepNext: 'DONE',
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
        ttsReply: `${formattedName} add ho gaya. Ab contact number bataiye.`,
      });
    }

    if (customerStep === 'PHONE') {
      const digitsOnly = transcript.replace(/[\s-]/g, '');
      const phoneMatch = digitsOnly.match(/(\d{10})/);
      const isSkip = /\b(skip|nahi|no|chhodo)\b/i.test(transcript);

      if (!phoneMatch && !isSkip) {
        return res.json({
          intent: 'ATTACH_CUSTOMER',
          customerName: pendingCustomerName || null,
          customerPhone: null,
          previousKhata: 0,
          customerStepNext: 'PHONE',
          items: [],
          ttsReply: 'Kripya 10 digit contact number bataiye, ya skip boliye.',
        });
      }

      const nameToUse = pendingCustomerName || 'Walk-in';
      const phoneToUse = phoneMatch ? phoneMatch[1] : null;
      const { customer, created } = await findOrCreateCustomer(nameToUse, phoneToUse);
      const khata = customer?.khataBalance || 0;

      const ttsReply = created
        ? `Naya customer ${customer.name} add ho gaya hai, koi purana khata nahi hai. Ab products bataiye.`
        : khata > 0
          ? `${customer.name} mil gaye, inka ${khata} rupaye purana khata baaki hai. Ab products bataiye.`
          : `${customer.name} mil gaye, koi purana khata baaki nahi hai. Ab products bataiye.`;

      return res.json({
        intent: 'ATTACH_CUSTOMER',
        customerName: customer?.name || nameToUse,
        customerPhone: customer?.phone || phoneToUse,
        previousKhata: khata,
        customerCreated: created,
        customerStepNext: 'DONE',
        items: [],
        ttsReply,
      });
    }

    // Get product catalog
    let products: any[];
    if (isMongoConnected()) {
      products = await Product.find().lean();
    } else {
      products = readStore().products;
    }

    // Process through Gemma agent
    const agentResponse = await processCommand(transcript, currentCart, products);

    // 1. ATTACH_CUSTOMER: find or auto-create customer and report Khata status
    if (agentResponse.intent === 'ATTACH_CUSTOMER') {
      const { customer, created } = await findOrCreateCustomer(
        agentResponse.customerName,
        agentResponse.customerPhone
      );

      if (!customer) {
        return res.json({
          ...agentResponse,
          ttsReply: 'Customer ka naam ya phone number bataiye.',
        });
      }

      const khataBalance = customer.khataBalance || 0;
      const ttsReply = created
        ? `Naya customer ${customer.name} add ho gaya hai, koi purana khata nahi hai. Ab products bataiye.`
        : khataBalance > 0
          ? `${customer.name} mil gaye, inka ${khataBalance} rupaye purana khata baaki hai. Ab products bataiye.`
          : `${customer.name} mil gaye, koi purana khata baaki nahi hai. Ab products bataiye.`;

      return res.json({
        ...agentResponse,
        customerName: customer.name,
        customerPhone: customer.phone,
        previousKhata: khataBalance,
        customerCreated: created,
        ttsReply,
      });
    }

    // 2. STORE_QUERY: include live sales/expenses/profit if asking about P&L
    if (agentResponse.intent === 'STORE_QUERY' && transcript.toLowerCase().match(/profit|realization|bikri|sales|kitna/)) {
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
        ttsReply: `Aaj ki gross produce sales ${todaySales} rupaye, transport aur mandi kharch ${todayExpenses} rupaye, aur net farmer realization ${netProfit} rupaye hai.`,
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

      const validatedCart = validateCart(agentResponse.items, products, customerKhata);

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
