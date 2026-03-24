import React, { useState } from "react";
import { View, StyleSheet } from "react-native";
import { colors } from "../theme/colors";
import { LoginScreen } from "./LoginScreen";
import { RegisterScreen } from "./RegisterScreen";
import { NeurodivergentTestScreen } from "./NeurodivergentTestScreen";
import { TestResultsScreen } from "./TestResultsScreen";
import { useAuth } from "../contexts/AuthContext";

interface TestResult {
  category: string;
  score: number;
  maxScore: number;
}

export const AuthScreen: React.FC = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [showTest, setShowTest] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [testResults, setTestResults] = useState<TestResult[]>([]);
  const { completeTest, hasPendingRegistration } = useAuth();

  React.useEffect(() => {
    if (hasPendingRegistration && !showTest && !showResults) {
      setShowTest(true);
    }
  }, [hasPendingRegistration, showTest, showResults]);

  const switchToRegister = () => setIsLogin(false);
  const switchToLogin = () => setIsLogin(true);

  const handleRegistrationSuccess = () => {
    setShowTest(true);
  };

  const handleTestComplete = async (results: any) => {
    setTestResults(results.result); // Assuming results is an object with a result array
    setShowResults(true);
    await completeTest(results);
  };

  const handleContinueToApp = () => {
    setShowTest(false);
    setShowResults(false);
    setTestResults([]);
  };

  // --- ADD THIS BLOCK ---
  // This will now catch when showResults is true and render the results screen.
  // if (showResults) {
  //   return (
  //     <TestResultsScreen
  //       results={testResults}
  //       onContinue={handleContinueToApp}
  //     />
  //   );
  // }
  // --- END OF ADDED BLOCK ---

  if (showTest) {
    return <NeurodivergentTestScreen onComplete={handleTestComplete} />;
  }

  return (
    <View style={styles.container}>
      {isLogin ? (
        <LoginScreen onSwitchToRegister={switchToRegister} />
      ) : (
        <RegisterScreen
          onSwitchToLogin={switchToLogin}
          onRegistrationSuccess={handleRegistrationSuccess}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "transparent",
  },
});