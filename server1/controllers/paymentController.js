import { prisma } from "../db.js";

export const sendMoney = async (req, res) => {
  try {
    const { senderId, receiverEmail, amount } = req.body;

    if (!senderId || !receiverEmail || !amount) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    const sender = await prisma.user.findUnique({ where: { id: senderId } });
    const receiver = await prisma.user.findUnique({
      where: { email: receiverEmail },
    });

    if (!sender || !receiver) {
      return res.status(404).json({ error: "Sender or receiver not found" });
    }

    if (sender.id === receiver.id) {
      return res.status(400).json({ error: "Cannot send money to yourself" });
    }

    if (sender.balance < amount) {
      return res.status(400).json({ error: "Insufficient balance" });
    }

    // Atomic transaction
    await prisma.$transaction([
      // Deduct from sender
      prisma.user.update({
        where: { id: senderId },
        data: { balance: { decrement: amount } },
      }),
      // Credit receiver
      prisma.user.update({
        where: { email: receiverEmail },
        data: { balance: { increment: amount } },
      }),
      // Record sender transaction (debit)
      prisma.transaction.create({
        data: {
          userId: sender.id,
          type: "debit",
          message: `Sent ₹${amount} to ${receiver.name}`,
        },
      }),
      // Record receiver transaction (credit)
      prisma.transaction.create({
        data: {
          userId: receiver.id,
          type: "credit",
          message: `Received ₹${amount} from ${sender.name}`,
        },
      }),
    ]);

    res.json({ message: "Transaction successful" });
  } catch (error) {
    console.error("Error sending money:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
};

export const getBalance = async (req, res) => {
  try {
    const { userId } = req.body; // destructure id from body

    if (!userId) {
      return res.status(400).json({ error: "User ID is required" });
    }

    const user = await prisma.user.findUnique({
      where: { id: Number(userId) }, // ensure it's a number
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    res.status(200).json({ balance: user.balance });
  } catch (error) {
    console.error("Error fetching balance:", error);
    res.status(500).json({ error: "Failed to fetch balance" });
  }
};

export const getTransactionHistory = async (req, res) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ error: "User ID is required" });
    }

    const transactions = await prisma.transaction.findMany({
      where: { userId: Number(userId) },
      orderBy: { createdAt: "desc" },
      take: 20,
    });

    res.status(200).json({ transactions });
  } catch (error) {
    console.error("Error fetching transaction history:", error);
    res.status(500).json({ error: "Failed to fetch transaction history" });
  }
};
