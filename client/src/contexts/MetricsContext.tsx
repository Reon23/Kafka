// src/contexts/MetricsContext.tsx
import React, { createContext, useContext, useRef, useEffect, useState } from "react";
import axios from "axios";
import { useAuth } from "./AuthContext";
import { Alert } from "react-native";

const API_BASE_URL = "http://10.72.3.229:8000";

type Metrics = {
  totalActions: number;
  errors: number;
  taskSwitchCount: number;
  unfinishedActions: number;
  totalDwellTime: number;
  helpRequests: number;
};

type UISuggestion = {
  action: number;
  action_name: string;
  info: string;
};

type MetricsContextType = {
  recordAction: (action: string) => void;
  recordError: () => void;
  recordUnfinished: () => void;
  recordHelpRequest: () => void;
  toggleEmergencyMode: () => void;
  recordInputFocus: () => void;
  recordInputBlur: () => void;
  fetchUISuggestion: () => Promise<UISuggestion | null>;
  sendUIFeedback: (accepted: boolean) => Promise<void>;
  checkAndPromptAIAssistant: () => void;
  getCurrentState: () => number[];
  metricsRef: React.MutableRefObject<Metrics>;
  emergencyMode: boolean;
  currentSuggestion: UISuggestion | null;
  taskSwitchRate: number;
  cognitiveLoadScore: number;
  shouldShowDescriptions: boolean;
  setShouldShowDescriptions: (value: boolean) => void;
  shouldOpenAIAssistant: boolean;
  setShouldOpenAIAssistant: (value: boolean) => void;
  setInitialSurveyState: (state13: number[]) => void;
};

const MetricsContext = createContext<MetricsContextType | null>(null);

