import { Router, Request, Response } from 'express';
import Product from '../models/Product';
import { isMongoConnected, readStore, writeStore } from '../config/db';

const router = Router();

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
