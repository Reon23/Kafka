import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
} from "react-native";
import { colors } from "../theme/colors";
import { usePayment } from "../contexts/PaymentContext"; 
import { useAuth } from "../contexts/AuthContext";
import { useMetrics } from "../contexts/MetricsContext"; 

export const SendMoneyScreen: React.FC = () => {
  const [amount, setAmount] = useState("");
  const [receiverMail, setReceiverMail] = useState("");
  const [predictedAction, setPredictedAction] = useState<string | null>(null);

  const { sendMoney, loading } = usePayment();
  const { user } = useAuth();
  const { recordInputFocus, recordInputBlur, recordAction } = useMetrics();

  // --- Handle send money ---
  const handleSend = async () => {
    if (!amount || !receiverMail) {
      return Alert.alert("Error", "Please enter both email and amount");
    }

    const numericAmount = parseFloat(amount);
    if (isNaN(numericAmount) || numericAmount <= 0) {
      return Alert.alert("Error", "Enter a valid amount greater than 0");
    }

    // ✅ Record action and get prediction from backend via MetricsContext
    recordAction("send_money");

    try {
      const response = await sendMoney({
        senderId: user.id,
        receiverEmail: receiverMail,
        amount: numericAmount,
      });

      if (response.error) {
        Alert.alert("Transaction Failed", response.error);
      } else {
        Alert.alert("Success", "Money sent successfully!");
        setAmount("");
        setReceiverMail("");
      }
    } catch (err) {
      console.error(err);
      Alert.alert("Error", "Something went wrong");
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Send Money</Text>

        <Text style={styles.label}>To</Text>
        <TextInput
          style={styles.input}
          value={receiverMail}
          onChangeText={setReceiverMail}
          placeholder="Email"
          placeholderTextColor={colors.coolGray}
          autoCapitalize="none"
          keyboardType="email-address"
          onFocus={recordInputFocus}
          onBlur={recordInputBlur}
        />

        <Text style={styles.label}>Amount</Text>
        <TextInput
          style={styles.input}
          placeholder="0.00"
          value={amount}
          onChangeText={setAmount}
          placeholderTextColor={colors.coolGray}
          keyboardType="decimal-pad"
          onFocus={recordInputFocus}
          onBlur={recordInputBlur}
        />

        <TouchableOpacity
          style={[styles.button, loading && { opacity: 0.7 }]}
          onPress={handleSend}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator size="small" color="#000" />
          ) : (
            <Text style={styles.buttonText}>Send</Text>
          )}
        </TouchableOpacity>

        {predictedAction && (
          <Text style={{ marginTop: 10, fontStyle: "italic", color: "#555" }}>
            Predicted next action: {predictedAction}
          </Text>
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 20 },
  card: {
    backgroundColor: colors.warmBeige,
    borderRadius: 16,
    padding: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  title: { fontSize: 24, color: colors.softBlue, fontFamily: "Lexend_700Bold", marginBottom: 16 },
  label: { fontSize: 14, color: "#000", fontFamily: "Lexend_700Bold", marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: colors.coolGray,
    borderRadius: 12,
    padding: 14,
    backgroundColor: colors.warmBeige,
    color: "#000",
    fontFamily: "Lexend_400Regular",
    marginBottom: 14,
  },
  button: { backgroundColor: colors.buttonPrimary, borderRadius: 12, padding: 16, alignItems: "center", marginTop: 8 },
  buttonText: { color: "#000", fontSize: 16, fontFamily: "Lexend_700Bold" },
});