export const MetricsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const isSendingRef = useRef(false);

  const metricsRef = useRef<Metrics>({
    totalActions: 0,
    errors: 0,
    taskSwitchCount: 0,
    unfinishedActions: 0,
    totalDwellTime: 0,
    helpRequests: 0,
  });

  const startTimeRef = useRef(Date.now());
  const lastActionTimeRef = useRef(Date.now());
  const lastActionRef = useRef<string | null>(null);
  const emergencyModeRef = useRef(false);
  const [emergencyMode, setEmergencyMode] = useState(false);
  const contextRef = useRef<number[] | null>(null);
  const [currentSuggestion, setCurrentSuggestion] = useState<UISuggestion | null>(null);
  const inputFocusStartRef = useRef<number | null>(null);

  // Task switch rate and cognitive load tracking
  const [taskSwitchRate, setTaskSwitchRate] = useState(0);
  const [cognitiveLoadScore, setCognitiveLoadScore] = useState(0);
  const [shouldShowDescriptions, setShouldShowDescriptions] = useState(false);
  const [shouldOpenAIAssistant, setShouldOpenAIAssistant] = useState(false);
  const hasShownDescriptionAlertRef = useRef(false);
  const hasShownAIPromptRef = useRef(false);
  const hasInitialSurveyRef = useRef(false);
  const networkErrorCountRef = useRef(0);

  // -----------------------------
  // GET CURRENT STATE (NEW)
  // -----------------------------
  const getCurrentState = (): number[] => {
    if (contextRef.current && contextRef.current.length === 13) {
      return contextRef.current;
    }
    // Return neutral default state if not initialized
    return Array(13).fill(0.5);
  };

  // -----------------------------
  // UPDATE CONTEXT REF
  // -----------------------------
  const updateContext = () => {
    const { totalActions, errors, taskSwitchCount, unfinishedActions, totalDwellTime, helpRequests } = metricsRef.current;

    // Normalize metrics to 0-1 to match backend state vector
    const now = Date.now();
    const sessionDuration = (now - startTimeRef.current) / 1000; // seconds
    const timeSinceLastAction = (now - lastActionTimeRef.current) / 1000; // seconds

    // Calculate normalized metrics (capped at 1.0)
    const abandonment_rate = totalActions > 0 ? Math.min(1, unfinishedActions / totalActions) : 0;
    const hesitation_time = Math.min(1, timeSinceLastAction / 10); // normalize to 10 seconds
    const dwell_time = totalActions > 0 ? Math.min(1, (totalDwellTime / totalActions) / 5000) : 0; // normalize to 5 seconds
    const task_switch_rate_val = totalActions > 0 ? Math.min(1, taskSwitchCount / totalActions) : 0;
    const error_rate = totalActions > 0 ? Math.min(1, errors / totalActions) : 0;
    const completion_time = Math.min(1, sessionDuration / 300); // normalize to 5 minutes
    const navigation_depth = Math.min(1, totalActions / 50); // normalize to 50 actions
    const backtrack_count = error_rate; // proxy using error rate
    const help_requests_norm = Math.min(1, helpRequests / 10); // normalize to 10 requests
    const session_duration_norm = Math.min(1, sessionDuration / 600); // normalize to 10 minutes
    const focus_score = 1 - task_switch_rate_val; // inverse of task switching
    const frustration_indicator = (error_rate * 0.5 + abandonment_rate * 0.5); // combined metric
    const engagement_level = totalActions > 0 ? Math.min(1, totalActions / 30) : 0; // normalize to 30 actions

    // Calculate cognitive load score (0-1 range)
    const cogLoad = Math.min(1, (
      abandonment_rate * 0.3 +
      task_switch_rate_val * 0.3 +
      error_rate * 0.2 +
      help_requests_norm * 0.1 +
      frustration_indicator * 0.1
    ));
    
    setCognitiveLoadScore(cogLoad);
    setTaskSwitchRate(task_switch_rate_val);

    // Build 13-element state vector
    contextRef.current = [
      abandonment_rate,
      hesitation_time,
      dwell_time,
      task_switch_rate_val,
      error_rate,
      completion_time,
      navigation_depth,
      backtrack_count,
      help_requests_norm,
      session_duration_norm,
      focus_score,
      frustration_indicator,
      engagement_level,
    ];

    // Log state updates for debugging
    console.log('[Metrics] State Updated:', {
      cognitive_load: cogLoad.toFixed(3),
      task_switch_rate: task_switch_rate_val.toFixed(3),
      abandonment_rate: abandonment_rate.toFixed(3),
      error_rate: error_rate.toFixed(3),
      help_requests: helpRequests,
      total_actions: totalActions,
      state_dim: contextRef.current.length,
    });
  };

  // Allow seeding the initial 13D state from onboarding survey
  const setInitialSurveyState = (state13: number[]) => {
    if (!state13 || state13.length !== 13) {
      console.warn('[Metrics] Invalid survey state, expected 13 elements, got:', state13?.length);
      return;
    }
    contextRef.current = state13.map((v) => Math.max(0, Math.min(1, v)));
    hasInitialSurveyRef.current = true;
    console.log('[Metrics] Initial survey state set:', contextRef.current.map(v => v.toFixed(3)));
  };

  useEffect(() => {
    if (!user) return;
    updateContext();
  }, [
    user,
    metricsRef.current.totalActions,
    metricsRef.current.taskSwitchCount,
    metricsRef.current.unfinishedActions,
    metricsRef.current.totalDwellTime,
    metricsRef.current.helpRequests,
    metricsRef.current.errors,
  ]);

  // -----------------------------
  // AUTO ENABLE DESCRIPTIONS AT 0.5
  // -----------------------------
  useEffect(() => {
    // Enable descriptions when task_switch_rate >= 0.5
    if (taskSwitchRate >= 0.5 && !shouldShowDescriptions && !hasShownDescriptionAlertRef.current) {
      setShouldShowDescriptions(true);
      hasShownDescriptionAlertRef.current = true;
      
      console.log(`[Metrics] Task switch rate ${taskSwitchRate.toFixed(2)} - Auto-enabling descriptions`);
    }
  }, [taskSwitchRate, shouldShowDescriptions]);

  // -----------------------------
  // CHECK AND PROMPT AI ASSISTANT (Called on screen exit)
  // -----------------------------
  const checkAndPromptAIAssistant = () => {
    // Show prompt for AI assistant when task_switch_rate >= 0.7
    if (taskSwitchRate >= 0.7 && !hasShownAIPromptRef.current) {
      hasShownAIPromptRef.current = true;
      
      console.log(`[Metrics] Triggering AI assistant prompt at task switch rate: ${taskSwitchRate.toFixed(3)}`);
      
      Alert.alert(
        "🤖 Need Help?",
        `We noticed you're switching between tasks frequently (${(taskSwitchRate * 100).toFixed(0)}%). Would you like to use our AI Assistant to help you navigate?`,
        [
          {
            text: "Yes, Take Me There",
            onPress: () => {
              console.log("[Metrics] User accepted AI assistant suggestion");
              setShouldOpenAIAssistant(true);
            },
          },
          {
            text: "No, Thanks",
            style: "cancel",
            onPress: () => {
              console.log("[Metrics] User declined AI assistant suggestion");
            },
          },
        ]
      );
    }
  };

  // -----------------------------
  // RECORD ACTION (with better error handling)
  // -----------------------------
// Fixed recordAction function for MetricsContext.tsx

