import mongoose, { Schema, Document } from "mongoose";

export interface IProduct extends Document {
  sku: string;
  name: string;
  aliases: string[];
  category: string;
  unit: string;
  price: number;
  stockQty: number;
  lowStockThreshold: number;
  substituteSku?: string;
}

const ProductSchema = new Schema<IProduct>(
  {
    sku: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    aliases: { type: [String], default: [] },
    category: { type: String, required: true },
    unit: { type: String, required: true },
    price: { type: Number, required: true },
    stockQty: { type: Number, required: true, default: 0 },
    lowStockThreshold: { type: Number, required: true, default: 5 },
    substituteSku: { type: String },
  },
  { timestamps: false }
);

const Product = mongoose.model<IProduct>("Product", ProductSchema);
export default Product;
