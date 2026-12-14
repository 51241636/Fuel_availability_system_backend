import { Response } from "express";
import { Types } from "mongoose";
import { AuthRequest } from "../middlewares/authMiddleware";
import {
  createFuelBookingService,
  confirmFuelBookingPaymentService,
  fulfillFuelBookingService,
  getDriverBookingsService,
  getStationBookingsService,
  cancelFuelBookingService,
} from "../service/bookingService";
import { verifyPayHereNotification } from "../service/PaymentNotify";
import fuelStation from "../Repository/fuelStation";
import user from "../Repository/user";
import Payment from "../Repository/payments";
import BookedFuel from "../Repository/bookedFuel";
import { paymentService } from "../service/paymentService";

/** Build a frontend URL for booking redirects (env override, else derived from PAYHERE_RETURN_URL). */
const getBookingUrl = (envName: string, path: string): string => {
  const explicit = (process.env[envName] || "").trim();
  if (explicit) return explicit;
  const base = (process.env.PAYHERE_RETURN_URL || "").trim();
  if (!base) return "";
  try {
    return new URL(path, base).toString();
  } catch {
    return "";
  }
};

/** PayHere server-to-server notify URL for bookings (must be publicly reachable, e.g. ngrok). */
const getBookingNotifyUrl = (): string => {
  const explicit = (process.env.PAYHERE_BOOKING_NOTIFY_URL || "").trim();
  if (explicit) return explicit;
  const generic = (process.env.PAYHERE_NOTIFY_URL || "").trim();
  if (!generic) return "";
  return generic.replace(/\/payment\/notify\/?$/, "/booking/notify");
};

