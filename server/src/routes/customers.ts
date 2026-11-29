import { Router, Request, Response } from 'express';
import Customer from '../models/Customer';
import { isMongoConnected, readStore, writeStore } from '../config/db';
import { v4 as uuidv4 } from 'uuid';

const router = Router();

// GET /api/customers
router.get('/', async (_req: Request, res: Response) => {
  try {
    let customers: any[];
    if (isMongoConnected()) {
      customers = await Customer.find().lean();
    } else {
      customers = readStore().customers;
    }
    return res.json(customers);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/customers
router.post('/', async (req: Request, res: Response) => {
  try {
    const { name, phone, email, khataBalance } = req.body;

    if (!name || !phone) {
      return res.status(400).json({ error: 'Name and phone are required' });
    }

    const customerData = {
      name: String(name).trim(),
      phone: String(phone).trim(),
      ...(email ? { email: String(email).trim().toLowerCase() } : {}),
      khataBalance: khataBalance || 0,
      updatedAt: new Date(),
    };

    if (isMongoConnected()) {
      const customer = await new Customer(customerData).save();
      return res.status(201).json(customer.toObject());
    } else {
      const store = readStore();
      if (store.customers.find((c: any) => c.phone === customerData.phone)) {
        return res.status(400).json({ error: 'Customer with this phone already exists' });
      }
      const withId = { ...customerData, _id: uuidv4(), updatedAt: new Date().toISOString() };
      store.customers.push(withId);
      writeStore(store);
      return res.status(201).json(withId);
    }
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/customers/upsert — create or update buyer details (name, phone, email)
router.post('/upsert', async (req: Request, res: Response) => {
  try {
    const { name, phone, email } = req.body;
    const cleanName = String(name || '').trim();
    const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
    const cleanEmail = email ? String(email).trim().toLowerCase() : undefined;

    if (!cleanName || cleanPhone.length < 10) {
      return res.status(400).json({ error: 'Buyer name and 10-digit phone number are required' });
    }

    if (isMongoConnected()) {
      const existing = await Customer.findOne({ phone: cleanPhone });
      if (existing) {
        existing.name = cleanName;
        if (cleanEmail) existing.email = cleanEmail;
        existing.updatedAt = new Date();
        await existing.save();
        return res.json(existing.toObject());
      }
      const created = await new Customer({
        name: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        khataBalance: 0,
        updatedAt: new Date(),
      }).save();
      return res.status(201).json(created.toObject());
    } else {
      const store = readStore();
      const existing = store.customers.find((c: any) => c.phone === cleanPhone);
      if (existing) {
        existing.name = cleanName;
        if (cleanEmail) existing.email = cleanEmail;
        existing.updatedAt = new Date().toISOString();
        writeStore(store);
        return res.json(existing);
      }
      const created = {
        _id: uuidv4(),
        name: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        khataBalance: 0,
        updatedAt: new Date().toISOString(),
      };
      store.customers.push(created);
      writeStore(store);
      return res.status(201).json(created);
    }
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/customers/:phone
router.get('/:phone', async (req: Request, res: Response) => {
  try {
    let customer: any;
    if (isMongoConnected()) {
      customer = await Customer.findOne({ phone: req.params.phone }).lean();
    } else {
      customer = readStore().customers.find((c: any) => c.phone === req.params.phone);
    }
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    return res.json(customer);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/customers/:phone/repayment
router.post('/:phone/repayment', async (req: Request, res: Response) => {
  try {
    const { amount } = req.body;
    const repayAmount = parseFloat(amount) || 0;

    if (repayAmount <= 0) {
      return res.status(400).json({ error: 'Amount must be positive' });
    }

    if (isMongoConnected()) {
      const customer = await Customer.findOne({ phone: req.params.phone });
      if (!customer) return res.status(404).json({ error: 'Customer not found' });

      customer.khataBalance = Math.max(0, customer.khataBalance - repayAmount);
      customer.updatedAt = new Date();
      await customer.save();
      return res.json(customer.toObject());
    } else {
      const store = readStore();
      const customer = store.customers.find((c: any) => c.phone === req.params.phone);
      if (!customer) return res.status(404).json({ error: 'Customer not found' });

      customer.khataBalance = Math.max(0, (customer.khataBalance || 0) - repayAmount);
      customer.updatedAt = new Date().toISOString();
      writeStore(store);
      return res.json(customer);
    }
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
