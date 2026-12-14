import mongoose, { Schema } from "mongoose";
import { ISale } from "../interface/financeInterface";

const saleSchema = new Schema<ISale>(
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
    date: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    fuelType: {
      type: String,
      required: [true, "Fuel type or service name is required"],
      trim: true,
    },
    litersSold: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    sellingPricePerLiter: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    costPricePerLiter: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    totalRevenue: {
      type: Number,
      required: true,
      min: 0,
    },
    totalCost: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    note: {
      type: String,
      trim: true,
    },
  },
  { timestamps: true },
);

const Sale = mongoose.model<ISale>("Sale", saleSchema);

export default Sale;
