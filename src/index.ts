import express, { NextFunction, Request, Response } from "express";
import http from "http";
import connectDB from "./config/database";

import cors from "cors";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import path from "path";
import dns from "node:dns";

import userRouter from "./routes/userRoutes";
import authRouter from "./routes/authRoute";
import stationRouter from "./routes/fuelStationRoute";
import fuelRouter from "./routes/fuelRoute";
import logOutRouter from "./routes/logOutRoute";
import paymentRouter from "./routes/paymentRoute";
import financeRouter from "./routes/financeRoute";
import bookingRouter from "./routes/bookingRoute";
import { seedDefaultAdmin } from "./util/seedAdmin";
import { initSocket } from "./config/socket";
import { getAllowedOrigins } from "./config/cors";

dotenv.config();

// DNS Configuration
dns.setServers(["8.8.8.8", "8.8.4.4"]);

const PORT = Number(process.env.PORT) || 3000;

const app = express();

const allowedOrigins = getAllowedOrigins();

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error("CORS not allowed"));
    }
  },
  credentials: true,
};

app.use(cors(corsOptions));

app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());

app.use(
  "/uploads",
  express.static(path.join(process.cwd(), "uploads"))
);

// API Routes
app.use("/api", userRouter);
app.use("/api", authRouter);
app.use("/api", stationRouter);
app.use("/api", fuelRouter);
app.use("/api", logOutRouter);
app.use("/api", paymentRouter);
app.use("/api", financeRouter);
app.use("/api", bookingRouter);

// Health Check
app.get("/", (req, res) => {
  res.status(200).json({
    message: "PumpCheck Backend Running Successfully",
  });
});

// Error Handler
app.use(
  (err: Error, req: Request, res: Response, next: NextFunction) => {
    console.error(err.message);
    res.status(500).json({ message: err.message });
  }
);

// Start server after database connection and admin seeding
const startServer = async () => {
  try {
    await connectDB();
    await seedDefaultAdmin();

    // Socket.IO shares the same HTTP server/port as the REST API
    const httpServer = http.createServer(app);
    initSocket(httpServer);

    httpServer.listen(PORT, "0.0.0.0", () => {
      console.log(`PumpCheck server running on port ${PORT} (Socket.IO enabled)`);
    });
  } catch (error) {
    console.error("Server startup failed:", error);
    process.exit(1);
  }
};

startServer();
