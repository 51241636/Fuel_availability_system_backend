import { Types } from "mongoose";
import { Fuel } from "../interface/fuelStationInterface";
import fuelStation from "../Repository/fuelStation";
import Sale from "../Repository/sale";
import Expense from "../Repository/expense";
import { emitStationStockUpdate } from "./stockEvents";

/**
 * Updates fuel details for a station.
 * Automatically records:
 *   - A Sale entry for each fuel type whose stock DECREASED (sold fuel → revenue & profit)
 *   - An Expense entry for each fuel type whose stock INCREASED (restocking → "Fuel Transport & Delivery" cost)
 *
 * @param stationId   The station being updated
 * @param ownerId     The authenticated owner (for finance records)
 * @param fuelDetail  The updated fuels array from the client
 */
export const UpdateFuelDetailsService = async (
  stationId: string,
  ownerId: Types.ObjectId,
  fuelDetail: Fuel[],
) => {
  if (!stationId) throw new Error("Fuel station Id not found");
  if (!fuelDetail) throw new Error("Fuel details not found");

  // 1. Load existing station BEFORE update (to compare old vs new stock)
  const existingStation = await fuelStation.findById(stationId);
  if (!existingStation) throw new Error("Station not found");

  // Map old fuel stocks by fuelType for quick lookup
  const oldFuelMap: Record<string, Fuel> = {};
  for (const f of existingStation.fuels as Fuel[]) {
    oldFuelMap[f.fuelType] = f;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const autoEntries: string[] = [];

  // 2. Compare each fuel in the incoming update
  for (const newFuel of fuelDetail) {
    const old = oldFuelMap[newFuel.fuelType];
    if (!old) continue; // new fuel type added — no previous baseline

    const prevStock = Number(old.currentStock) || 0;
    const nextStock = Number(newFuel.currentStock) || 0;
    const diff = prevStock - nextStock; // positive = sold, negative = restocked

    if (diff > 0) {
      // ── STOCK DECREASED → Auto-create Sale record ────────────────────────
      const sellingPrice = Number(newFuel.fuelPrice) || Number(old.fuelPrice) || 0;
      const costPrice = Number(newFuel.fuelCostPrice) || Number(old.fuelCostPrice) || 0;
      const liters = diff;
      const totalRevenue = liters * sellingPrice;
      const totalCost = liters * costPrice;

      await Sale.create({
        owner: ownerId,
        station: new Types.ObjectId(stationId),
        date: today,
        fuelType: newFuel.fuelType,
        litersSold: liters,
        sellingPricePerLiter: sellingPrice,
        costPricePerLiter: costPrice,
        totalRevenue,
        totalCost,
        note: `Auto-recorded: ${liters}L ${newFuel.fuelType} sold (stock update)`,
      });

      autoEntries.push(`Sale: ${liters}L ${newFuel.fuelType} @ Rs.${sellingPrice}/L → Revenue Rs.${totalRevenue}`);

    } else if (diff < 0) {
      // ── STOCK INCREASED → Auto-create Expense record (restocking cost) ──
      const restockedLiters = Math.abs(diff);
      const costPrice = Number(newFuel.fuelCostPrice) || Number(old.fuelCostPrice) || 0;
      const restockCost = restockedLiters * costPrice;

      if (restockCost > 0) {
        await Expense.create({
          owner: ownerId,
          station: new Types.ObjectId(stationId),
          category: "Fuel Transport & Delivery",
          amount: restockCost,
          date: today,
          title: `Fuel Restock – ${newFuel.fuelType}`,
          note: `Auto-recorded: ${restockedLiters}L ${newFuel.fuelType} restocked @ Rs.${costPrice}/L`,
        });

        autoEntries.push(`Expense: ${restockedLiters}L ${newFuel.fuelType} restock → Cost Rs.${restockCost}`);
      }
    }
  }

  // 3. Apply the update
  const updated = await fuelStation.findByIdAndUpdate(
    stationId,
    { $set: { fuels: fuelDetail } },
    { new: true, runValidators: true },
  );

  if (!updated) throw new Error("Station not found");

  // 4. Push the new stock to all drivers in real time (no page reload needed)
  emitStationStockUpdate(updated, "owner_update");

  return { station: updated, autoEntries };
};
