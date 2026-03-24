import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import HomeScreen from '../screens/HomeScreen';
import { Dashboard } from '../screens/Dashboard';
import { SendMoneyScreen } from '../screens/SendMoneyScreen';
import { ReceiveMoneyScreen } from '../screens/ReceiveMoneyScreen';
import { LinkPaymentScreen } from '../screens/LinkPaymentScreen';
import { TransactionHistoryScreen } from '../screens/TransactionHistoryScreen';
import { SecurityScreen } from '../screens/SecurityScreen';
import { BalanceScreen } from '../screens/BalanceScreen';
import { NotificationsScreen } from '../screens/NotificationsScreen';
import { ProfileScreen } from '../screens/ProfileScreen';

export type AppStackParamList = {
  Home: undefined;
  Dashboard: undefined;
  SendMoney: undefined;
  ReceiveMoney: undefined;
  LinkPayment: undefined;
  History: undefined;
  Security: undefined;
  Balance: undefined;
  Notifications: undefined;
  ProfileScreen: undefined;
};

const Stack = createNativeStackNavigator<AppStackParamList>();

export const AppNavigator: React.FC = () => {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
      }}
      initialRouteName="Home"
    >
       <Stack.Screen name="Home" component={HomeScreen} />
      <Stack.Screen name="Dashboard" component={Dashboard} />
      <Stack.Screen name="SendMoney" component={SendMoneyScreen} />
      <Stack.Screen name="ReceiveMoney" component={ReceiveMoneyScreen} />
      <Stack.Screen name="LinkPayment" component={LinkPaymentScreen} />
      <Stack.Screen name="History" component={TransactionHistoryScreen} />
      <Stack.Screen name="Security" component={SecurityScreen} />
      <Stack.Screen name="Balance" component={BalanceScreen} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} />
      <Stack.Screen name="ProfileScreen" component={ProfileScreen} />
    </Stack.Navigator>
  );
};