const recordAction = async (action: string) => {
  if (!user) {
    console.warn('[Metrics] recordAction called without user');
    return;
  }

  const now = Date.now();
  if (isSendingRef.current && now - lastActionTimeRef.current < 500) {
    console.log('[Metrics] Throttling action recording');
    return;
  }
  isSendingRef.current = true;

  // Update local metrics
  metricsRef.current.totalActions += 1;
  if (lastActionRef.current && lastActionRef.current !== action) {
    metricsRef.current.taskSwitchCount += 1;
    console.log(`[Metrics] Task switch detected: ${lastActionRef.current} → ${action}`);
  }

  lastActionRef.current = action;
  lastActionTimeRef.current = now;

  // ✅ FIX: Update context to get fresh 13D state
  updateContext();

  // ✅ FIX: Get the properly normalized 13D state vector
  const currentState = getCurrentState();
  
  // Validate state vector
  if (currentState.length !== 13 || currentState.some(v => v < 0 || v > 1)) {
    console.error('[Metrics] Invalid state vector:', currentState);
    isSendingRef.current = false;
    return;
  }

  try {
    console.log('[Metrics] Recording action:', {
      action,
      state_dim: currentState.length,
      state_sample: currentState.slice(0, 5).map(v => v.toFixed(3)),
      cognitive_load: cognitiveLoadScore.toFixed(3),
      task_switch_rate: taskSwitchRate.toFixed(3),
    });

    // ✅ FIX: Send the 13D state vector directly, not individual metrics
    const response = await axios.post(`${API_BASE_URL}/predict`, {
      user_id: String(user.id),
      state: currentState,  // ✅ Send normalized 13D vector
      mode: "bandit",
      manual_action: null,
      metrics: {
        // Optional: Send raw metrics for logging/debugging
        action_taken: action,
        task_completed: true,
        // Backend can use these for reward calculation
      },
    }, { 
      timeout: 15000,
      headers: {
        'Content-Type': 'application/json',
      }
    });
    
    console.log('[Metrics] Action recorded successfully:', response.data.action_name);
    networkErrorCountRef.current = 0;
  } catch (err: any) {
    networkErrorCountRef.current += 1;
    
    if (err.response) {
      console.error("[Metrics] Server Error:", {
        status: err.response.status,
        data: err.response.data,
        message: err.message,
      });
    } else if (err.request) {
      console.error("[Metrics] Network Error:", {
        baseURL: API_BASE_URL,
        message: err.message,
        errorCount: networkErrorCountRef.current,
      });
    } else {
      console.error("[Metrics] Request Error:", err.message);
    }

    if (networkErrorCountRef.current >= 3) {
      console.warn('[Metrics] Multiple network failures detected');
      networkErrorCountRef.current = 0;
    }
  } finally {
    setTimeout(() => (isSendingRef.current = false), 500);
  }
};

  // -----------------------------
  // RECORD ERROR
  // -----------------------------
  const recordError = () => {
    metricsRef.current.errors += 1;
    console.log('[Metrics] Error recorded. Total errors:', metricsRef.current.errors);
    updateContext();
  };

  // -----------------------------
  // RECORD UNFINISHED
  // -----------------------------
  const recordUnfinished = () => {
    metricsRef.current.unfinishedActions += 1;
    console.log('[Metrics] Unfinished action recorded. Total unfinished:', metricsRef.current.unfinishedActions);
    updateContext();
  };

  // -----------------------------
  // RECORD HELP REQUEST (NEW)
  // -----------------------------
  const recordHelpRequest = () => {
    metricsRef.current.helpRequests += 1;
    console.log('[Metrics] Help request recorded. Total help requests:', metricsRef.current.helpRequests);
    updateContext();
  };

  // -----------------------------
  // TOGGLE EMERGENCY MODE
  // -----------------------------
  const toggleEmergencyMode = async () => {
    if (!user) return;
    
    const newMode = !emergencyModeRef.current;
    emergencyModeRef.current = newMode;
    setEmergencyMode(newMode);

    console.log('[Metrics] Emergency mode toggled:', newMode ? 'ON' : 'OFF');

    try {
      const currentState = getCurrentState();
      await axios.post(`${API_BASE_URL}/predict`, {
        user_id: String(user.id),
        state: currentState,
        mode: "bandit",
        manual_action: null,
        metrics: {
          emergency_activated: newMode ? 1 : 0,
          time_since_start: (Date.now() - startTimeRef.current) / 1000,
          ui_simplified: newMode,
        },
      }, { 
        timeout: 15000,
        headers: {
          'Content-Type': 'application/json',
        }
      });
      
      console.log('[Metrics] Emergency mode state sent to backend');
    } catch (e: any) {
      console.error("[Metrics] Failed to send emergency toggle:", e.message);
    }
  };

  // -----------------------------
  // INPUT FOCUS TRACKING
  // -----------------------------
  const recordInputFocus = () => {
    inputFocusStartRef.current = Date.now();
    console.log('[Metrics] Input focus started');
  };

  const recordInputBlur = () => {
    if (inputFocusStartRef.current) {
      const dwellTime = Date.now() - inputFocusStartRef.current;
      metricsRef.current.totalDwellTime += dwellTime;
      console.log('[Metrics] Input blur. Dwell time:', (dwellTime / 1000).toFixed(2), 'seconds');
      inputFocusStartRef.current = null;
      updateContext();
    }
  };

  // -----------------------------
  // FETCH UI SUGGESTION
  // -----------------------------
  const fetchUISuggestion = async (): Promise<UISuggestion | null> => {
    if (!user) {
      console.warn('[Metrics] fetchUISuggestion called without user');
      return null;
    }
    
    const currentState = getCurrentState();
    
    try {
      console.log('[Metrics] Fetching UI suggestion with state:', currentState.map(v => v.toFixed(3)));
      
      const res = await axios.post(`${API_BASE_URL}/predict`, {
        user_id: String(user.id),
        state: currentState,
        mode: "bandit",
      }, { 
        timeout: 15000,
        headers: {
          'Content-Type': 'application/json',
        }
      });

      const suggestion: UISuggestion = {
        action: res.data.action,
        action_name: res.data.action_name,
        info: res.data.info,
      };
      
      setCurrentSuggestion(suggestion);
      console.log('[Metrics] UI suggestion received:', suggestion);
      return suggestion;
    } catch (err: any) {
      console.error("[Metrics] Failed to fetch UI suggestion:", err.message);
      return null;
    }
  };

  // -----------------------------
  // SEND USER FEEDBACK
  // -----------------------------
  const sendUIFeedback = async (accepted: boolean) => {
    if (!user || !currentSuggestion) {
      console.warn('[Metrics] sendUIFeedback called without user or suggestion');
      return;
    }
    
    const currentState = getCurrentState();
    
    try {
      console.log('[Metrics] Sending UI feedback:', {
        accepted,
        action: currentSuggestion.action_name,
      });

      await axios.post(`${API_BASE_URL}/predict`, {
        user_id: String(user.id),
        state: currentState,
        mode: "bandit",
        manual_action: currentSuggestion.action,
        metrics: { ui_accepted: accepted ? 1 : 0 },
      }, { 
        timeout: 15000,
        headers: {
          'Content-Type': 'application/json',
        }
      });

      console.log('[Metrics] UI feedback sent successfully');
      setCurrentSuggestion(null);
    } catch (err: any) {
      console.error("[Metrics] Failed to send UI feedback:", err.message);
    }

    // Trigger personalized training if enough feedback accumulated
    try {
      const FEEDBACK_THRESHOLD = 10;
      if (metricsRef.current.totalActions >= FEEDBACK_THRESHOLD && hasInitialSurveyRef.current) {
        console.log('[Metrics] Feedback threshold reached, triggering personalized training');
        await axios.post(
          `${API_BASE_URL}/train_user_rl/${String(user.id)}`,
          { total_timesteps: 5000 },
          { 
            timeout: 60000,
            headers: {
              'Content-Type': 'application/json',
            }
          }
        );
        console.log('[Metrics] Personalized training request sent');
      }
    } catch (e: any) {
      console.warn("[Metrics] train_user_rl failed:", e.message);
    }
  };

  // -----------------------------
  // IDLE ABANDONMENT TRACKER
  // -----------------------------
  useEffect(() => {
    if (!user) return;
    
    const IDLE_THRESHOLD = 30000; // 30 seconds
    let hasAbandoned = false;

    const interval = setInterval(() => {
      const now = Date.now();
      const idleTime = now - lastActionTimeRef.current;

      if (idleTime > IDLE_THRESHOLD && !hasAbandoned) {
        console.log('[Metrics] Idle threshold exceeded, recording unfinished action');
        recordUnfinished();
        hasAbandoned = true;
      } else if (idleTime <= IDLE_THRESHOLD && hasAbandoned) {
        hasAbandoned = false;
      }
    }, 5000); // Check every 5 seconds

    return () => clearInterval(interval);
  }, [user]);

  return (
    <MetricsContext.Provider
      value={{
        recordAction,
        recordError,
        recordUnfinished,
        recordHelpRequest,
        toggleEmergencyMode,
        recordInputFocus,
        recordInputBlur,
        fetchUISuggestion,
        sendUIFeedback,
        checkAndPromptAIAssistant,
        getCurrentState,
        metricsRef,
        emergencyMode,
        currentSuggestion,
        taskSwitchRate,
        cognitiveLoadScore,
        shouldShowDescriptions,
        setShouldShowDescriptions,
        shouldOpenAIAssistant,
        setShouldOpenAIAssistant,
        setInitialSurveyState,
      }}
    >
      {children}
    </MetricsContext.Provider>
  );
};

export const useMetrics = () => {
  const ctx = useContext(MetricsContext);
  if (!ctx) throw new Error("useMetrics must be used inside MetricsProvider");
  return ctx;
};