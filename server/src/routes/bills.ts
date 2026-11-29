import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import Bill from '../models/Bill';
import Product from '../models/Product';
import Customer from '../models/Customer';
import { isMongoConnected, readStore, writeStore } from '../config/db';
import { checkForPaymentEmail, simulatePaymentVerification, isGmailConnected } from '../services/paymentPoller';
import { buildWhatsAppReceiptLink } from '../services/whatsapp';

const router = Router();

// POST /api/bills/checkout
router.post('/checkout', async (req: Request, res: Response) => {
  try {
    const { customerName, customerPhone, items, billSubtotal, previousKhata, grandTotal, paymentMode } = req.body;
    const billNumber = `VKY-${Date.now().toString(36).toUpperCase()}`;

    let upiUri: string | undefined;
    if (paymentMode === 'UPI') {
      const sliceId = process.env.SLICE_UPI_ID || 'merchant@slice';
      const storeName = process.env.STORE_NAME || 'Vakya Store';
      upiUri = `upi://pay?pa=${encodeURIComponent(sliceId)}&pn=${encodeURIComponent(storeName)}&am=${grandTotal.toFixed(2)}&cu=INR&tn=${billNumber}`;
    }

    const status = paymentMode === 'CASH' ? 'PAID' : paymentMode === 'KHATA' ? 'KHATA_LOGGED' : 'PENDING_PAYMENT';

    const billData = {
      billNumber,
      customerName: customerName || 'Walk-in',
      customerPhone,
      items,
      billSubtotal,
      previousKhata: previousKhata || 0,
      grandTotal,
      paymentMode,
      status,
      upiUri,
      createdAt: new Date(),
    };

    let savedBill: any;

    if (isMongoConnected()) {
      savedBill = await new Bill(billData).save();
      savedBill = savedBill.toObject();
    } else {
      const store = readStore();
      const billWithId = { ...billData, _id: uuidv4() };
      store.bills.push(billWithId);
      writeStore(store);
      savedBill = billWithId;
    }

    // If CASH, deduct stock immediately
    if (paymentMode === 'CASH') {
      await deductStock(items);
      await settleKhata(customerName, customerPhone, previousKhata);
    }

    // If KHATA, add to customer balance
    if (paymentMode === 'KHATA') {
      await addToKhata(customerName, customerPhone, grandTotal);
    }

    // Build WhatsApp link
    const whatsappLink = buildWhatsAppReceiptLink(savedBill);

    return res.json({ ...savedBill, whatsappLink });
  } catch (err: any) {
    console.error('Checkout error:', err);
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/bills
router.get('/', async (_req: Request, res: Response) => {
  try {
    let bills: any[];
    if (isMongoConnected()) {
      bills = await Bill.find().sort({ createdAt: -1 }).lean();
    } else {
      bills = readStore().bills.sort((a: any, b: any) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    }
    return res.json(bills);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/bills/:id
router.get('/:id', async (req: Request, res: Response) => {
  try {
    let bill: any;
    if (isMongoConnected()) {
      bill = await Bill.findById(req.params.id).lean();
    } else {
      bill = readStore().bills.find((b: any) => b._id === req.params.id);
    }
    if (!bill) return res.status(404).json({ error: 'Bill not found' });
    return res.json(bill);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/bills/:id/status
router.get('/:id/status', async (req: Request, res: Response) => {
  try {
    let bill: any;
    if (isMongoConnected()) {
      bill = await Bill.findById(req.params.id).lean();
    } else {
      bill = readStore().bills.find((b: any) => b._id === req.params.id);
    }
    if (!bill) return res.status(404).json({ error: 'Bill not found' });

    // Automatically check Gmail when polling if still pending
    if (bill.status === 'PENDING_PAYMENT' && isGmailConnected()) {
      const result = await checkForPaymentEmail(bill.grandTotal, bill.billNumber);
      if (result.verified && result.utrNumber) {
        await markBillPaid(bill, result.utrNumber);
        return res.json({ status: 'PAID', utrNumber: result.utrNumber });
      }
    }

    return res.json({ status: bill.status, utrNumber: bill.utrNumber });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/bills/:id/verify-gmail
router.post('/:id/verify-gmail', async (req: Request, res: Response) => {
  try {
    let bill: any;
    if (isMongoConnected()) {
      bill = await Bill.findById(req.params.id);
    } else {
      const store = readStore();
      bill = store.bills.find((b: any) => b._id === req.params.id);
    }
    if (!bill) return res.status(404).json({ error: 'Bill not found' });

    const result = await checkForPaymentEmail(bill.grandTotal, bill.billNumber);
    if (result.verified) {
      await markBillPaid(bill, result.utrNumber!);
      return res.json({ verified: true, utrNumber: result.utrNumber });
    }
    return res.json({ verified: false });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/bills/:id/verify-manual
router.post('/:id/verify-manual', async (req: Request, res: Response) => {
  try {
    let bill: any;
    if (isMongoConnected()) {
      bill = await Bill.findById(req.params.id);
    } else {
      const store = readStore();
      bill = store.bills.find((b: any) => b._id === req.params.id);
    }
    if (!bill) return res.status(404).json({ error: 'Bill not found' });

    const { utrNumber } = simulatePaymentVerification(String(req.params.id), bill.grandTotal);
    await markBillPaid(bill, utrNumber);
    return res.json({ verified: true, utrNumber });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/bills/webhook/payment-alert
router.post('/webhook/payment-alert', async (req: Request, res: Response) => {
  try {
    const { text, amount, utr } = req.body;
    const parsedAmount = typeof amount === 'string' ? parseFloat(amount) : amount;

    // Find matching pending bill
    let bill: any;
    if (isMongoConnected()) {
      bill = await Bill.findOne({ status: 'PENDING_PAYMENT', grandTotal: parsedAmount });
    } else {
      const store = readStore();
      bill = store.bills.find((b: any) => b.status === 'PENDING_PAYMENT' && Math.abs(b.grandTotal - parsedAmount) < 0.01);
    }

    if (!bill) return res.status(404).json({ error: 'No matching pending bill found' });

    const utrNumber = utr || text?.match(/\b(\d{12})\b/)?.[1] || `WH${Date.now()}`;
    await markBillPaid(bill, utrNumber);
    return res.json({ verified: true, utrNumber, billNumber: bill.billNumber });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Helpers
async function markBillPaid(bill: any, utrNumber: string): Promise<void> {
  if (isMongoConnected()) {
    await Bill.findByIdAndUpdate(bill._id, { status: 'PAID', utrNumber });
  } else {
    const store = readStore();
    const idx = store.bills.findIndex((b: any) => b._id === bill._id);
    if (idx !== -1) {
      store.bills[idx].status = 'PAID';
      store.bills[idx].utrNumber = utrNumber;
      writeStore(store);
    }
  }
  await deductStock(bill.items);
  await settleKhata(bill.customerName, bill.customerPhone, bill.previousKhata);
}

async function deductStock(items: any[]): Promise<void> {
  for (const item of items) {
    if (item.qty <= 0) continue;
    if (isMongoConnected()) {
      await Product.findOneAndUpdate({ sku: item.sku }, { $inc: { stockQty: -item.qty } });
    } else {
      const store = readStore();
      const prod = store.products.find((p: any) => p.sku === item.sku);
      if (prod) {
        prod.stockQty = Math.max(0, prod.stockQty - item.qty);
        writeStore(store);
      }
    }
  }
}

async function settleKhata(customerName?: string, customerPhone?: string, previousKhata?: number): Promise<void> {
  if (!previousKhata || previousKhata <= 0) return;
  if (isMongoConnected()) {
    if (customerPhone) {
      await Customer.findOneAndUpdate({ phone: customerPhone }, { khataBalance: 0, updatedAt: new Date() });
    } else if (customerName) {
      await Customer.findOneAndUpdate({ name: new RegExp(customerName, 'i') }, { khataBalance: 0, updatedAt: new Date() });
    }
  } else {
    const store = readStore();
    const cust = store.customers.find((c: any) =>
      (customerPhone && c.phone === customerPhone) ||
      (customerName && c.name.toLowerCase().includes(customerName.toLowerCase()))
    );
    if (cust) {
      cust.khataBalance = 0;
      cust.updatedAt = new Date().toISOString();
      writeStore(store);
    }
  }
}

async function addToKhata(customerName?: string, customerPhone?: string, amount?: number): Promise<void> {
  if (!amount || amount <= 0) return;
  if (isMongoConnected()) {
    if (customerPhone) {
      await Customer.findOneAndUpdate({ phone: customerPhone }, { $inc: { khataBalance: amount }, updatedAt: new Date() });
    } else if (customerName) {
      await Customer.findOneAndUpdate({ name: new RegExp(customerName, 'i') }, { $inc: { khataBalance: amount }, updatedAt: new Date() });
    }
  } else {
    const store = readStore();
    const cust = store.customers.find((c: any) =>
      (customerPhone && c.phone === customerPhone) ||
      (customerName && c.name.toLowerCase().includes(customerName.toLowerCase()))
    );
    if (cust) {
      cust.khataBalance = (cust.khataBalance || 0) + amount;
      cust.updatedAt = new Date().toISOString();
      writeStore(store);
    }
  }
}

export default router;
