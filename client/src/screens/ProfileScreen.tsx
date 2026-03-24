import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';
import { useAuth } from '../contexts/AuthContext';
import { colors } from '../theme/colors';

export const ProfileScreen: React.FC = () => {
  const { user } = useAuth();
  const [qrVisible, setQrVisible] = useState(false);

  // Generate unique UPI ID based on user's email prefix
  const generateUpiId = (email?: string) => {
    if (!email) return 'username@paym';
    const prefix = email.split('@')[0];
    return `${prefix}@paym`;
  };

  const upiId = generateUpiId(user?.email);

  // Generate UPI Payment URI
  const generateUpiUri = () => {
    // Format: upi://pay?pa=<payee_address>&pn=<payee_name>&tn=<transaction_note>&am=<amount>&cu=<currency>
    // Here, pa = upiId, pn = user name
    return `upi://pay?pa=${upiId}&pn=${encodeURIComponent(user?.name || 'User')}&tn=Payment&cu=INR`;
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Ionicons name="person-circle-outline" size={80} color={colors.softBlue} />
        <Text style={styles.name}>{user?.name || 'User Name'}</Text>
        <Text style={styles.email}>{user?.email}</Text>
      </View>

      <View style={styles.infoBox}>
        <Text style={styles.label}>Phone Number</Text>
        <Text style={styles.value}>{user?.phone || '+91 98765 43210'}</Text>

        <Text style={styles.label}>UPI ID</Text>
        <Text style={styles.value}>{upiId}</Text>
      </View>

      <TouchableOpacity style={styles.qrButton} onPress={() => setQrVisible(true)}>
        <Ionicons name="qr-code-outline" size={24} color="#000" />
        <Text style={styles.qrText}>Your QR Code</Text>
      </TouchableOpacity>

      {/* QR Code Modal */}
      <Modal
        visible={qrVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setQrVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.qrModal}>
            <Text style={styles.modalTitle}>Scan to Pay</Text>
            <QRCode value={generateUpiUri()} size={200} />
            <Text style={styles.upiText}>{upiId}</Text>
            <TouchableOpacity style={styles.closeButton} onPress={() => setQrVisible(false)}>
              <Text style={styles.closeButtonText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.warmBeige,
    alignItems: 'center',
    padding: 20,
  },
  header: {
    alignItems: 'center',
    marginBottom: 30,
  },
  name: {
    fontSize: 22,
    fontFamily: 'Lexend_700Bold',
    color: '#000',
    marginTop: 10,
  },
  email: {
    fontSize: 16,
    fontFamily: 'Lexend_400Regular',
    color: '#000',
  },
  infoBox: {
    width: '100%',
    backgroundColor: colors.coolGray,
    borderRadius: 12,
    padding: 20,
    marginBottom: 30,
  },
  label: {
    fontSize: 14,
    color: '#000',
    fontFamily: 'Lexend_400Regular',
    marginTop: 10,
  },
  value: {
    fontSize: 16,
    color: '#000',
    fontFamily: 'Lexend_700Bold',
  },
  qrButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.buttonPrimary,
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
  },
  qrText: {
    marginLeft: 10,
    fontFamily: 'Lexend_700Bold',
    color: '#000',
    fontSize: 16,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: '#00000088',
    justifyContent: 'center',
    alignItems: 'center',
  },
  qrModal: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 30,
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 20,
    fontFamily: 'Lexend_700Bold',
    marginBottom: 20,
  },
  upiText: {
    marginTop: 10,
    fontSize: 16,
    fontFamily: 'Lexend_700Bold',
  },
  closeButton: {
    marginTop: 20,
    backgroundColor: colors.buttonPrimary,
    paddingVertical: 10,
    paddingHorizontal: 40,
    borderRadius: 12,
  },
  closeButtonText: {
    color: '#000',
    fontFamily: 'Lexend_700Bold',
    fontSize: 16,
  },
});
