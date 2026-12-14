import { AuthDTO, CreateAdminDTO } from "../DTO/authDTO";
import { UserDTO } from "../DTO/userDTO";
import { statusManage } from "../enums/statusManage";
import IUser from "../interface/userInterface";
import user from "../Repository/user";
import bcrypt from "bcrypt";
import {
  generateAccessToken,
  generateRefreshToken,
  JwtPayload,
} from "../util/jwtToken";
import { seedDefaultAdmin } from "../util/seedAdmin";

export const loginService = async (authDTO: AuthDTO) => {
  if (!authDTO.username?.trim() || !authDTO.password?.trim()) {
    throw new Error("Username and password are required");
  }

  const inputIdentifier = authDTO.username.trim();
  const inputRole = authDTO.role?.trim().toLowerCase();

  // Find user by userName or email
  const userQuery: any = {
    $or: [
      { userName: inputIdentifier },
      { email: inputIdentifier.toLowerCase() },
    ],
  };

  if (inputRole) {
    userQuery.userRole = { $regex: new RegExp(`^${inputRole}$`, "i") };
  }

  let loginUserDetails = await user.findOne(userQuery);

  // Auto-create admin on first login attempt if no admin exists in the system
  if (!loginUserDetails) {
    const isDefaultAdminInput =
      inputRole === "admin" ||
      inputIdentifier.toLowerCase() ===
        (process.env.ADMIN_USERNAME || "admin").toLowerCase() ||
      inputIdentifier.toLowerCase() ===
        (process.env.ADMIN_EMAIL || "admin@fuelapp.com").toLowerCase();

    if (isDefaultAdminInput) {
      const existingAdmin = await user.findOne({ userRole: "admin" });
      if (!existingAdmin) {
        console.log(
          "[Login] No admin found in system. Auto-creating default system admin on first login...",
        );
        loginUserDetails = await seedDefaultAdmin();
      }
    }
  }

  if (!loginUserDetails) {
    throw new Error("Invalid username or password");
  }

  // Validate role if requested
  if (inputRole && loginUserDetails.userRole.toLowerCase() !== inputRole) {
    throw new Error(`User does not have access for role ${authDTO.role}`);
  }

  // 1. Check owner payment status
  if (loginUserDetails.userRole.toLowerCase() === "owner") {
    if (loginUserDetails.paymentStatus === "PENDING") {
      throw new Error(
        "Owner account cannot login because registration payment of Rs. 500 is pending. Please complete your payment.",
      );
    }
    if (
      loginUserDetails.paymentStatus === "FAILED" ||
      loginUserDetails.paymentStatus === "CANCELLED"
    ) {
      throw new Error(
        "Registration payment was not successful. Please retry payment to continue.",
      );
    }
  }

  // 2. Check user status (PENDING approval vs INACTIVE vs ACTIVE)
  if (loginUserDetails.userStatus === statusManage.PENDING) {
    throw new Error(
      "Your account is pending admin approval. You can log in once an administrator approves and activates your station owner account.",
    );
  }

  if (loginUserDetails.userStatus === statusManage.INACTIVE) {
    throw new Error("Account is inactive. Please contact system administrator.");
  }

  // 3. Validate password
  const isMatch = await bcrypt.compare(
    authDTO.password,
    loginUserDetails.password,
  );

  if (!isMatch) {
    throw new Error("Invalid username or password");
  }

  const payload: JwtPayload = {
    userId: loginUserDetails._id!.toString(),
    userRole: loginUserDetails.userRole,
  };

  const accessToken = generateAccessToken(payload);
  const refreshToken = generateRefreshToken(payload);

  return {
    accessToken,
    refreshToken,
    loginUserDetails: {
      _id: loginUserDetails._id,
      firstName: loginUserDetails.firstName,
      userName: loginUserDetails.userName,
      email: loginUserDetails.email,
      address: loginUserDetails.address,
      contact: loginUserDetails.contact,
      image: loginUserDetails.image,
      userRole: loginUserDetails.userRole,
      paymentStatus: loginUserDetails.paymentStatus,
      userStatus: loginUserDetails.userStatus,
    },
  };
};

// Create a new admin for the system
export const createAdminService = async (adminDTO: CreateAdminDTO) => {
  if (
    !adminDTO.firstName?.trim() ||
    !adminDTO.userName?.trim() ||
    !adminDTO.email?.trim() ||
    !adminDTO.password?.trim()
  ) {
    throw new Error("First name, username, email, and password are required");
  }

  const existingUser = await user.findOne({
    $or: [
      { userName: adminDTO.userName.trim() },
      { email: adminDTO.email.trim().toLowerCase() },
    ],
  });

  if (existingUser) {
    if (
      existingUser.userName.toLowerCase() ===
      adminDTO.userName.trim().toLowerCase()
    ) {
      throw new Error("Username is already taken");
    }
    throw new Error("Email is already registered");
  }

  const saltRound = Number(process.env.SALTROUND) || 10;
  const hashedPassword = await bcrypt.hash(adminDTO.password, saltRound);

  const newAdmin = new user({
    firstName: adminDTO.firstName.trim(),
    userName: adminDTO.userName.trim(),
    email: adminDTO.email.trim().toLowerCase(),
    address: adminDTO.address?.trim() || "System Headquarters",
    contact: adminDTO.contact?.trim() || "0771234567",
    password: hashedPassword,
    userRole: "admin",
    paymentStatus: "APPROVED",
    userStatus: statusManage.ACTIVE,
  });

  const savedAdmin = await newAdmin.save();
  return savedAdmin;
};

// saved new User within this function
export const saveUserService = async (userDTO: UserDTO | null) => {
  if (userDTO === null) {
    throw new Error("User details not entered");
  }
  const saltRound = Number(process.env.SALTROUND);
  if (!saltRound) {
    throw new Error(
      "password cant hashed salt round is null because cant save user",
    );
  }
  const hashedPassword = await bcrypt.hash(userDTO.password, saltRound);
  let userData: IUser;
  if (userDTO.userRole == "owner") {
    userData = {
      firstName: userDTO.firstName,
      userName: userDTO.userName,
      email: userDTO.email,
      address: userDTO.address,
      contact: userDTO.contact,
      password: hashedPassword,
      userRole: userDTO.userRole,
      paymentStatus: "PENDING",
      userStatus: statusManage.PENDING,
    };
  } else {
    userData = {
      firstName: userDTO.firstName,
      userName: userDTO.userName,
      email: userDTO.email,
      address: userDTO.address,
      contact: userDTO.contact,
      password: hashedPassword,
      userRole: userDTO.userRole,
      paymentStatus: "NO PAYMENT",
      userStatus: statusManage.ACTIVE,
    };
  }

  if (!userData) {
    throw new Error("user data not added correctly");
  }

  const saveUser = new user(userData);
  const savedUser = await saveUser.save();
  if (!savedUser) {
    throw new Error("user not registered successfully");
  }
  return savedUser;
};

export const getMyDetailsService = async (userId: string) => {
  if (!userId) {
    throw new Error("Invalid user ID");
  }
  const myDetails = await user
    .findById(userId)
    .select("-password -resetOtpHash -resetOtpExpires -resetOtpAttempts");

  if (!myDetails) {
    throw new Error("User details not found");
  }

  return myDetails;
};
