import { Types } from "mongoose";
import Expense from "../Repository/expense";
import Sale from "../Repository/sale";
import fuelStation from "../Repository/fuelStation";
import { ExpenseCategory } from "../interface/financeInterface";

interface ExpenseInput {
  stationId: string;
  category: ExpenseCategory;
  amount: number;
  date?: string;
  title: string;
  note?: string;
}

interface SaleInput {
  stationId: string;
  date?: string;
  fuelType: string;
  litersSold?: number;
  sellingPricePerLiter?: number;
  costPricePerLiter?: number;
  totalRevenue?: number;
  totalCost?: number;
  note?: string;
}

/**
 * Validates that a station exists and belongs to the specified owner.
 */
const verifyStationOwnership = async (
  stationId: string,
  ownerId: Types.ObjectId,
) => {
  const station = await fuelStation.findOne({
    _id: new Types.ObjectId(stationId),
    owner: ownerId,
  });
  if (!station) {
    throw new Error(
      "Station not found or you do not have permission to manage this station",
    );
  }
  return station;
};

// ==================== EXPENSES ====================

export const addExpenseService = async (
  ownerId: Types.ObjectId,
  data: ExpenseInput,
) => {
  if (!data.stationId || !data.amount || !data.title) {
    throw new Error("stationId, amount, and title are required for an expense");
  }

  await verifyStationOwnership(data.stationId, ownerId);

  const expenseDate = data.date ? new Date(data.date) : new Date();

  const newExpense = new Expense({
    owner: ownerId,
    station: new Types.ObjectId(data.stationId),
    category: data.category || "Other",
    amount: Number(data.amount),
    date: expenseDate,
    title: data.title.trim(),
    note: data.note?.trim(),
  });

  return await newExpense.save();
};

export const getExpensesService = async (
  ownerId: Types.ObjectId,
  stationId?: string,
  startDate?: string,
  endDate?: string,
) => {
  const query: any = { owner: ownerId };

  if (stationId) {
    query.station = new Types.ObjectId(stationId);
  }

  if (startDate && endDate) {
    query.date = {
      $gte: new Date(startDate),
      $lte: new Date(endDate),
    };
  }

  return await Expense.find(query)
    .populate("station", "stationName stationAddress")
    .sort({ date: -1 });
};

export const deleteExpenseService = async (
  ownerId: Types.ObjectId,
  expenseId: string,
) => {
  const deleted = await Expense.findOneAndDelete({
    _id: new Types.ObjectId(expenseId),
    owner: ownerId,
  });

  if (!deleted) {
    throw new Error("Expense not found or unauthorized");
  }
  return deleted;
};

// ==================== SALES & REVENUE ====================

export const addSaleService = async (
  ownerId: Types.ObjectId,
  data: SaleInput,
) => {
  if (!data.stationId || !data.fuelType) {
    throw new Error("stationId and fuelType are required for a sales entry");
  }

  await verifyStationOwnership(data.stationId, ownerId);

  const saleDate = data.date ? new Date(data.date) : new Date();
  const liters = Number(data.litersSold) || 0;
  const sellingPrice = Number(data.sellingPricePerLiter) || 0;
  const costPrice = Number(data.costPricePerLiter) || 0;

  // Compute revenue and cost if not explicitly passed
  const totalRevenue =
    data.totalRevenue !== undefined && data.totalRevenue !== null
      ? Number(data.totalRevenue)
      : liters * sellingPrice;

  const totalCost =
    data.totalCost !== undefined && data.totalCost !== null
      ? Number(data.totalCost)
      : liters * costPrice;

  const newSale = new Sale({
    owner: ownerId,
    station: new Types.ObjectId(data.stationId),
    date: saleDate,
    fuelType: data.fuelType.trim(),
    litersSold: liters,
    sellingPricePerLiter: sellingPrice,
    costPricePerLiter: costPrice,
    totalRevenue,
    totalCost,
    note: data.note?.trim(),
  });

  return await newSale.save();
};

export const getSalesService = async (
  ownerId: Types.ObjectId,
  stationId?: string,
  startDate?: string,
  endDate?: string,
) => {
  const query: any = { owner: ownerId };

  if (stationId) {
    query.station = new Types.ObjectId(stationId);
  }

  if (startDate && endDate) {
    query.date = {
      $gte: new Date(startDate),
      $lte: new Date(endDate),
    };
  }

  return await Sale.find(query)
    .populate("station", "stationName stationAddress")
    .sort({ date: -1 });
};

