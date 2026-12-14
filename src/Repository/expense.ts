import mongoose, { Schema } from "mongoose";
import { IExpense } from "../interface/financeInterface";

const expenseSchema = new Schema<IExpense>(
  {
    owner: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    station: {
      type: Schema.Types.ObjectId,
      ref: "Station",
      required: true,
      index: true,
    },
    category: {
      type: String,
      required: true,
      enum: [
        "Staff Wages",
        "Electricity & Utilities",
        "Maintenance & Repairs",
        "Fuel Transport & Delivery",
        "Licenses & Taxes",
        "Rent & Lease",
        "Equipment & Tools",
        "Office & Supplies",
        "Other",
      ],
      default: "Other",
    },
    amount: {
      type: Number,
      required: [true, "Expense amount is required"],
      min: [0, "Amount cannot be negative"],
    },
    date: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    title: {
      type: String,
      required: [true, "Expense title is required"],
      trim: true,
    },
    note: {
      type: String,
      trim: true,
    },
  },
  { timestamps: true },
);

const Expense = mongoose.model<IExpense>("Expense", expenseSchema);

export default Expense;
