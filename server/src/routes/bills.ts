import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import Bill from '../models/Bill';
import Product from '../models/Product';
import Customer from '../models/Customer';
import { isMongoConnected, readStore, writeStore } from '../config/db';
import { checkForPaymentEmail, simulatePaymentVerification, isGmailConnected, sendReceiptEmail } from '../services/paymentPoller';
import { buildWhatsAppReceiptLink } from '../services/whatsapp';
import { generateBillPdfBuffer } from '../services/pdfReceipt';

const router = Router();

// POST /api/bills/checkout
router.post('/checkout', async (req: Request, res: Response) => {
  try {
    const { customerName, customerPhone, customerEmail, items, billSubtotal, previousKhata, grandTotal, paymentMode } = req.body;
    const billNumber = `VKY-${Date.now().toString(36).toUpperCase()}`;

    // Resolve saved customer email if not explicitly passed
    let resolvedEmail: string | undefined = customerEmail ? String(customerEmail).trim().toLowerCase() : undefined;
    if (!resolvedEmail && (customerPhone || customerName)) {
      if (isMongoConnected()) {
        const cust = customerPhone
          ? await Customer.findOne({ phone: customerPhone }).lean()
          : await Customer.findOne({ name: new RegExp(String(customerName), 'i') }).lean();
        if (cust?.email) resolvedEmail = cust.email;
      } else {
        const cust = readStore().customers.find((c: any) =>
          (customerPhone && c.phone === customerPhone) ||
          (customerName && c.name.toLowerCase().includes(String(customerName).toLowerCase()))
        );
        if (cust?.email) resolvedEmail = cust.email;
      }
    }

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
      customerEmail: resolvedEmail,
      emailReceiptSent: false,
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

    // Auto-send PDF receipt via Gmail when payment status is immediately known (CASH / KHATA)
    let emailReceiptSent = false;
    let emailReceiptError: string | undefined;
    if ((paymentMode === 'CASH' || paymentMode === 'KHATA') && resolvedEmail && isGmailConnected()) {
      const emailRes = await dispatchBillEmailReceipt(savedBill, resolvedEmail);
      emailReceiptSent = emailRes.sent;
      emailReceiptError = emailRes.error;
      savedBill.emailReceiptSent = emailReceiptSent;
    }

    // Build WhatsApp link
    const whatsappLink = buildWhatsAppReceiptLink(savedBill);

    return res.json({ ...savedBill, whatsappLink, emailReceiptSent, emailReceiptError });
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

// GET /api/bills/:id/receipt.pdf — download PDF receipt
router.get('/:id/receipt.pdf', async (req: Request, res: Response) => {
  try {
    let bill: any;
    if (isMongoConnected()) {
      bill = await Bill.findById(req.params.id).lean();
    } else {
      bill = readStore().bills.find((b: any) => b._id === req.params.id);
    }
    if (!bill) return res.status(404).json({ error: 'Bill not found' });

    const pdfBuffer = await generateBillPdfBuffer(bill);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="Vakya_Receipt_${bill.billNumber}.pdf"`);
    return res.send(pdfBuffer);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/bills/:id/send-receipt — generate PDF & email via Gmail
router.post('/:id/send-receipt', async (req: Request, res: Response) => {
  try {
    const overrideEmail = req.body?.email ? String(req.body.email).trim().toLowerCase() : undefined;
    let bill: any;
    if (isMongoConnected()) {
      bill = await Bill.findById(req.params.id).lean();
    } else {
      bill = readStore().bills.find((b: any) => b._id === req.params.id);
    }
    if (!bill) return res.status(404).json({ error: 'Bill not found' });

    const targetEmail = overrideEmail || bill.customerEmail;
    if (!targetEmail) {
      return res.status(400).json({ sent: false, error: 'No buyer Gmail/email address provided.' });
    }

    const result = await dispatchBillEmailReceipt(bill, targetEmail);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ sent: false, error: err.message });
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
async function dispatchBillEmailReceipt(bill: any, toEmail: string): Promise<{ sent: boolean; error?: string }> {
  try {
    const pdfBuffer = await generateBillPdfBuffer(bill);
    const result = await sendReceiptEmail({ to: toEmail, bill, pdfBuffer });
    if (result.sent) {
      if (isMongoConnected()) {
        await Bill.findByIdAndUpdate(bill._id, { customerEmail: toEmail, emailReceiptSent: true });
      } else {
        const store = readStore();
        const idx = store.bills.findIndex((b: any) => b._id === bill._id);
        if (idx !== -1) {
          store.bills[idx].customerEmail = toEmail;
          store.bills[idx].emailReceiptSent = true;
          writeStore(store);
        }
      }
    }
    return result;
  } catch (err: any) {
    return { sent: false, error: err?.message || 'Failed to generate/send PDF receipt' };
  }
}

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

  if (bill.customerEmail && !bill.emailReceiptSent && isGmailConnected()) {
    const updatedBill = { ...bill, status: 'PAID', utrNumber };
    await dispatchBillEmailReceipt(updatedBill, bill.customerEmail);
  }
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
