import React, { useEffect } from "react";
import { StatusBar } from "expo-status-bar";
import { View, ActivityIndicator, StyleSheet } from "react-native";
import {
  useFonts,
  Lexend_400Regular,
  Lexend_700Bold,
} from "@expo-google-fonts/lexend";
import { AuthProvider, useAuth } from "./src/contexts/AuthContext";
import { AuthScreen } from "./src/screens/AuthScreen";
import { NeurodivergentTestScreen } from "./src/screens/NeurodivergentTestScreen";
import { colors } from "./src/theme/colors";
import { LinearGradient } from "expo-linear-gradient";
import { NavigationContainer } from "@react-navigation/native";
import { AppNavigator } from "./src/navigation/AppNavigator";
import { PaymentProvider } from "./src/contexts/PaymentContext";
import { MetricsProvider } from "./src/contexts/MetricsContext";

const AppContent: React.FC = () => {
  const { user, isLoading, hasPendingRegistration } = useAuth();

  // Debug logging
  useEffect(() => {
    console.log("╔═══════════════════════════════════════╗");
    console.log("║      APP ROUTING DEBUG INFO          ║");
    console.log("╠═══════════════════════════════════════╣");
    console.log(`║ User: ${(user?.email || "None").padEnd(30)}║`);
    console.log(`║ Is Loading: ${String(isLoading).padEnd(26)}║`);
    console.log(`║ Has Pending: ${String(hasPendingRegistration).padEnd(25)}║`);
    console.log(`║ Survey Done: ${String(user?.hasCompletedSurvey || false).padEnd(25)}║`);
    console.log("╚═══════════════════════════════════════╝");
    
    if (!user) {
      console.log("→ Rendering: AuthScreen (Login/Register)");
    } else if (hasPendingRegistration) {
      console.log("→ Rendering: NeurodivergentTestScreen (Survey Required)");
    } else {
      console.log("→ Rendering: AppNavigator (Main App)");
    }
  }, [user, isLoading, hasPendingRegistration]);

  // Loading state
  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.mutedTeal} />
      </View>
    );
  }

  // No user - show auth screen (login/register)
  if (!user) {
    return <AuthScreen />;
  }

  // 🎯 NEW: User exists but needs to complete survey
  if (hasPendingRegistration) {
    return (
      <NeurodivergentTestScreen
        onComplete={(result) => {
          console.log("✅ Survey completed!", result);
          // completeTest in AuthContext handles the rest
        }}
      />
    );
  }

  // User exists and completed survey - show main app
  return (
    <NavigationContainer>
      <AppNavigator />
    </NavigationContainer>
  );
};

export default function App() {
  const [fontsLoaded] = useFonts({
    Lexend_400Regular,
    Lexend_700Bold,
  });

  if (!fontsLoaded) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.mutedTeal} />
      </View>
    );
  }

  return (
    <PaymentProvider>
      <AuthProvider>
        <MetricsProvider>
          <LinearGradient
            colors={[colors.gradientStart, colors.gradientEnd]}
            style={{ flex: 1 }}
          >
            <AppContent />
          </LinearGradient>
          <StatusBar style="auto" />
        </MetricsProvider>
      </AuthProvider>
    </PaymentProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.warmBeige,
  },
});
