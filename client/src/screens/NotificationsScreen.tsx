import React from 'react';
import { View, Text, StyleSheet, FlatList } from 'react-native';
import { colors } from '../theme/colors';

const MOCK = [
  { id: 'n1', text: 'You received $45.00 from Alice' },
  { id: 'n2', text: 'Payment of $12.99 to Bob succeeded' },
  { id: 'n3', text: 'Low balance alert on wallet' },
];

export const NotificationsScreen: React.FC = () => {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Notifications</Text>
      <FlatList
        data={MOCK}
        keyExtractor={i => i.id}
        contentContainerStyle={{ paddingBottom: 24 }}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Text style={styles.rowText}>{item.text}</Text>
          </View>
        )}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20 },
  title: { fontSize: 24, color: colors.softBlue, fontFamily: 'Lexend_700Bold', marginBottom: 12 },
  row: { backgroundColor: colors.warmBeige, borderRadius: 12, padding: 16, marginBottom: 10 },
  rowText: { fontSize: 14, color: '#000', fontFamily: 'Lexend_400Regular' },
});


