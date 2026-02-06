/**
 * Platform-agnostic secure storage adapter
 * Works on both web (localStorage) and native (SecureStore)
 */
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { createLogger } from '../utils/logger';

const log = createLogger('Storage');

export const StorageAdapter = {
  getItem: async (key: string): Promise<string | null> => {
    try {
      if (Platform.OS === 'web') {
        const value = localStorage.getItem(key);
        log.debug('getItem', { key, hasValue: !!value });
        return value;
      }
      const value = await SecureStore.getItemAsync(key);
      log.debug('getItem', { key, hasValue: !!value });
      return value;
    } catch (error) {
      log.error(`Error getting '${key}'`, error);
      return null;
    }
  },

  setItem: async (key: string, value: string): Promise<void> => {
    try {
      log.debug('setItem', { key });
      if (Platform.OS === 'web') {
        localStorage.setItem(key, value);
        // Verify it was stored
        const stored = localStorage.getItem(key);
        log.debug('Verified storage', { key, verified: stored === value });
        return;
      }
      await SecureStore.setItemAsync(key, value);
      log.debug('SecureStore setItem complete', { key });
    } catch (error) {
      log.error(`Error setting '${key}'`, error);
      throw error;
    }
  },

  removeItem: async (key: string): Promise<void> => {
    try {
      log.debug('removeItem', { key });
      if (Platform.OS === 'web') {
        localStorage.removeItem(key);
        return;
      }
      await SecureStore.deleteItemAsync(key);
    } catch (error) {
      log.error(`Error removing '${key}'`, error);
    }
  },
};
