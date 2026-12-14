import { IPayment } from "../interface/paymentInterface";
import mongoose from "mongoose";
import Payment from "../Repository/payments";
import user from "../Repository/user";
import { statusManage } from "../enums/statusManage";

export const savePendingpayment = async (
  orderId: string,
  userId: mongoose.Types.ObjectId,
  amount: number,
) => {
  try {
    const currency = "LKR";
    const paymentData: IPayment = {
      orderId: orderId,
      userId: new mongoose.Types.ObjectId(userId),
      amount: amount,
      currency: currency,
      status: "PENDING",
    };
    const payment = new Payment(paymentData);
    return await payment.save();
  } catch (error) {
    throw new Error("payment not saved successfully");
  }
};

/**
 * Marks the payment record as SUCCESS and also updates user.paymentStatus to SUCCESS.
 */
export const markPaymentSuccessService = async (
  orderId: string,
  paymentId?: string,
) => {
  const payment = await Payment.findOne({ orderId: orderId.trim() });
  if (!payment) {
    throw new Error(`Payment record not found for orderId: ${orderId}`);
  }

  payment.status = "SUCCESS";
  if (paymentId) {
    payment.paymentId = String(paymentId);
  }
  const savedPayment = await payment.save();

  const findUser = await user.findById(payment.userId);
  if (findUser) {
    findUser.paymentStatus = "SUCCESS";
    // For station owners, keep userStatus PENDING until approved by admin
    if (
      findUser.userRole?.toLowerCase() === "owner" &&
      findUser.userStatus !== statusManage.ACTIVE
    ) {
      findUser.userStatus = statusManage.PENDING;
    }
    await findUser.save();
  }

  return { payment: savedPayment, user: findUser };
};
