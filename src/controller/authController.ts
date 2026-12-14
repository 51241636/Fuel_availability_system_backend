import { Request, Response } from "express";
import crypto from "crypto";
import { AuthDTO, CreateAdminDTO } from "../DTO/authDTO";
import {
  createAdminService,
  getMyDetailsService,
  loginService,
  saveUserService,
} from "../service/authService";
import { UserDTO } from "../DTO/userDTO";
import { AuthRequest } from "../middlewares/authMiddleware";
import { savePendingpayment } from "../service/paymentHandleService";
import { paymentService } from "../service/paymentService";

export const login = async (req: Request, res: Response) => {
  try {
    const authDTO: AuthDTO = req.body;
    console.log("Login attempt:", { username: authDTO.username, role: authDTO.role });

    const result = await loginService(authDTO);

    res.cookie("refreshToken", result.refreshToken, {
      httpOnly: true,
      secure: true,
      sameSite: "none",
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: "/",
    });

    return res.status(200).json({
      message: "user logging successfully",
      accessToken: result.accessToken,
      userData: result.loginUserDetails,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "login failed";
    console.error("Login failed:", message);

    let status = 401;
    if (
      message.toLowerCase().includes("required") ||
      message.toLowerCase().includes("fill a valid")
    ) {
      status = 400;
    } else if (
      message.toLowerCase().includes("pending") ||
      message.toLowerCase().includes("inactive") ||
      message.toLowerCase().includes("access for role")
    ) {
      status = 403;
    } else if (message.toLowerCase().includes("not found")) {
      status = 404;
    }

    return res.status(status).json({
      success: false,
      message,
    });
  }
};

// Dedicated admin login endpoint
export const adminLogin = async (req: Request, res: Response) => {
  req.body.role = "admin";
  return login(req, res);
};

// Add admin for the system
export const createAdmin = async (req: AuthRequest, res: Response) => {
  try {
    const adminDTO: CreateAdminDTO = req.body;
    const createdAdmin = await createAdminService(adminDTO);

    return res.status(201).json({
      success: true,
      message: "Admin created successfully",
      admin: {
        id: createdAdmin._id,
        firstName: createdAdmin.firstName,
        userName: createdAdmin.userName,
        email: createdAdmin.email,
        contact: createdAdmin.contact,
        address: createdAdmin.address,
        userRole: createdAdmin.userRole,
        userStatus: createdAdmin.userStatus,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create admin";
    return res.status(400).json({
      success: false,
      message,
    });
  }
};

// Register new user (customer / owner)
export const registerUser = async (req: Request, res: Response) => {
  try {
    const userDTO: UserDTO = req.body;
    console.log(userDTO);
    const saved = await saveUserService(userDTO);
    if (saved) {
      if (saved.userRole == "owner") {
        const orderId = `FUEL_${crypto.randomUUID()}`;
        const amount = 500;

        const savedPayment = await savePendingpayment(
          orderId,
          saved._id,
          amount,
        );

        const merchantId = process.env.PAYHERE_MERCHANT_ID;

        if (!merchantId) {
          res.status(500).json({
            message: "PayHere merchant ID is not configured",
          });
          return;
        }

        if (!saved._id || !orderId) {
          return res.status(400).json({
            success: false,
            message: "Order ID and userId is required",
          });
        }

        const fullName = saved.firstName.trim().split(/\s+/);

        const hash = paymentService(orderId, amount, savedPayment.currency);

        if (hash) {
          res.status(201).json({
            message:
              "Registration created. Complete payment to activate your account.",
            role: saved.userRole,
            paymentUrl: "https://sandbox.payhere.lk/pay/checkout",
            payment: {
              merchant_id: merchantId,
              return_url: process.env.PAYHERE_RETURN_URL,
              cancel_url: process.env.PAYHERE_CANCEL_URL,
              notify_url: process.env.PAYHERE_NOTIFY_URL,

              first_name: fullName[0],
              last_name: fullName.slice(1).join(" ") || fullName[0],
              email: saved.email,
              phone: saved.contact,
              address: saved.address,
              city: saved.address,
              country: "Sri Lanka",

              order_id: orderId,
              items: "Fuel Availability System Registration",
              currency: savedPayment.currency,
              amount: amount.toFixed(2),
              hash,
            },
          });
        }
      } else {
        res.status(201).json({
          message: "Registration created.Completer customer registration",
          role: saved.userRole,
          data: saved,
        });
      }
    }
  } catch (error) {
    console.error("Customer registration error:", error);

    res.status(500).json({
      message: "Customer registration failed",
    });
  }
};

export const getMyDetails = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    const loggedUserDetail = await getMyDetailsService(req.userId);
    res.status(200).json({
      myDetails: loggedUserDetail,
      image: loggedUserDetail?.image
        ? `http://localhost:3000/uploads/${loggedUserDetail.image}`
        : null,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "something went wrong";
    const status = 404;
    return res.status(status).json({
      success: false,
      message,
    });
  }
};
