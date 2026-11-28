import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Alert,
    ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { getCardSurfaceStyle } from '../constants/theme';
import { authService, AuthUser } from '../services/authService';
import { cloudBackupService } from '../services/cloudBackupService';
import { BackupProgress, LatestBackupMeta } from '../types/backup';

const formatBackupTime = (isoString: string): string => {
    try {
        const date = new Date(isoString);
        return date.toLocaleString(undefined, {
            dateStyle: 'medium',
            timeStyle: 'short',
        });
    } catch {
        return isoString;
    }
};

export const CloudBackupSection: React.FC = () => {
    const { colors, isDark } = useTheme();
    const cardSurface = getCardSurfaceStyle(colors, isDark);
    const [user, setUser] = useState<AuthUser | null>(() => authService.getCurrentUser());
    const [latestBackup, setLatestBackup] = useState<LatestBackupMeta | null>(null);
    const [isLoadingMeta, setIsLoadingMeta] = useState(false);

    const [isSigningIn, setIsSigningIn] = useState(false);
    const [isBusy, setIsBusy] = useState(false);
    const [progress, setProgress] = useState<BackupProgress | null>(null);
    const [isDeletingAccount, setIsDeletingAccount] = useState(false);

    const loadLatestBackup = useCallback(async (uid: string) => {
        setIsLoadingMeta(true);
        try {
            const meta = await cloudBackupService.getLatestBackupMeta(uid);
            setLatestBackup(meta);
        } catch {
            // Keep UI usable offline or when metadata cannot be fetched
        } finally {
            setIsLoadingMeta(false);
        }
    }, []);

    useEffect(() => {
        const unsubscribe = authService.subscribeToAuthState((nextUser) => {
            setUser(nextUser);
            if (nextUser) {
                loadLatestBackup(nextUser.uid);
            } else {
                setLatestBackup(null);
            }
        });
        return unsubscribe;
    }, [loadLatestBackup]);

    const handleGoogleSignIn = async () => {
        if (isSigningIn) return;
        setIsSigningIn(true);
        try {
            await authService.signInWithGoogle();
        } catch (error) {
            Alert.alert(
                'Google Sign-In Failed',
                error instanceof Error ? error.message : 'Could not sign in with Google.'
            );
        } finally {
            setIsSigningIn(false);
        }
    };

    const executeBackup = async () => {
        if (isBusy) return;
        setIsBusy(true);
        setProgress({
            step: 'checking',
            message: 'Starting backup...',
            completedChunks: 0,
            totalChunks: 0,
        });

        try {
            const result = await cloudBackupService.runManualBackup(setProgress);
            if (user) {
                await loadLatestBackup(user.uid);
            }
            Alert.alert(
                'Backup Complete',
                `Backed up ${result.counts.accounts} accounts, ${result.counts.expenses} expenses, ${result.counts.budgets} budgets, and ${result.counts.budget_categories} budget limits.`
            );
        } catch (error) {
            Alert.alert(
                'Backup Failed',
                error instanceof Error
                    ? error.message
                    : 'Could not complete backup. Your previous cloud backup and local data are unchanged.'
            );
        } finally {
            setIsBusy(false);
            setProgress(null);
        }
    };

    const handleBackupPress = async () => {
        if (isBusy) return;

        try {
            const snapshot = await cloudBackupService.readLocalSnapshot();
            const isEmpty = cloudBackupService.isSnapshotEmpty(snapshot.counts);
            const hasNonEmptyCloudBackup =
                latestBackup !== null && !cloudBackupService.isSnapshotEmpty(latestBackup.counts);

            const confirmUpload = () => {
                Alert.alert(
                    'Confirm Cloud Backup',
                    `This will upload your accounts (${snapshot.counts.accounts}), expenses (${snapshot.counts.expenses}), budgets (${snapshot.counts.budgets}), budget limits (${snapshot.counts.budget_categories}), and processed SMS hashes (${snapshot.counts.processed_sms_hashes}) to your Firebase account.`,
                    [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Back Up Now', onPress: executeBackup },
                    ]
                );
            };

            if (isEmpty && hasNonEmptyCloudBackup) {
                Alert.alert(
                    'Local Database Is Empty',
                    'Your local database has no records, while your latest cloud backup is non-empty. Are you sure you want to make an empty backup the latest?',
                    [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Continue Anyway', style: 'destructive', onPress: confirmUpload },
                    ]
                );
                return;
            }

            if (isEmpty) {
                Alert.alert(
                    'Empty Database',
                    'Your local database currently has no accounts or expenses. Back up anyway?',
                    [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Back Up Now', onPress: executeBackup },
                    ]
                );
                return;
            }

            confirmUpload();
        } catch (error) {
            Alert.alert(
                'Cannot Prepare Backup',
                error instanceof Error ? error.message : 'Failed to read local database.'
            );
        }
    };

    const executeRestore = async () => {
        if (isBusy) return;
        setIsBusy(true);
        setProgress({
            step: 'downloading',
            message: 'Starting restore...',
            completedChunks: 0,
            totalChunks: 0,
        });

        try {
            const result = await cloudBackupService.restoreFromCloudBackup(setProgress);
            Alert.alert(
                'Restore Complete',
                `Restored ${result.counts.accounts} accounts, ${result.counts.expenses} expenses, ${result.counts.budgets} budgets, and ${result.counts.budget_categories} budget limits from your cloud backup.`
            );
        } catch (error) {
            Alert.alert(
                'Restore Failed',
                error instanceof Error
                    ? error.message
                    : 'Could not restore cloud backup. Your local data was not changed.'
            );
        } finally {
            setIsBusy(false);
            setProgress(null);
        }
    };

    const handleRestorePress = () => {
        if (isBusy || !latestBackup) return;

        Alert.alert(
            'Restore from Cloud Backup?',
            `This will replace all current local accounts, expenses, and budgets on this device with the backup from ${formatBackupTime(latestBackup.completedAt)} (${latestBackup.counts.accounts} accounts, ${latestBackup.counts.expenses} expenses, ${latestBackup.counts.budgets} budgets).`,
            [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Restore Data', style: 'destructive', onPress: executeRestore },
            ]
        );
    };

    const handleExportJsonPress = async () => {
        if (isBusy || !latestBackup) return;
        setIsBusy(true);
        setProgress({
            step: 'downloading',
            message: 'Preparing backup JSON...',
            completedChunks: 0,
            totalChunks: 0,
        });

        try {
            await cloudBackupService.exportLatestBackupJson(setProgress);
        } catch (error) {
            Alert.alert(
                'Export Failed',
                error instanceof Error ? error.message : 'Could not export cloud backup JSON.'
            );
        } finally {
            setIsBusy(false);
            setProgress(null);
        }
    };

    const handleSignOut = async () => {
        if (isBusy) {
            Alert.alert('Operation in Progress', 'Please wait for the active operation to finish.');
            return;
        }
        try {
            await authService.signOut();
        } catch (error) {
            Alert.alert(
                'Sign Out Failed',
                error instanceof Error ? error.message : 'Could not sign out.'
            );
        }
    };

    const handleDeleteAccount = () => {
        if (!user || isBusy || isDeletingAccount) return;

        Alert.alert(
            'Delete Cloud Account & Backups',
            'This will permanently delete all your cloud backups and your Firebase account. Your local data on this device will NOT be deleted.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete Permanently',
                    style: 'destructive',
                    onPress: async () => {
                        setIsDeletingAccount(true);
                        try {
                            await cloudBackupService.deleteAllCloudBackups(user.uid);
                            await authService.deleteCurrentAuthUser();
                            Alert.alert(
                                'Account Deleted',
                                'Your cloud account and backups have been deleted.'
                            );
                        } catch (error) {
                            Alert.alert(
                                'Deletion Failed',
                                error instanceof Error
                                    ? error.message
                                    : 'Could not delete cloud account.'
                            );
                        } finally {
                            setIsDeletingAccount(false);
                        }
                    },
                },
            ]
        );
    };

    return (
        <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Cloud Backup</Text>

            {!user ? (
                <View style={[styles.card, cardSurface]}>
                    <View style={styles.row}>
                        <View style={[styles.iconBox, { backgroundColor: colors.primary + '20' }]}>
                            <Ionicons name="cloud-upload-outline" size={20} color={colors.primary} />
                        </View>
                        <View style={styles.textBlock}>
                            <Text style={[styles.label, { color: colors.text }]}>
                                Manual Cloud Backup
                            </Text>
                            <Text style={[styles.description, { color: colors.textMuted }]}>
                                Sign in with Google to back up or restore your expenses manually. Signing in does not start automatic uploads.
                            </Text>
                        </View>
                    </View>

                    <View style={[styles.divider, { backgroundColor: colors.border }]} />

                    <View style={styles.authButtonsRow}>
                        <TouchableOpacity
                            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                            onPress={handleGoogleSignIn}
                            disabled={isSigningIn}
                        >
                            {isSigningIn ? (
                                <ActivityIndicator size="small" color="#FFFFFF" />
                            ) : (
                                <>
                                    <Ionicons name="logo-google" size={18} color="#FFFFFF" />
                                    <Text style={styles.primaryBtnText}>Sign in with Google</Text>
                                </>
                            )}
                        </TouchableOpacity>
                    </View>
                </View>
            ) : (
                <View style={[styles.card, cardSurface]}>
                    {/* Account Header */}
                    <View style={styles.row}>
                        <View style={[styles.iconBox, { backgroundColor: colors.success + '20' }]}>
                            <Ionicons name="logo-google" size={18} color={colors.success} />
                        </View>
                        <View style={styles.textBlock}>
                            <Text style={[styles.label, { color: colors.text }]}>
                                {user.displayName || user.email || 'Signed-in User'}
                            </Text>
                            {user.email && (
                                <Text style={[styles.description, { color: colors.textMuted }]}>
                                    {user.email}
                                </Text>
                            )}
                        </View>
                        <TouchableOpacity
                            style={[styles.signOutPill, { borderColor: colors.border }]}
                            onPress={handleSignOut}
                            disabled={isBusy || isDeletingAccount}
                        >
                            <Text style={[styles.signOutPillText, { color: colors.textSecondary }]}>
                                Sign out
                            </Text>
                        </TouchableOpacity>
                    </View>

                    <View style={[styles.divider, { backgroundColor: colors.border }]} />

                    {/* Last Backup Info */}
                    <View style={styles.row}>
                        <View style={[styles.iconBox, { backgroundColor: colors.primary + '20' }]}>
                            <Ionicons name="time-outline" size={20} color={colors.primary} />
                        </View>
                        <View style={styles.textBlock}>
                            <Text style={[styles.label, { color: colors.text }]}>
                                Last Successful Backup
                            </Text>
                            <Text style={[styles.description, { color: colors.textMuted }]}>
                                {isLoadingMeta
                                    ? 'Checking...'
                                    : latestBackup
                                        ? `${formatBackupTime(latestBackup.completedAt)} (${latestBackup.counts.accounts} accounts, ${latestBackup.counts.expenses} expenses)`
                                        : 'No cloud backup yet'}
                            </Text>
                        </View>
                    </View>

                    {isBusy && progress && (
                        <View style={[styles.progressBox, { backgroundColor: colors.primary + '12' }]}>
                            <ActivityIndicator size="small" color={colors.primary} />
                            <Text style={[styles.progressText, { color: colors.primary }]}>
                                {progress.message}
                            </Text>
                        </View>
                    )}

                    <View style={[styles.divider, { backgroundColor: colors.border }]} />

                    {/* Back Up Now + Restore */}
                    <View style={styles.authButtonsRow}>
                        <TouchableOpacity
                            style={[
                                styles.primaryBtn,
                                {
                                    backgroundColor: isBusy ? colors.textMuted : colors.primary,
                                },
                            ]}
                            onPress={handleBackupPress}
                            disabled={isBusy || isDeletingAccount}
                        >
                            <Ionicons name="cloud-upload" size={16} color="#FFFFFF" />
                            <Text style={styles.primaryBtnText}>Back up now</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[
                                styles.secondaryBtn,
                                {
                                    borderColor: latestBackup && !isBusy ? colors.primary : colors.border,
                                    opacity: latestBackup && !isBusy ? 1 : 0.5,
                                },
                            ]}
                            onPress={handleRestorePress}
                            disabled={isBusy || isDeletingAccount || !latestBackup}
                        >
                            <Ionicons
                                name="cloud-download-outline"
                                size={16}
                                color={latestBackup ? colors.primary : colors.textMuted}
                            />
                            <Text
                                style={[
                                    styles.secondaryBtnText,
                                    { color: latestBackup ? colors.primary : colors.textMuted },
                                ]}
                            >
                                Restore
                            </Text>
                        </TouchableOpacity>
                    </View>

                    {latestBackup && (
                        <>
                            <View style={[styles.divider, { backgroundColor: colors.border }]} />
                            <TouchableOpacity
                                style={styles.actionRow}
                                onPress={handleExportJsonPress}
                                disabled={isBusy || isDeletingAccount}
                            >
                                <Text style={[styles.linkText, { color: colors.primary }]}>
                                    Download backup JSON
                                </Text>
                                <Ionicons name="download-outline" size={18} color={colors.primary} />
                            </TouchableOpacity>
                        </>
                    )}

                    <View style={[styles.divider, { backgroundColor: colors.border }]} />

                    <TouchableOpacity
                        style={styles.actionRow}
                        onPress={handleDeleteAccount}
                        disabled={isBusy || isDeletingAccount}
                    >
                        <Text style={[styles.linkText, { color: colors.error }]}>
                            {isDeletingAccount
                                ? 'Deleting cloud account...'
                                : 'Delete cloud account & backups'}
                        </Text>
                        <Ionicons name="trash-outline" size={18} color={colors.error} />
                    </TouchableOpacity>
                </View>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    section: {
        marginTop: 24,
        paddingHorizontal: 16,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '600',
        marginBottom: 12,
        marginLeft: 4,
    },
    card: {
        borderRadius: 16,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 8,
        elevation: 3,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
    },
    actionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 14,
    },
    iconBox: {
        width: 40,
        height: 40,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 14,
    },
    textBlock: {
        flex: 1,
    },
    label: {
        fontSize: 15,
        fontWeight: '600',
        marginBottom: 2,
    },
    description: {
        fontSize: 12,
    },
    divider: {
        height: 1,
        marginHorizontal: 16,
    },
    signOutPill: {
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 8,
        borderWidth: 1,
        marginLeft: 8,
    },
    signOutPillText: {
        fontSize: 12,
        fontWeight: '600',
    },
    authButtonsRow: {
        flexDirection: 'row',
        padding: 16,
        gap: 10,
    },
    primaryBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
        borderRadius: 10,
        gap: 8,
    },
    primaryBtnText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '600',
    },
    secondaryBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
        borderRadius: 10,
        borderWidth: 1,
        gap: 6,
    },
    secondaryBtnText: {
        fontSize: 14,
        fontWeight: '600',
    },
    linkText: {
        fontSize: 14,
        fontWeight: '500',
    },
    progressBox: {
        flexDirection: 'row',
        alignItems: 'center',
        marginHorizontal: 16,
        marginBottom: 12,
        padding: 12,
        borderRadius: 10,
        gap: 10,
    },
    progressText: {
        fontSize: 13,
        fontWeight: '500',
        flex: 1,
    },
});
