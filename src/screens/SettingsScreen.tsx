import React, { useState, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    Switch,
    TouchableOpacity,
    Alert,
    Modal,
    TextInput,
    ActivityIndicator,
    SafeAreaView,
    Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme, ThemeMode } from '../context/ThemeContext';
import { getCardSurfaceStyle } from '../constants/theme';
import { ScreenHeader } from '../components/ScreenHeader';
import { CloudBackupSection } from '../components/CloudBackupSection';
import { CsvDataSection } from '../components/CsvDataSection';
import { notificationService } from '../services/notificationService';
import {
    smsListenerService,
    SMSPermissionStatus,
    SMSScanDuration,
} from '../services/smsListenerService';
import { clearAllData } from '../database/database';
import { appLockService } from '../services/appLockService';
import appConfig from '../../app.json';

export const SettingsScreen: React.FC = () => {
    const { colors, isDark, themeMode, setThemeMode } = useTheme();
    const [dailyReminder, setDailyReminder] = useState(true);
    const [weeklySummary, setWeeklySummary] = useState(true);
    const [notificationCount, setNotificationCount] = useState(0);

    // Erase data state
    const [showEraseModal, setShowEraseModal] = useState(false);
    const [deleteConfirmText, setDeleteConfirmText] = useState('');
    const [isErasing, setIsErasing] = useState(false);

    // SMS Sync state
    const [smsPermissionStatus, setSmsPermissionStatus] = useState<SMSPermissionStatus>({
        hasReadSmsPermission: false,
        hasReceiveSmsPermission: false,
    });
    const [isRequestingPermission, setIsRequestingPermission] = useState(false);
    const [autoTrackSms, setAutoTrackSms] = useState(true);
    const [scanDuration, setScanDuration] = useState<SMSScanDuration>('3months');
    const [appLockEnabled, setAppLockEnabled] = useState(false);

    const loadNotificationStatus = useCallback(async () => {
        try {
            const scheduled = await notificationService.getScheduledNotifications();
            setNotificationCount(scheduled.length);

            const hasDailyReminder = scheduled.some(n => n.identifier === 'daily-expense-reminder');
            const hasWeeklySummary = scheduled.some(n => n.identifier === 'weekly-expense-summary');

            setDailyReminder(hasDailyReminder);
            setWeeklySummary(hasWeeklySummary);
        } catch (error) {
            console.error('Failed to load notification status:', error);
        }
    }, []);

    const loadSMSStatus = useCallback(async () => {
        if (Platform.OS !== 'android') return;
        try {
            const permissions = await smsListenerService.checkSMSPermissions();
            setSmsPermissionStatus(permissions);
            const [duration, autoTrack] = await Promise.all([
                smsListenerService.getScanDuration(),
                smsListenerService.getAutoTrackEnabled(),
            ]);
            setScanDuration(duration);
            setAutoTrackSms(autoTrack);
        } catch (error) {
            console.error('Failed to load SMS status:', error);
        }
    }, []);

    const loadAppLockStatus = useCallback(async () => {
        const enabled = await appLockService.isEnabled();
        setAppLockEnabled(enabled);
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadNotificationStatus();
            loadSMSStatus();
            loadAppLockStatus();
        }, [loadNotificationStatus, loadSMSStatus, loadAppLockStatus])
    );

    const handleAppLockToggle = async (nextValue: boolean) => {
        if (nextValue) {
            const configured = await appLockService.isDeviceLockConfigured();
            if (!configured) {
                Alert.alert(
                    'Device Lock Not Set',
                    'Please set up a pattern, PIN, password, or fingerprint in your device Settings before enabling App Lock.'
                );
                return;
            }
            const result = await appLockService.authenticate('Verify device lock to enable App Lock');
            if (result.success) {
                await appLockService.setEnabled(true);
                setAppLockEnabled(true);
            }
        } else {
            const result = await appLockService.authenticate('Verify device lock to disable App Lock');
            if (result.success) {
                await appLockService.setEnabled(false);
                setAppLockEnabled(false);
            }
        }
    };

    const handleDailyReminderToggle = async (value: boolean) => {
        setDailyReminder(value);
        if (value) {
            await notificationService.scheduleDailyReminder();
        } else {
            await notificationService.cancelNotification('daily-expense-reminder');
        }
        loadNotificationStatus();
    };

    const handleWeeklySummaryToggle = async (value: boolean) => {
        setWeeklySummary(value);
        if (value) {
            await notificationService.scheduleWeeklySummary();
        } else {
            await notificationService.cancelNotification('weekly-expense-summary');
        }
        loadNotificationStatus();
    };

    const handleRequestSMSPermission = async () => {
        setIsRequestingPermission(true);
        try {
            const granted = await smsListenerService.requestSMSPermissions();
            if (granted) {
                await loadSMSStatus();
                Alert.alert('Success', 'SMS sync permission granted!');
            } else {
                Alert.alert(
                    'Permission Denied',
                    'SMS permissions were not granted. You can enable them from device settings.',
                    [{ text: 'OK' }]
                );
            }
        } catch (error) {
            Alert.alert('Error', 'Failed to request SMS permissions.');
        } finally {
            setIsRequestingPermission(false);
        }
    };

    const handleTestNotification = async () => {
        try {
            await notificationService.sendTestNotification();
            Alert.alert('Success', 'Test notification sent! Check your notification tray.');
        } catch (error) {
            Alert.alert('Error', 'Failed to send test notification. Please check app permissions.');
        }
    };

    const handleSendWeeklySummary = async () => {
        try {
            await notificationService.sendWeeklySummaryWithData();
            Alert.alert('Success', 'Weekly summary notification sent!');
        } catch (error) {
            Alert.alert('Error', 'Failed to send weekly summary.');
        }
    };

    const handleEraseAllData = async () => {
        if (deleteConfirmText !== 'DELETE') {
            Alert.alert('Error', 'Please type DELETE to confirm');
            return;
        }

        setIsErasing(true);
        try {
            await clearAllData();
            setDeleteConfirmText('');
            setShowEraseModal(false);
            Alert.alert('Success', 'All data has been erased successfully');
        } catch (error) {
            Alert.alert('Error', 'Failed to erase data');
        } finally {
            setIsErasing(false);
        }
    };

    const cardSurface = getCardSurfaceStyle(colors, isDark);

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <ScreenHeader title="Settings" />

            <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
                {/* Appearance Section */}
                <View style={styles.section}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>Appearance</Text>
                    <View style={[styles.card, cardSurface, styles.themeCard]}>
                        {(['system', 'light', 'dark'] as ThemeMode[]).map((mode) => {
                            const active = themeMode === mode;
                            const iconName =
                                mode === 'system'
                                    ? 'phone-portrait-outline'
                                    : mode === 'light'
                                        ? 'sunny-outline'
                                        : 'moon-outline';
                            const label =
                                mode === 'system' ? 'System' : mode === 'light' ? 'Light' : 'Dark';

                            return (
                                <TouchableOpacity
                                    key={mode}
                                    style={[
                                        styles.themeOption,
                                        active && {
                                            backgroundColor: colors.primary + '18',
                                            borderColor: colors.primary,
                                        },
                                        !active && { borderColor: colors.border },
                                    ]}
                                    onPress={() => setThemeMode(mode)}
                                >
                                    <Ionicons
                                        name={iconName}
                                        size={18}
                                        color={active ? colors.primary : colors.textSecondary}
                                    />
                                    <Text
                                        style={[
                                            styles.themeOptionText,
                                            { color: active ? colors.primary : colors.text },
                                        ]}
                                    >
                                        {label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>

                {/* Security Section */}
                <View style={styles.section}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>Security</Text>
                    <View style={[styles.card, cardSurface]}>
                        <View style={styles.settingRow}>
                            <View style={styles.settingInfo}>
                                <View style={[styles.iconBox, { backgroundColor: colors.primary + '20' }]}>
                                    <Ionicons name="lock-closed" size={20} color={colors.primary} />
                                </View>
                                <View style={styles.settingText}>
                                    <Text style={[styles.settingLabel, { color: colors.text }]}>
                                        App Lock
                                    </Text>
                                    <Text style={[styles.settingDescription, { color: colors.textMuted }]}>
                                        Use device pattern, PIN, or fingerprint
                                    </Text>
                                </View>
                            </View>
                            <Switch
                                value={appLockEnabled}
                                onValueChange={handleAppLockToggle}
                                trackColor={{ false: colors.border, true: colors.primary + '50' }}
                                thumbColor={appLockEnabled ? colors.primary : colors.textMuted}
                            />
                        </View>
                    </View>
                </View>

                {/* Cloud Backup & CSV Data */}
                <CloudBackupSection />
                <CsvDataSection />

                {/* Notifications Section */}
                <View style={styles.section}>
                    <View style={styles.sectionHeaderRow}>
                        <Text style={[styles.sectionTitle, { color: colors.text }]}>Notifications</Text>
                        <Text style={[styles.sectionMeta, { color: colors.textMuted }]}>
                            {notificationCount} scheduled
                        </Text>
                    </View>

                    <View style={[styles.card, cardSurface]}>
                        <View style={styles.settingRow}>
                            <View style={styles.settingInfo}>
                                <View style={[styles.iconBox, { backgroundColor: colors.primary + '20' }]}>
                                    <Ionicons name="notifications" size={20} color={colors.primary} />
                                </View>
                                <View style={styles.settingText}>
                                    <Text style={[styles.settingLabel, { color: colors.text }]}>
                                        Daily Reminder
                                    </Text>
                                    <Text style={[styles.settingDescription, { color: colors.textMuted }]}>
                                        Remind at 9 PM to log expenses
                                    </Text>
                                </View>
                            </View>
                            <Switch
                                value={dailyReminder}
                                onValueChange={handleDailyReminderToggle}
                                trackColor={{ false: colors.border, true: colors.primary + '50' }}
                                thumbColor={dailyReminder ? colors.primary : colors.textMuted}
                            />
                        </View>

                        <View style={[styles.divider, { backgroundColor: colors.border }]} />

                        <View style={styles.settingRow}>
                            <View style={styles.settingInfo}>
                                <View style={[styles.iconBox, { backgroundColor: colors.success + '20' }]}>
                                    <Ionicons name="stats-chart" size={20} color={colors.success} />
                                </View>
                                <View style={styles.settingText}>
                                    <Text style={[styles.settingLabel, { color: colors.text }]}>
                                        Weekly Summary
                                    </Text>
                                    <Text style={[styles.settingDescription, { color: colors.textMuted }]}>
                                        Sunday 9 PM spending summary
                                    </Text>
                                </View>
                            </View>
                            <Switch
                                value={weeklySummary}
                                onValueChange={handleWeeklySummaryToggle}
                                trackColor={{ false: colors.border, true: colors.success + '50' }}
                                thumbColor={weeklySummary ? colors.success : colors.textMuted}
                            />
                        </View>

                        <View style={[styles.divider, { backgroundColor: colors.border }]} />

                        <View style={styles.quickTestRow}>
                            <TouchableOpacity style={styles.quickTestBtn} onPress={handleTestNotification}>
                                <Ionicons name="paper-plane-outline" size={15} color={colors.primary} />
                                <Text style={[styles.quickTestText, { color: colors.primary }]}>Send Test</Text>
                            </TouchableOpacity>
                            <View style={[styles.verticalDivider, { backgroundColor: colors.border }]} />
                            <TouchableOpacity style={styles.quickTestBtn} onPress={handleSendWeeklySummary}>
                                <Ionicons name="bar-chart-outline" size={15} color={colors.primary} />
                                <Text style={[styles.quickTestText, { color: colors.primary }]}>Preview Weekly</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>

                {/* SMS Auto-Track Section - Android Only */}
                {Platform.OS === 'android' && (
                    <View style={styles.section}>
                        <Text style={[styles.sectionTitle, { color: colors.text }]}>SMS Sync</Text>
                        <View style={[styles.card, cardSurface]}>
                            <View style={styles.settingRow}>
                                <View style={styles.settingInfo}>
                                    <View style={[styles.iconBox, { backgroundColor: '#EC489920' }]}>
                                        <Ionicons name="chatbox-ellipses" size={20} color="#EC4899" />
                                    </View>
                                    <View style={styles.settingText}>
                                        <Text style={[styles.settingLabel, { color: colors.text }]}>
                                            SMS Permission
                                        </Text>
                                        <Text style={[styles.settingDescription, { color: colors.textMuted }]}>
                                            {smsPermissionStatus.hasReadSmsPermission &&
                                            smsPermissionStatus.hasReceiveSmsPermission
                                                ? 'Granted (Sync & Auto-track)'
                                                : smsPermissionStatus.hasReadSmsPermission
                                                    ? 'Read only (Grant for Auto-track)'
                                                    : 'Required for syncing expenses'}
                                        </Text>
                                    </View>
                                </View>
                                {(!smsPermissionStatus.hasReadSmsPermission ||
                                    !smsPermissionStatus.hasReceiveSmsPermission) && (
                                    <TouchableOpacity
                                        style={[styles.grantButton, { backgroundColor: '#EC4899' }]}
                                        onPress={handleRequestSMSPermission}
                                        disabled={isRequestingPermission}
                                    >
                                        {isRequestingPermission ? (
                                            <ActivityIndicator size="small" color="#FFFFFF" />
                                        ) : (
                                            <Text style={styles.grantButtonText}>Grant</Text>
                                        )}
                                    </TouchableOpacity>
                                )}
                            </View>

                            <View style={[styles.divider, { backgroundColor: colors.border }]} />

                            <View style={styles.settingRow}>
                                <View style={styles.settingInfo}>
                                    <View style={[styles.iconBox, { backgroundColor: '#10B98120' }]}>
                                        <Ionicons name="flash" size={20} color="#10B981" />
                                    </View>
                                    <View style={styles.settingText}>
                                        <Text style={[styles.settingLabel, { color: colors.text }]}>
                                            Auto-track Incoming SMS
                                        </Text>
                                        <Text style={[styles.settingDescription, { color: colors.textMuted }]}>
                                            Automatically log expenses on SMS arrival
                                        </Text>
                                    </View>
                                </View>
                                <Switch
                                    value={autoTrackSms}
                                    onValueChange={async (value) => {
                                        setAutoTrackSms(value);
                                        await smsListenerService.setAutoTrackEnabled(value);
                                    }}
                                    trackColor={{ false: colors.border, true: colors.primary + '80' }}
                                    thumbColor={autoTrackSms ? colors.primary : '#F3F4F6'}
                                />
                            </View>

                            <View style={[styles.divider, { backgroundColor: colors.border }]} />

                            <View style={styles.settingRow}>
                                <View style={styles.settingInfo}>
                                    <View style={[styles.iconBox, { backgroundColor: '#6366F120' }]}>
                                        <Ionicons name="time" size={20} color="#6366F1" />
                                    </View>
                                    <View style={styles.settingText}>
                                        <Text style={[styles.settingLabel, { color: colors.text }]}>
                                            Scan Duration
                                        </Text>
                                        <Text style={[styles.settingDescription, { color: colors.textMuted }]}>
                                            How far back to scan SMS on sync
                                        </Text>
                                    </View>
                                </View>
                            </View>
                            <View style={styles.durationOptions}>
                                {(['today', '3months', 'thisYear', 'allTime'] as SMSScanDuration[]).map((option) => {
                                    const labels: Record<SMSScanDuration, string> = {
                                        today: 'Today',
                                        '3months': '3 Months',
                                        thisYear: 'This Year',
                                        allTime: 'All Time',
                                    };
                                    const isSelected = scanDuration === option;
                                    return (
                                        <TouchableOpacity
                                            key={option}
                                            style={[
                                                styles.durationOption,
                                                {
                                                    backgroundColor: isSelected
                                                        ? colors.primary
                                                        : colors.surfaceVariant,
                                                },
                                            ]}
                                            onPress={async () => {
                                                setScanDuration(option);
                                                await smsListenerService.setScanDuration(option);
                                            }}
                                        >
                                            <Text
                                                style={[
                                                    styles.durationOptionText,
                                                    { color: isSelected ? '#FFFFFF' : colors.text },
                                                ]}
                                            >
                                                {labels[option]}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>
                        <Text style={[styles.smsFootnote, { color: colors.textMuted }]}>
                            Supported: HDFC, ICICI, SBI, Canara, IOB, Indian Bank. Unmatched merchants default to "Others".
                        </Text>
                    </View>
                )}

                {/* Danger Zone */}
                <View style={styles.section}>
                    <Text style={[styles.sectionTitle, { color: colors.error }]}>Danger Zone</Text>
                    <View
                        style={[
                            styles.dangerCard,
                            { backgroundColor: colors.surface, borderColor: colors.error + '40' },
                        ]}
                    >
                        <View style={styles.dangerContent}>
                            <View style={[styles.iconBox, { backgroundColor: colors.error + '20' }]}>
                                <Ionicons name="warning" size={20} color={colors.error} />
                            </View>
                            <View style={styles.settingText}>
                                <Text style={[styles.settingLabel, { color: colors.text }]}>
                                    Erase All Data
                                </Text>
                                <Text style={[styles.settingDescription, { color: colors.textMuted }]}>
                                    Permanently delete all accounts & expenses
                                </Text>
                            </View>
                        </View>
                        <TouchableOpacity
                            style={[
                                styles.eraseButton,
                                { backgroundColor: colors.error + '15', borderColor: colors.error },
                            ]}
                            onPress={() => setShowEraseModal(true)}
                        >
                            <Ionicons name="trash" size={16} color={colors.error} />
                            <Text style={[styles.eraseButtonText, { color: colors.error }]}>Erase</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Privacy & About Footer */}
                <View style={styles.section}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>About & Privacy</Text>
                    <View style={[styles.card, cardSurface]}>
                        <View style={styles.settingRow}>
                            <View style={styles.settingInfo}>
                                <View style={[styles.iconBox, { backgroundColor: colors.success + '20' }]}>
                                    <Ionicons name="shield-checkmark" size={20} color={colors.success} />
                                </View>
                                <View style={styles.settingText}>
                                    <Text style={[styles.settingLabel, { color: colors.text }]}>
                                        Local-First Privacy
                                    </Text>
                                    <Text style={[styles.settingDescription, { color: colors.textMuted }]}>
                                        Data stays on your device unless you manually run Cloud Backup.
                                    </Text>
                                </View>
                            </View>
                        </View>
                        <View style={[styles.divider, { backgroundColor: colors.border }]} />
                        <View style={styles.infoRow}>
                            <Text style={[styles.infoLabel, { color: colors.textMuted }]}>Mark My Expense</Text>
                            <Text style={[styles.infoValue, { color: colors.text }]}>
                                v{appConfig.expo.version}
                            </Text>
                        </View>
                    </View>
                </View>

                <View style={styles.bottomPadding} />
            </ScrollView>

            {/* Erase Data Modal */}
            <Modal
                visible={showEraseModal}
                transparent
                animationType="slide"
                onRequestClose={() => {
                    setShowEraseModal(false);
                    setDeleteConfirmText('');
                }}
            >
                <View style={styles.modalOverlay}>
                    <SafeAreaView style={[styles.modalContent, { backgroundColor: colors.background }]}>
                        <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
                            <Text style={[styles.modalTitle, { color: colors.error }]}>
                                Erase All Data
                            </Text>
                            <TouchableOpacity
                                onPress={() => {
                                    setShowEraseModal(false);
                                    setDeleteConfirmText('');
                                }}
                            >
                                <Ionicons name="close" size={24} color={colors.text} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView style={styles.modalBody}>
                            <View style={[styles.warningBox, { backgroundColor: colors.error + '10' }]}>
                                <Ionicons name="warning" size={32} color={colors.error} />
                                <Text style={[styles.warningText, { color: colors.error }]}>
                                    This action cannot be undone!
                                </Text>
                            </View>

                            <Text style={[styles.eraseDescription, { color: colors.text }]}>
                                This will permanently delete all your accounts, expenses, and budgets from this device.
                            </Text>

                            <View style={styles.inputSection}>
                                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                                    Type DELETE to confirm
                                </Text>
                                <TextInput
                                    style={[
                                        styles.textInput,
                                        {
                                            backgroundColor: colors.surface,
                                            borderColor:
                                                deleteConfirmText === 'DELETE' ? colors.error : colors.border,
                                            color: colors.text,
                                        },
                                    ]}
                                    value={deleteConfirmText}
                                    onChangeText={setDeleteConfirmText}
                                    placeholder="DELETE"
                                    placeholderTextColor={colors.textMuted}
                                    autoCapitalize="characters"
                                    autoCorrect={false}
                                />
                            </View>
                        </ScrollView>

                        <View style={styles.modalFooter}>
                            <TouchableOpacity
                                style={[styles.cancelButton, { borderColor: colors.border }]}
                                onPress={() => {
                                    setShowEraseModal(false);
                                    setDeleteConfirmText('');
                                }}
                            >
                                <Text style={[styles.cancelButtonText, { color: colors.text }]}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[
                                    styles.eraseConfirmButton,
                                    {
                                        backgroundColor:
                                            deleteConfirmText === 'DELETE' ? colors.error : colors.textMuted,
                                    },
                                ]}
                                onPress={handleEraseAllData}
                                disabled={deleteConfirmText !== 'DELETE' || isErasing}
                            >
                                {isErasing ? (
                                    <ActivityIndicator size="small" color="#FFFFFF" />
                                ) : (
                                    <>
                                        <Ionicons name="trash" size={18} color="#FFFFFF" />
                                        <Text style={styles.eraseConfirmButtonText}>Erase All</Text>
                                    </>
                                )}
                            </TouchableOpacity>
                        </View>
                    </SafeAreaView>
                </View>
            </Modal>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    content: {
        flex: 1,
    },
    section: {
        marginTop: 20,
        paddingHorizontal: 16,
    },
    sectionHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
        paddingHorizontal: 4,
    },
    sectionTitle: {
        fontSize: 15,
        fontWeight: '600',
        marginBottom: 10,
        marginLeft: 4,
    },
    sectionMeta: {
        fontSize: 12,
        fontWeight: '500',
        marginBottom: 10,
    },
    card: {
        borderRadius: 16,
        overflow: 'hidden',
    },
    themeCard: {
        flexDirection: 'row',
        padding: 10,
        gap: 8,
    },
    themeOption: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 10,
        borderRadius: 10,
        borderWidth: 1.5,
        gap: 6,
    },
    themeOptionText: {
        fontSize: 13,
        fontWeight: '600',
    },
    dangerCard: {
        borderRadius: 16,
        borderWidth: 1,
        padding: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    dangerContent: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    settingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 16,
    },
    settingInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    iconBox: {
        width: 40,
        height: 40,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 14,
    },
    settingText: {
        flex: 1,
    },
    settingLabel: {
        fontSize: 15,
        fontWeight: '600',
        marginBottom: 2,
    },
    settingDescription: {
        fontSize: 12,
    },
    divider: {
        height: 1,
        marginHorizontal: 16,
    },
    quickTestRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    quickTestBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
        gap: 6,
    },
    quickTestText: {
        fontSize: 13,
        fontWeight: '600',
    },
    verticalDivider: {
        width: 1,
        height: 20,
    },
    durationOptions: {
        flexDirection: 'row',
        paddingHorizontal: 16,
        paddingBottom: 16,
        gap: 8,
    },
    durationOption: {
        flex: 1,
        paddingVertical: 9,
        borderRadius: 10,
        alignItems: 'center',
    },
    durationOptionText: {
        fontSize: 12,
        fontWeight: '600',
    },
    smsFootnote: {
        fontSize: 12,
        marginTop: 8,
        marginHorizontal: 4,
        lineHeight: 17,
    },
    eraseButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 8,
        borderWidth: 1,
        gap: 6,
    },
    eraseButtonText: {
        fontSize: 14,
        fontWeight: '600',
    },
    grantButton: {
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderRadius: 8,
        minWidth: 70,
        alignItems: 'center',
        justifyContent: 'center',
    },
    grantButtonText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '600',
    },
    infoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 16,
    },
    infoLabel: {
        fontSize: 14,
    },
    infoValue: {
        fontSize: 14,
        fontWeight: '600',
    },
    bottomPadding: {
        height: 40,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'flex-end',
    },
    modalContent: {
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        maxHeight: '80%',
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 20,
        borderBottomWidth: 1,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '700',
    },
    modalBody: {
        padding: 20,
    },
    warningBox: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 14,
        borderRadius: 12,
        gap: 12,
        marginBottom: 16,
    },
    warningText: {
        fontSize: 14,
        fontWeight: '600',
        flex: 1,
    },
    eraseDescription: {
        fontSize: 14,
        lineHeight: 20,
        marginBottom: 20,
    },
    inputSection: {
        marginBottom: 16,
    },
    inputLabel: {
        fontSize: 12,
        fontWeight: '600',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginBottom: 8,
    },
    textInput: {
        borderRadius: 12,
        borderWidth: 1,
        padding: 14,
        fontSize: 16,
    },
    modalFooter: {
        flexDirection: 'row',
        padding: 20,
        gap: 12,
    },
    cancelButton: {
        flex: 1,
        padding: 14,
        borderRadius: 12,
        borderWidth: 1,
        alignItems: 'center',
    },
    cancelButtonText: {
        fontSize: 15,
        fontWeight: '600',
    },
    eraseConfirmButton: {
        flex: 1,
        flexDirection: 'row',
        padding: 14,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    eraseConfirmButtonText: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '600',
    },
});
