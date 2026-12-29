import Product from '../models/Product';
import Customer from '../models/Customer';
import { isMongoConnected, readStore, writeStore } from '../config/db';

const SEED_PRODUCTS = [
  {
    sku: 'ONION-GRADE-A',
    name: 'Nashik Red Onion (Grade A)',
    aliases: ['pyaaz', 'pyaz', 'piyaz', 'kanda', 'kande', 'onion', 'red onion', 'nashik onion', 'कांदा', 'कांदे', 'प्याज', 'नाशिक कांदा'],
    category: 'Vegetables',
    unit: 'kg',
    price: 24,
    stockQty: 500,
    lowStockThreshold: 100,
  },
  {
    sku: 'POTATO-AGRA',
    name: 'Agra Potato (Grade A)',
    aliases: ['aloo', 'alu', 'batata', 'batate', 'potato', 'आलू', 'बटाटा', 'बटाटे'],
    category: 'Vegetables',
    unit: 'kg',
    price: 22,
    stockQty: 600,
    lowStockThreshold: 120,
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
    sku: 'GARLIC-OOTY',
    name: 'Ooty Garlic (Grade A)',
    aliases: ['lahsun', 'lasun', 'garlic', 'लसूण', 'लहसुन'],
    category: 'Vegetables',
    unit: 'kg',
    price: 140,
    stockQty: 180,
    lowStockThreshold: 40,
  },
  {
    sku: 'CHILLI-GUNTUR',
    name: 'Guntur Red Chilli',
    aliases: ['mirchi', 'mirch', 'lal mirchi', 'chilli', 'red chilli', 'मिरची', 'मिर्च', 'लाल मिरची'],
    category: 'Spices',
    unit: 'kg',
    price: 190,
    stockQty: 150,
    lowStockThreshold: 30,
  },
  {
    sku: 'TURMERIC-SALEM',
    name: 'Sangli Salem Turmeric',
    aliases: ['haldi', 'halad', 'turmeric', 'हळद', 'हल्दी'],
    category: 'Spices',
    unit: 'kg',
    price: 145,
    stockQty: 220,
    lowStockThreshold: 50,
  },
  {
    sku: 'WHEAT-LOKWAN',
    name: 'Lokwan Wheat (Grade A)',
    aliases: ['gehu', 'gehun', 'gahu', 'wheat', 'lokwan', 'lokwan wheat', 'गहू', 'गेहूं', 'लोकवन गहू'],
    category: 'Grains',
    unit: 'kg',
    price: 32,
    stockQty: 800,
    lowStockThreshold: 150,
  },
  {
    sku: 'RICE-BASMATI',
    name: 'Indrayani / Basmati Rice',
    aliases: ['chawal', 'tandul', 'rice', 'basmati', 'indrayani', 'तांदूळ', 'चावल', 'बासमती'],
    category: 'Grains',
    unit: 'kg',
    price: 68,
    stockQty: 500,
    lowStockThreshold: 100,
  },
  {
    sku: 'JOWAR-MALDANDI',
    name: 'Maldandi Jowar (Sorghum)',
    aliases: ['jowar', 'jwari', 'jawar', 'sorghum', 'ज्वारी', 'ज्वार'],
    category: 'Grains',
    unit: 'kg',
    price: 42,
    stockQty: 400,
    lowStockThreshold: 80,
  },
  {
    sku: 'BAJRA-HYBRID',
    name: 'Hybrid Bajra (Pearl Millet)',
    aliases: ['bajra', 'bajri', 'millet', 'बाजरी', 'बाजरा'],
    category: 'Grains',
    unit: 'kg',
    price: 34,
    stockQty: 350,
    lowStockThreshold: 70,
  },
  {
    sku: 'TUR-DAL',
    name: 'Latur Tur Dal (Unpolished)',
    aliases: ['tur', 'toor', 'arhar', 'tur dal', 'toor dal', 'तूर', 'तूर डाळ', 'अरहर'],
    category: 'Pulses',
    unit: 'kg',
    price: 118,
    stockQty: 320,
    lowStockThreshold: 60,
  },
  {
    sku: 'CHANA-KABULI',
    name: 'Desi Chana / Harbhara',
    aliases: ['chana', 'harbhara', 'gram', 'chickpea', 'चना', 'हरभरा'],
    category: 'Pulses',
    unit: 'kg',
    price: 72,
    stockQty: 420,
    lowStockThreshold: 80,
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
  {
    sku: 'GROUNDNUT-BOLD',
    name: 'Groundnut Pods (Bold)',
    aliases: ['shengdana', 'moongfali', 'mungfali', 'groundnut', 'peanut', 'शेंगदाणे', 'भुईमूग', 'मूंगफली'],
    category: 'Oilseeds',
    unit: 'kg',
    price: 88,
    stockQty: 260,
    lowStockThreshold: 50,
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
    sku: 'BANANA-G9',
    name: 'Jalgaon G9 Banana',
    aliases: ['kela', 'keli', 'kele', 'banana', 'केळी', 'केला'],
    category: 'Fruits',
    unit: 'kg',
    price: 26,
    stockQty: 450,
    lowStockThreshold: 90,
  },
  {
    sku: 'POMEGRANATE-BHAGWA',
    name: 'Solapur Bhagwa Pomegranate',
    aliases: ['anar', 'anaar', 'dalimb', 'pomegranate', 'डाळिंब', 'अनार'],
    category: 'Fruits',
    unit: 'kg',
    price: 110,
    stockQty: 240,
    lowStockThreshold: 50,
  },
  {
    sku: 'GRAPES-NASHIK',
    name: 'Nashik Thompson Grapes',
    aliases: ['angoor', 'angur', 'draksha', 'grapes', 'द्राक्षे', 'अंगूर'],
    category: 'Fruits',
    unit: 'kg',
    price: 75,
    stockQty: 190,
    lowStockThreshold: 40,
  },
  {
    sku: 'COTTON-BT',
    name: 'Long Staple Cotton (Kapas)',
    aliases: ['kapas', 'kapus', 'cotton', 'कापूस', 'कपास'],
    category: 'Cash Crops',
    unit: 'kg',
    price: 74,
    stockQty: 500,
    lowStockThreshold: 100,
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
      } else {
        await Product.updateOne(
          { sku: prod.sku },
          { $addToSet: { aliases: { $each: prod.aliases } } }
        );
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
      const existing = store.products.find((p: any) => p.sku === prod.sku);
      if (!existing) {
        store.products.push(prod);
        addedProducts++;
      } else {
        const merged = new Set<string>([...(existing.aliases || []), ...prod.aliases]);
        existing.aliases = Array.from(merged);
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
