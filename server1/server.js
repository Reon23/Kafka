import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import authRoutes from "./routes/authRoutes.js";
import formRoutes from "./routes/formRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";

import { sessionMiddleware } from "./middlewares/session.js";
import { prisma } from "./db.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(
  cors({
    origin: "*", // frontend origin
    credentials: true, // allow cookies
  }),
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Session middleware
app.use(sessionMiddleware);

// Routes
app.use("/api", authRoutes);
app.use("/api", formRoutes);
app.use("/api", paymentRoutes);

// Database status
app.get("/health", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "OK", message: "Connected to Neon" });
  } catch (err) {
    res.status(500).json({ status: "Error", message: err.message });
  }
});

// Server status
app.listen(PORT, () =>
  console.log(`Server running on http://localhost:${PORT}`),
);
