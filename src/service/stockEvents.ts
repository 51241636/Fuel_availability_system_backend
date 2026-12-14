import { getIO, STATIONS_ROOM } from "../config/socket";

/** Event name the frontend listens to. */
export const STOCK_UPDATED_EVENT = "station:stockUpdated";

export type StockUpdateReason = "owner_update" | "booking_paid" | "station_edit";

/**
 * Only the fields drivers are allowed to see.
 * (fuelCostPrice is the owner's purchase price and must never be broadcast.)
 */
const toPublicFuels = (fuels: any[] = []) =>
  fuels.map((f: any) => ({
    fuelType: f.fuelType,
    available: Boolean(f.available),
    tankCapacity: Number(f.tankCapacity) || 0,
    currentStock: Number(f.currentStock) || 0,
    fuelPrice: Number(f.fuelPrice) || 0,
  }));

/**
 * Broadcast a station's latest fuel stock to every connected client.
 * Never throws: a socket problem must not break the REST request that triggered it.
 */
export const emitStationStockUpdate = (
  station: any,
  reason: StockUpdateReason = "owner_update",
) => {
  try {
    const io = getIO();
    if (!io || !station) return;

    const plain = typeof station.toObject === "function" ? station.toObject() : station;

    io.to(STATIONS_ROOM).emit(STOCK_UPDATED_EVENT, {
      stationId: String(plain._id),
      stationName: plain.stationName,
      available: plain.available,
      fuels: toPublicFuels(plain.fuels),
      reason,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[Socket] failed to emit stock update:", error);
  }
};
