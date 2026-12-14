import { Request, Response } from "express";
import crypto from "crypto";
import { verifyPayHereNotification } from "../service/PaymentNotify";
import Payment from "../Repository/payments";
import user from "../Repository/user";
import { statusManage } from "../enums/statusManage";
import { markPaymentSuccessService } from "../service/paymentHandleService";
import { confirmFuelBookingPaymentService } from "../service/bookingService";

export const payHereNotify = async (req: Request, res: Response) => {
  try {
    const {
      merchant_id,
      order_id,
      payment_id,
      payhere_amount,
      payhere_currency,
      status_code,
      md5sig,
    } = req.body;

    console.log("PayHere notification received for order:", order_id);

    // Validate merchant ID
    if (
      String(merchant_id).trim() !==
      String(process.env.PAYHERE_MERCHANT_ID).trim()
    ) {
      console.error("PayHere: Invalid merchant ID received:", merchant_id);
      return res.status(400).send("Invalid merchant");
    }

    // Validate signature
    const isValid = verifyPayHereNotification(
      String(merchant_id).trim(),
      String(order_id).trim(),
      String(payhere_amount).trim(),
      String(payhere_currency).trim(),
      String(status_code).trim(),
      String(md5sig).trim(),
    );

    if (!isValid) {
      console.error("PayHere: Invalid signature for order:", order_id);
      return res.status(400).send("Invalid signature");
    }

    // Fuel booking orders (BK-...) must confirm the booking + deduct stock,
    // even if PayHere was pointed at this generic notify URL.
    if (String(order_id).trim().startsWith("BK-")) {
      if (String(status_code).trim() === "2") {
        await confirmFuelBookingPaymentService(
          String(order_id).trim(),
          payment_id ? String(payment_id) : undefined,
        );
        console.log(`[Booking PAID via /payment/notify] order: ${order_id}`);
      }
      return res.status(200).send("OK");
    }

    const payment = await Payment.findOne({
      orderId: String(order_id).trim(),
    });

    if (!payment) {
      console.error("PayHere: Payment record not found for order:", order_id);
      return res.status(404).send("Payment not found");
    }

    const userId = payment.userId?.toString();
    if (!userId) {
      return res.status(400).send("User ID not associated with payment");
    }

    const findUser = await user.findById(userId);
    if (!findUser) {
      return res.status(404).send("User associated with payment not found");
    }

    // Validate amount
    const parsedAmount = parseFloat(
      String(payhere_amount).replace(/,/g, ""),
    ).toFixed(2);
    const expectedAmount = Number(payment.amount).toFixed(2);

    if (
      parsedAmount !== expectedAmount ||
      String(payhere_currency).trim().toUpperCase() !==
        String(payment.currency).trim().toUpperCase()
    ) {
      console.error("PayHere: Payment amount/currency mismatch:", {
        parsedAmount,
        expectedAmount,
        receivedCurrency: payhere_currency,
        expectedCurrency: payment.currency,
      });
      return res.status(400).send("Payment mismatch");
    }

    // Already marked as SUCCESS
    if (payment.status === "SUCCESS") {
      if (findUser.paymentStatus !== "SUCCESS") {
        findUser.paymentStatus = "SUCCESS";
        await findUser.save();
      }
      return res.status(200).send("Already processed");
    }

    // Process status_code: "2" = SUCCESS, "-1" = CANCELLED, "-2" = FAILED
    if (String(status_code) === "2") {
      payment.status = "SUCCESS";
      findUser.paymentStatus = "SUCCESS";
      if (payment_id) {
        payment.paymentId = String(payment_id);
      }

      // Station owners remain PENDING until activated by Admin
      if (
        findUser.userRole?.toLowerCase() === "owner" &&
        findUser.userStatus !== statusManage.ACTIVE
      ) {
        findUser.userStatus = statusManage.PENDING;
      }

      console.log(
        `[Payment SUCCESS] Order: ${order_id} | payment.status = SUCCESS | user.paymentStatus = SUCCESS for ${findUser.userName}`,
      );
    } else if (String(status_code) === "-1") {
      payment.status = "CANCELLED";
      findUser.paymentStatus = "CANCELLED";
      console.log(`[Payment CANCELLED] Order: ${order_id}`);
    } else if (String(status_code) === "-2") {
      payment.status = "FAILED";
      findUser.paymentStatus = "FAILED";
      console.log(`[Payment FAILED] Order: ${order_id}`);
    } else {
      return res.status(200).send("Notification received");
    }

    await findUser.save();
    await payment.save();

    return res.status(200).send("Payment notification processed successfully");
  } catch (error) {
    console.error("PayHere Notification Error:", error);
    return res.status(500).send("Notification processing failed");
  }
};

/**
 * Endpoint to mark or confirm payment success.
 * Sets payment.status = "SUCCESS" AND user.paymentStatus = "SUCCESS".
 */
export const handlePaymentSuccess = async (req: Request, res: Response) => {
  try {
    const { orderId, paymentId } = req.body;

    if (!orderId) {
      return res.status(400).json({
        success: false,
        message: "orderId is required",
      });
    }

    const result = await markPaymentSuccessService(orderId, paymentId);

    console.log(
      `[Payment Success Confirmed] Order ${orderId}: payment status is SUCCESS and user paymentStatus is SUCCESS`,
    );

    return res.status(200).json({
      success: true,
      message:
        "Payment status set to SUCCESS and user paymentStatus set to SUCCESS",
      payment: result.payment,
      user: result.user
        ? {
            id: result.user._id,
            userName: result.user.userName,
            paymentStatus: result.user.paymentStatus,
            userStatus: result.user.userStatus,
          }
        : null,
    });
  } catch (error: any) {
    console.error("handlePaymentSuccess error:", error);
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to mark payment as success",
    });
  }
};

/**
 * Check payment status by orderId.
 */
export const getPaymentStatus = async (req: Request, res: Response) => {
  try {
    const orderId = String(req.params.orderId || "").trim();
    if (!orderId) {
      return res
        .status(400)
        .json({ success: false, message: "orderId is required" });
    }

    const payment = await Payment.findOne({ orderId });
    if (!payment) {
      return res
        .status(404)
        .json({ success: false, message: "Payment record not found" });
    }

    const findUser = await user.findById(payment.userId);

    return res.status(200).json({
      success: true,
      orderId: payment.orderId,
      paymentStatus: payment.status,
      userPaymentStatus: findUser?.paymentStatus || "PENDING",
      userStatus: findUser?.userStatus,
      amount: payment.amount,
      currency: payment.currency,
      paymentId: payment.paymentId,
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to get payment status",
    });
  }
};
