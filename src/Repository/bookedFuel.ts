import mongoose, { Schema } from "mongoose";

export interface IBookedFuel {
  _id?: mongoose.Types.ObjectId;
  driver: mongoose.Types.ObjectId;       // references User
  station: mongoose.Types.ObjectId;      // references Station
  fuelType: string;
  amountPaid: number;                    // Rs paid (e.g. 5000)
  litresBooked: number;                  // calculated: amountPaid / fuelPrice
  pricePerLitre: number;                 // snapshot of price at booking time
  status: "PENDING_PAYMENT" | "PAID" | "FULFILLED" | "CANCELLED";
  qrToken: string;                       // unique token encoded in QR
  orderId: string;                       // payhere order id
  paymentId?: string;
  fulfilledAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const bookedFuelSchema = new Schema<IBookedFuel>(
  {
    driver: { type: Schema.Types.ObjectId, ref: "User", required: true },
    station: { type: Schema.Types.ObjectId, ref: "Station", required: true },
    fuelType: { type: String, required: true },
    amountPaid: { type: Number, required: true },
    litresBooked: { type: Number, required: true },
    pricePerLitre: { type: Number, required: true },
    status: {
      type: String,
      enum: ["PENDING_PAYMENT", "PAID", "FULFILLED", "CANCELLED"],
      default: "PENDING_PAYMENT",
    },
    qrToken: { type: String, required: true, unique: true },
    orderId: { type: String, required: true, unique: true },
    paymentId: { type: String, default: null },
    fulfilledAt: { type: Date, default: null },
  },
  { timestamps: true },
);

const BookedFuel = mongoose.model<IBookedFuel>("BookedFuel", bookedFuelSchema);
export default BookedFuel;
