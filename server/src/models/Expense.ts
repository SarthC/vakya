import mongoose, { Schema, Document } from "mongoose";

export type ExpenseCategory =
  | "TRANSPORT"
  | "HAMALI"
  | "MANDI_FEE"
  | "COMMISSION"
  | "UTILITY"
  | "SUPPLIER"
  | "TEA_SNACKS"
  | "MISC";

export interface IExpense extends Document {
  amount: number;
  category: ExpenseCategory;
  description: string;
  createdAt: Date;
}

const ExpenseSchema = new Schema<IExpense>(
  {
    amount: { type: Number, required: true },
    category: {
      type: String,
      enum: ["TRANSPORT", "HAMALI", "MANDI_FEE", "COMMISSION", "UTILITY", "SUPPLIER", "TEA_SNACKS", "MISC"],
      required: true,
    },
    description: { type: String, required: true },
    createdAt: { type: Date, default: () => new Date() },
  },
  { timestamps: false }
);

const Expense = mongoose.model<IExpense>("Expense", ExpenseSchema);
export default Expense;
