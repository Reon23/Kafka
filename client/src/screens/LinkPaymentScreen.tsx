import React from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity } from 'react-native';
import { colors } from '../theme/colors';

export const LinkPaymentScreen: React.FC = () => {
  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Link Bank / Card</Text>
        <Text style={styles.label}>Account/Card Number</Text>
        <TextInput style={styles.input} placeholder="•••• •••• •••• ••••" placeholderTextColor={colors.coolGray} />
        <Text style={styles.label}>Name on Account</Text>
        <TextInput style={styles.input} placeholder="Full Name" placeholderTextColor={colors.coolGray} />
        <TouchableOpacity style={styles.button}>
          <Text style={styles.buttonText}>Verify</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
  },
  card: {
    backgroundColor: colors.warmBeige,
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  title: {
    fontSize: 24,
    color: colors.softBlue,
    fontFamily: 'Lexend_700Bold',
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    color: '#000',
    fontFamily: 'Lexend_700Bold',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.coolGray,
    borderRadius: 12,
    padding: 14,
    backgroundColor: colors.warmBeige,
    color: '#000',
    fontFamily: 'Lexend_400Regular',
    marginBottom: 14,
  },
  button: {
    backgroundColor: colors.buttonPrimary,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonText: {
    color: '#000',
    fontSize: 16,
    fontFamily: 'Lexend_700Bold',
  },
});


