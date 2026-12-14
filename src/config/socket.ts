import { Server as HttpServer } from "http";
import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import { JwtPayload } from "../util/jwtToken";
import { getAllowedOrigins } from "./cors";

/** Every authenticated client (drivers, owners, admin) joins this room automatically. */
export const STATIONS_ROOM = "stations";

let io: Server | null = null;

export const initSocket = (httpServer: HttpServer): Server => {
  const allowedOrigins = getAllowedOrigins();

  io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
  });

  // Same JWT as the REST API (the station list is also login-protected there)
  io.use((socket, next) => {
    try {
      const headerToken = String(socket.handshake.headers.authorization || "")
        .split(" ")[1];
      const token = (socket.handshake.auth?.token as string) || headerToken;

      if (!token) return next(new Error("unauthorized"));

      const decoded = jwt.verify(token, process.env.JWT_SECRET!) as JwtPayload;
      socket.data.userId = decoded.userId;
      socket.data.userRole = decoded.userRole;
      next();
    } catch {
      next(new Error("unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    socket.join(STATIONS_ROOM);
    console.log(
      `[Socket] connected ${socket.id} (role: ${socket.data.userRole})`,
    );

    socket.on("disconnect", (reason) => {
      console.log(`[Socket] disconnected ${socket.id} (${reason})`);
    });
  });

  return io;
};

/** Returns the Socket.IO server, or null if it has not been started (e.g. in scripts/tests). */
export const getIO = (): Server | null => io;
