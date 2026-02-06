import { useEffect } from 'react';
import { Stack, router, useSegments, useRootNavigationState } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StyleSheet, View, ActivityIndicator, Text, TouchableOpacity, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../src/stores/authStore';
import { Colors, Spacing, BorderRadius, FontSize, FontWeight } from '../src/constants';
import { createLogger } from '../src/utils/logger';
import { api } from '../src/lib/api';

const log = createLogger('RootLayout');

// Keep the splash screen visible while we fetch resources
SplashScreen.preventAutoHideAsync();

function useProtectedRoute() {
  const { isAuthenticated, isLoading, isInitialized, initialize } = useAuthStore();
  const segments = useSegments();
  const navigationState = useRootNavigationState();

  // Initialize auth once on app start
  useEffect(() => {
    initialize();
  }, []);

  // Handle navigation based on auth state
  useEffect(() => {
    // Wait for navigation to be ready and auth to be initialized
    if (!navigationState?.key || !isInitialized) {
      return;
    }

    const inAuthGroup = segments[0] === '(auth)';
    const inOnboarding = segments[0] === 'onboarding';

    log.debug('Auth guard state', {
      isAuthenticated,
      isInitialized,
      inAuthGroup,
      inOnboarding,
      segments: segments.join('/')
    });

    if (!isAuthenticated && !inAuthGroup) {
      // Not authenticated and not on auth pages - redirect to sign-in
      log.debug('Redirecting to sign-in');
      router.replace('/(auth)');
    } else if (isAuthenticated && inAuthGroup) {
      // Authenticated but on auth pages - redirect to main app
      log.debug('Redirecting to tabs');
      router.replace('/(tabs)');
    }
    // Note: We allow authenticated users to access onboarding
  }, [isAuthenticated, isInitialized, segments, navigationState?.key]);

  return { isLoading: !isInitialized || isLoading };
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    // Add custom fonts here if needed
  });
  const { isLoading } = useProtectedRoute();

  useEffect(() => {
    if (fontsLoaded && !isLoading) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, isLoading]);

  if (!fontsLoaded || isLoading) {
    return (
      <View style={[styles.container, styles.loading]}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={styles.container}>
      <SafeAreaProvider>
        <StatusBar style="auto" />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="(auth)"
            options={{
              presentation: 'modal',
            }}
          />
          <Stack.Screen
            name="onboarding"
            options={{
              presentation: 'fullScreenModal',
              gestureEnabled: false,
            }}
          />
          <Stack.Screen
            name="workout/[id]"
            options={{
              presentation: 'modal',
            }}
          />
        </Stack>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

// Error Boundary component for Expo Router
export function ErrorBoundary(props: { error: Error; retry: () => void }) {
  log.error('Unhandled error boundary', props.error);
  api.reportClientError({
    message: props.error.message,
    stack: props.error.stack,
    platform: Platform.OS,
    route: typeof globalThis !== 'undefined' && 'location' in globalThis
      ? (globalThis as any).location?.pathname
      : undefined,
  });
  return (
    <View style={styles.errorContainer}>
      <View style={styles.errorContent}>
        <Ionicons name="alert-circle" size={64} color={Colors.error} />
        <Text style={styles.errorTitle}>Something went wrong</Text>
        {__DEV__ && (
          <Text style={styles.errorMessage}>{props.error.message}</Text>
        )}
        <TouchableOpacity style={styles.retryButton} onPress={props.retry}>
          <Text style={styles.retryButtonText}>Try Again</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loading: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background,
    padding: Spacing.xl,
  },
  errorContent: {
    alignItems: 'center',
    maxWidth: 400,
  },
  errorTitle: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    marginTop: Spacing.lg,
    marginBottom: Spacing.md,
    textAlign: 'center',
  },
  errorMessage: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    marginBottom: Spacing.lg,
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    marginTop: Spacing.md,
  },
  retryButtonText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textInverse,
  },
});
