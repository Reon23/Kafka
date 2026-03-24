import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput, Modal, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AppStackParamList } from '../navigation/AppNavigator';
import { useAuth } from '../contexts/AuthContext';
import { usePayment } from '../contexts/PaymentContext';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const Dashboard: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { user } = useAuth();
  const { balance, transactions, fetchBalance, fetchTransactions, loading } = usePayment();
  
  // State for budget management
  const [monthlyBudget, setMonthlyBudget] = useState(25000);
  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');

  // Calculate financial metrics from transactions
  const currentMonth = new Date().getMonth();
  const currentYear = new Date().getFullYear();
  
  const monthlyTransactions = transactions.filter(t => {
    const transactionDate = new Date(t.createdAt);
    return transactionDate.getMonth() === currentMonth && transactionDate.getFullYear() === currentYear;
  });

  const totalEarned = monthlyTransactions
    .filter(t => t.type === 'received' || t.type === 'credit')
    .reduce((sum, t) => {
      const amount = parseFloat(t.message.match(/₹?(\d+(?:\.\d{2})?)/)?.[1] || '0');
      return sum + amount;
    }, 0);

  const totalSpent = monthlyTransactions
    .filter(t => t.type === 'sent' || t.type === 'debit')
    .reduce((sum, t) => {
      const amount = parseFloat(t.message.match(/₹?(\d+(?:\.\d{2})?)/)?.[1] || '0');
      return sum + amount;
    }, 0);

  const netIncome = totalEarned - totalSpent;
  const budgetProgress = Math.min(100, Math.round((totalSpent / monthlyBudget) * 100));
  const remainingBudget = Math.max(0, monthlyBudget - totalSpent);

  // Category breakdown (simplified from transaction messages)
  const categoryBreakdown = [
    { name: 'Food', color: '#FF6B6B', percent: 35, amount: totalSpent * 0.35 },
    { name: 'Bills', color: '#4ECDC4', percent: 25, amount: totalSpent * 0.25 },
    { name: 'Shopping', color: '#FFD93D', percent: 20, amount: totalSpent * 0.20 },
    { name: 'Transport', color: '#6A4C93', percent: 12, amount: totalSpent * 0.12 },
    { name: 'Other', color: '#95A5A6', percent: 8, amount: totalSpent * 0.08 },
  ];

  // Load user data on mount
  useEffect(() => {
    if (user?.id) {
      fetchBalance(parseInt(user.id));
      fetchTransactions(parseInt(user.id));
    }
  }, [user?.id]);

  // Load saved budget
  useEffect(() => {
    const loadBudget = async () => {
      try {
        const saved = await AsyncStorage.getItem(`budget_${user?.id}`);
        if (saved) setMonthlyBudget(parseInt(saved));
      } catch (error) {
        console.log('Error loading budget:', error);
      }
    };
    if (user?.id) loadBudget();
  }, [user?.id]);

  const handleSetBudget = async () => {
    const newBudget = parseInt(budgetInput);
    if (isNaN(newBudget) || newBudget <= 0) {
      Alert.alert('Invalid Budget', 'Please enter a valid budget amount');
      return;
    }
    
    setMonthlyBudget(newBudget);
    setShowBudgetModal(false);
    setBudgetInput('');
    
    try {
      await AsyncStorage.setItem(`budget_${user?.id}`, newBudget.toString());
    } catch (error) {
      console.log('Error saving budget:', error);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.header}>Welcome, {user?.name || 'User'}</Text>

        {/* Balance Overview */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>Current Balance</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Balance')}>
              <Text style={styles.linkText}>View Details</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.balanceAmount}>₹{balance.toLocaleString('en-IN')}</Text>
          <Text style={styles.muted}>Available funds</Text>
        </View>

        {/* Financial Overview */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>This Month's Overview</Text>
            <TouchableOpacity onPress={() => navigation.navigate('History')}>
              <Text style={styles.linkText}>View All</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.financialGrid}>
            <View style={styles.financialItem}>
              <Text style={styles.financialLabel}>Earned</Text>
              <Text style={[styles.financialAmount, { color: '#10B981' }]}>₹{totalEarned.toLocaleString('en-IN')}</Text>
            </View>
            <View style={styles.financialItem}>
              <Text style={styles.financialLabel}>Spent</Text>
              <Text style={[styles.financialAmount, { color: '#EF4444' }]}>₹{totalSpent.toLocaleString('en-IN')}</Text>
            </View>
            <View style={styles.financialItem}>
              <Text style={styles.financialLabel}>Net</Text>
              <Text style={[styles.financialAmount, { color: netIncome >= 0 ? '#10B981' : '#EF4444' }]}>
                ₹{netIncome.toLocaleString('en-IN')}
              </Text>
            </View>
          </View>
        </View>

        {/* Earned vs Spent Comparison Chart */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>Earned vs Spent</Text>
            <Text style={styles.muted}>This Month</Text>
          </View>

          <View style={styles.comparisonChart}>
            {/* Chart Title */}
            <Text style={styles.chartTitle}>Monthly Financial Comparison</Text>
            
            {/* Single Combined Bar */}
            <View style={styles.singleChartContainer}>
              {/* Amount Labels Above Bar */}
              <View style={styles.amountLabelsRow}>
                <Text style={[styles.barAmount, { color: '#10B981' }]}>
                  ₹{totalEarned.toLocaleString('en-IN')} Earned
                </Text>
                <Text style={[styles.barAmount, { color: '#EF4444' }]}>
                  ₹{totalSpent.toLocaleString('en-IN')} Spent
                </Text>
              </View>

              {/* Combined Progress Bar */}
              <View style={styles.combinedBarBackground}>
                <View 
                  style={[
                    styles.combinedBarFill, 
                    { 
                      width: totalEarned > 0 ? `${Math.min(100, (totalEarned / (totalEarned + totalSpent)) * 100)}%` : '0%',
                      backgroundColor: '#10B981'
                    }
                  ]} 
                />
                <View 
                  style={[
                    styles.combinedBarFill, 
                    { 
                      width: totalSpent > 0 ? `${Math.min(100, (totalSpent / (totalEarned + totalSpent)) * 100)}%` : '0%',
                      backgroundColor: '#EF4444'
                    }
                  ]} 
                />
              </View>

              {/* Percentage Labels Below Bar */}
              <View style={styles.percentageLabelsRow}>
                <Text style={styles.percentageText}>
                  {totalEarned + totalSpent > 0 
                    ? `${Math.round((totalEarned / (totalEarned + totalSpent)) * 100)}%` 
                    : '0%'}
                </Text>
                <Text style={styles.percentageText}>
                  {totalEarned + totalSpent > 0 
                    ? `${Math.round((totalSpent / (totalEarned + totalSpent)) * 100)}%` 
                    : '0%'}
                </Text>
              </View>
            </View>

            {/* Net Result */}
            <View style={styles.netResultContainer}>
              <Text style={styles.netLabel}>Net Result</Text>
              <Text style={[
                styles.netAmount, 
                { color: netIncome >= 0 ? '#10B981' : '#EF4444' }
              ]}>
                {netIncome >= 0 ? '+' : ''}₹{netIncome.toLocaleString('en-IN')}
              </Text>
            </View>

            {/* Chart Legend */}
            <View style={styles.comparisonLegend}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#10B981' }]} />
                <Text style={styles.legendText}>Money Earned</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#EF4444' }]} />
                <Text style={styles.legendText}>Money Spent</Text>
              </View>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Budget Setting Modal */}
      <Modal visible={showBudgetModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.budgetModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Set Monthly Budget</Text>
              <TouchableOpacity onPress={() => setShowBudgetModal(false)}>
                <Ionicons name="close-circle" size={28} color="#000" />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalLabel}>Enter your monthly budget amount:</Text>
            <TextInput
              style={styles.budgetInput}
              placeholder="₹25,000"
              placeholderTextColor="#999"
              value={budgetInput}
              onChangeText={setBudgetInput}
              keyboardType="numeric"
              autoFocus
            />

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setShowBudgetModal(false)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.saveButton]}
                onPress={handleSetBudget}
              >
                <Text style={styles.saveButtonText}>Save Budget</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { padding: 16, paddingBottom: 32 },
  header: { fontSize: 20, fontWeight: '700', color: '#000000', marginBottom: 12 },

  card: {
    backgroundColor: '#F9FAFB',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#EEF2F7',
  },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  linkText: { fontSize: 12, color: '#2563EB', fontWeight: '600' },

  // Balance styles
  balanceAmount: { fontSize: 28, fontWeight: '800', color: '#111827', marginTop: 4 },

  // Financial grid styles
  financialGrid: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  financialItem: { alignItems: 'center', flex: 1 },
  financialLabel: { fontSize: 12, color: '#6B7280', marginBottom: 4 },
  financialAmount: { fontSize: 16, fontWeight: '700' },

