import user from "../Repository/user";
import bcrypt from "bcrypt";
import { statusManage } from "../enums/statusManage";

/**
 * Seeds the default system admin into MongoDB if no admin exists.
 * Runs on server startup or on first admin login attempt.
 */
export const  seedDefaultAdmin = async () => {
  try {
    const adminUsername = process.env.ADMIN_USERNAME || "admin";
    const adminEmail = (
      process.env.ADMIN_EMAIL || "admin@fuelapp.com"
    ).toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD || "Admin@123";
    const adminFirstName = process.env.ADMIN_FIRSTNAME || "System Admin";
    const adminContact = process.env.ADMIN_CONTACT || "0771234567";
    const adminAddress = process.env.ADMIN_ADDRESS || "System Headquarters";

    // Check if an admin already exists by role 'admin' or by username / email
    const existingAdmin = await user.findOne({
      $or: [
        { userRole: "admin" },
        { userName: adminUsername },
        { email: adminEmail },
      ],
    });

    if (existingAdmin) {
      console.log(
        `[Admin Seed] Admin account already exists (username: ${existingAdmin.userName}, role: ${existingAdmin.userRole})`,
      );
      return existingAdmin;
    }

    const saltRound = Number(process.env.SALTROUND) || 10;
    const hashedPassword = await bcrypt.hash(adminPassword, saltRound);

    const defaultAdmin = new user({
      firstName: adminFirstName,
      userName: adminUsername,
      email: adminEmail,
      address: adminAddress,
      contact: adminContact,
      password: hashedPassword,
      userRole: "admin",
      paymentStatus: "APPROVED",
      userStatus: statusManage.ACTIVE,
    });

    const savedAdmin = await defaultAdmin.save();
    console.log("=================================================");
    console.log("[Admin Seed] Default system admin created automatically!");
    console.log(`[Admin Seed] Username: ${adminUsername}`);
    console.log(`[Admin Seed] Password: ${adminPassword}`);
    console.log(`[Admin Seed] Email:    ${adminEmail}`);
    console.log(`[Admin Seed] Role:     admin`);
    console.log("=================================================");
    return savedAdmin;
  } catch (error) {
    console.error("[Admin Seed] Error while seeding default admin:", error);
    return null;
  }
};
