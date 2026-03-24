import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from "react";
import axios from "axios";

// Types
interface Transaction {
  id: number;
  type: string;
  message: string;
  createdAt: string;
}

interface PaymentContextType {
  balance: number;
  transactions: Transaction[];
  loading: boolean;
  error: string | null;
  fetchBalance: (userId: number) => Promise<void>;
  fetchTransactions: (userId: number) => Promise<void>;
  sendMoney: (data: {
    senderId: number;
    receiverEmail: string;
    amount: number;
  }) => Promise<any>;
}

const PaymentContext = createContext<PaymentContextType | undefined>(undefined);

// Hook
export const usePayment = () => {
  const context = useContext(PaymentContext);
  if (!context)
    throw new Error("usePayment must be used within a PaymentProvider");
  return context;
};

interface PaymentProviderProps {
  children: ReactNode;
}

export const PaymentProvider: React.FC<PaymentProviderProps> = ({
  children,
}) => {
  const [balance, setBalance] = useState<number>(0);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch user balance
  const fetchBalance = async (userId: number) => {
    console.log(userId);
    try {
      setLoading(true);
      const res = await axios.post("http://10.72.3.229:3000/api/balance", {
        userId,
      });
      setBalance(res.data.balance);
    } catch (err) {
      console.error("Error fetching balance:", err);
      setError("Failed to fetch balance");
    } finally {
      setLoading(false);
    }
  };

  // Fetch transaction history
  const fetchTransactions = async (userId: number) => {
    try {
      setLoading(true);
      const res = await axios.post("http://10.72.3.229:3000/api/transactions", {
        userId,
      });
      setTransactions(res.data.transactions);
    } catch (err) {
      console.error("Error fetching transactions:", err);
      setError("Failed to fetch transactions");
    } finally {
      setLoading(false);
    }
  };

  // Send money
  const sendMoney = async (data: {
    senderId: number;
    receiverEmail: string;
    amount: number;
  }) => {
    try {
      setLoading(true);
      const res = await axios.post("http://10.72.3.229:3000/api/send", data);

      if (res.data.message) {
        // Refresh balance and transactions after sending
        console.log("Payment success");
      }

      return res.data;
    } catch (err: any) {
      console.error("Error sending money:", err);
      setError(err.response?.data?.error || "Failed to send money");
      return { error: err.response?.data?.error || "Failed to send money" };
    } finally {
      setLoading(false);
    }
  };

  const value: PaymentContextType = {
    balance,
    transactions,
    loading,
    error,
    fetchBalance,
    fetchTransactions,
    sendMoney,
  };

  return (
    <PaymentContext.Provider value={value}>{children}</PaymentContext.Provider>
  );
};
