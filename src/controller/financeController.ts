import { Response } from "express";
import { Types } from "mongoose";
import { AuthRequest } from "../middlewares/authMiddleware";
import {
  addExpenseService,
  addSaleService,
  deleteExpenseService,
  deleteSaleService,
  getExpensesService,
  getProfitLossSummaryService,
  getSalesService,
} from "../service/financeService";

export const addExpense = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized user" });
    }

    const savedExpense = await addExpenseService(
      new Types.ObjectId(userId),
      req.body,
    );

    return res.status(201).json({
      success: true,
      message: "Expense recorded successfully",
      expense: savedExpense,
    });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to record expense",
    });
  }
};

export const getExpenses = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized user" });
    }

    const { stationId, startDate, endDate } = req.query;

    const expenses = await getExpensesService(
      new Types.ObjectId(userId),
      stationId as string,
      startDate as string,
      endDate as string,
    );

    return res.status(200).json({
      success: true,
      expenses,
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to load expenses",
    });
  }
};

export const deleteExpense = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId;
    const expenseId = String(req.params.id || "");

    if (!userId || !expenseId) {
      return res.status(400).json({ message: "User ID and Expense ID are required" });
    }

    await deleteExpenseService(new Types.ObjectId(userId), expenseId);

    return res.status(200).json({
      success: true,
      message: "Expense deleted successfully",
    });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to delete expense",
    });
  }
};

export const addSale = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized user" });
    }

    const savedSale = await addSaleService(
      new Types.ObjectId(userId),
      req.body,
    );

    return res.status(201).json({
      success: true,
      message: "Sales record added successfully",
      sale: savedSale,
    });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to add sales record",
    });
  }
};

export const getSales = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized user" });
    }

    const { stationId, startDate, endDate } = req.query;

    const sales = await getSalesService(
      new Types.ObjectId(userId),
      stationId as string,
      startDate as string,
      endDate as string,
    );

    return res.status(200).json({
      success: true,
      sales,
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to load sales",
    });
  }
};

export const deleteSale = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId;
    const saleId = String(req.params.id || "");

    if (!userId || !saleId) {
      return res.status(400).json({ message: "User ID and Sale ID are required" });
    }

    await deleteSaleService(new Types.ObjectId(userId), saleId);

    return res.status(200).json({
      success: true,
      message: "Sales record deleted successfully",
    });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to delete sales record",
    });
  }
};

export const getProfitLossSummary = async (
  req: AuthRequest,
  res: Response,
) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized user" });
    }

    const { stationId, period, date } = req.query;

    const summary = await getProfitLossSummaryService(
      new Types.ObjectId(userId),
      stationId as string,
      (period as any) || "daily",
      date as string,
    );

    return res.status(200).json({
      success: true,
      summary,
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to calculate profit & loss summary",
    });
  }
};
