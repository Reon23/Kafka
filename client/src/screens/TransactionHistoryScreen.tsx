import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
} from "react-native";
import { colors } from "../theme/colors";
import { usePayment } from "../contexts/PaymentContext";
import { useAuth } from "../contexts/AuthContext";

export const TransactionHistoryScreen: React.FC = () => {
  const [latestTransactions, setLatestTransactions] = useState([]);
  const { transactions, fetchTransactions, loading } = usePayment();
  const { user } = useAuth();

  useEffect(() => {
    if (user?.id) fetchTransactions(user.id);
  }, [user?.id]);

  useEffect(() => {
    if (transactions) setLatestTransactions(transactions);
  }, [transactions]);

  if (loading) {
    return (
      <View
        style={[
          styles.container,
          { justifyContent: "center", alignItems: "center" },
        ]}
      >
        <ActivityIndicator size="large" color={colors.softBlue} />
      </View>
    );
  }

  const renderTransaction = ({ item }) => {
    const date = item.createdAt.split("T")[0]; // extract date only
    const isDebit = item.type === "debit";

    return (
      <View style={styles.row}>
        <View>
          <Text style={styles.rowTitle}>{item.message}</Text>
          <Text style={styles.rowMeta}>{date}</Text>
        </View>
        <Text style={[styles.rowAmount, { color: isDebit ? "red" : "green" }]}>
          {isDebit ? "-" : "+"}₹{item.message.match(/\d+/)[0]}
        </Text>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Transactions</Text>
      <FlatList
        data={latestTransactions}
        keyExtractor={(i) => i.id.toString()}
        contentContainerStyle={{ paddingBottom: 24 }}
        renderItem={renderTransaction}
        ListEmptyComponent={
          <Text style={{ textAlign: "center", marginTop: 20, color: "#555" }}>
            No transactions found.
          </Text>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
  },
  title: {
    fontSize: 24,
    color: colors.softBlue,
    fontFamily: "Lexend_700Bold",
    marginBottom: 12,
  },
  row: {
    backgroundColor: colors.warmBeige,
    borderRadius: 12,
    padding: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  rowTitle: {
    fontSize: 16,
    color: "#000",
    fontFamily: "Lexend_700Bold",
  },
  rowMeta: {
    fontSize: 12,
    color: "#000",
    fontFamily: "Lexend_400Regular",
  },
  rowAmount: {
    fontSize: 16,
    fontFamily: "Lexend_700Bold",
  },
});
