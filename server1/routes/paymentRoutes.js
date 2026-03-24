import express from "express";
import {
  getBalance,
  getTransactionHistory,
  sendMoney,
} from "../controllers/paymentController.js";

const router = express.Router();

router.post("/send", sendMoney);
router.post("/balance", getBalance);
router.post("/transactions", getTransactionHistory);

export default router;
