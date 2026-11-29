import { Router, Request, Response } from 'express';
import Expense from '../models/Expense';
import Bill from '../models/Bill';
import { isMongoConnected, readStore, writeStore } from '../config/db';
import { v4 as uuidv4 } from 'uuid';

const router = Router();

// GET /api/expenses
router.get('/', async (_req: Request, res: Response) => {
  try {
    let expenses: any[];
    if (isMongoConnected()) {
      expenses = await Expense.find().sort({ createdAt: -1 }).lean();
    } else {
      expenses = readStore().expenses.sort((a: any, b: any) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    }
    return res.json(expenses);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/expenses
router.post('/', async (req: Request, res: Response) => {
  try {
    const { amount, category, description } = req.body;

    if (!amount || amount <= 0) {
      return res.status(400).json({ error: 'Amount must be positive' });
    }

    const expenseData = {
      amount,
      category: category || 'MISC',
      description: description || '',
      createdAt: new Date(),
    };

    if (isMongoConnected()) {
      const expense = await new Expense(expenseData).save();
      return res.status(201).json(expense.toObject());
    } else {
      const store = readStore();
      const expenseWithId = { ...expenseData, _id: uuidv4(), createdAt: new Date().toISOString() };
      store.expenses.push(expenseWithId);
      writeStore(store);
      return res.status(201).json(expenseWithId);
    }
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/expenses/summary
router.get('/summary', async (_req: Request, res: Response) => {
  try {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    let todaySales = 0;
    let todayExpenses = 0;

    if (isMongoConnected()) {
      const paidBills = await Bill.find({
        status: 'PAID',
        createdAt: { $gte: todayStart },
      }).lean();
      todaySales = paidBills.reduce((sum: number, b: any) => sum + (b.billSubtotal || 0), 0);

      const expenses = await Expense.find({
        createdAt: { $gte: todayStart },
      }).lean();
      todayExpenses = expenses.reduce((sum: number, e: any) => sum + e.amount, 0);
    } else {
      const store = readStore();
      const todayMs = todayStart.getTime();

      const paidBills = store.bills.filter((b: any) =>
        b.status === 'PAID' && new Date(b.createdAt).getTime() >= todayMs
      );
      todaySales = paidBills.reduce((sum: number, b: any) => sum + (b.billSubtotal || 0), 0);

      const expenses = store.expenses.filter((e: any) =>
        new Date(e.createdAt).getTime() >= todayMs
      );
      todayExpenses = expenses.reduce((sum: number, e: any) => sum + e.amount, 0);
    }

    return res.json({
      todaySales,
      todayExpenses,
      netProfit: todaySales - todayExpenses,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
