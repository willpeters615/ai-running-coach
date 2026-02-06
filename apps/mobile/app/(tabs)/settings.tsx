import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Pressable,
  Switch,
  Alert,
  Modal,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import Constants from 'expo-constants';
import { Colors, Spacing, BorderRadius, FontSize, FontWeight } from '../../src/constants';
import { useAuthStore } from '../../src/stores/authStore';
import { usePlanStore } from '../../src/stores/planStore';
import { api } from '../../src/lib/api';
import { createLogger } from '../../src/utils/logger';

const log = createLogger('Settings');

// Safe haptics helper
const triggerHaptics = (style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Light) => {
  if (Platform.OS !== 'web') {
    Haptics.impactAsync(style);
  }
};

interface SettingItemProps {
  icon: string;
  iconColor?: string;
  label: string;
  value?: string;
  showArrow?: boolean;
  onPress?: () => void;
  rightElement?: React.ReactNode;
}

function SettingItem({
  icon,
  iconColor = Colors.textSecondary,
  label,
  value,
  showArrow = true,
  onPress,
  rightElement,
}: SettingItemProps) {
  return (
    <TouchableOpacity
      style={styles.settingItem}
      onPress={onPress}
      disabled={!onPress}
      activeOpacity={onPress ? 0.7 : 1}
    >
      <View style={styles.settingItemLeft}>
        <View style={[styles.settingIcon, { backgroundColor: iconColor + '20' }]}>
          <Ionicons name={icon as any} size={20} color={iconColor} />
        </View>
        <Text style={styles.settingLabel}>{label}</Text>
      </View>
      <View style={styles.settingItemRight}>
        {value && <Text style={styles.settingValue}>{value}</Text>}
        {rightElement}
        {showArrow && onPress && (
          <Ionicons name="chevron-forward" size={20} color={Colors.textTertiary} />
        )}
      </View>
    </TouchableOpacity>
  );
}

