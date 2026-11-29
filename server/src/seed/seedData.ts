import Product from '../models/Product';
import Customer from '../models/Customer';
import { isMongoConnected, readStore, writeStore } from '../config/db';

const SEED_PRODUCTS = [
  // Original core items
  { sku: 'ATTA-5KG', name: 'Aashirvaad Atta 5kg', aliases: ['atta', 'gehu atta', 'aashirvaad atta'], category: 'Staples', unit: 'bag', price: 240, stockQty: 14, lowStockThreshold: 4 },
  { sku: 'SUGAR-1KG', name: 'Loose Sugar (Chini)', aliases: ['chini', 'sugar', 'shakkar'], category: 'Staples', unit: 'kg', price: 44, stockQty: 25, lowStockThreshold: 5 },
  { sku: 'MAGGI-70G', name: 'Maggi Masala 70g', aliases: ['maggi', 'choti maggi', 'noodles'], category: 'Snacks', unit: 'packet', price: 14, stockQty: 2, lowStockThreshold: 5 },
  { sku: 'AMUL-BUTTER-100G', name: 'Amul Butter 100g', aliases: ['amul butter', 'makkhan', 'butter'], category: 'Dairy', unit: 'pack', price: 58, stockQty: 0, lowStockThreshold: 3, substituteSku: 'NUTRALITE-100G' },
  { sku: 'NUTRALITE-100G', name: 'Nutralite Butter 100g', aliases: ['nutralite', 'nutralite butter'], category: 'Dairy', unit: 'pack', price: 48, stockQty: 12, lowStockThreshold: 3 },
  { sku: 'SALT-1KG', name: 'Tata Salt 1kg', aliases: ['namak', 'tata salt', 'salt'], category: 'Staples', unit: 'packet', price: 28, stockQty: 18, lowStockThreshold: 5 },
  { sku: 'OIL-1L', name: 'Fortune Sunflower Oil 1L', aliases: ['tel', 'oil', 'sunflower oil', 'fortune oil'], category: 'Cooking', unit: 'litre', price: 135, stockQty: 8, lowStockThreshold: 3 },

  // Biscuits & Cookies
  { sku: 'PARLEG-80G', name: 'Parle-G Gold Biscuit 80g', aliases: ['parle g', 'parle-g', 'parle', 'biscuit', 'biscuits'], category: 'Biscuits', unit: 'packet', price: 10, stockQty: 30, lowStockThreshold: 8 },
  { sku: 'GOODDAY-75G', name: 'Britannia Good Day Butter 75g', aliases: ['good day', 'goodday', 'butter biscuit'], category: 'Biscuits', unit: 'packet', price: 20, stockQty: 22, lowStockThreshold: 6 },
  { sku: 'OREO-120G', name: 'Cadbury Oreo Chocolate 120g', aliases: ['oreo', 'oreo biscuit', 'cream biscuit'], category: 'Biscuits', unit: 'packet', price: 35, stockQty: 16, lowStockThreshold: 5 },
  { sku: 'HIDESEEK-100G', name: 'Parle Hide & Seek 100g', aliases: ['hide and seek', 'hide seek', 'chocolate biscuit'], category: 'Biscuits', unit: 'packet', price: 30, stockQty: 14, lowStockThreshold: 4 },
  { sku: 'MONACO-75G', name: 'Parle Monaco Salted 75g', aliases: ['monaco', 'salted biscuit', 'namkeen biscuit'], category: 'Biscuits', unit: 'packet', price: 15, stockQty: 20, lowStockThreshold: 5 },
  { sku: 'MARIE-120G', name: 'Britannia Marie Gold 120g', aliases: ['marie', 'marie gold', 'marie biscuit'], category: 'Biscuits', unit: 'packet', price: 22, stockQty: 18, lowStockThreshold: 5 },

  // Snacks & Namkeen
  { sku: 'LAYS-50G', name: "Lay's Classic Salted 50g", aliases: ['lays', 'chips', 'potato chips'], category: 'Snacks', unit: 'packet', price: 20, stockQty: 24, lowStockThreshold: 6 },
  { sku: 'KURKURE-75G', name: 'Kurkure Masala Munch 75g', aliases: ['kurkure', 'masala kurkure'], category: 'Snacks', unit: 'packet', price: 20, stockQty: 20, lowStockThreshold: 6 },
  { sku: 'BHUJIA-200G', name: 'Haldiram Aloo Bhujia 200g', aliases: ['bhujia', 'aloo bhujia', 'namkeen', 'haldiram'], category: 'Snacks', unit: 'packet', price: 55, stockQty: 12, lowStockThreshold: 4 },

  // Groceries, Dal & Rice
  { sku: 'RICE-1KG', name: 'India Gate Basmati Rice 1kg', aliases: ['chawal', 'rice', 'basmati', 'basmati rice'], category: 'Staples', unit: 'kg', price: 110, stockQty: 20, lowStockThreshold: 5 },
  { sku: 'TOORDAL-1KG', name: 'Toor Dal (Arhar) 1kg', aliases: ['toor dal', 'arhar dal', 'dal', 'daal'], category: 'Staples', unit: 'kg', price: 155, stockQty: 15, lowStockThreshold: 4 },
  { sku: 'MOONGDAL-1KG', name: 'Moong Dal Yellow 1kg', aliases: ['moong dal', 'mung dal', 'peeli dal'], category: 'Staples', unit: 'kg', price: 130, stockQty: 12, lowStockThreshold: 4 },
  { sku: 'BESAN-500G', name: 'Rajdhani Besan 500g', aliases: ['besan', 'gram flour'], category: 'Staples', unit: 'packet', price: 52, stockQty: 14, lowStockThreshold: 4 },
  { sku: 'POHA-500G', name: 'Thick Poha 500g', aliases: ['poha', 'chivda'], category: 'Staples', unit: 'packet', price: 38, stockQty: 16, lowStockThreshold: 4 },
  { sku: 'SOOJI-500G', name: 'Sooji / Rava 500g', aliases: ['sooji', 'suji', 'rava'], category: 'Staples', unit: 'packet', price: 34, stockQty: 14, lowStockThreshold: 4 },

  // Dairy & Beverages
  { sku: 'MILK-500ML', name: 'Amul Taaza Milk 500ml', aliases: ['doodh', 'milk', 'amul milk', 'taaza'], category: 'Dairy', unit: 'packet', price: 28, stockQty: 20, lowStockThreshold: 6 },
  { sku: 'DAHI-400G', name: 'Amul Masti Dahi 400g', aliases: ['dahi', 'curd', 'yogurt'], category: 'Dairy', unit: 'cup', price: 35, stockQty: 10, lowStockThreshold: 3 },
  { sku: 'TEA-250G', name: 'Red Label Tea 250g', aliases: ['chai patti', 'chai', 'tea', 'red label'], category: 'Beverages', unit: 'pack', price: 140, stockQty: 12, lowStockThreshold: 3 },
  { sku: 'COFFEE-50G', name: 'Nescafe Classic Coffee 50g', aliases: ['coffee', 'nescafe'], category: 'Beverages', unit: 'jar', price: 165, stockQty: 8, lowStockThreshold: 2 },
  { sku: 'JUICE-1L', name: 'Real Mixed Fruit Juice 1L', aliases: ['juice', 'fruit juice', 'real juice'], category: 'Beverages', unit: 'litre', price: 120, stockQty: 10, lowStockThreshold: 3 },

  // Spices & Condiments
  { sku: 'HALDI-200G', name: 'MDH Haldi Powder 200g', aliases: ['haldi', 'turmeric'], category: 'Spices', unit: 'pack', price: 68, stockQty: 15, lowStockThreshold: 4 },
  { sku: 'MIRCH-200G', name: 'Everest Lal Mirch 200g', aliases: ['mirch', 'lal mirch', 'chilli powder'], category: 'Spices', unit: 'pack', price: 85, stockQty: 12, lowStockThreshold: 4 },
  { sku: 'KETCHUP-500G', name: 'Kissan Tomato Ketchup 500g', aliases: ['ketchup', 'sauce', 'tomato sauce'], category: 'Condiments', unit: 'bottle', price: 95, stockQty: 9, lowStockThreshold: 3 },

  // Household & Personal Care
  { sku: 'SURF-1KG', name: 'Surf Excel Quick Wash 1kg', aliases: ['surf', 'surf excel', 'detergent', 'washing powder'], category: 'Household', unit: 'pack', price: 130, stockQty: 14, lowStockThreshold: 4 },
  { sku: 'VIM-200G', name: 'Vim Dishwash Bar 200g', aliases: ['vim', 'vim bar', 'bartan sabun'], category: 'Household', unit: 'bar', price: 20, stockQty: 25, lowStockThreshold: 6 },
  { sku: 'DETTOL-75G', name: 'Dettol Original Soap 75g', aliases: ['dettol', 'sabun', 'soap'], category: 'Personal Care', unit: 'bar', price: 36, stockQty: 18, lowStockThreshold: 5 },
  { sku: 'COLGATE-100G', name: 'Colgate Strong Teeth 100g', aliases: ['colgate', 'toothpaste', 'manjan'], category: 'Personal Care', unit: 'tube', price: 62, stockQty: 16, lowStockThreshold: 4 },
];

