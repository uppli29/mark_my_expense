import React from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

interface AppLockOverlayProps {
    onUnlock: () => void;
    isAuthenticating: boolean;
    errorMessage?: string | null;
}

export const AppLockOverlay: React.FC<AppLockOverlayProps> = ({
    onUnlock,
    isAuthenticating,
    errorMessage,
}) => {
    const { colors } = useTheme();

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <View style={[styles.iconCircle, { backgroundColor: colors.primary + '18' }]}>
                <Ionicons name="lock-closed" size={44} color={colors.primary} />
            </View>

            <Text style={[styles.title, { color: colors.text }]}>
                Mark My Expense
            </Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                App is locked. Verify with your device pattern, PIN, or fingerprint to continue.
            </Text>

            {errorMessage ? (
                <Text style={[styles.errorText, { color: colors.error }]}>
                    {errorMessage}
                </Text>
            ) : null}

            <TouchableOpacity
                style={[styles.unlockButton, { backgroundColor: colors.primary }]}
                onPress={onUnlock}
                disabled={isAuthenticating}
                activeOpacity={0.85}
            >
                {isAuthenticating ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                    <>
                        <Ionicons name="finger-print" size={20} color="#FFFFFF" />
                        <Text style={styles.unlockButtonText}>Unlock</Text>
                    </>
                )}
            </TouchableOpacity>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        ...StyleSheet.absoluteFillObject,
        zIndex: 9999,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 32,
    },
    iconCircle: {
        width: 92,
        height: 92,
        borderRadius: 28,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 24,
    },
    title: {
        fontSize: 24,
        fontWeight: '700',
        marginBottom: 10,
        textAlign: 'center',
    },
    subtitle: {
        fontSize: 14,
        lineHeight: 21,
        textAlign: 'center',
        marginBottom: 28,
    },
    errorText: {
        fontSize: 13,
        fontWeight: '500',
        textAlign: 'center',
        marginBottom: 16,
    },
    unlockButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 28,
        paddingVertical: 14,
        borderRadius: 14,
        gap: 8,
        minWidth: 160,
    },
    unlockButtonText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '600',
    },
});