export default function SettingsScreen() {
  const { user, signOut } = useAuthStore();
  const { activePlan, fetchPlans, archivePlan, isLoading } = usePlanStore();

  const [notifications, setNotifications] = useState(true);
  const [autoAdapt, setAutoAdapt] = useState(true);
  const [darkMode, setDarkMode] = useState(false);
  const [showUnitsModal, setShowUnitsModal] = useState(false);
  const [pendingUnits, setPendingUnits] = useState<'km' | 'mi' | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);

  // Get current units from active plan
  const currentUnits = activePlan?.questionnaireData?.units || 'km';

  // The displayed selection in the modal (pending or current)
  const selectedUnits = pendingUnits || currentUnits;

  const handleToggle = (setter: (value: boolean) => void, value: boolean) => {
    triggerHaptics();
    setter(!value);
  };

  // Open the units modal
  const openUnitsModal = () => {
    log.debug('Opening units modal', { currentUnits });
    setPendingUnits(null); // Reset pending selection
    setShowUnitsModal(true);
  };

  // Select a unit in the modal (doesn't save yet)
  const handleUnitSelect = (newUnit: 'km' | 'mi') => {
    log.debug('handleUnitSelect called', { newUnit, currentUnits });
    log.debug('setting pendingUnits', { pendingUnits: newUnit });
    triggerHaptics();
    setPendingUnits(newUnit);
  };

  // Cancel and close modal
  const cancelUnitsChange = () => {
    log.debug('Cancelling units change');
    triggerHaptics();
    setPendingUnits(null);
    setShowUnitsModal(false);
  };

  // Confirm and save the units change
  const confirmUnitsChange = async () => {
    const newUnits = pendingUnits;
    log.debug('confirmUnitsChange called', {
      pendingUnits,
      currentUnits,
      activePlanId: activePlan ? activePlan.id : null,
    });

    if (!activePlan) {
      log.debug('ABORT: No active plan');
      setShowUnitsModal(false);
      setPendingUnits(null);
      return;
    }

    if (!newUnits) {
      log.debug('ABORT: No pending units selected');
      setShowUnitsModal(false);
      setPendingUnits(null);
      return;
    }

    if (newUnits === currentUnits) {
      log.debug('ABORT: Same units selected, no change needed');
      setShowUnitsModal(false);
      setPendingUnits(null);
      return;
    }

    log.debug('Proceeding with save');

    setIsUpdating(true);
    triggerHaptics(Haptics.ImpactFeedbackStyle.Medium);

    try {
      // Update the questionnaire data with new units
      const updatedQuestionnaire = {
        ...activePlan.questionnaireData,
        units: newUnits,
      };

      await api.updatePlan(activePlan.id, {
        questionnaireData: updatedQuestionnaire,
      });

      // Refresh plans to get updated data
      await fetchPlans();

      setShowUnitsModal(false);
      setPendingUnits(null);
      Alert.alert('Success', `Units changed to ${newUnits === 'km' ? 'Kilometers' : 'Miles'}`);
    } catch (error) {
      log.error('Failed to update units', error);
      Alert.alert('Error', 'Failed to update units. Please try again.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleSignOut = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: () => {
            signOut();
            router.replace('/(auth)');
          },
        },
      ]
    );
  };

  const handleDeleteAccount = () => {
    // First confirmation
    Alert.alert(
      'Delete Account',
      'This will permanently delete your account and all associated data. This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          style: 'destructive',
          onPress: () => {
            // Second confirmation
            Alert.alert(
              'Are You Sure?',
              'This is your last chance. Your account and all data will be permanently deleted.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete Forever',
                  style: 'destructive',
                  onPress: async () => {
                    triggerHaptics(Haptics.ImpactFeedbackStyle.Heavy);
                    try {
                      await api.deleteAccount();
                      // Sign out and redirect to auth
                      await signOut();
                      router.replace('/(auth)');
                      Alert.alert('Account Deleted', 'Your account has been permanently deleted.');
                    } catch (error) {
                      log.error('Failed to delete account', error);
                      Alert.alert('Error', 'Failed to delete account. Please try again or contact support.');
                    }
                  },
                },
              ]
            );
          },
        },
      ]
    );
  };

  const handleResetPlan = () => {
    if (!activePlan) {
      // No plan, go to plan creation
      router.push('/onboarding');
      return;
    }

    Alert.alert(
      'Reset Training Plan',
      'This will archive your current plan and allow you to create a new one. Your past workout data will be preserved.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset Plan',
          style: 'destructive',
          onPress: async () => {
            triggerHaptics(Haptics.ImpactFeedbackStyle.Medium);
            try {
              await archivePlan();
              Alert.alert(
                'Plan Archived',
                'Your plan has been archived. You can now create a new training plan.',
                [
                  {
                    text: 'Create New Plan',
                    onPress: () => router.push('/onboarding'),
                  },
                  { text: 'Later', style: 'cancel' },
                ]
              );
            } catch (error) {
              Alert.alert('Error', 'Failed to archive plan. Please try again.');
            }
          },
        },
      ]
    );
  };

  const handleConnectDevice = async (provider: 'garmin' | 'coros' | 'strava') => {
    triggerHaptics(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const redirectUri = Linking.createURL('integrations/callback');
      const res = await api.linkIntegration(provider);
      const authorizationUrl = res.data?.authorizationUrl;
      if (!authorizationUrl) {
        Alert.alert('Error', 'Failed to start OAuth flow.');
        return;
      }

      const result = await WebBrowser.openAuthSessionAsync(authorizationUrl, redirectUri);
      if (result.type === 'success' && result.url) {
        // This should be the deep link back into the app
        await Linking.openURL(result.url);
      } else if (result.type === 'cancel') {
        // no-op
      } else {
        Alert.alert('Error', 'OAuth flow did not complete.');
      }
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Failed to connect device.');
    }
  };

  const handleComingSoon = (featureName: string) => {
    triggerHaptics();
    Alert.alert(
      'Coming Soon',
      `${featureName} will be available in a future update.`,
      [{ text: 'OK' }]
    );
  };

  const handleHelpCenter = async () => {
    triggerHaptics();
    await WebBrowser.openBrowserAsync('https://airunningcoach.com/help');
  };

  const handleContactSupport = () => {
    triggerHaptics();
    Linking.openURL('mailto:support@airunningcoach.com?subject=Support%20Request');
  };

  const handleTermsOfService = async () => {
    triggerHaptics();
    await WebBrowser.openBrowserAsync('https://airunningcoach.com/terms');
  };

  const handlePrivacyPolicy = async () => {
    triggerHaptics();
    await WebBrowser.openBrowserAsync('https://airunningcoach.com/privacy');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Settings</Text>
        </View>

        {/* Profile Section */}
        <View style={styles.section}>
          <TouchableOpacity style={styles.profileCard}>
            <View style={styles.profileAvatar}>
              <Ionicons name="person" size={32} color={Colors.textInverse} />
            </View>
            <View style={styles.profileInfo}>
              <Text style={styles.profileName}>
                {user?.email || 'Guest User'}
              </Text>
              <Text style={styles.profileSubtext}>
                {activePlan ? `${activePlan.goalDistance} training` : 'No active plan'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={Colors.textTertiary} />
          </TouchableOpacity>
        </View>

        {/* Training Preferences */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Training Preferences</Text>
          <View style={styles.settingsGroup}>
            <SettingItem
              icon="speedometer-outline"
              iconColor={Colors.primary}
              label="Units"
              value={currentUnits === 'km' ? 'Kilometers' : 'Miles'}
              onPress={openUnitsModal}
            />
            <SettingItem
              icon="heart-outline"
              iconColor={Colors.error}
              label="Intensity Tracking"
              value="Pace + HR"
              onPress={() => handleComingSoon('Intensity Tracking')}
            />
            <SettingItem
              icon="calendar-outline"
              iconColor={Colors.longRun}
              label="Week Starts On"
              value="Monday"
              onPress={() => handleComingSoon('Week Start Day')}
            />
            <SettingItem
              icon="sync-outline"
              iconColor={Colors.success}
              label="Auto-Adapt Plan"
              showArrow={false}
              rightElement={
                <Switch
                  value={autoAdapt}
                  onValueChange={() => handleToggle(setAutoAdapt, autoAdapt)}
                  trackColor={{ false: Colors.border, true: Colors.primary }}
                  thumbColor={Colors.background}
                />
              }
            />
          </View>
        </View>

        {/* Connected Devices */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Connected Devices</Text>
          <View style={styles.settingsGroup}>
            <SettingItem
              icon="watch-outline"
              iconColor={Colors.info}
              label="Garmin"
              value="Tap to connect"
              onPress={() => handleConnectDevice('garmin')}
            />
            <SettingItem
              icon="fitness-outline"
              iconColor={Colors.easy}
              label="COROS"
              value="Tap to connect"
              onPress={() => handleConnectDevice('coros')}
            />
            <SettingItem
              icon="add-circle-outline"
              iconColor={Colors.primary}
              label="Add Device"
              onPress={() => {
                Alert.alert('Connect a device', 'Choose a provider', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Garmin', onPress: () => handleConnectDevice('garmin') },
                  { text: 'COROS', onPress: () => handleConnectDevice('coros') },
                  { text: 'Strava', onPress: () => handleConnectDevice('strava') },
                ]);
              }}
            />
          </View>
        </View>

        {/* Notifications */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Notifications</Text>
          <View style={styles.settingsGroup}>
            <SettingItem
              icon="notifications-outline"
              iconColor={Colors.workout}
              label="Push Notifications"
              showArrow={false}
              rightElement={
                <Switch
                  value={notifications}
                  onValueChange={() => handleToggle(setNotifications, notifications)}
                  trackColor={{ false: Colors.border, true: Colors.primary }}
                  thumbColor={Colors.background}
                />
              }
            />
            <SettingItem
              icon="alarm-outline"
              iconColor={Colors.info}
              label="Workout Reminders"
              value="1 hour before"
              onPress={() => handleComingSoon('Workout Reminders')}
            />
            <SettingItem
              icon="calendar-number-outline"
              iconColor={Colors.longRun}
              label="Weekly Summary"
              value="Sunday 8pm"
              onPress={() => handleComingSoon('Weekly Summary')}
            />
          </View>
        </View>

        {/* Appearance */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Appearance</Text>
          <View style={styles.settingsGroup}>
            <SettingItem
              icon="moon-outline"
              iconColor={Colors.textSecondary}
              label="Dark Mode"
              showArrow={false}
              rightElement={
                <Switch
                  value={darkMode}
                  onValueChange={() => handleToggle(setDarkMode, darkMode)}
                  trackColor={{ false: Colors.border, true: Colors.primary }}
                  thumbColor={Colors.background}
                />
              }
            />
          </View>
        </View>

        {/* Support */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Support</Text>
          <View style={styles.settingsGroup}>
            <SettingItem
              icon="help-circle-outline"
              iconColor={Colors.info}
              label="Help Center"
              onPress={handleHelpCenter}
            />
            <SettingItem
              icon="chatbubble-outline"
              iconColor={Colors.success}
              label="Contact Support"
              onPress={handleContactSupport}
            />
            <SettingItem
              icon="document-text-outline"
              iconColor={Colors.textSecondary}
              label="Terms of Service"
              onPress={handleTermsOfService}
            />
            <SettingItem
              icon="shield-checkmark-outline"
              iconColor={Colors.primary}
              label="Privacy Policy"
              onPress={handlePrivacyPolicy}
            />
          </View>
        </View>

        {/* Training Plan */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Training Plan</Text>
          <View style={styles.settingsGroup}>
            {activePlan ? (
              <>
                <SettingItem
                  icon="calendar-outline"
                  iconColor={Colors.primary}
                  label="Current Plan"
                  value={`${activePlan.goalDistance?.toUpperCase() || 'Unknown'}`}
                  showArrow={false}
                />
                <SettingItem
                  icon="refresh-outline"
                  iconColor={Colors.warning}
                  label="Reset Plan"
                  onPress={handleResetPlan}
                />
              </>
            ) : (
              <SettingItem
                icon="add-circle-outline"
                iconColor={Colors.success}
                label="Create New Plan"
                onPress={() => router.push('/onboarding')}
              />
            )}
          </View>
        </View>

        {/* Account Actions */}
        <View style={styles.section}>
          <View style={styles.settingsGroup}>
            <SettingItem
              icon="log-out-outline"
              iconColor={Colors.warning}
              label="Sign Out"
              showArrow={false}
              onPress={handleSignOut}
            />
            <SettingItem
              icon="trash-outline"
              iconColor={Colors.error}
              label="Delete Account"
              showArrow={false}
              onPress={handleDeleteAccount}
            />
          </View>
        </View>

        {/* Version */}
        <View style={styles.versionContainer}>
          <Text style={styles.versionText}>
            AI Running Coach v{Constants.expoConfig?.version ?? '1.0.0'}
          </Text>
        </View>
      </ScrollView>

      {/* Units Selection Modal */}
      <Modal
        visible={showUnitsModal}
        transparent
        animationType="fade"
        onRequestClose={cancelUnitsChange}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Ionicons name="swap-horizontal" size={32} color={Colors.primary} />
              <Text style={styles.modalTitle}>Change Units</Text>
            </View>
            <Text style={styles.modalSubtitle}>
              Select your preferred measurement units
            </Text>

            <Pressable
              style={({ pressed }) => [
                styles.modalOption,
                selectedUnits === 'km' && styles.modalOptionSelected,
                pressed && { opacity: 0.7 },
              ]}
              onPress={() => {
                log.debug('KM option pressed');
                handleUnitSelect('km');
              }}
              disabled={isUpdating}
            >
              <View style={styles.modalOptionLeft}>
                <Ionicons
                  name="speedometer-outline"
                  size={24}
                  color={selectedUnits === 'km' ? Colors.primary : Colors.textSecondary}
                />
                <View>
                  <Text style={[
                    styles.modalOptionLabel,
                    selectedUnits === 'km' && styles.modalOptionLabelSelected,
                  ]}>
                    Kilometers (km)
                  </Text>
                  <Text style={styles.modalOptionDescription}>
                    Metric system
                  </Text>
                </View>
              </View>
              {selectedUnits === 'km' && (
                <Ionicons name="checkmark-circle" size={24} color={Colors.primary} />
              )}
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.modalOption,
                selectedUnits === 'mi' && styles.modalOptionSelected,
                pressed && { opacity: 0.7 },
              ]}
              onPress={() => {
                log.debug('MI option pressed');
                handleUnitSelect('mi');
              }}
              disabled={isUpdating}
            >
              <View style={styles.modalOptionLeft}>
                <Ionicons
                  name="speedometer-outline"
                  size={24}
                  color={selectedUnits === 'mi' ? Colors.primary : Colors.textSecondary}
                />
                <View>
                  <Text style={[
                    styles.modalOptionLabel,
                    selectedUnits === 'mi' && styles.modalOptionLabelSelected,
                  ]}>
                    Miles (mi)
                  </Text>
                  <Text style={styles.modalOptionDescription}>
                    Imperial system
                  </Text>
                </View>
              </View>
              {selectedUnits === 'mi' && (
                <Ionicons name="checkmark-circle" size={24} color={Colors.primary} />
              )}
            </Pressable>

            <View style={styles.modalActions}>
              <Pressable
                style={({ pressed }) => [
                  styles.modalCancelButton,
                  pressed && { opacity: 0.7 },
                ]}
                onPress={() => {
                  log.debug('Cancel button pressed');
                  cancelUnitsChange();
                }}
                disabled={isUpdating}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [
                  styles.modalSaveButton,
                  (!pendingUnits || pendingUnits === currentUnits) && styles.modalSaveButtonDisabled,
                  pressed && { opacity: 0.7 },
                ]}
                onPress={() => {
                  log.debug('Save button pressed', { pendingUnits });
                  confirmUnitsChange();
                }}
                disabled={isUpdating || !pendingUnits || pendingUnits === currentUnits}
              >
                <Text style={[
                  styles.modalSaveText,
                  (!pendingUnits || pendingUnits === currentUnits) && styles.modalSaveTextDisabled,
                ]}>
                  {isUpdating ? 'Saving...' : 'Save'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: Spacing.xxl,
  },
  header: {
    padding: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  title: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  section: {
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.lg,
  },
  sectionTitle: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
    marginLeft: Spacing.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  settingsGroup: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  profileAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
  },
  profileSubtext: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  settingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  settingItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  settingIcon: {
    width: 36,
    height: 36,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  settingLabel: {
    fontSize: FontSize.md,
    color: Colors.textPrimary,
  },
  settingItemRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  settingValue: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },
  versionContainer: {
    alignItems: 'center',
    paddingVertical: Spacing.lg,
  },
  versionText: {
    fontSize: FontSize.sm,
    color: Colors.textTertiary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  modalContent: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    width: '100%',
    maxWidth: 340,
  },
  modalHeader: {
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  modalTitle: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    marginTop: Spacing.sm,
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: Spacing.lg,
  },
  modalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.sm,
    borderWidth: 2,
    borderColor: Colors.border,
  },
  modalOptionSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary + '10',
  },
  modalOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  modalOptionLabel: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
    color: Colors.textPrimary,
  },
  modalOptionLabelSelected: {
    color: Colors.primary,
  },
  modalOptionDescription: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  modalOptionPressed: {
    opacity: 0.7,
  },
  modalActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.lg,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  modalCancelButton: {
    flex: 1,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.md,
  },
  modalCancelText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
    color: Colors.textSecondary,
  },
  modalSaveButton: {
    flex: 1,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.md,
  },
  modalSaveButtonDisabled: {
    backgroundColor: Colors.primaryLight,
    opacity: 0.5,
  },
  modalSaveText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textInverse,
  },
  modalSaveTextDisabled: {
    color: Colors.textInverse,
  },
  modalButtonPressed: {
    opacity: 0.7,
  },
});
