import { Response } from "express";
import { AuthRequest } from "../middlewares/authMiddleware";
import { UpdateFuelDetailsService } from "../service/fuelService";
import { Types } from "mongoose";

export const UpdateFuelDetails = async (req: AuthRequest, res: Response) => {
  try {
    const stationId = req.params.stationId as string;
    const userId = req.userId;
    const { fuels } = req.body;

    if (!userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const { station, autoEntries } = await UpdateFuelDetailsService(
      stationId,
      new Types.ObjectId(userId),
      fuels,
    );

    return res.status(200).json({
      message: "Fuel details updated successfully",
      station,
      autoEntries,  // tells frontend what was auto-recorded in finance
    });
  } catch (error) {
    console.log(error);
    const message = error instanceof Error ? error.message : "Something went wrong";
    return res.status(404).json({ success: false, message });
  }
};
