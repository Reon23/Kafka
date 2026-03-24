import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ScrollView,
  Alert,
} from "react-native";
import axios from "axios";
import { colors } from "../theme/colors";
import { useAuth } from "../contexts/AuthContext";
import { useMetrics } from "../contexts/MetricsContext";

const API_BASE_URL = "http://10.72.3.229:8000";

// State dimension labels for clarity
const STATE_LABELS = [
  "abandonment_rate",
  "hesitation_time",
  "dwell_time",
  "task_switch_rate",
  "error_rate",
  "completion_time",
  "navigation_depth",
  "backtrack_count",
  "help_requests",
  "session_duration",
  "focus_score",
  "frustration_indicator",
  "engagement_level",
];

interface NeurodivergentTestScreenProps {
  onComplete: (result: any) => void;
}

export const NeurodivergentTestScreen: React.FC<NeurodivergentTestScreenProps> = ({
  onComplete,
}) => {
  const [step, setStep] = useState<"askNeuro" | "askDisease" | "questions" | "done">("askNeuro");
  const [disease, setDisease] = useState("");
  const [answers, setAnswers] = useState<number[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { user, completeTest } = useAuth(); // 🎯 Get completeTest from AuthContext
  const { setInitialSurveyState } = useMetrics();

  // -----------------------------
  // Helper: Print State Matrix
  // -----------------------------
  const printStateMatrix = (state13: number[], source: string) => {
    const separator = "=".repeat(80);
    const divider = "-".repeat(80);
    
    console.log("\n" + separator);
    console.log(`🎯 INITIAL STATE MATRIX - ${source}`);
    console.log(separator);
    console.log(`User ID: ${user?.id || "unknown"}`);
    console.log(`Timestamp: ${new Date().toISOString()}`);
    console.log(`State Dimension: ${state13.length}D\n`);

    console.log("📊 State Vector (Normalized 0-1):");
    console.log(divider);
    console.log("Index    Dimension                 Value      Description");
    console.log(divider);

    state13.forEach((value, index) => {
      const label = STATE_LABELS[index] || `unknown_${index}`;
      let description = "";

      if (value < 0.3) description = "Low";
      else if (value < 0.6) description = "Medium";
      else description = "High";

      const indexStr = `[${index}]`.padEnd(9);
      const labelStr = label.padEnd(26);
      const valueStr = value.toFixed(4).padEnd(11);
      
      console.log(`${indexStr}${labelStr}${valueStr}${description}`);
    });

    const cognitiveLoad = (
      state13[0] * 0.3 +
      state13[3] * 0.3 +
      state13[4] * 0.2 +
      state13[11] * 0.2
    );

    console.log("\n" + divider);
    console.log("🧠 Cognitive Load Analysis:");
    console.log(divider);
    console.log(`Cognitive Load Score: ${cognitiveLoad.toFixed(4)}`);
    
    const category = cognitiveLoad < 0.3 ? "Strong" : cognitiveLoad < 0.6 ? "Medium" : "Weak";
    console.log(`User Category: ${category}`);

    console.log("\n📋 Raw State Vector (copy for debugging):");
    console.log(`[${state13.map(v => v.toFixed(4)).join(", ")}]`);
    console.log("\n" + separator + "\n");
  };

  // -----------------------------
  // Helper: Send initial state to backend
  // -----------------------------
  const sendInitialState = async (state13: number[], source: string) => {
    try {
      printStateMatrix(state13, source);
      setInitialSurveyState(state13);

      if (user?.id) {
        console.log(`📤 Sending initial state to backend for user ${user.id}...`);
        const response = await postInitialState(user.id, state13);
        
        if (response) {
          console.log("✅ Backend Response:");
          console.log(JSON.stringify(response, null, 2));
          return response;
        } else {
          console.warn("⚠️ Backend returned no response");
        }
      } else {
        console.error("❌ No user ID found, cannot send initial state");
        Alert.alert("Error", "User not authenticated. Please log in again.");
      }
    } catch (e) {
      console.error("❌ Failed to store initial state:", e);
      Alert.alert("Error", "Failed to save your responses. Please try again.");
    }
    return null;
  };

  // Questions
  const questions = [
    "Do you find it difficult to focus on tasks for a long time?",
    "Do you prefer routines and find changes stressful?",
    "Do you find social situations challenging?",
    "Do you get easily distracted by noises or lights?",
    "Do you often hyperfocus on topics of interest?",
    "Do you find it difficult to organize or plan tasks?",
    "Do you experience sensory overload in busy environments?",
    "Do you struggle with time management or forgetfulness?",
    "Do you find it easier to express yourself in writing than speaking?",
    "Do you sometimes misunderstand social cues or tone of voice?",
  ];

  // Map answers to state vector
  const mapAnswersToState = (answers: number[]): number[] => {
    const normalize = (val: number) => Math.max(0, Math.min(1, (val - 1) / 4));
    const normalized = answers.map(normalize);

    const state13 = [
      normalized[0], // abandonment_rate
      normalized[5], // hesitation_time
      normalized[4], // dwell_time
      normalized[3], // task_switch_rate
      normalized[9], // error_rate
      normalized[7], // completion_time
      normalized[1], // navigation_depth
      normalized[5], // backtrack_count
      (normalized[2] + normalized[8]) / 2, // help_requests
      1 - normalized[6], // session_duration
      1 - normalized[0], // focus_score
      normalized[6], // frustration_indicator
      1 - normalized[2], // engagement_level
    ];

    return state13;
  };

  // Handle neurodivergent answer
  const handleNeuroAnswer = (isNeurodivergent: boolean) => {
    console.log(`\n👤 User indicated ${isNeurodivergent ? "IS" : "IS NOT"} neurodivergent`);
    if (isNeurodivergent) {
      setStep("askDisease");
    } else {
      setStep("questions");
    }
  };

  // 🎯 FIXED: Handle disease submission
  const handleDiseaseSubmit = async () => {
    if (!disease.trim()) {
      Alert.alert("Error", "Please specify your condition");
      return;
    }

    if (isSubmitting) return; // Prevent double submission
    setIsSubmitting(true);

    console.log(`\n🏥 User reported condition: ${disease}`);
    console.log("⚙️ Using default neutral state (all 0.5) for known condition");

    try {
      // Show "Thank you" screen immediately
      setStep("done");

      // Use neutral state for known neurodivergent conditions
      const initial13 = Array(13).fill(0.5) as number[];
      
      // Send to RL backend
      await sendInitialState(initial13, `Neurodivergent (${disease})`);
      
      // 🎯 Call completeTest from AuthContext
      console.log("✅ Calling completeTest with neurodivergent data...");
      await completeTest({
        isDivergent: true,
        condition: disease,
      });
      
      console.log("✅ completeTest finished, app should redirect now");
      
      // Call the onComplete callback as well (for compatibility)
      onComplete({
        isDivergent: true,
        condition: disease,
      });
    } catch (error) {
      console.error("❌ Error submitting disease:", error);
      Alert.alert("Error", "Failed to submit. Please try again.");
      setStep("askDisease"); // Go back to allow retry
    } finally {
      setIsSubmitting(false);
    }
  };

  // 🎯 FIXED: Handle answer submission
  const handleAnswer = async (score: number) => {
    console.log(`\n✍️ Question ${currentQuestion + 1}: User answered ${score}/5`);
    
    const updated = [...answers, score];
    
    if (currentQuestion + 1 < questions.length) {
      setAnswers(updated);
      setCurrentQuestion(currentQuestion + 1);
    } else {
      if (isSubmitting) return; // Prevent double submission
      setIsSubmitting(true);

      console.log("\n📝 All questions completed. Processing responses...");
      
      try {
        // Show "Thank you" screen immediately
        setStep("done");

        // Build detailed result object
        const result = {
          focus_on_task_ability: updated[0],
          prefer_routines: updated[1],
          social_level: updated[2],
          easily_distracted: updated[3],
          hyperfocus_on_interest: updated[4],
          plan_difficulty: updated[5],
          sensory_overload: updated[6],
          forgetfulness: updated[7],
          prefer_speaking: updated[8],
          understand_social_cues: updated[9],
        };

        console.log("\n📊 Survey Results:", JSON.stringify(result, null, 2));

        // Map answers to proper 13D state vector
        const state13 = mapAnswersToState(updated);
        
        // Send to RL backend
        await sendInitialState(state13, "Survey Responses");
        
        // 🎯 Call completeTest from AuthContext
        console.log("✅ Calling completeTest with survey data...");
        await completeTest({
          isDivergent: false,
          result: result,
        });
        
        console.log("✅ completeTest finished, app should redirect now");
        
        // Call the onComplete callback as well (for compatibility)
        onComplete({
          isDivergent: false,
          result: result,
        });
      } catch (error) {
        console.error("❌ Error submitting survey:", error);
        Alert.alert("Error", "Failed to submit. Please try again.");
        setStep("questions"); // Go back to allow retry
        setCurrentQuestion(questions.length - 1); // Go to last question
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  // Render
  if (step === "done") {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>✅ Thank you!</Text>
        <Text style={styles.subtitle}>Your responses have been recorded.</Text>
        <Text style={styles.subtitle}>Setting up your personalized experience...</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {step === "askNeuro" && (
        <View>
          <Text style={styles.title}>Are you neurodivergent?</Text>
          <Text style={styles.helpText}>
            This helps us personalize the app for your needs
          </Text>
          <View style={styles.buttonRow}>
            <TouchableOpacity 
              style={[styles.button, styles.yesButton]} 
              onPress={() => handleNeuroAnswer(true)}
            >
              <Text style={styles.buttonText}>Yes</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.button, styles.noButton]} 
              onPress={() => handleNeuroAnswer(false)}
            >
              <Text style={styles.buttonText}>No</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {step === "askDisease" && (
        <View>
          <Text style={styles.title}>Which condition do you have?</Text>
          <Text style={styles.helpText}>
            e.g., ADHD, Autism, Dyslexia, Dyscalculia
          </Text>
          <TextInput
            style={[styles.input, { marginTop: 20 }]}
            placeholder="Enter your condition"
            placeholderTextColor={colors.coolGray}
            value={disease}
            onChangeText={setDisease}
            editable={!isSubmitting}
          />
          <TouchableOpacity 
            style={[styles.button, { marginTop: 20, opacity: isSubmitting ? 0.5 : 1 }]} 
            onPress={handleDiseaseSubmit}
            disabled={isSubmitting}
          >
            <Text style={styles.buttonText}>
              {isSubmitting ? "Submitting..." : "Submit"}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {step === "questions" && (
        <View>
          <View style={styles.progressContainer}>
            <Text style={styles.progressText}>
              Question {currentQuestion + 1} of {questions.length}
            </Text>
            <View style={styles.progressBar}>
              <View 
                style={[
                  styles.progressFill, 
                  { width: `${((currentQuestion + 1) / questions.length) * 100}%` }
                ]} 
              />
            </View>
          </View>
          
          <Text style={styles.question}>{questions[currentQuestion]}</Text>
          
          <View style={styles.answerButtons}>
            {[1, 2, 3, 4, 5].map((score) => (
              <TouchableOpacity
                key={score}
                style={[styles.answerButton, { opacity: isSubmitting ? 0.5 : 1 }]}
                onPress={() => handleAnswer(score)}
                disabled={isSubmitting}
              >
                <Text style={styles.answerText}>{score}</Text>
              </TouchableOpacity>
            ))}
          </View>
          
          <Text style={styles.scaleLabel}>1 = Never | 5 = Always</Text>
        </View>
      )}
    </ScrollView>
  );
};

// Helper function - Send initial state to backend
async function postInitialState(userId: string, state13: number[]) {
  try {
    console.log("\n📡 Preparing request to /init_user_state endpoint:");
    console.log(`   User ID: ${userId}`);
    
    const payload = {
      user_id: String(userId),
      state: state13,
      mode: "rl",
      manual_action: null,
      metrics: { 
        survey_seed: 1,
        is_initial_state: true,
        timestamp: new Date().toISOString()
      },
    };

    let response;
    try {
      response = await axios.post(
        `${API_BASE_URL}/init_user_state`,
        payload,
        { 
          timeout: 15000,
          headers: { 'Content-Type': 'application/json' }
        }
      );
      console.log("✅ Using /init_user_state endpoint");
    } catch (initError: any) {
      console.log("⚠️ /init_user_state not available, using /predict...");
      response = await axios.post(
        `${API_BASE_URL}/predict`,
        payload,
        { 
          timeout: 15000,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }
    
    console.log("\n✅ Initial state sent successfully");
    console.log("📥 Response:", JSON.stringify(response.data, null, 2));
    
    return response.data;
  } catch (e: any) {
    console.error("\n❌ Failed to send initial state:", e.message);
    return null;
  }
}

// Styles (same as before)
const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    justifyContent: "center",
    backgroundColor: colors.warmBeige,
    padding: 20,
  },
  title: {
    fontSize: 26,
    fontWeight: "700",
    color: colors.softBlue,
    textAlign: "center",
    marginBottom: 16,
  },
  subtitle: {
    fontSize: 16,
    color: "#000",
    textAlign: "center",
    marginTop: 10,
  },
  helpText: {
    fontSize: 14,
    color: colors.coolGray,
    textAlign: "center",
    marginBottom: 10,
    fontStyle: "italic",
  },
  input: {
    borderWidth: 1,
    borderColor: colors.coolGray,
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
    backgroundColor: "#FFF",
    color: "#000",
  },
  button: {
    backgroundColor: colors.buttonPrimary,
    borderRadius: 10,
    padding: 14,
    alignItems: "center",
    marginTop: 15,
    minWidth: 120,
  },
  yesButton: {
    backgroundColor: "#4ECDC4",
  },
  noButton: {
    backgroundColor: "#FFD93D",
  },
  buttonText: {
    color: "#000",
    fontSize: 16,
    fontWeight: "600",
  },
  buttonRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 16,
    marginTop: 30,
  },
  progressContainer: {
    marginBottom: 20,
  },
  progressText: {
    fontSize: 14,
    color: colors.softBlue,
    textAlign: "center",
    marginBottom: 8,
    fontWeight: "600",
  },
  progressBar: {
    height: 8,
    backgroundColor: "#E0E0E0",
    borderRadius: 4,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: colors.softBlue,
    borderRadius: 4,
  },
  question: {
    fontSize: 20,
    color: "#000",
    textAlign: "center",
    marginBottom: 30,
    lineHeight: 28,
    fontWeight: "500",
  },
  answerButtons: {
    flexDirection: "row",
    justifyContent: "space-around",
    marginTop: 20,
    marginBottom: 20,
  },
  answerButton: {
    backgroundColor: colors.calmGreen,
    borderRadius: 12,
    width: 55,
    height: 55,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  answerText: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#000",
  },
  scaleLabel: {
    fontSize: 13,
    color: colors.coolGray,
    textAlign: "center",
    fontStyle: "italic",
  },
});
