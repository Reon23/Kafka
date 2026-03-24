// src/contexts/MetricsContext.tsx
import React, { createContext, useContext, useRef, useEffect, useState } from "react";
import axios from "axios";

// The base URL for your Python RL model's API.
const API_BASE_URL = "http://10.72.3.227:8000";

type Metrics = {
    totalActions: number;
    errors: number;
    taskSwitchCount: number;
    unfinishedActions: number;
    totalDwellTime: number; // ms
    feedbackScore: number;
    feedbackCount: number;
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
    toggleEmergencyMode: () => void;
    recordInputFocus: () => void;
    recordInputBlur: () => void;
    fetchUISuggestion: () => Promise<UISuggestion | null>;
    sendUIFeedback: (accepted: boolean) => Promise<void>;
    metricsRef: React.MutableRefObject<Metrics>;
    emergencyMode: boolean;
    currentSuggestion: UISuggestion | null;
};

const MetricsContext = createContext<MetricsContextType | null>(null);

export const MetricsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const userIdRef = useRef<string | null>(null);
    const isSendingRef = useRef(false);

    const metricsRef = useRef<Metrics>({
        totalActions: 0,
        errors: 0,
        taskSwitchCount: 0,
        unfinishedActions: 0,
        totalDwellTime: 0,
        feedbackScore: 0.5, // Start with a neutral score
        feedbackCount: 0,
    });

    const startTimeRef = useRef(Date.now());
    const lastActionTimeRef = useRef(Date.now());
    const lastActionRef = useRef<string | null>(null);
    const emergencyModeRef = useRef(false);
    const [emergencyMode, setEmergencyMode] = useState(false);
    const contextRef = useRef<number[] | null>(null);
    const [currentSuggestion, setCurrentSuggestion] = useState<UISuggestion | null>(null);
    const inputFocusStartRef = useRef<number | null>(null);

    // Generate a unique user ID for the session on component mount
    useEffect(() => {
        if (!userIdRef.current) {
            userIdRef.current = `session_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
        }
    }, []);

    // -----------------------------
    // Update Context Ref
    // This now builds the 13-metric state vector for the RL environment.
    // -----------------------------
    const updateContext = () => {
        const { totalActions, errors, taskSwitchCount, unfinishedActions, feedbackScore } = metricsRef.current;

        // Normalize metrics to a 0-1 scale to match the RL environment's observation space
        const hesitation_time = Math.min(1, (Date.now() - lastActionTimeRef.current) / 10000); // Normalized over 10s
        const completion_proxy = Math.min(1, (Date.now() - startTimeRef.current) / 120000); // Normalized over 2 mins
        const clicks_proxy = Math.min(1, totalActions / 50); // Normalized over 50 clicks/actions
        const abandonment_rate = totalActions > 0 ? unfinishedActions / totalActions : 0;
        const error_rate = totalActions > 0 ? errors / totalActions : 0;
        const task_switch_rate = totalActions > 1 ? taskSwitchCount / totalActions : 0;
        const sensory_response = emergencyModeRef.current ? 1.0 : 0.0;

        // This state vector directly maps to the `metric_names` in your NeuroAdaptEnv.
        contextRef.current = [
            hesitation_time,      // t_interaction (proxy)
            hesitation_time,      // t_hesitation
            completion_proxy,     // t_completion
            clicks_proxy,         // actions_count
            abandonment_rate,
            error_rate,
            0,                    // repeats (not implemented)
            feedbackScore,        // feedback_score (running average)
            0,                    // search_time (not implemented)
            clicks_proxy,         // ui_clicks
            task_switch_rate,
            0.5,                  // task_progress_rate (default value)
            sensory_response,     // sensory_response (tied to calm mode)
        ];
    };

    useEffect(() => {
        if (!userIdRef.current) return;
        updateContext(); // Initial update
        const interval = setInterval(updateContext, 2000); // Periodically update context
        return () => clearInterval(interval);
    }, []);

    // -----------------------------
    // Record Action
    // -----------------------------
    const recordAction = async (action: string) => {
        if (!userIdRef.current || !contextRef.current) return;

        const now = Date.now();
        if (isSendingRef.current && now - lastActionTimeRef.current < 500) return;
        isSendingRef.current = true;

        const elapsed = (now - startTimeRef.current) / 1000;
        const sinceLastAction = (now - lastActionTimeRef.current) / 1000;

        metricsRef.current.totalActions += 1;
        if (lastActionRef.current && lastActionRef.current !== action) {
            metricsRef.current.taskSwitchCount += 1;
        }
        lastActionRef.current = action;
        lastActionTimeRef.current = now;

        updateContext(); // Update state vector immediately after an action

        try {
            const res = await axios.post(`${API_BASE_URL}/predict`, {
                user_id: String(userIdRef.current),
                state: contextRef.current,
                mode: "bandit",
                manual_action: null,
                metrics: {
                    action_taken: action,
                    hesitation_time: Math.min(1, sinceLastAction / 5),
                    task_switch_rate: metricsRef.current.taskSwitchCount / metricsRef.current.totalActions,
                    abandonment_rate: metricsRef.current.unfinishedActions / metricsRef.current.totalActions,
                    dwell_time: metricsRef.current.totalDwellTime / metricsRef.current.totalActions / 1000,
                    elapsed_time: elapsed,
                },
            }, { timeout: 15000 });

            console.log("[Metrics] recordAction response:", res.data);
        } catch (err: any) {
            console.warn("[Metrics] recordAction failed:", err.message);
        } finally {
            setTimeout(() => (isSendingRef.current = false), 500);
        }
    };

    const recordError = () => {
        metricsRef.current.errors += 1;
        updateContext();
    };

    const recordUnfinished = () => {
        metricsRef.current.unfinishedActions += 1;
        updateContext();
    };

    // -----------------------------
    // Toggle Emergency Mode
    // -----------------------------
    const toggleEmergencyMode = async () => {
        if (!userIdRef.current || !contextRef.current) return;

        const newMode = !emergencyModeRef.current;
        emergencyModeRef.current = newMode;
        setEmergencyMode(newMode);
        updateContext(); // Immediately update state with new sensory_response value

        try {
            await axios.post(`${API_BASE_URL}/predict`, {
                user_id: String(userIdRef.current),
                state: contextRef.current,
                mode: "bandit",
                manual_action: null,
                metrics: {
                    emergency_activated: newMode ? 1 : 0,
                    time_since_start: (Date.now() - startTimeRef.current) / 1000,
                    ui_simplified: newMode,
                },
            }, { timeout: 15000 });
        } catch (err: any) {
            console.error("[Metrics] Failed to toggle emergency:", err.message);
        }
    };

    // -----------------------------
    // Input Focus / Blur
    // -----------------------------
    const recordInputFocus = () => {
        inputFocusStartRef.current = Date.now();
    };

    const recordInputBlur = () => {
        if (inputFocusStartRef.current) {
            recordAction("typing");
            metricsRef.current.totalDwellTime += Date.now() - inputFocusStartRef.current;
            inputFocusStartRef.current = null;
            updateContext();
        }
    };

    // -----------------------------
    // Fetch UI Suggestion
    // -----------------------------
    const fetchUISuggestion = async (): Promise<UISuggestion | null> => {
        if (!userIdRef.current || !contextRef.current) return null;
        try {
            const res = await axios.post(`${API_BASE_URL}/predict`, {
                user_id: String(userIdRef.current),
                state: contextRef.current,
                mode: "bandit",
            }, { timeout: 15000 });

            const suggestion: UISuggestion = {
                action: res.data.action,
                action_name: res.data.action_name,
                info: res.data.info,
            };
            setCurrentSuggestion(suggestion);
            return suggestion;
        } catch (err: any) {
            console.error("[Metrics] Failed to fetch suggestion:", err.message);
            return null;
        }
    };

    // -----------------------------
    // Send UI Feedback
    // -----------------------------
    const sendUIFeedback = async (accepted: boolean) => {
        if (!userIdRef.current || !contextRef.current || !currentSuggestion) return;
        
        // Update the running feedback score
        const newFeedback = accepted ? 1.0 : 0.0; // Strong/Low feedback
        const { feedbackScore, feedbackCount } = metricsRef.current;
        const newScore = (feedbackScore * feedbackCount + newFeedback) / (feedbackCount + 1);
        metricsRef.current.feedbackScore = newScore;
        metricsRef.current.feedbackCount += 1;
        
        updateContext(); // Update state with new feedback score

        try {
            await axios.post(`${API_BASE_URL}/predict`, {
                user_id: String(userIdRef.current),
                state: contextRef.current,
                mode: "bandit",
                manual_action: currentSuggestion.action,
                metrics: { ui_accepted: accepted ? 1 : 0 },
            }, { timeout: 15000 });
            
            setCurrentSuggestion(null);
        } catch (err: any) {
            console.error("[Metrics] Failed to send UI feedback:", err.message);
        }
    };

    // -----------------------------
    // Idle Abandonment Tracker
    // -----------------------------
    useEffect(() => {
        const IDLE_THRESHOLD = 30000; // 30 seconds
        let hasAbandoned = false;

        const interval = setInterval(() => {
            if (!userIdRef.current) return;
            const idleTime = Date.now() - lastActionTimeRef.current;

            if (idleTime > IDLE_THRESHOLD && !hasAbandoned) {
                recordUnfinished();
                hasAbandoned = true;
            } else if (idleTime <= IDLE_THRESHOLD && hasAbandoned) {
                hasAbandoned = false;
            }
        }, 1000);

        return () => clearInterval(interval);
    }, []);

    return (
        <MetricsContext.Provider
            value={{
                recordAction,
                recordError,
                recordUnfinished,
                toggleEmergencyMode,
                recordInputFocus,
                recordInputBlur,
                fetchUISuggestion,
                sendUIFeedback,
                metricsRef,
                emergencyMode,
                currentSuggestion,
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

