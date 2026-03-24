import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ActivityIndicator } from "react-native";
import { colors } from "../theme/colors";
import { usePayment } from "../contexts/PaymentContext";
import { useAuth } from "../contexts/AuthContext";

export const BalanceScreen: React.FC = () => {
  const [currentBalance, setCurrentBalance] = useState<number>(0);
  const { balance, fetchBalance, loading } = usePayment();
  const { user } = useAuth();

  useEffect(() => {
    if (user?.id) {
      fetchBalance(parseInt(user.id));
    }
  }, [user]);

  useEffect(() => {
    if (balance !== undefined && balance !== null) {
      setCurrentBalance(balance);
    }
  }, [balance]);

  return (
    <View style={styles.container}>
      {loading ? (
        <ActivityIndicator size="large" color={colors.softBlue} />
      ) : (
        <View style={styles.card}>
          <Text style={styles.title}>Wallet Balance</Text>
          <Text style={styles.amount}>${currentBalance.toFixed(2)}</Text>
          <Text style={styles.meta}>User ID: {user?.id ?? "N/A"}</Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", alignItems: "center", padding: 20, backgroundColor: "#fff" },
  card: {
    backgroundColor: colors.warmBeige,
    borderRadius: 16,
    padding: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    alignItems: "center",
    width: "90%",
  },
  title: {
    fontSize: 20,
    color: colors.softBlue,
    fontFamily: "Lexend_700Bold",
  },
  amount: {
    fontSize: 36,
    color: "#000",
    fontFamily: "Lexend_700Bold",
    marginVertical: 10,
  },
  meta: {
    fontSize: 14,
    color: "#555",
    fontFamily: "Lexend_400Regular",
  },
});