export const deleteSaleService = async (
  ownerId: Types.ObjectId,
  saleId: string,
) => {
  const deleted = await Sale.findOneAndDelete({
    _id: new Types.ObjectId(saleId),
    owner: ownerId,
  });

  if (!deleted) {
    throw new Error("Sales record not found or unauthorized");
  }
  return deleted;
};

// ==================== PROFIT & LOSS ANALYTICS ====================

export const getProfitLossSummaryService = async (
  ownerId: Types.ObjectId,
  stationId?: string,
  period: "daily" | "monthly" | "all" = "daily",
  dateString?: string,
) => {
  const baseDate = dateString ? new Date(dateString) : new Date();

  let start: Date | null = null;
  let end: Date | null = null;

  if (period === "daily") {
    start = new Date(baseDate);
    start.setHours(0, 0, 0, 0);

    end = new Date(baseDate);
    end.setHours(23, 59, 59, 999);
  } else if (period === "monthly") {
    start = new Date(baseDate.getFullYear(), baseDate.getMonth(), 1, 0, 0, 0);
    end = new Date(
      baseDate.getFullYear(),
      baseDate.getMonth() + 1,
      0,
      23,
      59,
      59,
      999,
    );
  }

  const query: any = { owner: ownerId };
  if (stationId && stationId !== "all") {
    query.station = new Types.ObjectId(stationId);
  }
  if (start && end) {
    query.date = { $gte: start, $lte: end };
  }

  const [sales, expenses, ownerStations] = await Promise.all([
    Sale.find(query).populate("station", "stationName").sort({ date: 1 }),
    Expense.find(query).populate("station", "stationName").sort({ date: 1 }),
    fuelStation.find({ owner: ownerId }).select("stationName stationAddress"),
  ]);

  // Totals
  const totalRevenue = sales.reduce((acc, s) => acc + (s.totalRevenue || 0), 0);
  const totalFuelCost = sales.reduce((acc, s) => acc + (s.totalCost || 0), 0);
  const totalExpenses = expenses.reduce((acc, e) => acc + (e.amount || 0), 0);
  const totalLitersSold = sales.reduce(
    (acc, s) => acc + (s.litersSold || 0),
    0,
  );

  const grossProfit = totalRevenue - totalFuelCost;
  const netProfitLoss = grossProfit - totalExpenses;
  const status = netProfitLoss >= 0 ? "PROFIT" : "LOSS";
  const profitMargin =
    totalRevenue > 0
      ? Number(((netProfitLoss / totalRevenue) * 100).toFixed(1))
      : 0;

  // Breakdown by Expense Category
  const expenseBreakdown: Record<string, number> = {};
  for (const exp of expenses) {
    const cat = exp.category || "Other";
    expenseBreakdown[cat] = (expenseBreakdown[cat] || 0) + exp.amount;
  }

  // Breakdown by Fuel Type
  const fuelSalesBreakdown: Record<
    string,
    { liters: number; revenue: number; cost: number; profit: number }
  > = {};
  for (const sale of sales) {
    const f = sale.fuelType || "Other";
    if (!fuelSalesBreakdown[f]) {
      fuelSalesBreakdown[f] = { liters: 0, revenue: 0, cost: 0, profit: 0 };
    }
    fuelSalesBreakdown[f].liters += sale.litersSold || 0;
    fuelSalesBreakdown[f].revenue += sale.totalRevenue || 0;
    fuelSalesBreakdown[f].cost += sale.totalCost || 0;
    fuelSalesBreakdown[f].profit +=
      (sale.totalRevenue || 0) - (sale.totalCost || 0);
  }

  return {
    period,
    dateRange: {
      start: start ? start.toISOString() : null,
      end: end ? end.toISOString() : null,
    },
    stationId: stationId || "all",
    stations: ownerStations,
    metrics: {
      totalRevenue,
      totalFuelCost,
      totalExpenses,
      grossProfit,
      netProfitLoss,
      status,
      profitMargin,
      totalLitersSold,
      salesCount: sales.length,
      expensesCount: expenses.length,
    },
    expenseBreakdown,
    fuelSalesBreakdown,
    recentSales: sales.slice(-20).reverse(),
    recentExpenses: expenses.slice(-20).reverse(),
  };
};
