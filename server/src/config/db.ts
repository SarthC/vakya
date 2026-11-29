import mongoose from 'mongoose';
import fs from 'fs';
import path from 'path';

const DATA_FILE = path.join(__dirname, '../../data/store.json');

export interface StoreData {
  products: any[];
  customers: any[];
  bills: any[];
  expenses: any[];
}

let mongoConnected = false;

export function readStore(): StoreData {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
    }
  } catch {}
  return { products: [], customers: [], bills: [], expenses: [] };
}

export function writeStore(data: StoreData): void {
  const dir = path.dirname(DATA_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

export async function connectDB(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (uri && uri.trim() !== '') {
    try {
      await mongoose.connect(uri);
      mongoConnected = true;
      console.log('✅ MongoDB connected');
      return;
    } catch (err) {
      console.log('⚠️ MongoDB connection failed, using JSON fallback');
    }
  } else {
    console.log('ℹ️ No MONGODB_URI set, using JSON file fallback');
  }
  mongoConnected = false;
  if (!fs.existsSync(DATA_FILE)) {
    writeStore({ products: [], customers: [], bills: [], expenses: [] });
  }
}

export function isMongoConnected(): boolean {
  return mongoConnected;
}
