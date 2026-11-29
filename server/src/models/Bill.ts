import mongoose, { Schema, Document } from "mongoose";

export interface IBillItem {
  sku: string;
  name: string;
  qty: number;
  unit: string;
  unitPrice: number;
  total: number;
  stockStatus: "OK" | "LOW_STOCK" | "OUT_OF_STOCK";
  availableQty: number;
  substituteSku?: string;
  substituteName?: string;
}

export interface IBill extends Document {
  billNumber: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  emailReceiptSent?: boolean;
  items: IBillItem[];
  billSubtotal: number;
  previousKhata: number;
  grandTotal: number;
  paymentMode: "UPI" | "CASH" | "KHATA";
  status: "PENDING_PAYMENT" | "PAID" | "KHATA_LOGGED";
  utrNumber?: string;
  upiUri?: string;
  createdAt: Date;
}

const BillItemSchema = new Schema<IBillItem>(
  {
    sku: { type: String, required: true },
    name: { type: String, required: true },
    qty: { type: Number, required: true },
    unit: { type: String, required: true },
    unitPrice: { type: Number, required: true },
    total: { type: Number, required: true },
    stockStatus: {
      type: String,
      enum: ["OK", "LOW_STOCK", "OUT_OF_STOCK"],
      required: true,
    },
    availableQty: { type: Number, required: true },
    substituteSku: { type: String },
    substituteName: { type: String },
  },
  { _id: false }
);

const BillSchema = new Schema<IBill>(
  {
    billNumber: { type: String, required: true, unique: true, index: true },
    customerName: { type: String, required: true },
    customerPhone: { type: String },
    customerEmail: { type: String },
    emailReceiptSent: { type: Boolean, default: false },
    items: { type: [BillItemSchema], required: true },
    billSubtotal: { type: Number, required: true },
    previousKhata: { type: Number, default: 0 },
    grandTotal: { type: Number, required: true },
    paymentMode: {
      type: String,
      enum: ["UPI", "CASH", "KHATA"],
      required: true,
    },
    status: {
      type: String,
      enum: ["PENDING_PAYMENT", "PAID", "KHATA_LOGGED"],
      required: true,
      default: "PENDING_PAYMENT",
    },
    utrNumber: { type: String },
    upiUri: { type: String },
    createdAt: { type: Date, default: () => new Date() },
  },
  { timestamps: false }
);

const Bill = mongoose.model<IBill>("Bill", BillSchema);
export default Bill;
