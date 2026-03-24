import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from "react";
import * as SecureStore from "expo-secure-store";
import axios from "axios";

// ============= TYPES =============
interface TestResult {
  category: string;
  score: number;
  maxScore: number;
  focus_on_task_ability: number;
  prefer_routines: number;
  social_level: number;
  easily_distracted: number;
  hyperfocus_on_interest: number;
  plan_difficulty: number;
  sensory_overload: number;
  forgetfulness: number;
  prefer_speaking: number;
  understand_social_cues: number;
}

interface User {
  id: string;
  email: string;
  name: string;
  testResults?: TestResult[];
  sessionCount?: number;
  hasCompletedSurvey?: boolean; // NEW: Track survey completion
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  hasPendingRegistration: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  register: (name: string, email: string, password: string) => Promise<boolean>;
  completeTest: (results: any) => Promise<void>;
  logout: () => Promise<void>;
  retakeSurvey: () => Promise<void>; // NEW: Allow retaking survey
}

// ============= CONTEXT =============
export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

interface AuthProviderProps {
  children: ReactNode;
}

// ============= PROVIDER =============
export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasPendingRegistration, setHasPendingRegistration] = useState(false);

  // ===== LOAD STORED AUTH ON APP START =====
  useEffect(() => {
    loadStoredAuth();
  }, []);

  const loadStoredAuth = async () => {
    try {
      console.log("🔍 Loading stored authentication...");
      
      const storedUser = await SecureStore.getItemAsync("user");
      
      if (storedUser) {
        const parsedUser: User = JSON.parse(storedUser);
        const newSessionCount = (parsedUser.sessionCount || 0) + 1;
        
        // Check if user has completed survey
        const surveyCompleted = await SecureStore.getItemAsync("surveyCompleted");
        const hasCompletedSurvey = surveyCompleted === "true" || parsedUser.hasCompletedSurvey === true;
        
        const updatedUser: User = {
          ...parsedUser,
          sessionCount: newSessionCount,
          hasCompletedSurvey: hasCompletedSurvey,
        };

        setUser(updatedUser);
        await SecureStore.setItemAsync("user", JSON.stringify(updatedUser));
        
        // Set pending registration flag if survey not completed
        if (!hasCompletedSurvey) {
          console.log("⚠️ User has not completed survey yet");
          setHasPendingRegistration(true);
        } else {
          console.log("✅ User has completed survey");
          setHasPendingRegistration(false);
        }
        
        console.log(`✅ User loaded: ${updatedUser.email} (Session: ${newSessionCount})`);
      } else {
        console.log("ℹ️ No stored user found");
      }
    } catch (error) {
      console.error("❌ Error loading stored auth:", error);
    } finally {
      setIsLoading(false);
    }
  };

  // ===== LOGIN =====
  const login = async (email: string, password: string): Promise<boolean> => {
    try {
      setIsLoading(true);
      console.log("🔐 Attempting login for:", email);

      const response = await axios.post("http://10.72.3.229:3000/api/login", {
        email,
        password,
      });

      if (response.status === 200) {
        const userFromApi = response.data.user;
        
        // Check if user has completed survey (from backend or local storage)
        const surveyCompleted = await SecureStore.getItemAsync("surveyCompleted");
        const hasCompletedSurvey = surveyCompleted === "true" || userFromApi.hasCompletedSurvey === true;
        
        const userDataWithSession: User = {
          ...userFromApi,
          sessionCount: 1,
          hasCompletedSurvey: hasCompletedSurvey,
        };

        setUser(userDataWithSession);
        await SecureStore.setItemAsync("user", JSON.stringify(userDataWithSession));

        // Set pending flag if survey not completed
        if (!hasCompletedSurvey) {
          setHasPendingRegistration(true);
          console.log("⚠️ Login successful but survey pending");
        } else {
          setHasPendingRegistration(false);
          console.log("✅ Login successful with completed survey");
        }

        console.log("✅ Login successful for user:", userDataWithSession.id);
        return true;
      }

      return false;
    } catch (error: any) {
      console.error("❌ Login error:", error.response?.data || error.message);
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  // ===== REGISTER =====
  const register = async (
    name: string,
    email: string,
    password: string,
  ): Promise<boolean> => {
    setIsLoading(true);
    console.log("📝 Attempting registration for:", email);

    try {
      const response = await axios.post("http://10.72.3.229:3000/api/signup", {
        name,
        email,
        password,
      });
      
      console.log("📥 Registration response:", response.status);
      
      if (response.status === 201) {
        const newUser: User = {
          id: response.data.user.id,
          email: response.data.user.email,
          name: response.data.user.name,
          sessionCount: 1,
          hasCompletedSurvey: false, // NEW: Explicitly mark as not completed
        };

        console.log("✅ Registration successful. User ID:", newUser.id);
        
        // Set user state immediately
        setUser(newUser);
        
        // Store in SecureStore
        await SecureStore.setItemAsync("user", JSON.stringify(newUser));
        
        // Mark survey as NOT completed
        await SecureStore.setItemAsync("surveyCompleted", "false");
        
        // Flag that they MUST complete the survey
        setHasPendingRegistration(true);
        
        console.log("🎯 New user must complete neurodivergent survey");
        
        setIsLoading(false);
        return true;
      } else {
        console.warn("⚠️ Registration returned unexpected status:", response.status);
        setIsLoading(false);
        return false;
      }
    } catch (error: any) {
      console.error("❌ Registration error:", error.response?.data || error.message);
      setIsLoading(false);
      return false;
    }
  };

  // ===== COMPLETE TEST =====
  const completeTest = async (results: any) => {
    try {
      console.log("📊 Submitting test results for user:", user?.id);
      console.log("Test results:", results);

      if (!user?.id) {
        console.error("❌ No user ID available for test completion");
        throw new Error("User ID not found");
      }

      const basePayload: any = {
        user_id: user.id,
        isDivergent: results.isDivergent,
      };

      if (results.isDivergent) {
        basePayload.type = results.condition;
        console.log("🧠 User is neurodivergent:", results.condition);
      } else {
        Object.assign(basePayload, results.result);
        console.log("📝 User completed full survey");
      }

      const response = await axios.post(
        "http://10.72.3.229:3000/api/submitform",
        basePayload,
      );

      console.log("✅ Test submitted successfully:", response.data);
      
      // Mark survey as completed
      await SecureStore.setItemAsync("surveyCompleted", "true");
      
      // Update user object
      const updatedUser: User = {
        ...user,
        hasCompletedSurvey: true,
        testResults: results,
      };
      
      setUser(updatedUser);
      await SecureStore.setItemAsync("user", JSON.stringify(updatedUser));
      
      // Clear the pending registration flag
      setHasPendingRegistration(false);
      
      console.log("🎉 Survey completed! User can now access the app.");
    } catch (error: any) {
      console.error(
        "❌ Error completing test:",
        error.response?.data || error.message,
      );
      throw error;
    }
  };

  // ===== RETAKE SURVEY (NEW) =====
  const retakeSurvey = async () => {
    try {
      console.log("🔄 User requesting to retake survey");
      
      // Clear survey completion status
      await SecureStore.setItemAsync("surveyCompleted", "false");
      
      // Update user object
      if (user) {
        const updatedUser: User = {
          ...user,
          hasCompletedSurvey: false,
        };
        
        setUser(updatedUser);
        await SecureStore.setItemAsync("user", JSON.stringify(updatedUser));
      }
      
      // Set pending registration flag
      setHasPendingRegistration(true);
      
      console.log("✅ Survey reset. User can retake the survey.");
    } catch (error) {
      console.error("❌ Error resetting survey:", error);
      throw error;
    }
  };

  // ===== LOGOUT =====
  const logout = async () => {
    try {
      console.log("👋 Logging out user:", user?.email);
      
      setUser(null);
      setHasPendingRegistration(false);
      
      // Clear all stored data
      await SecureStore.deleteItemAsync("user");
      await SecureStore.deleteItemAsync("surveyCompleted");
      
      console.log("✅ Logout successful");
    } catch (error) {
      console.error("❌ Logout error:", error);
    }
  };

  // ===== CONTEXT VALUE =====
  const value: AuthContextType = {
    user,
    isLoading,
    hasPendingRegistration,
    login,
    register,
    completeTest,
    logout,
    retakeSurvey,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
