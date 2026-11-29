import { Router, Request, Response } from 'express';
import { spawn } from 'child_process';
import path from 'path';
import Product from '../models/Product';
import Bill from '../models/Bill';
import { isMongoConnected, readStore, writeStore } from '../config/db';

const router = Router();

function runPythonForecast(payload: any): Promise<any> {
  return new Promise((resolve, reject) => {
    const scriptPath = path.resolve(__dirname, '../../ml/demand_predictor.py');
    const pythonBin = process.platform === 'win32' ? 'python' : 'python3';
    const proc = spawn(pythonBin, [scriptPath]);

    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', chunk => {
      stdout += chunk.toString();
    });
    proc.stderr.on('data', chunk => {
      stderr += chunk.toString();
    });
    proc.on('error', err => reject(err));
    proc.on('close', code => {
      if (code !== 0) {
        reject(new Error(stderr || `Python exited with code ${code}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout));
      } catch (e: any) {
        reject(new Error(`Failed to parse Python output: ${e.message}`));
      }
    });

    proc.stdin.write(JSON.stringify(payload));
    proc.stdin.end();
  });
}

// GET /api/inventory
router.get('/', async (_req: Request, res: Response) => {
  try {
    let products: any[];
    if (isMongoConnected()) {
      products = await Product.find().lean();
    } else {
      products = readStore().products;
    }
    return res.json(products);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/inventory/demand-forecast
router.get('/demand-forecast', async (_req: Request, res: Response) => {
  try {
    let products: any[];
    let bills: any[];

    if (isMongoConnected()) {
      products = await Product.find().lean();
      bills = await Bill.find().sort({ createdAt: -1 }).limit(200).lean();
    } else {
      const store = readStore();
      products = store.products;
      bills = store.bills;
    }

    const now = new Date();
    try {
      const forecast = await runPythonForecast({
        products,
        bills,
        currentHour: now.getHours(),
        dayOfWeek: now.getDay() === 0 ? 6 : now.getDay() - 1,
      });
      return res.json(forecast);
    } catch (pyErr: any) {
      console.warn('Python ML forecast unavailable, using heuristic fallback:', pyErr.message);
      const predictions = products.map((p: any) => {
        const currentStock = Number(p.stockQty ?? 0);
        const dailyQty = Math.max(2, Math.round((Number(p.lowStockThreshold ?? 10) * 0.4) * 10) / 10);
        const daysUntilStockout = Math.round((currentStock / Math.max(dailyQty, 0.1)) * 10) / 10;
        const recommendedReorderQty = Math.max(0, Math.ceil(dailyQty * 3) - currentStock);
        const urgency =
          currentStock === 0 || daysUntilStockout <= 1.5
            ? 'CRITICAL'
            : daysUntilStockout <= 3.0
              ? 'HIGH'
              : 'NORMAL';
        return {
          sku: p.sku,
          name: p.name,
          category: p.category || 'General',
          unit: p.unit || 'kg',
          currentStock,
          currentSlotQty: Math.round((dailyQty * 0.35) * 10) / 10,
          predictedDailyQty: dailyQty,
          peakTimeSlot: 'Morning (6AM–11AM)',
          peakSlotShort: 'Morning',
          peakMultiplier: 1.5,
          daysUntilStockout,
          recommendedReorderQty,
          urgency,
          slotBreakdown: {
            Morning: Math.round((dailyQty * 0.35) * 10) / 10,
            Afternoon: Math.round((dailyQty * 0.25) * 10) / 10,
            Evening: Math.round((dailyQty * 0.3) * 10) / 10,
            Night: Math.round((dailyQty * 0.1) * 10) / 10,
          },
        };
      });
      return res.json({
        modelInfo: {
          algorithm: 'Heuristic Fallback (Python sklearn unavailable)',
          trainingSamples: bills.length,
          r2Score: 0,
          currentSlot: 'Morning (6AM–11AM)',
          generatedAt: now.toISOString(),
        },
        timeSlotSummary: [],
        predictions,
      });
    }
  } catch (err: any) {
    console.error('Demand forecast error:', err);
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/inventory/low-stock
router.get('/low-stock', async (_req: Request, res: Response) => {
  try {
    let products: any[];
    if (isMongoConnected()) {
      products = await Product.find({ $expr: { $lte: ['$stockQty', '$lowStockThreshold'] } }).lean();
    } else {
      products = readStore().products.filter((p: any) => p.stockQty <= p.lowStockThreshold);
    }
    return res.json(products);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/inventory
router.post('/', async (req: Request, res: Response) => {
  try {
    const { sku, name, aliases, category, unit, price, stockQty, lowStockThreshold, substituteSku } = req.body;

    if (!sku || !name) {
      return res.status(400).json({ error: 'SKU and name are required' });
    }

    const productData = {
      sku,
      name,
      aliases: aliases || [],
      category: category || 'General',
      unit: unit || 'piece',
      price: price || 0,
      stockQty: stockQty || 0,
      lowStockThreshold: lowStockThreshold || 5,
      substituteSku,
    };

    if (isMongoConnected()) {
      const product = await new Product(productData).save();
      return res.status(201).json(product.toObject());
    } else {
      const store = readStore();
      if (store.products.find((p: any) => p.sku === sku)) {
        return res.status(400).json({ error: 'Product with this SKU already exists' });
      }
      store.products.push(productData);
      writeStore(store);
      return res.status(201).json(productData);
    }
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// PUT /api/inventory/:sku/restock
router.put('/:sku/restock', async (req: Request, res: Response) => {
  try {
    const { addQty } = req.body;
    const qty = parseInt(addQty) || 0;

    if (qty <= 0) {
      return res.status(400).json({ error: 'addQty must be positive' });
    }

    if (isMongoConnected()) {
      const product = await Product.findOneAndUpdate(
        { sku: req.params.sku },
        { $inc: { stockQty: qty } },
        { new: true }
      );
      if (!product) return res.status(404).json({ error: 'Product not found' });
      return res.json(product.toObject());
    } else {
      const store = readStore();
      const product = store.products.find((p: any) => p.sku === req.params.sku);
      if (!product) return res.status(404).json({ error: 'Product not found' });
      product.stockQty += qty;
      writeStore(store);
      return res.json(product);
    }
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
