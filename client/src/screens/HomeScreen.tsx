import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
  Switch,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../contexts/AuthContext';
import { colors } from '../theme/colors';
import axios from 'axios';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { AppStackParamList } from '../navigation/AppNavigator';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMetrics } from '../contexts/MetricsContext';

const API_BASE_URL = "http://10.72.3.227:8000";

// UI Preferences Interface
interface UIPreferences {
  layoutMode: 'grid' | 'list' | 'cards';
  colorTheme: 'light' | 'dark' | 'colorful';
  soundEnabled: boolean;
  showDescriptions: boolean;
  animationSpeed: 'slow' | 'normal' | 'fast';
}

const DEFAULT_PREFS: UIPreferences = {
  layoutMode: 'grid',
  colorTheme: 'light',
  soundEnabled: true,
  showDescriptions: false,
  animationSpeed: 'normal',
};

// Theme colors
const THEMES = {
  light: {
    bg: '#FFFFFF',
    cardBg: '#F5F5F5',
    text: '#000000',
    textLight: '#666666',
  },
  dark: {
    bg: '#000000',
    cardBg: '#1E1E1E',
    text: '#FFFFFF',
    textLight: '#AAAAAA',
  },
  colorful: {
    bg: '#FFF9F0',
    cardBg: '#FFE5EC',
    text: '#2C3E50',
    textLight: '#7F8C8D',
  },
};

// Action configurations
const ACTIONS = {
  SendMoney: {
    name: 'Send Money',
    icon: 'send',
    color: '#FF6B6B',
    emoji: '💸',
    screen: 'SendMoney' as keyof AppStackParamList,
    description: 'Transfer money to anyone'
  },
  ReceiveMoney: {
    name: 'Receive Money',
    icon: 'wallet',
    color: '#4ECDC4',
    emoji: '💰',
    screen: 'ReceiveMoney' as keyof AppStackParamList,
    description: 'Get payments from others'
  },
  LinkPayment: {
    name: 'Link Card',
    icon: 'credit-card-outline',
    color: '#FFD93D',
    emoji: '💳',
    screen: 'LinkPayment' as keyof AppStackParamList,
    description: 'Add your bank card'
  },
  History: {
    name: 'History',
    icon: 'history',
    color: '#6A4C93',
    emoji: '📊',
    screen: 'History' as keyof AppStackParamList,
    description: 'View past transactions'
  },
  Balance: {
    name: 'Balance',
    icon: 'cash',
    color: '#FFA500',
    emoji: '💵',
    screen: 'Balance' as keyof AppStackParamList,
    description: 'Check your balance'
  },
  Security: {
    name: 'Security',
    icon: 'shield-outline',
    color: '#1E90FF',
    emoji: '🔒',
    screen: 'Security' as keyof AppStackParamList,
    description: 'Manage security settings'
  },
  Notifications: {
    name: 'Notifications',
    icon: 'bell-outline',
    color: '#FF4500',
    emoji: '🔔',
    screen: 'Notifications' as keyof AppStackParamList,
    description: 'View your alerts'
  },
  // dashboard here
  Dashboard: {
    name: 'Dashboard',
    icon: 'home-outline',
    color: '#3FA7D6',
    emoji: '🏠',
    screen: 'Dashboard' as keyof AppStackParamList,
    description: 'View your dashboard'
  },
};

// Survey questions
const SURVEY_QUESTIONS = [
  "How comfortable are you with mobile apps?",
  "How often do you switch between different tasks?",
  "How quickly do you typically complete tasks?",
  "How often do you make mistakes or errors?",
  "How organized are you when using apps?",
  "How patient are you with delays or waiting?",
  "How often do you need help or guidance?",
  "How well can you stay focused on a task?",
  "How comfortable are you trying new features?",
  "How often do you abandon tasks before finishing?",
  "How easily do you get frustrated?",
  "How engaged are you when using apps?",
  "How much visual feedback do you prefer?",
];

// Intent matching
const matchIntentToAction = (query: string): keyof typeof ACTIONS | null => {
  const normalizedQuery = query.toLowerCase().trim();

  const intentMap: Record<string, keyof typeof ACTIONS> = {
    'send': 'SendMoney',
    'transfer': 'SendMoney',
    'pay': 'SendMoney',
    'payment': 'SendMoney',
    'give': 'SendMoney',
    'receive': 'ReceiveMoney',
    'money' : 'ReceiveMoney',
    'get paid': 'ReceiveMoney',
    'collect': 'ReceiveMoney',
    'request': 'ReceiveMoney',
    'link': 'LinkPayment',
    'add card': 'LinkPayment',
    'card': 'LinkPayment',
    'bank': 'LinkPayment',
    'payment method': 'LinkPayment',
    'history': 'History',
    'transactions': 'History',
    'past': 'History',
    'previous': 'History',
    'view transactions': 'History',
    'balance': 'Balance',
    'check balance': 'Balance',
    'account': 'Balance',
    'how much': 'Balance',
    'wallet': 'Balance',
    'security': 'Security',
    'password': 'Security',
    'secure': 'Security',
    'protection': 'Security',
    'lock': 'Security',
    'notification': 'Notifications',
    'alerts': 'Notifications',
    'updates': 'Notifications',
    'messages': 'Notifications',
  };

  for (const [keyword, action] of Object.entries(intentMap)) {
    if (normalizedQuery.includes(keyword)) {
      return action;
    }
  }

  return null;
};

