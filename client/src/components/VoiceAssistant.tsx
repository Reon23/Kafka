// src/components/VoiceAssistantButton.tsx
import React, { useEffect, useState } from "react";
import { TouchableOpacity, StyleSheet, View, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Voice from "@react-native-community/voice";
import axios from "axios";

interface VoiceAssistantProps {
  userId: string;
  onActionDetected?: (actionName: string) => void; // callback to handle MCP response
}

export const VoiceAssistant: React.FC<VoiceAssistantProps> = ({
  userId,
  onActionDetected,
}) => {
  const [listening, setListening] = useState(false);
  const [recognizedText, setRecognizedText] = useState("");

  // --- Setup Voice Handlers ---
  useEffect(() => {
    Voice.onSpeechResults = (event) => {
      if (event.value && event.value.length > 0) {
        const text = event.value[0];
        setRecognizedText(text);
        sendToMCP(text);
      }
    };

    Voice.onSpeechError = (err) => {
      console.error("Voice error:", err);
      setListening(false);
    };

    return () => {
      if (Voice) {
        Voice.destroy().then(() => Voice.removeAllListeners());
      }
    };
  }, []);

  const startListening = async () => {
    try {
      setListening(true);
      await Voice.start("en-US");
    } catch (err) {
      console.error(err);
      setListening(false);
    }
  };

  const stopListening = async () => {
    try {
      setListening(false);
      await Voice.stop();
    } catch (err) {
      console.error(err);
    }
  };

  // --- Send recognized speech to MCP backend ---
  const sendToMCP = async (text: string) => {
    try {
      const res = await axios.post("http://10.72.3.229:3000/mcp", {
        user_id: userId,
        text,
      });

      const recommendedAction = res.data.action_name;

      if (onActionDetected) {
        onActionDetected(recommendedAction);
      }
    } catch (err) {
      console.error("MCP request failed:", err);
    }
  };

  return (
    <View style={styles.container}>
      {recognizedText ? (
        <Text style={styles.recognizedText}>You said: "{recognizedText}"</Text>
      ) : null}

      <TouchableOpacity
        style={[styles.button, listening && styles.listening]}
        onPress={listening ? stopListening : startListening}
      >
        <Ionicons name={listening ? "mic" : "mic-outline"} size={28} color="#fff" />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    bottom: 25,
    left: 25,
    zIndex: 999,
    alignItems: "center",
  },
  recognizedText: {
    marginBottom: 8,
    fontStyle: "italic",
    color: "#333",
  },
  button: {
    backgroundColor: "#007AFF",
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: "center",
    alignItems: "center",
    elevation: 5,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  listening: {
    backgroundColor: "#FF3B30", // red when listening
  },
});
