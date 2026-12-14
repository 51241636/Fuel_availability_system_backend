import { Router } from "express";
import { authenticate } from "../middlewares/authMiddleware";
import { roleAuthenticate } from "../middlewares/rolebaseAuthetication";
import {
  createBooking,
  bookingPayHereNotify,
  confirmBookingPayment,
  fulfillBooking,
  getMyBookings,
  getStationBookings,
  cancelBooking,
  getBookingById,
} from "../controller/bookingController";

const bookingRouter = Router();

// Driver: initiate booking
bookingRouter.post(
  "/booking/create",
  authenticate,
  roleAuthenticate("customer"),
  createBooking,
);

// PayHere webhook (no auth — called by PayHere servers)
bookingRouter.post("/booking/notify", bookingPayHereNotify);

// Driver: confirm payment from frontend redirect
bookingRouter.post(
  "/booking/confirm-payment",
  authenticate,
  roleAuthenticate("customer"),
  confirmBookingPayment,
);

// Driver: list own bookings
bookingRouter.get(
  "/booking/my-bookings",
  authenticate,
  roleAuthenticate("customer"),
  getMyBookings,
);

// Driver: cancel pending booking
bookingRouter.delete(
  "/booking/:id/cancel",
  authenticate,
  roleAuthenticate("customer"),
  cancelBooking,
);

// Station owner: list all station bookings
bookingRouter.get(
  "/booking/station-bookings",
  authenticate,
  roleAuthenticate("owner"),
  getStationBookings,
);

// Station owner: scan QR and fulfil
bookingRouter.post(
  "/booking/fulfill",
  authenticate,
  roleAuthenticate("owner"),
  fulfillBooking,
);

// Public: get booking detail by id (for QR display page)
bookingRouter.get("/booking/:id", authenticate, getBookingById);

export default bookingRouter;
