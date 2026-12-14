import { NextFunction, Response, Router } from "express";
import {
  adminLogin,
  createAdmin,
  getMyDetails,
  login,
  registerUser,
} from "../controller/authController";
import { authenticate, AuthRequest } from "../middlewares/authMiddleware";
import { newAccessToken } from "../util/refreshToken";
import user from "../Repository/user";

const authRouter = Router();

// Middleware guard for admin creation:
// If no admin exists in the system, allow first-time bootstrap without token.
// If an admin already exists, strictly require authenticated admin token.
const adminCreationGuard = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const adminCount = await user.countDocuments({ userRole: "admin" });
    if (adminCount === 0) {
      return next();
    }
    return authenticate(req, res, () => {
      if (req.userRole?.toLowerCase() !== "admin") {
        return res.status(403).json({
          message: "Access denied: Only an existing admin can create another admin",
        });
      }
      next();
    });
  } catch (error) {
    return next(error);
  }
};

authRouter.post("/registerUser", registerUser);
authRouter.post("/loginUser", login);
authRouter.post("/adminLogin", adminLogin);
authRouter.post("/createAdmin", adminCreationGuard, createAdmin);
authRouter.get("/getMyDetails", authenticate, getMyDetails);
authRouter.post("/newAccessToken", newAccessToken);

export default authRouter;
