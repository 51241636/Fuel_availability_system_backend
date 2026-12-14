import { Router } from "express";
import {
  approveUserByAdmin,
  changePassword,
  deleteUser,
  getAllUsers,
  updateUser,
  updateUserStatus,
} from "../controller/userController";
import { newAccessToken } from "../util/refreshToken";
import { authenticate } from "../middlewares/authMiddleware";
import { roleAuthenticate } from "../middlewares/rolebaseAuthetication";
import upload from "../middlewares/upload";
import {
  forgotPassword,
  verifyResetOTP,
  resetPassword,
} from "../controller/forgotPasswordController";
const router = Router();

router.put(
  "/updateUser",
  upload.single("image"),
  authenticate,
  roleAuthenticate("customer", "owner"),
  updateUser,
);
router.patch(
  "/changeUserPasswrod",
  authenticate,
  roleAuthenticate("customer", "owner"),
  changePassword,
);
router.delete(
  "/getUser/:id",
  authenticate,
  roleAuthenticate("admin", "owner"),
  deleteUser,
);
router.get("/getAllUsers", authenticate, getAllUsers);
router.post("/generateNewToken", newAccessToken);

// Admin-only user approval & status management
router.patch(
  "/updateUserStatus/:id",
  authenticate,
  roleAuthenticate("admin"),
  updateUserStatus,
);
router.patch(
  "/approveUser/:id",
  authenticate,
  roleAuthenticate("admin"),
  approveUserByAdmin,
);

// Forgot Password
router.post("/forgotPassword", forgotPassword);
router.post("/verifyResetOTP", verifyResetOTP);
router.post("/resetPassword", resetPassword);

export default router;
