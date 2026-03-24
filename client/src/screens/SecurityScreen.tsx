import React from 'react';
import { View, Text, StyleSheet, Switch } from 'react-native';
import { colors } from '../theme/colors';

export const SecurityScreen: React.FC = () => {
  const [biometric, setBiometric] = React.useState(true);
  const [otp, setOtp] = React.useState(true);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Security</Text>
      <View style={styles.row}>
        <Text style={styles.rowLabel}>Enable Biometric Unlock</Text>
        <Switch value={biometric} onValueChange={setBiometric} />
      </View>
      <View style={styles.row}>
        <Text style={styles.rowLabel}>Require OTP on Login</Text>
        <Switch value={otp} onValueChange={setOtp} />
      </View>
      <Text style={styles.caption}>Sensitive data is encrypted at rest and in transit.</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20 },
  title: {
    fontSize: 24,
    color: colors.softBlue,
    fontFamily: 'Lexend_700Bold',
    marginBottom: 12,
  },
  row: {
    backgroundColor: colors.warmBeige,
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  rowLabel: { fontSize: 16, color: '#000', fontFamily: 'Lexend_700Bold' },
  caption: { fontSize: 12, color: '#000', fontFamily: 'Lexend_400Regular', marginTop: 8 },
});


