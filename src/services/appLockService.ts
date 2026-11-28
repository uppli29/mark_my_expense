import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';

const APP_LOCK_ENABLED_KEY = '@mark_my_expense_app_lock_enabled';

export const appLockService = {
    async isEnabled(): Promise<boolean> {
        try {
            const value = await AsyncStorage.getItem(APP_LOCK_ENABLED_KEY);
            return value === 'true';
        } catch {
            return false;
        }
    },

    async setEnabled(enabled: boolean): Promise<void> {
        await AsyncStorage.setItem(APP_LOCK_ENABLED_KEY, enabled ? 'true' : 'false');
    },

    /**
     * Returns true if the device has any screen lock (PIN, pattern, password, or biometrics) configured.
     */
    async isDeviceLockConfigured(): Promise<boolean> {
        try {
            const enrolledLevel = await LocalAuthentication.getEnrolledLevelAsync();
            return enrolledLevel !== LocalAuthentication.SecurityLevel.NONE;
        } catch {
            return false;
        }
    },

    /**
     * Prompts the user with the device's configured lock (fingerprint, face, pattern, PIN, or password).
     */
    async authenticate(promptMessage = 'Unlock Mark My Expense'): Promise<LocalAuthentication.LocalAuthenticationResult> {
        return LocalAuthentication.authenticateAsync({
            promptMessage,
            cancelLabel: 'Cancel',
            fallbackLabel: 'Use Device Passcode',
            disableDeviceFallback: false,
        });
    },
};
