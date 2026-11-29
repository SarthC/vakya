import Product from '../models/Product';
import Customer from '../models/Customer';
import { isMongoConnected, readStore, writeStore } from '../config/db';

const SEED_PRODUCTS = [
  {
    sku: 'ONION-GRADE-A',
    name: 'Nashik Red Onion (Grade A)',
    aliases: ['pyaaz', 'kanda', 'onion', 'red onion', 'nashik onion', 'कांदा', 'प्याज', 'नाशिक कांदा'],
    category: 'Vegetables',
    unit: 'kg',
    price: 24,
    stockQty: 500,
    lowStockThreshold: 100,
  },
  {
    sku: 'WHEAT-LOKWAN',
    name: 'Lokwan Wheat (Grade A)',
    aliases: ['gehu', 'wheat', 'lokwan', 'lokwan wheat', 'गहू', 'गेहूं', 'लोकवन गहू'],
    category: 'Grains',
    unit: 'kg',
    price: 32,
    stockQty: 800,
    lowStockThreshold: 150,
  },
  {
    sku: 'TOMATO-HYBRID',
    name: 'Hybrid Tomato (Crate)',
    aliases: ['tamatar', 'tomato', 'hybrid tomato', 'टोमॅटो', 'टमाटर', 'हायब्रीड टोमॅटो', 'हाइब्रिड टमाटर'],
    category: 'Vegetables',
    unit: 'kg',
    price: 18,
    stockQty: 40,
    lowStockThreshold: 100,
  },
  {
    sku: 'ALPHONSO-A',
    name: 'Ratnagiri Alphonso (Grade A)',
    aliases: ['aam', 'hapus', 'mango', 'alphonso', 'hapus aam', 'आंबा', 'हापूस', 'आम', 'अल्फान्सो'],
    category: 'Fruits',
    unit: 'kg',
    price: 120,
    stockQty: 0,
    lowStockThreshold: 50,
    substituteSku: 'KESAR-A',
  },
  {
    sku: 'KESAR-A',
    name: 'Junagadh Kesar Mango (Grade A)',
    aliases: ['kesar', 'kesar mango', 'kesar aam', 'केसर', 'केसर आंबा', 'केसर आम'],
    category: 'Fruits',
    unit: 'kg',
    price: 95,
    stockQty: 200,
    lowStockThreshold: 40,
  },
  {
    sku: 'SOYBEAN-FAQ',
    name: 'Soybean (FAQ Grade)',
    aliases: ['soya', 'soybean', 'soyabean', 'सोयाबीन', 'सोया'],
    category: 'Oilseeds',
    unit: 'kg',
    price: 46,
    stockQty: 350,
    lowStockThreshold: 80,
  },
];

const SEED_CUSTOMERS = [
  { name: 'FreshMart Retail Buyer', phone: '9876543210', khataBalance: 1500 },
  { name: 'Sahyadri Agro Traders', phone: '9123456789', khataBalance: 0 },
];

const LEGACY_KIRANA_SKUS = [
  'ATTA-5KG', 'SUGAR-1KG', 'MAGGI-70G', 'AMUL-BUTTER-100G', 'NUTRALITE-100G', 'SALT-1KG', 'OIL-1L',
  'PARLEG-80G', 'GOODDAY-75G', 'OREO-120G', 'HIDESEEK-100G', 'MONACO-75G', 'MARIE-120G',
  'LAYS-50G', 'KURKURE-75G', 'BHUJIA-200G', 'RICE-1KG', 'TOORDAL-1KG', 'MOONGDAL-1KG',
  'BESAN-500G', 'POHA-500G', 'SOOJI-500G', 'MILK-500ML', 'DAHI-400G', 'TEA-250G',
  'COFFEE-50G', 'JUICE-1L', 'HALDI-200G', 'MIRCH-200G', 'KETCHUP-500G', 'SURF-1KG',
  'VIM-200G', 'DETTOL-75G', 'COLGATE-100G',
];

export async function seedDatabase(): Promise<void> {
  if (isMongoConnected()) {
    await Product.deleteMany({ sku: { $in: LEGACY_KIRANA_SKUS } });

    let addedProducts = 0;
    for (const prod of SEED_PRODUCTS) {
      const exists = await Product.findOne({ sku: prod.sku }).lean();
      if (!exists) {
        await new Product(prod).save();
        addedProducts++;
      }
    }
    if (addedProducts > 0) {
      console.log(`🌱 Seeded ${addedProducts} FPO produce lots to MongoDB`);
    }

    await Customer.deleteMany({ phone: { $in: ['9876543210', '9123456789'] }, name: { $in: ['Ramesh Sharma', 'Priya Patil'] } });
    for (const cust of SEED_CUSTOMERS) {
      const exists = await Customer.findOne({ phone: cust.phone }).lean();
      if (!exists) {
        await new Customer({ ...cust, updatedAt: new Date() }).save();
      }
    }
  } else {
    const store = readStore();
    store.products = store.products.filter((p: any) => !LEGACY_KIRANA_SKUS.includes(p.sku));

    let addedProducts = 0;
    for (const prod of SEED_PRODUCTS) {
      if (!store.products.some((p: any) => p.sku === prod.sku)) {
        store.products.push(prod);
        addedProducts++;
      }
    }
    if (addedProducts > 0) {
      console.log(`🌱 Seeded ${addedProducts} FPO produce lots to JSON store`);
    }

    store.customers = store.customers.filter(
      (c: any) => !(['Ramesh Sharma', 'Priya Patil'].includes(c.name) && ['9876543210', '9123456789'].includes(c.phone))
    );
    for (const cust of SEED_CUSTOMERS) {
      if (!store.customers.some((c: any) => c.phone === cust.phone)) {
        store.customers.push({ ...cust, updatedAt: new Date().toISOString() });
      }
    }
    writeStore(store);
  }
}
