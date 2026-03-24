import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { colors } from '../theme/colors';

export const ReceiveMoneyScreen: React.FC = () => {
  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Receive Money</Text>
        <Text style={styles.body}>Share your identifier or show QR to receive funds.</Text>
        <TouchableOpacity style={styles.button}>
          <Text style={styles.buttonText}>Show QR</Text>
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
    marginBottom: 10,
  },
  body: {
    fontSize: 14,
    color: '#000',
    fontFamily: 'Lexend_400Regular',
    marginBottom: 16,
  },
  button: {
    backgroundColor: colors.buttonPrimary,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  buttonText: {
    color: '#000',
    fontSize: 16,
    fontFamily: 'Lexend_700Bold',
  },
});