const SEED_CUSTOMERS = [
  { name: 'Ramesh Sharma', phone: '9876543210', khataBalance: 200 },
  { name: 'Priya Patil', phone: '9123456789', khataBalance: 0 },
];

export async function seedDatabase(): Promise<void> {
  if (isMongoConnected()) {
    let addedProducts = 0;
    for (const prod of SEED_PRODUCTS) {
      const exists = await Product.findOne({ sku: prod.sku }).lean();
      if (!exists) {
        await new Product(prod).save();
        addedProducts++;
      }
    }
    if (addedProducts > 0) {
      console.log(`🌱 Seeded ${addedProducts} products to MongoDB`);
    }

    const customerCount = await Customer.countDocuments();
    if (customerCount === 0) {
      await Customer.insertMany(SEED_CUSTOMERS.map(c => ({ ...c, updatedAt: new Date() })));
      console.log('🌱 Seeded customers to MongoDB');
    }
  } else {
    const store = readStore();
    let addedProducts = 0;
    for (const prod of SEED_PRODUCTS) {
      if (!store.products.some((p: any) => p.sku === prod.sku)) {
        store.products.push(prod);
        addedProducts++;
      }
    }
    if (addedProducts > 0) {
      console.log(`🌱 Seeded ${addedProducts} products to JSON store`);
    }
    if (store.customers.length === 0) {
      store.customers = SEED_CUSTOMERS.map(c => ({ ...c, updatedAt: new Date().toISOString() }));
      console.log('🌱 Seeded customers to JSON store');
    }
    writeStore(store);
  }
}
