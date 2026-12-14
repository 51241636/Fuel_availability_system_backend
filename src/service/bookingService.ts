import { Types } from "mongoose";
import crypto from "crypto";
import fuelStation from "../Repository/fuelStation";
import BookedFuel from "../Repository/bookedFuel";
import user from "../Repository/user";
import Payment from "../Repository/payments";
import { emitStationStockUpdate } from "./stockEvents";

/** ── Initiate a fuel booking ─────────────────────────────────────────── */
export const createFuelBookingService = async (
  driverId: Types.ObjectId,
  stationId: string,
  fuelType: string,
  amountPaid: number,
) => {
  if (!stationId || !fuelType || !amountPaid || amountPaid <= 0) {
    throw new Error("stationId, fuelType and amountPaid are required");
  }

  const station = await fuelStation.findById(stationId);
  if (!station) throw new Error("Station not found");

  const fuelEntry = station.fuels.find(
    (f) => f.fuelType.toLowerCase() === fuelType.toLowerCase(),
  );
  if (!fuelEntry) throw new Error(`Fuel type '${fuelType}' not found at this station`);
  if (!fuelEntry.available || fuelEntry.currentStock <= 0) {
    throw new Error("Selected fuel is not available at this station");
  }

  const pricePerLitre = Number(fuelEntry.fuelPrice) || 0;
  if (pricePerLitre <= 0) throw new Error("Fuel price not set for this type");

  const litresBooked = Number((amountPaid / pricePerLitre).toFixed(2));

  if (fuelEntry.currentStock < litresBooked) {
    throw new Error(
      `Insufficient stock. Only ${fuelEntry.currentStock.toFixed(1)}L available.`,
    );
  }

  const orderId = `BK-${Date.now()}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
  const qrToken = crypto.randomBytes(24).toString("hex");

  const booking = await BookedFuel.create({
    driver: driverId,
    station: new Types.ObjectId(stationId),
    fuelType,
    amountPaid,
    litresBooked,
    pricePerLitre,
    status: "PENDING_PAYMENT",
    qrToken,
    orderId,
  });

  // Also save a Payment record for PayHere tracking
  await Payment.create({
    orderId,
    userId: driverId,
    amount: amountPaid,
    currency: "LKR",
    status: "PENDING",
  });

  return {
    booking,
    station: {
      _id: station._id,
      stationName: station.stationName,
      stationAddress: station.stationAddress,
    },
    pricePerLitre,
    litresBooked,
    orderId,
  };
};

/** ── After PayHere notifies success: mark booking PAID & deduct stock ── */
export const confirmFuelBookingPaymentService = async (
  orderId: string,
  paymentId?: string,
) => {
  const booking = await BookedFuel.findOne({ orderId: orderId.trim() });
  if (!booking) throw new Error(`Booking not found for orderId: ${orderId}`);

  if (booking.status === "PAID" || booking.status === "FULFILLED") {
    return { booking, alreadyProcessed: true };
  }

  // Deduct stock from station
  const station = await fuelStation.findById(booking.station);
  if (station) {
    const fuelEntry = station.fuels.find(
      (f) => f.fuelType.toLowerCase() === booking.fuelType.toLowerCase(),
    );
    if (fuelEntry) {
      fuelEntry.currentStock = Math.max(
        0,
        fuelEntry.currentStock - booking.litresBooked,
      );
      await station.save();
      // Stock changed because a booking was paid → tell everyone live
      emitStationStockUpdate(station, "booking_paid");
    }
  }

  booking.status = "PAID";
  if (paymentId) booking.paymentId = paymentId;
  await booking.save();

  // Also update Payment record
  await Payment.findOneAndUpdate(
    { orderId: orderId.trim() },
    { status: "SUCCESS", paymentId: paymentId || undefined },
  );

  return { booking, alreadyProcessed: false };
};

/** ── QR scan: station owner fulfils the booking ────────────────────── */
export const fulfillFuelBookingService = async (
  qrToken: string,
  stationId: string,
) => {
  const booking = await BookedFuel.findOne({ qrToken })
    .populate("driver", "firstName userName email contact")
    .populate("station", "stationName stationAddress");

  if (!booking) throw new Error("Invalid QR code — booking not found");
  if (booking.station._id.toString() !== stationId) {
    throw new Error("This booking is not for your station");
  }
  if (booking.status === "FULFILLED") throw new Error("Booking already fulfilled");
  if (booking.status === "CANCELLED") throw new Error("Booking was cancelled");
  if (booking.status === "PENDING_PAYMENT") {
    throw new Error("Payment not yet confirmed for this booking");
  }

  booking.status = "FULFILLED";
  booking.fulfilledAt = new Date();
  await booking.save();

  return booking;
};

/** ── Driver: list own bookings ──────────────────────────────────────── */
export const getDriverBookingsService = async (driverId: Types.ObjectId) => {
  return await BookedFuel.find({ driver: driverId })
    .populate("station", "stationName stationAddress stationContact location")
    .sort({ createdAt: -1 });
};

/** ── Station owner: list all bookings at their stations ─────────────── */
export const getStationBookingsService = async (ownerId: Types.ObjectId) => {
  const ownerStations = await fuelStation.find({ owner: ownerId }).select("_id stationName");
  const stationIds = ownerStations.map((s) => s._id);

  const bookings = await BookedFuel.find({ station: { $in: stationIds } })
    .populate("driver", "firstName userName email contact")
    .populate("station", "stationName stationAddress")
    .sort({ createdAt: -1 });

  return { bookings, stations: ownerStations };
};

/** ── Cancel pending booking ──────────────────────────────────────────── */
export const cancelFuelBookingService = async (
  bookingId: string,
  driverId: Types.ObjectId,
) => {
  const booking = await BookedFuel.findOne({
    _id: new Types.ObjectId(bookingId),
    driver: driverId,
  });
  if (!booking) throw new Error("Booking not found or unauthorized");
  if (booking.status !== "PENDING_PAYMENT") {
    throw new Error("Only PENDING_PAYMENT bookings can be cancelled");
  }
  booking.status = "CANCELLED";
  await booking.save();
  await Payment.findOneAndUpdate({ orderId: booking.orderId }, { status: "CANCELLED" });
  return booking;
};
