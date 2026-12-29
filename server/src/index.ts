import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import express from 'express';
import cors from 'cors';
import { connectDB, isMongoConnected, readStore } from './config/db';
import { seedDatabase } from './seed/seedData';
import { initGmailClient, isGmailConnected } from './services/paymentPoller';
import agentRoutes from './routes/agent';
import billRoutes from './routes/bills';
import inventoryRoutes from './routes/inventory';
import expenseRoutes from './routes/expenses';
import customerRoutes from './routes/customers';
import mandiRoutes from './routes/mandi';
import voiceRoutes from './routes/voice';
import Customer from './models/Customer';
import Bill from './models/Bill';
import Expense from './models/Expense';

// Load environment variables
const envPath = path.resolve(__dirname, '../../.env');
const envExamplePath = path.resolve(__dirname, '../../.env.example');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
} else if (fs.existsSync(envExamplePath)) {
  dotenv.config({ path: envExamplePath });
}

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
const allowedOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  ...(process.env.FRONTEND_URL ? process.env.FRONTEND_URL.split(',').map((u) => u.trim()) : []),
];
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin) || /\.netlify\.app$/.test(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
  })
);
app.use(express.json());

// Routes
app.use('/api/agent', agentRoutes);
app.use('/api/bills', billRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/mandi', mandiRoutes);
app.use('/api/voice', voiceRoutes);

// Dashboard summary
app.get('/api/dashboard/summary', async (_req, res) => {
  try {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    let todaySales = 0;
    let todayExpenses = 0;
    let pendingKhata = 0;

    if (isMongoConnected()) {
      const paidBills = await Bill.find({ status: 'PAID', createdAt: { $gte: todayStart } }).lean();
      todaySales = paidBills.reduce((sum, b: any) => sum + (b.billSubtotal || 0), 0);

      const expenses = await Expense.find({ createdAt: { $gte: todayStart } }).lean();
      todayExpenses = expenses.reduce((sum, e: any) => sum + e.amount, 0);

      const customers = await Customer.find().lean();
      pendingKhata = customers.reduce((sum, c: any) => sum + (c.khataBalance || 0), 0);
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

      pendingKhata = store.customers.reduce((sum: number, c: any) => sum + (c.khataBalance || 0), 0);
    }

    return res.json({
      todaySales,
      todayExpenses,
      netProfit: todaySales - todayExpenses,
      pendingKhata,
      gmailConnected: isGmailConnected(),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', mongo: isMongoConnected(), gmail: isGmailConnected() });
});

// Startup
async function start() {
  await connectDB();
  await seedDatabase();
  initGmailClient();

  app.listen(PORT, () => {
    console.log(`\n🚀 Vakya Server running on http://localhost:${PORT}`);
    console.log(`   MongoDB: ${isMongoConnected() ? '✅ Connected' : '📁 JSON Fallback'}`);
    console.log(`   Gmail:   ${isGmailConnected() ? '✅ Connected' : '⏸️ Not configured'}\n`);
  });
}

start().catch(console.error);
