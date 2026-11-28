import React, { useEffect, useState, useRef, useCallback, createContext, useContext } from 'react';
import { View, ActivityIndicator, StyleSheet, StatusBar, Linking, AppState, AppStateStatus } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { AppNavigator } from './src/navigation/AppNavigator';
import { AppLockOverlay } from './src/components/AppLockOverlay';
import { initDatabase } from './src/database/database';
import { notificationService } from './src/services/notificationService';
import { smsListenerService } from './src/services/smsListenerService';
import { learnRulesFromExistingExpenses } from './src/services/categorizerService';
import { appLockService } from './src/services/appLockService';

// Context to share deep link state across the app
interface DeepLinkContextType {
  shouldShowAddExpense: boolean;
  setShouldShowAddExpense: (value: boolean) => void;
}

const DeepLinkContext = createContext<DeepLinkContextType>({
  shouldShowAddExpense: false,
  setShouldShowAddExpense: () => { },
});

export const useDeepLink = () => useContext(DeepLinkContext);

const AppContent: React.FC = () => {
  const { colors, isDark } = useTheme();
  const [dbReady, setDbReady] = useState(false);
  const [lockReady, setLockReady] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [lockError, setLockError] = useState<string | null>(null);
  const [shouldShowAddExpense, setShouldShowAddExpense] = useState(false);

  const isAuthenticatingRef = useRef(false);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);

  const triggerUnlock = useCallback(async () => {
    if (isAuthenticatingRef.current) return;
    isAuthenticatingRef.current = true;
    setIsAuthenticating(true);
    setLockError(null);

    try {
      const result = await appLockService.authenticate();
      if (result.success) {
        setIsLocked(false);
      } else if (result.error && result.error !== 'user_cancel' && result.error !== 'system_cancel') {
        setLockError('Authentication failed. Please try again.');
      }
    } catch {
      setLockError('Could not verify device lock. Please try again.');
    } finally {
      isAuthenticatingRef.current = false;
      setIsAuthenticating(false);
    }
  }, []);

  useEffect(() => {
    const setupApp = async () => {
      try {
        const lockEnabled = await appLockService.isEnabled();
        if (lockEnabled) {
          setIsLocked(true);
        }
        setLockReady(true);

        if (lockEnabled) {
          triggerUnlock();
        }

        // Initialize database
        await initDatabase();
        setDbReady(true);

        // Schedule notifications after DB is ready
        await notificationService.scheduleAllNotifications();

        // Initialize SMS service for auto-tracking (Android only)
        await smsListenerService.initSMSService();

        // Backfill merchant categorization rules from existing expenses on first run
        await learnRulesFromExistingExpenses({ onlyIfEmpty: true });
      } catch (error) {
        console.error('App initialization failed:', error);
        setLockReady(true);
      }
    };

    setupApp();
  }, [triggerUnlock]);

  // Lock when returning from background if App Lock is enabled
  useEffect(() => {
    const subscription = AppState.addEventListener('change', async (nextAppState) => {
      const prevState = appStateRef.current;
      appStateRef.current = nextAppState;

      if (prevState !== 'background' && nextAppState === 'background') {
        if (!isAuthenticatingRef.current) {
          const enabled = await appLockService.isEnabled();
          if (enabled) {
            setIsLocked(true);
            setLockError(null);
          }
        }
      } else if (prevState === 'background' && nextAppState === 'active') {
        const enabled = await appLockService.isEnabled();
        if (enabled && !isAuthenticatingRef.current) {
          setIsLocked(true);
          triggerUnlock();
        }
      }
    });

    return () => subscription.remove();
  }, [triggerUnlock]);

  // Handle deep links
  useEffect(() => {
    const handleDeepLink = (event: { url: string }) => {
      const url = event.url;
      if (url.includes('add-expense')) {
        setShouldShowAddExpense(true);
      }
    };

    Linking.getInitialURL().then((url) => {
      if (url && url.includes('add-expense')) {
        setShouldShowAddExpense(true);
      }
    });

    const subscription = Linking.addEventListener('url', handleDeepLink);

    return () => {
      subscription.remove();
    };
  }, []);

  if (!dbReady || !lockReady) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <DeepLinkContext.Provider value={{ shouldShowAddExpense, setShouldShowAddExpense }}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.surface}
      />
      <NavigationContainer>
        <AppNavigator />
      </NavigationContainer>
      {isLocked && (
        <AppLockOverlay
          onUnlock={triggerUnlock}
          isAuthenticating={isAuthenticating}
          errorMessage={lockError}
        />
      )}
    </DeepLinkContext.Provider>
  );
};

export default function App() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  if (!fontsLoaded) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#6366F1" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AppContent />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
});