// API Functions
const getMCPAction = async (userId: string, userText: string) => {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/mcp`,
      { user_id: userId, text: userText },
      { headers: { 'Content-Type': 'application/json' }, timeout: 15000 }
    );
    return response.data;
  } catch (error: any) {
    console.error("[MCP Error]:", error.message);
    return null;
  }
};

const getActionFromBandit = async (userId: string, context: number[]) => {
  try {
    const res = await axios.post(
      `${API_BASE_URL}/predict`,
      {
        user_id: String(userId),
        state: context,
        mode: "bandit",
        manual_action: null,
      },
      { headers: { "Content-Type": "application/json" }, timeout: 15000 }
    );
    return res.data;
  } catch (error: any) {
    console.error("[API Error] getActionFromBandit:", error.message);
    return null;
  }
};

// Text-to-Speech
const speakText = async (text: string, enabled: boolean) => {
  if (!enabled) return;
  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      window.speechSynthesis.speak(utterance);
    }
  } catch (error) {
    console.log('TTS not available:', error);
  }
};

// Voice Recognition Hook
const useVoiceRecognition = () => {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState('');
  const [isSupported, setIsSupported] = useState(false);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

      if (SpeechRecognition) {
        setIsSupported(true);
        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.lang = 'en-US';

        recognition.onstart = () => {
          setIsListening(true);
          setError('');
        };

        recognition.onresult = (event: any) => {
          const text = event.results[0][0].transcript;
          setTranscript(text);
          setIsListening(false);
        };

        recognition.onerror = (event: any) => {
          setError(event.error);
          setIsListening(false);
          console.error('Speech recognition error:', event.error);
        };

        recognition.onend = () => {
          setIsListening(false);
        };

        recognitionRef.current = recognition;
      }
    }

    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (e) {
          // Ignore
        }
      }
    };
  }, []);

  const start = () => {
    if (recognitionRef.current && !isListening) {
      setTranscript('');
      setError('');
      try {
        recognitionRef.current.start();
      } catch (e) {
        console.error('Failed to start recognition:', e);
        setError('Failed to start voice input');
      }
    }
  };

  const stop = () => {
    if (recognitionRef.current && isListening) {
      recognitionRef.current.stop();
    }
  };

  return { isListening, transcript, error, isSupported, start, stop };
};

// ===== LAYOUT COMPONENTS =====

const GridLayout = ({ actions, onPress, theme, showDescriptions }: any) => {
  console.log("[GridLayout] Rendering with", Object.keys(actions).length, "actions");

  return (
    <View style={styles.gridContainer}>
      {Object.entries(actions).map(([key, action]: any) => (
        <TouchableOpacity
          key={key}
          style={[styles.gridItem, { backgroundColor: action.color }]}
          onPress={() => onPress(key, action.name)}
        >
          <Text style={styles.emoji}>{action.emoji}</Text>
          <Text style={styles.gridText}>{action.name}</Text>
          {showDescriptions && (
            <Text style={styles.gridDescription}>{action.description}</Text>
          )}
        </TouchableOpacity>
      ))}
    </View>
  );
};

const ListLayout = ({ actions, onPress, theme, showDescriptions }: any) => (
  <View style={styles.listContainer}>
    {Object.entries(actions).map(([key, action]: any) => (
      <TouchableOpacity
        key={key}
        style={[styles.listItem, {
          backgroundColor: theme.cardBg,
          borderLeftColor: action.color,
          borderLeftWidth: 4,
        }]}
        onPress={() => onPress(key, action.name)}
      >
        <Text style={styles.emojiLarge}>{action.emoji}</Text>
        <View style={{ flex: 1 }}>
          <Text style={[styles.listText, { color: theme.text }]}>{action.name}</Text>
          {showDescriptions && (
            <Text style={[styles.listDescription, { color: theme.textLight }]}>
              {action.description}
            </Text>
          )}
        </View>
        <Ionicons name="chevron-forward" size={20} color={theme.textLight} />
      </TouchableOpacity>
    ))}
  </View>
);

const CardsLayout = ({ actions, onPress, theme, showDescriptions }: any) => (
  <View style={styles.cardsContainer}>
    {Object.entries(actions).map(([key, action]: any) => (
      <TouchableOpacity
        key={key}
        style={[styles.card, { backgroundColor: action.color }]}
        onPress={() => onPress(key, action.name)}
      >
        <View style={styles.cardHeader}>
          <Text style={styles.emojiCard}>{action.emoji}</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardText}>{action.name}</Text>
            {showDescriptions && (
              <Text style={styles.cardDescription}>{action.description}</Text>
            )}
          </View>
        </View>
        <View style={styles.cardButton}>
          <Text style={styles.cardButtonText}>TAP TO OPEN →</Text>
        </View>
      </TouchableOpacity>
    ))}
  </View>
);

const HighlightedActionsLayout = ({ actions, onPress, theme, showDescriptions }: any) => {
  const priorityActions = ['SendMoney', 'History', 'ReceiveMoney', 'Balance'];

  return (
    <View style={styles.highlightedContainer}>
      <Text style={[styles.highlightedTitle, { color: theme.text }]}>
        ⭐ Suggested for You
      </Text>
      {priorityActions.map((key) => {
        const action = actions[key];
        if (!action) return null;
        return (
          <TouchableOpacity
            key={key}
            style={[styles.highlightedItem, { backgroundColor: action.color }]}
            onPress={() => onPress(key, action.name)}
          >
            <Text style={styles.emojiCard}>{action.emoji}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.highlightedText}>{action.name}</Text>
              {showDescriptions && (
                <Text style={styles.highlightedDescription}>{action.description}</Text>
              )}
            </View>
            <Ionicons name="arrow-forward-circle" size={28} color="#fff" />
          </TouchableOpacity>
        );
      })}
    </View>
  );
};



// ===== MAIN HOMESCREEN COMPONENT =====
const HomeScreen = () => {
  const { user, logout } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();

  const {
    recordAction,
    recordUnfinished,
    getCurrentState,
    cognitiveLoadScore,
    taskSwitchRate,
    emergencyMode,
    toggleEmergencyMode,
    recordHelpRequest,
    checkAndPromptAIAssistant,
  } = useMetrics();

  // State management
  const [uiPrefs, setUiPrefs] = useState<UIPreferences>(DEFAULT_PREFS);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [aiModalVisible, setAiModalVisible] = useState(false);
  const [surveyVisible, setSurveyVisible] = useState(false);
  const [surveyAnswers, setSurveyAnswers] = useState<number[]>(Array(13).fill(0));
  const [userHasCustomized, setUserHasCustomized] = useState(false);
  const [banditModalVisible, setBanditModalVisible] = useState(false);
  const [useHighlightedLayout, setUseHighlightedLayout] = useState(false);
  const [mcpQuery, setMcpQuery] = useState('');
  const [mcpLoading, setMcpLoading] = useState(false);
  const [hasPersonalizedModel, setHasPersonalizedModel] = useState(false);

  const { isListening, transcript, error: voiceError, isSupported, start: startListening, stop: stopListening } = useVoiceRecognition();

  const abandonmentTimer = useRef<NodeJS.Timeout | null>(null);
  const lastActionTime = useRef<number>(Date.now());
  const hasPromptedBandit = useRef(false);

  const theme = THEMES[uiPrefs.colorTheme];
  const shouldShowDescriptions = uiPrefs.showDescriptions || cognitiveLoadScore > 0.6;

  // Debug logging
  useEffect(() => {
    console.log("=== HOMESCREEN DEBUG ===");
    console.log("User:", user?.email);
    console.log("UI Prefs:", uiPrefs);
    console.log("Cognitive Load:", cognitiveLoadScore);
    console.log("Emergency Mode:", emergencyMode);
    console.log("Actions Available:", Object.keys(ACTIONS).length);
    console.log("========================");
  }, [user, uiPrefs, cognitiveLoadScore, emergencyMode]);

  // Load preferences
  useEffect(() => {
    const loadPreferences = async () => {
      try {
        const storedPrefs = await AsyncStorage.getItem('uiPreferences');
        const customized = await AsyncStorage.getItem('userHasCustomized');

        if (storedPrefs) {
          setUiPrefs(JSON.parse(storedPrefs));
        }
        if (customized === 'true') {
          setUserHasCustomized(true);
        }
      } catch (error) {
        console.error('Error loading preferences:', error);
      }
    };
    loadPreferences();
  }, []);

  // Check for personalized model
  useEffect(() => {
    const checkModel = async () => {
      if (!user?.uid) return;
      try {
        const res = await axios.get(`${API_BASE_URL}/user_history/${user.uid}`);
        const hasModel = res.data && res.data.length > 0;
        setHasPersonalizedModel(hasModel);
      } catch (error) {
        console.log('No personalized model yet');
        setHasPersonalizedModel(false);
      }
    };
    checkModel();
  }, [user]);

  // Prompt bandit personalization after 60 seconds if not customized
  useEffect(() => {
    if (!userHasCustomized && !hasPromptedBandit.current) {
      const timer = setTimeout(() => {
        setBanditModalVisible(true);
        hasPromptedBandit.current = true;
      }, 60000); // 60 seconds
      return () => clearTimeout(timer);
    }
  }, [userHasCustomized]);

  // Track abandonment
  useFocusEffect(
    React.useCallback(() => {
      lastActionTime.current = Date.now();

      abandonmentTimer.current = setInterval(() => {
        const idleTime = Date.now() - lastActionTime.current;
        if (idleTime > 30000) { // 30 seconds idle
          recordUnfinished('HomeScreen');
          if (abandonmentTimer.current) {
            clearInterval(abandonmentTimer.current);
          }
        }
      }, 5000);

      return () => {
        if (abandonmentTimer.current) {
          clearInterval(abandonmentTimer.current);
        }
      };
    }, [])
  );

  // Handle voice transcript
  useEffect(() => {
    if (transcript && transcript.trim()) {
      setMcpQuery(transcript);
    }
  }, [transcript]);

  // Save preferences
  const savePreferences = async (prefs: UIPreferences) => {
    try {
      await AsyncStorage.setItem('uiPreferences', JSON.stringify(prefs));
      setUiPrefs(prefs);
    } catch (error) {
      console.error('Error saving preferences:', error);
    }
  };

  // Handle action press
  const handleActionPress = async (actionKey: string, actionName: string) => {
    lastActionTime.current = Date.now();

    const state = getCurrentState();
    console.log(`[Action Press] ${actionName}`);
    console.log('Current State:', state);
    console.log('Cognitive Load:', cognitiveLoadScore);
    console.log('Task Switch Rate:', taskSwitchRate);

    recordAction(actionKey);
    await speakText(`Opening ${actionName}`, uiPrefs.soundEnabled);

    const action = ACTIONS[actionKey as keyof typeof ACTIONS];
    if (action?.screen) {
      navigation.navigate(action.screen);
    }

    // Check if should prompt AI assistant
    checkAndPromptAIAssistant();
  };

  // Handle MCP query
  const handleMCPQuery = async () => {
    if (!mcpQuery.trim() || !user?.uid) return;

    setMcpLoading(true);
    recordHelpRequest();

    try {
      // Try local intent matching first
      const localMatch = matchIntentToAction(mcpQuery);

      if (localMatch) {
        console.log('[MCP] Local match:', localMatch);
        await speakText(`Opening ${ACTIONS[localMatch].name}`, uiPrefs.soundEnabled);
        setAiModalVisible(false);
        setMcpQuery('');
        navigation.navigate(ACTIONS[localMatch].screen);
      } else {
        // Fallback to backend MCP
        console.log('[MCP] Querying backend...');
        const result = await getMCPAction(user.uid, mcpQuery);

        if (result?.action) {
          const actionKey = result.action as keyof typeof ACTIONS;
          if (ACTIONS[actionKey]) {
            await speakText(`Opening ${ACTIONS[actionKey].name}`, uiPrefs.soundEnabled);
            setAiModalVisible(false);
            setMcpQuery('');
            navigation.navigate(ACTIONS[actionKey].screen);
          } else {
            Alert.alert('Not Found', 'Could not understand your request. Please try again.');
          }
        } else {
          Alert.alert('Not Found', 'Could not find a matching action. Try rephrasing.');
        }
      }
    } catch (error) {
      console.error('[MCP Error]:', error);
      Alert.alert('Error', 'Could not process your request. Please try again.');
    } finally {
      setMcpLoading(false);
    }
  };

  // Handle bandit personalization
  const handleBanditAccept = async () => {
    setBanditModalVisible(false);

    if (!user?.uid) {
      Alert.alert('Error', 'User not found');
      return;
    }

    try {
      const state = getCurrentState();
      console.log('[Bandit] Requesting personalization with state:', state);

      const result = await getActionFromBandit(user.uid, state);

      if (result?.recommended_actions && result.recommended_actions.length > 0) {
        console.log('[Bandit] Recommended actions:', result.recommended_actions);
        setUseHighlightedLayout(true);
        Alert.alert('Personalized!', 'Your home screen is now customized based on your behavior.');
      } else {
        console.log('[Bandit] No recommendations, showing survey');
        setSurveyVisible(true);
      }
    } catch (error) {
      console.error('[Bandit Error]:', error);
      Alert.alert('Error', 'Could not personalize. Would you like to take a quick survey instead?', [
        { text: 'No Thanks', style: 'cancel' },
        { text: 'Yes', onPress: () => setSurveyVisible(true) }
      ]);
    }
  };

  // Handle survey submission
  const handleSurveySubmit = async () => {
    if (!user?.uid) return;

    // Normalize answers to 0-1 scale
    const normalizedState = surveyAnswers.map(val => (val - 1) / 4);

    console.log('[Survey] Submitting:', normalizedState);

    if (normalizedState.length !== 13) {
      Alert.alert('Error', 'Please answer all questions');
      return;
    }

    try {
      await AsyncStorage.setItem('surveyAnswers', JSON.stringify(normalizedState));

      const result = await getActionFromBandit(user?.id, normalizedState);

      setSurveyVisible(false);

      if (result?.recommended_actions) {
        setUseHighlightedLayout(true);
        Alert.alert('Thank you!', 'Your preferences have been saved and your home screen is personalized.');
      }
    } catch (error) {
      console.error('[Survey Error]:', error);
      Alert.alert('Error', 'Could not save your preferences. Please try again.');
    }
  };

  // Render layout based on mode
  const renderLayout = () => {
    const props = {
      actions: ACTIONS,
      onPress: handleActionPress,
      theme,
      showDescriptions: shouldShowDescriptions,
    };

    // Emergency mode
    if (emergencyMode) {
      return (
        <View style={styles.emergencyContainer}>
          <Text style={[styles.emergencyTitle, { color: theme.text }]}>
            🧘 Calm Mode
          </Text>
          <Text style={[styles.emergencySubtitle, { color: theme.textLight }]}>
            Simplified view - Focus on what matters
          </Text>

          <TouchableOpacity
            style={[styles.bigEmergencyButton, { backgroundColor: '#FF6B6B' }]}
            onPress={() => handleActionPress('SendMoney', 'Send Money')}
          >
            <Text style={styles.bigEmergencyEmoji}>💸</Text>
            <Text style={styles.bigEmergencyText}>Send Money</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.bigEmergencyButton, { backgroundColor: '#FFA500' }]}
            onPress={() => handleActionPress('Balance', 'Balance')}
          >
            <Text style={styles.bigEmergencyEmoji}>💰</Text>
            <Text style={styles.bigEmergencyText}>Check Balance</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.exitEmergencyButton}
            onPress={toggleEmergencyMode}
          >
            <Text style={styles.exitEmergencyButtonText}>Exit Calm Mode</Text>
          </TouchableOpacity>
        </View>
      );
    }

    // Highlighted layout from bandit
    if (useHighlightedLayout) {
      return <HighlightedActionsLayout {...props} />;
    }

    // Adaptive layout based on cognitive load
    if (!userHasCustomized) {
      if (cognitiveLoadScore > 0.6) {
        return <CardsLayout {...props} showDescriptions={true} />;
      } else if (cognitiveLoadScore > 0.3) {
        return <ListLayout {...props} />;
      }
    }

    // User custom layout
    switch (uiPrefs.layoutMode) {
      case 'list':
        return <ListLayout {...props} />;
      case 'cards':
        return <CardsLayout {...props} />;
      default:
        return <GridLayout {...props} />;
    }
  };


  // ===== MAIN RENDER =====
  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.bg }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>

        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={[styles.greeting, { color: theme.text }]}>
              Hello, {user?.displayName || 'User'}! 👋
            </Text>
            <Text style={[styles.email, { color: theme.textLight }]}>
              {user?.email}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.settingsButton}
            onPress={() => setSettingsVisible(true)}
          >
            <Ionicons name="settings-outline" size={24} color={theme.text} />
          </TouchableOpacity>
        </View>

        {/* Model Status Indicator */}
        <View style={styles.modelIndicator}>
          <View style={[
            styles.modelBadge,
            { backgroundColor: hasPersonalizedModel ? '#4CAF50' : '#9E9E9E' }
          ]}>
            <MaterialCommunityIcons 
              name={hasPersonalizedModel ? "brain" : "account"} 
              size={16} 
              color="#fff" 
            />
            <Text style={styles.modelBadgeText}>
              {hasPersonalizedModel ? ' Personalized' : ' Standard'}
            </Text>
          </View>
          <Text style={styles.cognitiveLoadIndicator}>
            Load: {(cognitiveLoadScore * 100).toFixed(0)}%
          </Text>
        </View>

        {/* Cognitive Load Banner */}
        {cognitiveLoadScore > 0.7 && !emergencyMode && (
          <View style={styles.cognitiveLoadBanner}>
            <Ionicons name="alert-circle" size={24} color="#FF6B00" />
            <Text style={styles.cognitiveLoadText}>
              Feeling overwhelmed? Try Calm Mode for a simpler view.
            </Text>
            <TouchableOpacity
              style={styles.calmModeButton}
              onPress={toggleEmergencyMode}
            >
              <Text style={styles.calmModeButtonText}>Try It</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* AI Assistant Button */}
        <TouchableOpacity
          style={styles.aiButton}
          onPress={() => setAiModalVisible(true)}
        >
          <MaterialCommunityIcons name="robot" size={24} color="#fff" />
          <Text style={styles.aiButtonText}>
            Ask AI Assistant
          </Text>
          <Ionicons name="mic" size={20} color="#fff" />
        </TouchableOpacity>

        {/* Actions Layout */}
        {renderLayout()}

      </ScrollView>

      {/* Emergency Mode FAB */}
      {!emergencyMode && (
        <TouchableOpacity
          style={styles.emergencyButton}
          onPress={toggleEmergencyMode}
        >
          <Ionicons name="alert-circle" size={20} color="#fff" />
          <Text style={styles.emergencyButtonText}>Calm Mode</Text>
        </TouchableOpacity>
      )}

      {/* MCP Modal */}
      <Modal
        visible={aiModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setAiModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.mcpModal}>
            <View style={styles.mcpHeader}>
              <Text style={styles.mcpTitle}>🤖 AI Assistant</Text>
              <TouchableOpacity onPress={() => setAiModalVisible(false)}>
                <Ionicons name="close" size={28} color="#333" />
              </TouchableOpacity>
            </View>

            {isSupported && (
              <View style={styles.infoBanner}>
                <Ionicons name="mic" size={16} color="#1976D2" />
                <Text style={styles.infoText}>
                  Tap the microphone to use voice input
                </Text>
              </View>
            )}

            {isListening && (
              <View style={styles.listeningIndicator}>
                <View style={styles.listeningDot} />
                <Text style={styles.listeningText}>Listening...</Text>
              </View>
            )}

            {voiceError && (
              <View style={styles.errorBanner}>
                <Ionicons name="warning" size={16} color="#D32F2F" />
                <Text style={styles.errorText}>{voiceError}</Text>
              </View>
            )}

            <Text style={styles.mcpLabel}>What would you like to do?</Text>
            <TextInput
              style={styles.mcpInput}
              placeholder="E.g., 'Send money to John' or 'Check my balance'"
              value={mcpQuery}
              onChangeText={setMcpQuery}
              multiline
            />

            <View style={{ flexDirection: 'row', gap: 10 }}>
              {isSupported && (
                <TouchableOpacity
                  style={[styles.voiceButton, { 
                    backgroundColor: isListening ? '#FF4500' : colors.softBlue 
                  }]}
                  onPress={isListening ? stopListening : startListening}
                  disabled={mcpLoading}
                >
                  <Ionicons 
                    name={isListening ? "stop" : "mic"} 
                    size={24} 
                    color="#fff" 
                  />
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[
                  styles.mcpButton,
                  { flex: 1 },
                  (!mcpQuery.trim() || mcpLoading) && styles.mcpButtonDisabled
                ]}
                onPress={handleMCPQuery}
                disabled={!mcpQuery.trim() || mcpLoading}
              >
                {mcpLoading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <>
                    <Text style={styles.mcpButtonText}>Go</Text>
                    <Ionicons name="arrow-forward" size={18} color="#fff" />
                  </>
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.examples}>
              <Text style={styles.examplesTitle}>Try saying:</Text>
              <View style={styles.examplesGrid}>
                {['💸 Send money', '💰 Check balance', '📊 View history', '💳 Add card'].map((ex) => (
                  <TouchableOpacity
                    key={ex}
                    style={styles.exampleChip}
                    onPress={() => setMcpQuery(ex.split(' ').slice(1).join(' '))}
                  >
                    <Text style={styles.exampleEmoji}>{ex.split(' ')[0]}</Text>
                    <Text style={styles.exampleText}>{ex.split(' ').slice(1).join(' ')}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Bandit Personalization Modal */}
      <Modal
        visible={banditModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setBanditModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.banditModalContainer}>
            <Text style={styles.banditModalTitle}>✨ Personalize Your Experience</Text>
            <Text style={styles.banditModalText}>
              We can customize your home screen based on how you use the app. Would you like to enable personalization?
            </Text>
            <View style={styles.banditModalButtons}>
              <TouchableOpacity
                style={[styles.banditModalButton, { backgroundColor: '#ccc' }]}
                onPress={() => setBanditModalVisible(false)}
              >
                <Text style={[styles.banditModalButtonText, { color: '#666' }]}>
                  Not Now
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.banditModalButton}
                onPress={handleBanditAccept}
              >
                <Text style={styles.banditModalButtonText}>Yes, Personalize</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Settings Modal */}
      <Modal
        visible={settingsVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setSettingsVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.settingsModal}>
            <View style={styles.settingsHeader}>
              <Text style={styles.settingsTitle}>⚙️ Settings</Text>
              <TouchableOpacity onPress={() => setSettingsVisible(false)}>
                <Ionicons name="close" size={28} color="#333" />
              </TouchableOpacity>
            </View>

            <ScrollView>
              {/* Layout Mode */}
              <View style={styles.settingSection}>
                <Text style={styles.settingLabel}>Layout Style</Text>
                <View style={styles.choiceRow}>
                  {(['grid', 'list', 'cards'] as const).map((mode) => (
                    <TouchableOpacity
                      key={mode}
                      style={[
                        styles.choiceButton,
                        uiPrefs.layoutMode === mode && styles.choiceActive
                      ]}
                      onPress={() => {
                        savePreferences({ ...uiPrefs, layoutMode: mode });
                        setUserHasCustomized(true);
                        AsyncStorage.setItem('userHasCustomized', 'true');
                      }}
                    >
                      <Ionicons
                        name={mode === 'grid' ? 'grid' : mode === 'list' ? 'list' : 'albums'}
                        size={24}
                        color={uiPrefs.layoutMode === mode ? '#fff' : '#666'}
                      />
                      <Text style={[
                        styles.choiceText,
                        uiPrefs.layoutMode === mode && styles.choiceTextActive
                      ]}>
                        {mode.charAt(0).toUpperCase() + mode.slice(1)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Theme */}
              <View style={styles.settingSection}>
                <Text style={styles.settingLabel}>Color Theme</Text>
                <View style={styles.choiceRow}>
                  {(['light', 'dark', 'colorful'] as const).map((theme) => (
                    <TouchableOpacity
                      key={theme}
                      style={[
                        styles.choiceButton,
                        uiPrefs.colorTheme === theme && styles.choiceActive
                      ]}
                      onPress={() => savePreferences({ ...uiPrefs, colorTheme: theme })}
                    >
                      <View style={[
                        styles.colorPreview,
                        { backgroundColor: THEMES[theme].bg }
                      ]} />
                      <Text style={[
                        styles.choiceText,
                        uiPrefs.colorTheme === theme && styles.choiceTextActive
                      ]}>
                        {theme.charAt(0).toUpperCase() + theme.slice(1)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Toggles */}
              <View style={styles.settingSection}>
                <View style={styles.toggleRow}>
                  <Text style={styles.settingLabel}>Show Descriptions</Text>
                  <Switch
                    value={uiPrefs.showDescriptions}
                    onValueChange={(val) =>
                      savePreferences({ ...uiPrefs, showDescriptions: val })
                    }
                  />
                </View>
              </View>

              <View style={styles.settingSection}>
                <View style={styles.toggleRow}>
                  <Text style={styles.settingLabel}>Sound Effects</Text>
                  <Switch
                    value={uiPrefs.soundEnabled}
                    onValueChange={(val) =>
                      savePreferences({ ...uiPrefs, soundEnabled: val })
                    }
                  />
                </View>
              </View>

              <TouchableOpacity
                style={styles.doneButton}
                onPress={() => setSettingsVisible(false)}
              >
                <Text style={styles.doneButtonText}>Done</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Survey Modal */}
      <Modal
        visible={surveyVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSurveyVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.surveyModal}>
            <Text style={styles.surveyTitle}>📋 Quick Survey</Text>
            <Text style={styles.surveySubtitle}>
              Help us understand your preferences (1 = Low, 5 = High)
            </Text>

            <ScrollView>
              {SURVEY_QUESTIONS.map((question, idx) => (
                <View key={idx} style={styles.surveyRow}>
                  <Text style={styles.surveyQuestion}>
                    {idx + 1}. {question}
                  </Text>
                  <View style={styles.surveyChoices}>
                    {[1, 2, 3, 4, 5].map((val) => (
                      <TouchableOpacity
                        key={val}
                        style={[
                          styles.surveyChoice,
                          surveyAnswers[idx] === val && styles.surveyChoiceActive
                        ]}
                        onPress={() => {
                          const newAnswers = [...surveyAnswers];
                          newAnswers[idx] = val;
                          setSurveyAnswers(newAnswers);
                        }}
                      >
                        <Text style={[
                          styles.surveyChoiceText,
                          surveyAnswers[idx] === val && styles.surveyChoiceTextActive
                        ]}>
                          {val}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              ))}

              <TouchableOpacity
                style={[
                  styles.doneButton,
                  surveyAnswers.some(a => a === 0) && { opacity: 0.5 }
                ]}
                onPress={handleSurveySubmit}
                disabled={surveyAnswers.some(a => a === 0)}
              >
                <Text style={styles.doneButtonText}>
                  {surveyAnswers.some(a => a === 0) ? 'Answer All Questions' : 'Submit'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.surveySkipButton}
                onPress={() => setSurveyVisible(false)}
              >
                <Text style={styles.surveySkipText}>Skip for now</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
};

// ===== STYLESHEET =====
const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 100,
  },

  // Header
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 10,
  },
  headerLeft: {
    flex: 1,
  },
  greeting: {
    fontSize: 26,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  email: {
    fontSize: 14,
  },
  settingsButton: {
    padding: 8,
  },

  // Model Status
  modelIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  modelBadge: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
  },
  modelBadgeText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  cognitiveLoadIndicator: {
    fontSize: 12,
    color: '#666',
    fontWeight: '500',
  },

  // Cognitive Load Banner
  cognitiveLoadBanner: {
    backgroundColor: '#FFF3E0',
    marginHorizontal: 20,
    marginBottom: 16,
    padding: 14,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderLeftWidth: 4,
    borderLeftColor: '#FF6B00',
  },
  cognitiveLoadText: {
    flex: 1,
    fontSize: 14,
    color: '#E65100',
    fontWeight: '500',
  },
  calmModeButton: {
    backgroundColor: '#FF6B00',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  calmModeButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },

  // AI Button
  aiButton: {
    backgroundColor: colors.softBlue,
    marginHorizontal: 20,
    marginBottom: 20,
    padding: 16,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  aiButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    flex: 1,
    textAlign: 'center',
  },

  // Grid Layout
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 12,
    gap: 12,
  },
  gridItem: {
    width: '47%',
    aspectRatio: 1,
    borderRadius: 16,
    padding: 16,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  emoji: {
    fontSize: 44,
    marginBottom: 8,
  },
  gridText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  gridDescription: {
    color: '#fff',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 4,
    opacity: 0.9,
  },

  // List Layout
  listContainer: {
    padding: 16,
    gap: 12,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    gap: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  emojiLarge: {
    fontSize: 36,
  },
  listText: {
    fontSize: 17,
    fontWeight: '600',
  },
  listDescription: {
    fontSize: 13,
    marginTop: 2,
  },

  // Cards Layout
  cardsContainer: {
    padding: 16,
    gap: 16,
  },
  card: {
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 5,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginBottom: 14,
  },
  emojiCard: {
    fontSize: 40,
  },
  cardText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  cardDescription: {
    color: '#fff',
    fontSize: 13,
    marginTop: 4,
    opacity: 0.95,
  },
  cardButton: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignSelf: 'flex-start',
  },
  cardButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },

  // Highlighted Layout
  highlightedContainer: {
    padding: 16,
  },
  highlightedTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  highlightedItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    borderRadius: 16,
    marginBottom: 12,
    gap: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  highlightedText: {
    color: '#fff',
    fontSize: 19,
    fontWeight: 'bold',
  },
  highlightedDescription: {
    color: '#fff',
    fontSize: 13,
    marginTop: 4,
    opacity: 0.9,
  },

  // Emergency Mode
  emergencyContainer: {
    padding: 24,
    alignItems: 'center',
  },
  emergencyTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
  },
  emergencySubtitle: {
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 32,
  },
  bigEmergencyButton: {
    width: '100%',
    padding: 28,
    borderRadius: 20,
    marginBottom: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 5,
  },
  bigEmergencyEmoji: {
    fontSize: 56,
    marginBottom: 12,
  },
  bigEmergencyText: {
    color: '#fff',
    fontSize: 24,
    fontWeight: 'bold',
  },
  exitEmergencyButton: {
    marginTop: 20,
    padding: 14,
    backgroundColor: '#f0f0f0',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  exitEmergencyButtonText: {
    fontSize: 15,
    color: '#666',
    fontWeight: '600',
  },

  // Emergency FAB
  emergencyButton: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    backgroundColor: '#FF4500',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 30,
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  emergencyButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },

  // Modal Overlay
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  // MCP Modal
  mcpModal: {
    width: '100%',
    maxWidth: 500,
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
  },
  mcpHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  mcpTitle: {
    fontSize: 22,
    fontWeight: 'bold',
  },
  voiceButton: {
    padding: 12,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoBanner: {
    backgroundColor: '#E3F2FD',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 8,
    gap: 8,
    marginBottom: 12,
  },
  infoText: {
    flex: 1,
    fontSize: 12,
    color: '#1976D2',
  },
  listeningIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFEBEE',
    padding: 12,
    borderRadius: 10,
    gap: 10,
    marginBottom: 12,
  },
  listeningDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#FF4500',
  },
  listeningText: {
    fontSize: 14,
    color: '#D32F2F',
    fontWeight: '500',
  },
  errorBanner: {
    backgroundColor: '#FFEBEE',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 8,
    gap: 8,
    marginBottom: 12,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    color: '#D32F2F',
  },
  mcpLabel: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 10,
    color: '#333',
  },
  mcpInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    backgroundColor: '#fafafa',
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    minHeight: 80,
    textAlignVertical: 'top',
    marginBottom: 14,
  },
  mcpButton: {
    backgroundColor: colors.softBlue,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 15,
    borderRadius: 12,
    gap: 8,
  },
  mcpButtonDisabled: {
    opacity: 0.5,
  },
  mcpButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  examples: {
    marginTop: 20,
  },
  examplesTitle: {
    fontSize: 12,
    color: '#666',
    marginBottom: 10,
    fontWeight: '600',
  },
  examplesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  exampleChip: {
    backgroundColor: '#E3F2FD',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#BBDEFB',
  },
  exampleEmoji: {
    fontSize: 16,
    marginRight: 6,
  },
  exampleText: {
    fontSize: 13,
    color: colors.softBlue,
    fontWeight: '500',
  },

  // Bandit Modal
  banditModalContainer: {
    width: '85%',
    maxWidth: 400,
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 24,
    alignItems: 'center',
  },
  banditModalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 12,
    textAlign: 'center',
  },
  banditModalText: {
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 24,
    color: '#666',
    lineHeight: 22,
  },
  banditModalButtons: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  banditModalButton: {
    flex: 1,
    paddingVertical: 14,
    backgroundColor: colors.softBlue,
    borderRadius: 12,
    alignItems: 'center',
  },
  banditModalButtonText: {
    fontSize: 15,
    color: '#fff',
    fontWeight: '600',
  },

  // Settings Modal
  settingsModal: {
    width: '100%',
    maxWidth: 500,
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 24,
    maxHeight: '85%',
  },
  settingsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  settingsTitle: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  settingSection: {
    marginBottom: 24,
  },
  settingLabel: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 12,
    color: '#333',
  },
  choiceRow: {
    flexDirection: 'row',
    gap: 10,
  },
  choiceButton: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'center',
    padding: 14,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#e0e0e0',
    backgroundColor: '#fafafa',
  },
  choiceActive: {
    backgroundColor: colors.softBlue,
    borderColor: colors.softBlue,
  },
  choiceText: {
    fontSize: 13,
    color: '#666',
    marginTop: 6,
    fontWeight: '500',
  },
  choiceTextActive: {
    color: '#fff',
    fontWeight: '600',
  },
  colorPreview: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#ddd',
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  doneButton: {
    backgroundColor: colors.softBlue,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 10,
  },
  doneButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },

  // Survey Modal
  surveyModal: {
    width: '100%',
    maxWidth: 500,
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 24,
    maxHeight: '85%',
  },
  surveyTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
  },
  surveySubtitle: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 20,
  },
  surveyRow: {
    marginBottom: 24,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  surveyQuestion: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 12,
    color: '#333',
    lineHeight: 22,
  },
  surveyChoices: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  surveyChoice: {
    flex: 1,
    aspectRatio: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#e0e0e0',
    backgroundColor: '#fafafa',
  },
  surveyChoiceActive: {
    backgroundColor: colors.softBlue,
    borderColor: colors.softBlue,
  },
  surveyChoiceText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#666',
  },
  surveyChoiceTextActive: {
    color: '#fff',
  },
  surveySkipButton: {
    alignItems: 'center',
    marginTop: 12,
    padding: 8,
  },
  surveySkipText: {
    fontSize: 14,
    color: '#999',
    textDecorationLine: 'underline',
  },
});

export default HomeScreen;
