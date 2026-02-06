import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../../src/constants';
import { usePlanStore } from '../../src/stores/planStore';

export default function IntegrationCallbackScreen() {
  const params = useLocalSearchParams<{ provider?: string; status?: string; message?: string }>();
  const { fetchPlans } = usePlanStore();

  const provider = params.provider || 'integration';
  const status = params.status || 'unknown';
  const message = params.message;

  useEffect(() => {
    (async () => {
      // Refresh plan/device-related state (best effort)
      try {
        await fetchPlans();
      } catch {
        // ignore
      }
      // Send user back to Settings where "Connected Devices" lives
      router.replace('/(tabs)/settings');
    })();
  }, []);

  const isSuccess = status === 'success';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.card}>
        <ActivityIndicator size="large" color={isSuccess ? Colors.success : Colors.primary} />
        <Text style={styles.title}>
          {isSuccess ? 'Connected!' : 'Connection failed'}
        </Text>
        <Text style={styles.subtitle}>
          {isSuccess
            ? `Finishing ${provider} setup...`
            : (message ? message : `We couldn't finish connecting ${provider}.`)}
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    gap: Spacing.md,
  },
  title: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  subtitle: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
});


