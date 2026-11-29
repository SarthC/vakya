import Product from '../models/Product';
import Customer from '../models/Customer';
import { isMongoConnected, readStore, writeStore } from '../config/db';

const SEED_PRODUCTS = [
  { sku: 'ATTA-5KG', name: 'Aashirvaad Atta 5kg', aliases: ['atta', 'gehu atta'], category: 'Staples', unit: 'bag', price: 240, stockQty: 14, lowStockThreshold: 4 },
  { sku: 'SUGAR-1KG', name: 'Loose Sugar (Chini)', aliases: ['chini', 'sugar', 'shakkar'], category: 'Staples', unit: 'kg', price: 44, stockQty: 25, lowStockThreshold: 5 },
  { sku: 'MAGGI-70G', name: 'Maggi Masala 70g', aliases: ['maggi', 'choti maggi', 'noodles'], category: 'Snacks', unit: 'packet', price: 14, stockQty: 2, lowStockThreshold: 5 },
  { sku: 'AMUL-BUTTER-100G', name: 'Amul Butter 100g', aliases: ['amul butter', 'makkhan', 'butter'], category: 'Dairy', unit: 'pack', price: 58, stockQty: 0, lowStockThreshold: 3, substituteSku: 'NUTRALITE-100G' },
  { sku: 'NUTRALITE-100G', name: 'Nutralite Butter 100g', aliases: ['nutralite', 'nutralite butter'], category: 'Dairy', unit: 'pack', price: 48, stockQty: 12, lowStockThreshold: 3 },
  { sku: 'SALT-1KG', name: 'Tata Salt 1kg', aliases: ['namak', 'tata salt', 'salt'], category: 'Staples', unit: 'packet', price: 28, stockQty: 18, lowStockThreshold: 5 },
  { sku: 'OIL-1L', name: 'Fortune Sunflower Oil 1L', aliases: ['tel', 'oil', 'sunflower oil'], category: 'Cooking', unit: 'litre', price: 135, stockQty: 8, lowStockThreshold: 3 },
];

const SEED_CUSTOMERS = [
  { name: 'Ramesh Sharma', phone: '9876543210', khataBalance: 200 },
  { name: 'Priya Patil', phone: '9123456789', khataBalance: 0 },
];

export async function seedDatabase(): Promise<void> {
  if (isMongoConnected()) {
    const productCount = await Product.countDocuments();
    if (productCount === 0) {
      await Product.insertMany(SEED_PRODUCTS);
      console.log('🌱 Seeded products to MongoDB');
    }
    const customerCount = await Customer.countDocuments();
    if (customerCount === 0) {
      await Customer.insertMany(SEED_CUSTOMERS.map(c => ({ ...c, updatedAt: new Date() })));
      console.log('🌱 Seeded customers to MongoDB');
    }
  } else {
    const store = readStore();
    if (store.products.length === 0) {
      store.products = SEED_PRODUCTS;
      console.log('🌱 Seeded products to JSON store');
    }
    if (store.customers.length === 0) {
      store.customers = SEED_CUSTOMERS.map(c => ({ ...c, updatedAt: new Date().toISOString() }));
      console.log('🌱 Seeded customers to JSON store');
    }
    writeStore(store);
  }
}
