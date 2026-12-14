import { Router } from "express";
import {
  addExpense,
  addSale,
  deleteExpense,
  deleteSale,
  getExpenses,
  getProfitLossSummary,
  getSales,
} from "../controller/financeController";
import { authenticate } from "../middlewares/authMiddleware";
import { roleAuthenticate } from "../middlewares/rolebaseAuthetication";

const financeRouter = Router();

financeRouter.post(
  "/finance/expense",
  authenticate,
  roleAuthenticate("owner", "admin"),
  addExpense,
);

financeRouter.get(
  "/finance/expenses",
  authenticate,
  roleAuthenticate("owner", "admin"),
  getExpenses,
);

financeRouter.delete(
  "/finance/expense/:id",
  authenticate,
  roleAuthenticate("owner", "admin"),
  deleteExpense,
);

financeRouter.post(
  "/finance/sale",
  authenticate,
  roleAuthenticate("owner", "admin"),
  addSale,
);

financeRouter.get(
  "/finance/sales",
  authenticate,
  roleAuthenticate("owner", "admin"),
  getSales,
);

financeRouter.delete(
  "/finance/sale/:id",
  authenticate,
  roleAuthenticate("owner", "admin"),
  deleteSale,
);

financeRouter.get(
  "/finance/profit-loss",
  authenticate,
  roleAuthenticate("owner", "admin"),
  getProfitLossSummary,
);

export default financeRouter;
