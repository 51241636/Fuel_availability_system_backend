import { Types } from "mongoose";

export type ExpenseCategory =
  | "Staff Wages"
  | "Electricity & Utilities"
  | "Maintenance & Repairs"
  | "Fuel Transport & Delivery"
  | "Licenses & Taxes"
  | "Rent & Lease"
  | "Equipment & Tools"
  | "Office & Supplies"
  | "Other";

export interface IExpense {
  _id?: Types.ObjectId;
  owner: Types.ObjectId;
  station: Types.ObjectId;
  category: ExpenseCategory;
  amount: number;
  date: Date;
  title: string;
  note?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ISale {
  _id?: Types.ObjectId;
  owner: Types.ObjectId;
  station: Types.ObjectId;
  date: Date;
  fuelType: string;
  litersSold: number;
  sellingPricePerLiter: number;
  costPricePerLiter: number;
  totalRevenue: number;
  totalCost: number;
  note?: string;
  createdAt?: Date;
  updatedAt?: Date;
}
