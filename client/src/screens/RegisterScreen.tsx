import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { colors } from '../theme/colors';
import { NeurodivergentTestScreen } from './NeurodivergentTestScreen';

interface RegisterScreenProps {
  onSwitchToLogin: () => void;
  onRegistrationSuccess: () => void;
}

export const RegisterScreen: React.FC<RegisterScreenProps> = ({
  onSwitchToLogin,
  onRegistrationSuccess,
}) => {
  // Input fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Auth context
  const { register, isLoading } = useAuth();

  // Flow control states
  const [step, setStep] = useState<'register' | 'askNeuro' | 'askDisease' | 'neuroTest'>('register');
  const [selectedDisease, setSelectedDisease] = useState('');

  // -------------------------
  // Registration Handler
  // -------------------------
  const handleRegister = async () => {
    if (!name.trim() || !email.trim() || !password.trim() || !confirmPassword.trim()) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert('Error', 'Passwords do not match');
      return;
    }

    if (password.length < 6) {
      Alert.alert('Error', 'Password must be at least 6 characters long');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      Alert.alert('Error', 'Please enter a valid email address');
      return;
    }

    try {
      const success = await register(name.trim(), email.trim(), password);
      if (success) {
        setStep('askNeuro');
      } else {
        Alert.alert('Error', 'Registration failed. Please try again.');
      }
    } catch (err) {
      console.error(err);
      Alert.alert('Error', 'Something went wrong. Please try again.');
    }
  };

  // -------------------------
  // Handle Neuro Answer
  // -------------------------
  const handleNeuroAnswer = (isNeuro: boolean) => {
    if (isNeuro) {
      setStep('askDisease');
    } else {
      setStep('neuroTest');
    }
  };

  // -------------------------
  // Disease Submission
  // -------------------------
  const handleDiseaseSubmit = () => {
    if (!selectedDisease.trim()) {
      Alert.alert('Error', 'Please specify your condition');
      return;
    }
    onRegistrationSuccess();
  };

  // -------------------------
  // Neuro Test Completion
  // -------------------------
  const handleTestComplete = (results: any) => {
    console.log('Neurodivergent Test Results:', results);
    onRegistrationSuccess();
  };

  // -------------------------
  // Render Neuro Test
  // -------------------------
  if (step === 'neuroTest') {
    return <NeurodivergentTestScreen onComplete={handleTestComplete} />;
  }

  // -------------------------
  // Main Render
  // -------------------------
  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        <View style={styles.content}>
          {/* STEP 1: REGISTER */}
          {step === 'register' && (
            <>
              <Text style={styles.title}>Create Account</Text>
              <Text style={styles.subtitle}>Sign up to get started</Text>

              <View style={styles.form}>
                <View style={styles.inputContainer}>
                  <Text style={styles.label}>Full Name</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Enter your full name"
                    placeholderTextColor={colors.coolGray}
                    value={name}
                    onChangeText={setName}
                  />
                </View>

                <View style={styles.inputContainer}>
                  <Text style={styles.label}>Email</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Enter your email"
                    placeholderTextColor={colors.coolGray}
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                </View>

                <View style={styles.inputContainer}>
                  <Text style={styles.label}>Password</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Enter your password"
                    placeholderTextColor={colors.coolGray}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                  />
                </View>

                <View style={styles.inputContainer}>
                  <Text style={styles.label}>Confirm Password</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Confirm your password"
                    placeholderTextColor={colors.coolGray}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    secureTextEntry
                  />
                </View>

                <TouchableOpacity
                  style={[styles.button, isLoading && styles.buttonDisabled]}
                  onPress={handleRegister}
                  disabled={isLoading}
                >
                  <Text style={styles.buttonText}>
                    {isLoading ? 'Creating Account...' : 'Next'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.switchButton} onPress={onSwitchToLogin}>
                  <Text style={styles.switchText}>
                    Already have an account?{' '}
                    <Text style={styles.switchTextBold}>Sign In</Text>
                  </Text>
                </TouchableOpacity>
              </View>
            </>
          )}

          {/* STEP 2: ASK NEURO */}
          {step === 'askNeuro' && (
            <View>
              <Text style={styles.title}>Are you neurodivergent?</Text>
              <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 20 }}>
                <TouchableOpacity
                  style={[styles.button, { marginRight: 10 }]}
                  onPress={() => handleNeuroAnswer(true)}
                >
                  <Text style={styles.buttonText}>Yes</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.button}
                  onPress={() => handleNeuroAnswer(false)}
                >
                  <Text style={styles.buttonText}>No</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* STEP 3: ASK DISEASE */}
          {step === 'askDisease' && (
            <View>
              <Text style={styles.title}>What neurodivergent condition do you have?</Text>
              <TextInput
                style={[styles.input, { marginTop: 20 }]}
                placeholder="e.g. ADHD, Autism, Dyslexia"
                placeholderTextColor={colors.coolGray}
                value={selectedDisease}
                onChangeText={setSelectedDisease}
              />
              <TouchableOpacity
                style={[styles.button, { marginTop: 20 }]}
                onPress={handleDiseaseSubmit}
              >
                <Text style={styles.buttonText}>Continue</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

// -------------------------
// Styles
// -------------------------
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  content: {
    backgroundColor: colors.warmBeige,
    borderRadius: 20,
    padding: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: colors.softBlue,
    textAlign: 'center',
    marginBottom: 8,
    fontFamily: 'Lexend_700Bold',
  },
  subtitle: {
    fontSize: 16,
    color: '#000',
    textAlign: 'center',
    marginBottom: 30,
  },
  form: {
    gap: 20,
  },
  inputContainer: {
    gap: 8,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
  },
  input: {
    borderWidth: 1,
    borderColor: colors.coolGray,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    backgroundColor: colors.warmBeige,
    color: '#000',
  },
  button: {
    backgroundColor: colors.buttonPrimary,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 10,
  },
  buttonDisabled: {
    backgroundColor: colors.coolGray,
  },
  buttonText: {
    color: '#000',
    fontSize: 16,
    fontWeight: '600',
  },
  switchButton: {
    alignItems: 'center',
    marginTop: 20,
  },
  switchText: {
    fontSize: 14,
    color: '#000',
  },
  switchTextBold: {
    color: colors.softBlue,
    fontWeight: '600',
  },
});