comparisonChart: { marginTop: 8 },
  chartTitle: { 
    fontSize: 16, 
    fontWeight: '600', 
    color: '#374151', 
    textAlign: 'center', 
    marginBottom: 16 
  },
  singleChartContainer: { marginBottom: 16 },
  
  // New styles for combined bar
  amountLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  combinedBarBackground: {
    height: 32,
    backgroundColor: '#F3F4F6',
    borderRadius: 16,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  combinedBarFill: {
    height: '100%',
  },
  percentageLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  percentageText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6B7280',
  },
  
  barAmount: { fontSize: 14, fontWeight: '700' },
  netResultContainer: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  netLabel: { fontSize: 12, color: '#6B7280', marginBottom: 4 },
  netAmount: { fontSize: 18, fontWeight: '700' },
  comparisonLegend: { 
    flexDirection: 'row', 
    justifyContent: 'center', 
    gap: 24 
  },


  // Budget styles
  budgetRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  budgetInfo: { alignItems: 'center' },
  budgetAmount: { fontSize: 18, fontWeight: '700', color: '#111827' },

  muted: { fontSize: 12, color: '#6B7280' },
  amount: { fontSize: 22, fontWeight: '800', color: '#111827', marginTop: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },

  topCategoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF1F2',
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  topCategoryText: { marginLeft: 6, fontSize: 12, fontWeight: '600', color: '#9B1C1C' },

  progressWrap: {
    height: 10,
    borderRadius: 6,
    backgroundColor: '#E5E7EB',
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#2563EB',
  },

  miniStackedBar: { flexDirection: 'row', width: '100%', height: 10, marginTop: 8, marginBottom: 8 },
  legendRow: { flexDirection: 'row', marginTop: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', marginRight: 12 },
  legendDot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  legendText: { fontSize: 11, color: '#6B7280' },

  alertItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  alertIcon: { width: 34, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  alertTextWrap: { flex: 1 },
  alertTitle: { fontSize: 14, fontWeight: '700', color: '#111827' },
  alertSub: { fontSize: 12, color: '#6B7280', marginTop: 2 },

  // Comparison Chart styles
  comparisonChart: { marginTop: 8 },
  chartTitle: { 
    fontSize: 16, 
    fontWeight: '600', 
    color: '#374151', 
    textAlign: 'center', 
    marginBottom: 16 
  },
  singleChartContainer: { marginBottom: 16 },
  comparisonBarContainer: { marginBottom: 12 },
  barLabelRow: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    marginBottom: 6 
  },
  barLabel: { fontSize: 14, fontWeight: '600', color: '#374151' },
  barAmount: { fontSize: 14, fontWeight: '700' },
  comparisonBarBackground: {
    height: 24,
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    overflow: 'hidden',
  },
  comparisonBarFill: {
    height: '100%',
    borderRadius: 12,
  },
  netResultContainer: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  netLabel: { fontSize: 12, color: '#6B7280', marginBottom: 4 },
  netAmount: { fontSize: 18, fontWeight: '700' },
  comparisonLegend: { 
    flexDirection: 'row', 
    justifyContent: 'center', 
    gap: 24 
  },

  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  budgetModal: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    width: '90%',
    maxWidth: 400,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#111827' },
  modalLabel: { fontSize: 14, color: '#6B7280', marginBottom: 12 },
  budgetInput: {
    backgroundColor: '#F3F4F6',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  modalButtons: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  modalButton: { flex: 1, paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  cancelButton: { backgroundColor: '#F3F4F6' },
  saveButton: { backgroundColor: '#2563EB' },
  cancelButtonText: { color: '#6B7280', fontWeight: '600' },
  saveButtonText: { color: '#fff', fontWeight: '600' },
});

export default Dashboard;


