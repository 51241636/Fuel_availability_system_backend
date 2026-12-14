import { Router } from "express";
import {
  getPaymentStatus,
  handlePaymentSuccess,
  payHereNotify,
} from "../controller/paymentController";

const paymentRouter = Router();

paymentRouter.post("/payment/notify", payHereNotify);
paymentRouter.post("/payment/success", handlePaymentSuccess);
paymentRouter.get("/payment/status/:orderId", getPaymentStatus);

export default paymentRouter;