/** Driver: Create a booking + return PayHere form params */
export const createBooking = async (req: AuthRequest, res: Response) => {
  try {
    const driverId = req.userId;

    if (!driverId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    // ── Validate PayHere configuration BEFORE creating any booking ──
    const merchantId = (process.env.PAYHERE_MERCHANT_ID || "").trim();
    const merchantSecret = (process.env.PAYHERE_MERCHANT_SECRET || "").trim();

    if (!merchantId || !merchantSecret) {
      throw new Error("PayHere credentials are missing");
    }

    const returnUrl = getBookingUrl("PAYHERE_BOOKING_RETURN_URL", "/booking/success");
    const cancelUrl = getBookingUrl("PAYHERE_BOOKING_CANCEL_URL", "/booking/cancel");
    const notifyUrl = getBookingNotifyUrl();

    if (!returnUrl || !cancelUrl || !notifyUrl) {
      throw new Error("PayHere URLs are missing");
    }

    const { stationId, fuelType, amountPaid } = req.body;

    const driver = await user.findById(driverId);
    if (!driver) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const result = await createFuelBookingService(
      new Types.ObjectId(driverId),
      stationId,
      fuelType,
      Number(amountPaid),
    );

    // Amount that is stored in the DB / hashed / sent to PayHere must be identical
    const currency = "LKR";
    const amount = Number(result.booking.amountPaid).toFixed(2);

    // Same hash function used by the (working) registration payment
    const hash = paymentService(result.orderId, Number(amount), currency);

    const nameParts = String(driver.firstName || driver.userName || "Driver")
      .trim()
      .split(/\s+/);
    const firstName = nameParts[0] || "Driver";
    const lastName = nameParts.slice(1).join(" ") || firstName;

    const isSandbox =
      String(process.env.PAYHERE_SANDBOX ?? "true").trim().toLowerCase() !== "false";

    return res.status(201).json({
      success: true,
      message: "Booking initiated. Proceed to payment.",
      booking: result.booking,
      station: result.station,
      pricePerLitre: result.pricePerLitre,
      litresBooked: result.litresBooked,
      orderId: result.orderId,

      // Same shape as the registration payment response
      paymentUrl: isSandbox
        ? "https://sandbox.payhere.lk/pay/checkout"
        : "https://www.payhere.lk/pay/checkout",
      payment: {
        merchant_id: merchantId,
        return_url: returnUrl,
        cancel_url: cancelUrl,
        notify_url: notifyUrl,

        first_name: firstName,
        last_name: lastName,
        email: driver.email,
        phone: driver.contact,
        address: driver.address || "Sri Lanka",
        city: "Colombo",
        country: "Sri Lanka",

        order_id: result.orderId,
        items: `${fuelType} fuel booking - ${result.litresBooked}L`,
        currency,
        amount,
        hash,
      },
    });
  } catch (error: any) {
    console.error("Create booking error:", error.message);

    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

/** PayHere webhook: notify for booking payments */
export const bookingPayHereNotify = async (req: AuthRequest, res: Response) => {
  try {
    const {
      merchant_id, order_id, payment_id,
      payhere_amount, payhere_currency, status_code, md5sig,
    } = req.body;

    if (String(merchant_id).trim() !== String(process.env.PAYHERE_MERCHANT_ID).trim()) {
      return res.status(400).send("Invalid merchant");
    }

    const isValid = verifyPayHereNotification(
      String(merchant_id).trim(), String(order_id).trim(),
      String(payhere_amount).trim(), String(payhere_currency).trim(),
      String(status_code).trim(), String(md5sig).trim(),
    );
    if (!isValid) return res.status(400).send("Invalid signature");

    const bookingRecord = await BookedFuel.findOne({ orderId: String(order_id).trim() });
    if (!bookingRecord) {
      return res.status(404).send("Booking not found");
    }

    const receivedAmount = parseFloat(String(payhere_amount).replace(/,/g, "")).toFixed(2);
    if (
      receivedAmount !== Number(bookingRecord.amountPaid).toFixed(2) ||
      String(payhere_currency).trim().toUpperCase() !== "LKR"
    ) {
      console.error("[Booking NOTIFY] amount/currency mismatch for", order_id);
      return res.status(400).send("Payment mismatch");
    }

    if (String(status_code) === "2") {
      await confirmFuelBookingPaymentService(order_id, payment_id);
      console.log(`[Booking PAID] order: ${order_id}`);
    } else if (String(status_code) === "-1" || String(status_code) === "-2") {
      if (bookingRecord.status === "PENDING_PAYMENT") {
        await Payment.findOneAndUpdate(
          { orderId: String(order_id).trim() },
          { status: String(status_code) === "-1" ? "CANCELLED" : "FAILED" },
        );
      }
      console.log(`[Booking NOTIFY] status_code=${status_code} order=${order_id}`);
    } else {
      console.log(`[Booking NOTIFY] status_code=${status_code} order=${order_id}`);
    }

    return res.status(200).send("OK");
  } catch (error: any) {
    console.error("bookingPayHereNotify error:", error.message);
    return res.status(500).send("Error");
  }
};

/** Driver: Confirm payment success (called from frontend after PayHere redirect) */
export const confirmBookingPayment = async (req: AuthRequest, res: Response) => {
  try {
    const { orderId, paymentId } = req.body;
    if (!orderId) return res.status(400).json({ success: false, message: "orderId required" });

    const owned = await BookedFuel.findOne({
      orderId: String(orderId).trim(),
      driver: new Types.ObjectId(String(req.userId)),
    });
    if (!owned) {
      return res.status(404).json({ success: false, message: "Booking not found for this driver" });
    }

    const result = await confirmFuelBookingPaymentService(orderId, paymentId);

    // Populate station and driver for QR display
    const booking = await (await import("../Repository/bookedFuel")).default
      .findById(result.booking._id)
      .populate("station", "stationName stationAddress stationContact");

    return res.status(200).json({
      success: true,
      message: result.alreadyProcessed ? "Already processed" : "Booking confirmed & stock updated",
      booking,
    });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

/** Station owner: Scan QR to fulfil booking */
export const fulfillBooking = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.userId;
    const { qrToken } = req.body;
    if (!ownerId || !qrToken) {
      return res.status(400).json({ success: false, message: "qrToken required" });
    }

    // Find one of owner's stations matching the booking
    const ownerStations = await fuelStation.find({ owner: new Types.ObjectId(ownerId) }).select("_id");
    const stationIds = ownerStations.map((s) => s._id.toString());

    // We try each station (fulfillFuelBookingService checks match)
    let booking = null;
    for (const sid of stationIds) {
      try {
        booking = await fulfillFuelBookingService(qrToken, sid);
        break;
      } catch (_) {
        // try next station
      }
    }

    if (!booking) {
      return res.status(400).json({ success: false, message: "Invalid QR or booking not for your station" });
    }

    return res.status(200).json({
      success: true,
      message: "Booking fulfilled! Fuel dispensed successfully.",
      booking,
    });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

/** Driver: Get own bookings */
export const getMyBookings = async (req: AuthRequest, res: Response) => {
  try {
    const driverId = req.userId;
    if (!driverId) return res.status(401).json({ success: false, message: "Unauthorized" });
    const bookings = await getDriverBookingsService(new Types.ObjectId(driverId));
    return res.status(200).json({ success: true, bookings });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/** Station Owner: Get bookings for their stations */
export const getStationBookings = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.userId;
    if (!ownerId) return res.status(401).json({ success: false, message: "Unauthorized" });
    const result = await getStationBookingsService(new Types.ObjectId(ownerId));
    return res.status(200).json({ success: true, ...result });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/** Driver: Cancel pending booking */
export const cancelBooking = async (req: AuthRequest, res: Response) => {
  try {
    const driverId = req.userId;
    const bookingId = String(req.params.id || "");
    if (!driverId || !bookingId) {
      return res.status(400).json({ success: false, message: "bookingId required" });
    }
    const booking = await cancelFuelBookingService(bookingId, new Types.ObjectId(driverId));
    return res.status(200).json({ success: true, message: "Booking cancelled", booking });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

/** Public: Get single booking by ID (for QR display after payment redirect) */
export const getBookingById = async (req: AuthRequest, res: Response) => {
  try {
    const BookedFuel = (await import("../Repository/bookedFuel")).default;
    const booking = await BookedFuel.findById(req.params.id)
      .populate("station", "stationName stationAddress stationContact")
      .populate("driver", "firstName userName email");
    if (!booking) return res.status(404).json({ success: false, message: "Booking not found" });
    return res.status(200).json({ success: true, booking });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
