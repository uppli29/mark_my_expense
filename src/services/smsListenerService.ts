/**
 * SMS Sync Service
 * Handles SMS permissions, inbox scanning, and real-time Headless JS SMS handling.
 */
import { Platform, PermissionsAndroid, DeviceEventEmitter } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import SmsAndroid from 'react-native-get-sms-android';
import { parseSMS, ParsedTransaction, getBankDisplayName } from './smsParser';
import { expenseRepository } from '../database/repositories/expenseRepository';
import { accountRepository } from '../database/repositories/accountRepository';
import { getDatabase } from '../database/database';
import { saveWidgetData } from '../utils/widgetStorage';
import { formatCurrency } from '../utils/dateUtils';
import { categorizeTransaction } from './categorizerService';
import { getCategoryById } from '../constants/categories';

// Storage keys
const STORAGE_KEY_SCAN_DURATION = '@sms_scan_duration';
const STORAGE_KEY_AUTO_TRACK = '@sms_auto_track_enabled';

// Event emitted when a new expense is logged from an incoming SMS
export const SMS_EXPENSE_ADDED_EVENT = 'SMS_EXPENSE_ADDED';

// SMS Permission status
export interface SMSPermissionStatus {
    hasReadSmsPermission: boolean;
    hasReceiveSmsPermission: boolean;
}

// Settings for SMS feature
export interface SMSSettings {
    showNotifications: boolean;
}

// SMS Scan Duration type
export type SMSScanDuration = 'today' | '3months' | 'thisYear' | 'allTime';

// Scan result interface
export interface SMSScanResult {
    processed: number;
    skipped: number;
    errors: number;
}

/**
 * Check if current platform supports SMS reading
 */
export function isSMSSupported(): boolean {
    return Platform.OS === 'android';
}

/**
 * Check SMS permissions
 */
export async function checkSMSPermissions(): Promise<SMSPermissionStatus> {
    if (!isSMSSupported()) {
        return { hasReadSmsPermission: false, hasReceiveSmsPermission: false };
    }
    try {
        const [hasReadSms, hasReceiveSms] = await Promise.all([
            PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_SMS),
            PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECEIVE_SMS),
        ]);

        return {
            hasReadSmsPermission: hasReadSms,
            hasReceiveSmsPermission: hasReceiveSms,
        };
    } catch (error) {
        console.error('Error checking SMS permissions:', error);
        return { hasReadSmsPermission: false, hasReceiveSmsPermission: false };
    }
}

/**
 * Request SMS permissions (READ_SMS + RECEIVE_SMS)
 */
export async function requestSMSPermissions(): Promise<boolean> {
    if (!isSMSSupported()) {
        return false;
    }
    try {
        const results = await PermissionsAndroid.requestMultiple([
            PermissionsAndroid.PERMISSIONS.READ_SMS,
            PermissionsAndroid.PERMISSIONS.RECEIVE_SMS,
        ]);
        const readGranted =
            results[PermissionsAndroid.PERMISSIONS.READ_SMS] === PermissionsAndroid.RESULTS.GRANTED;
        const receiveGranted =
            results[PermissionsAndroid.PERMISSIONS.RECEIVE_SMS] === PermissionsAndroid.RESULTS.GRANTED;
        return readGranted && receiveGranted;
    } catch (error) {
        console.error('Error requesting SMS permissions:', error);
        return false;
    }
}

/**
 * Check if a message hash has been processed (in database)
 */
async function isHashProcessed(hash: string): Promise<boolean> {
    try {
        const db = await getDatabase();
        const result = await db.getFirstAsync<{ count: number }>(
            'SELECT COUNT(*) as count FROM processed_sms_hashes WHERE hash = ?',
            [hash]
        );
        return (result?.count || 0) > 0;
    } catch (error) {
        console.error('Error checking hash:', error);
        return false;
    }
}

/**
 * Mark a message hash as processed (in database)
 */
async function markHashProcessed(hash: string): Promise<void> {
    try {
        const db = await getDatabase();
        await db.runAsync(
            'INSERT OR IGNORE INTO processed_sms_hashes (hash, processed_at) VALUES (?, ?)',
            [hash, new Date().toISOString()]
        );
    } catch (error) {
        console.error('Error marking hash as processed:', error);
    }
}

/**
 * Find or create account for the bank
 */
async function findOrCreateAccount(
    bank: string,
    accountLast4: string | null
): Promise<number> {
    // Create account name based on bank and account number
    const accountName = accountLast4
        ? `${bank} *${accountLast4}`
        : bank;

    // Try to find existing account by name
    const existingAccount = await accountRepository.getByName(accountName);
    if (existingAccount) {
        return existingAccount.id;
    }

    // Also check for legacy "Auto_" prefixed accounts
    const legacyName = accountLast4
        ? `Auto_${bank}_${accountLast4}`
        : `Auto_${bank}`;
    const legacyAccount = await accountRepository.getByName(legacyName);
    if (legacyAccount) {
        return legacyAccount.id;
    }

    // Create new account
    const bankIconKey = bank.toLowerCase().replace(' bank', '').trim();
    const accountId = await accountRepository.create(accountName, 'bank', bankIconKey);
    console.log(`Created new account: ${accountName} with id ${accountId}`);
    return accountId;
}

/**
 * Create expense from parsed transaction
 */
async function createExpenseFromTransaction(
    transaction: ParsedTransaction
): Promise<number | null> {
    try {
        // Only create expenses for debits
        if (!transaction.isDebit) {
            return null;
        }

        // Persistent duplicate check
        const alreadyProcessed = await isHashProcessed(transaction.messageHash);
        if (alreadyProcessed) {
            return null;
        }

        // Find or create account
        const accountId = await findOrCreateAccount(
            getBankDisplayName(transaction.bank),
            transaction.accountLast4
        );

        // Auto-categorize using learned merchant rules and keyword matching
        const category = await categorizeTransaction(transaction.merchant, transaction.rawMessage);

        // Create expense with auto-detected category and full SMS as description
        const expenseId = await expenseRepository.create(
            accountId,
            transaction.amount,
            category,
            new Date(transaction.timestamp),
            transaction.rawMessage // Full SMS body as description
        );

        // Mark as processed in database
        await markHashProcessed(transaction.messageHash);

        console.log(`Created expense id ${expenseId} for ₹${transaction.amount} from ${transaction.bank}`);
        return expenseId;
    } catch (error) {
        console.error('Error creating expense from transaction:', error);
        return null;
    }
}

/**
 * Get SMS scan duration setting
 */
export async function getScanDuration(): Promise<SMSScanDuration> {
    try {
        const value = await AsyncStorage.getItem(STORAGE_KEY_SCAN_DURATION);
        if (value && ['today', '3months', 'thisYear', 'allTime'].includes(value)) {
            return value as SMSScanDuration;
        }
        return '3months'; // Default
    } catch (error) {
        console.error('Error getting scan duration:', error);
        return '3months';
    }
}

/**
 * Set SMS scan duration setting
 */
export async function setScanDuration(duration: SMSScanDuration): Promise<void> {
    try {
        await AsyncStorage.setItem(STORAGE_KEY_SCAN_DURATION, duration);
    } catch (error) {
        console.error('Error setting scan duration:', error);
    }
}

/**
 * Calculate the start date for SMS scanning based on duration setting
 */
function calculateScanStartDate(duration: SMSScanDuration): number {
    const now = new Date();

    switch (duration) {
        case 'today':
            const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            return startOfDay.getTime();

        case '3months':
            const threeMonthsAgo = new Date(now);
            threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
            return threeMonthsAgo.getTime();

        case 'thisYear':
            const startOfYear = new Date(now.getFullYear(), 0, 1);
            return startOfYear.getTime();

        case 'allTime':
            return 0; // No start date filter

        default:
            const defaultThreeMonths = new Date(now);
            defaultThreeMonths.setMonth(defaultThreeMonths.getMonth() - 3);
            return defaultThreeMonths.getTime();
    }
}

/**
 * Scan SMS inbox for transaction messages
 */
export async function scanSMSInbox(): Promise<SMSScanResult> {
    if (!isSMSSupported()) {
        console.log('SMS not supported on this platform');
        return { processed: 0, skipped: 0, errors: 0 };
    }

    // Check permissions
    const permissions = await checkSMSPermissions();
    if (!permissions.hasReadSmsPermission) {
        console.log('SMS read permission not granted');
        return { processed: 0, skipped: 0, errors: 0 };
    }

    // Get scan duration setting
    const scanDuration = await getScanDuration();
    const startDate = calculateScanStartDate(scanDuration);

    console.log(`Scanning SMS inbox with duration: ${scanDuration}, startDate: ${new Date(startDate).toISOString()}`);

    return new Promise((resolve) => {
        const filter: Record<string, unknown> = {
            box: 'inbox',
        };

        // Add date filter if not "allTime"
        if (startDate > 0) {
            filter.minDate = startDate;
        }

        SmsAndroid.list(
            JSON.stringify(filter),
            (error: string) => {
                console.error('Failed to read SMS inbox:', error);
                resolve({ processed: 0, skipped: 0, errors: 1 });
            },
            async (count: number, smsList: string) => {
                console.log(`Found ${count} SMS messages to scan`);

                let processed = 0;
                let skipped = 0;
                let errors = 0;

                try {
                    const messages = JSON.parse(smsList) as Array<{
                        address: string;
                        body: string;
                        date: string;
                    }>;

                    for (const sms of messages) {
                        try {
                            const sender = sms.address || '';
                            const body = sms.body || '';
                            const timestamp = parseInt(sms.date, 10) || Date.now();

                            // DEBUG: Log sender for troubleshooting
                            console.log(`[SMS-DEBUG] Sender: "${sender}", Body preview: "${body.substring(0, 60)}..."`);

                            // Parse the SMS
                            const transaction = parseSMS(sender, body, timestamp);

                            if (!transaction) {
                                // Not a bank transaction SMS
                                continue;
                            }

                            console.log(`[SMS-DEBUG] Parsed: bank=${transaction.bank}, amount=${transaction.amount}, type=${transaction.transactionType}`);

                            // Try to create expense
                            const expenseId = await createExpenseFromTransaction(transaction);

                            if (expenseId) {
                                processed++;
                            } else {
                                skipped++;
                            }
                        } catch (smsError) {
                            console.error('Error processing SMS:', smsError);
                            errors++;
                        }
                    }
                } catch (parseError) {
                    console.error('Error parsing SMS list:', parseError);
                    errors++;
                }

                console.log(`SMS scan complete: ${processed} processed, ${skipped} skipped, ${errors} errors`);
                resolve({ processed, skipped, errors });
            }
        );
    });
}

/**
 * Get whether automatic logging on incoming SMS is enabled (defaults to true)
 */
export async function getAutoTrackEnabled(): Promise<boolean> {
    try {
        const value = await AsyncStorage.getItem(STORAGE_KEY_AUTO_TRACK);
        return value === null ? true : value === 'true';
    } catch (error) {
        console.error('Error reading auto-track setting:', error);
        return true;
    }
}

/**
 * Enable or disable automatic logging on incoming SMS
 */
export async function setAutoTrackEnabled(enabled: boolean): Promise<void> {
    try {
        await AsyncStorage.setItem(STORAGE_KEY_AUTO_TRACK, String(enabled));
    } catch (error) {
        console.error('Error saving auto-track setting:', error);
    }
}

/**
 * Refresh the Android home widget with the current month's total spend
 */
async function refreshMonthlyWidget(): Promise<void> {
    try {
        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
        const monthlyTotal = await expenseRepository.getTotalSpend(startOfMonth, endOfMonth);
        saveWidgetData(monthlyTotal);
    } catch (error) {
        console.error('Error refreshing widget after SMS:', error);
    }
}

/**
 * Show a local notification when an incoming SMS expense is auto-logged
 */
async function notifyAutoLoggedExpense(
    transaction: ParsedTransaction,
    categoryId: string
): Promise<void> {
    try {
        const { status } = await Notifications.getPermissionsAsync();
        if (status !== 'granted') return;

        const bankName = getBankDisplayName(transaction.bank);
        const accountSuffix = transaction.accountLast4 ? ` *${transaction.accountLast4}` : '';
        const merchantSuffix = transaction.merchant ? ` at ${transaction.merchant}` : '';
        const categoryName = getCategoryById(categoryId).name;

        await Notifications.scheduleNotificationAsync({
            content: {
                title: `Expense Logged: ${formatCurrency(transaction.amount)}`,
                body: `${categoryName} • ${bankName}${accountSuffix}${merchantSuffix}`,
                sound: 'default',
            },
            trigger: null,
        });
    } catch (error) {
        console.error('Error showing SMS expense notification:', error);
    }
}

export interface IncomingSmsPayload {
    sender?: string;
    body?: string;
    timestamp?: number;
}

/**
 * Headless JS task handler invoked by SmsHeadlessService when an SMS arrives.
 */
export async function handleIncomingSmsTask(data: IncomingSmsPayload): Promise<void> {
    if (!isSMSSupported()) return;

    const autoTrack = await getAutoTrackEnabled();
    if (!autoTrack) return;

    const sender = data?.sender || '';
    const body = data?.body || '';
    const timestamp = typeof data?.timestamp === 'number' && data.timestamp > 0
        ? data.timestamp
        : Date.now();

    if (!body.trim()) return;

    const transaction = parseSMS(sender, body, timestamp);
    if (!transaction || !transaction.isDebit) return;

    const expenseId = await createExpenseFromTransaction(transaction);
    if (!expenseId) return;

    const category = await categorizeTransaction(transaction.merchant, transaction.rawMessage);

    await Promise.all([
        refreshMonthlyWidget(),
        notifyAutoLoggedExpense(transaction, category),
    ]);

    DeviceEventEmitter.emit(SMS_EXPENSE_ADDED_EVENT, { expenseId, transaction });
}

/**
 * [Deprecated] Real-time SMS listener is no longer supported
 */
export async function startSMSListener(): Promise<boolean> {
    console.log('startSMSListener is deprecated; real-time SMS is handled via Headless JS.');
    return false;
}

/**
 * [Deprecated] Real-time SMS listener is no longer supported
 */
export function stopSMSListener(): void {
    console.log('stopSMSListener is deprecated and does nothing.');
}

/**
 * [Deprecated] Listener active check
 */
export function isSMSListenerActive(): boolean {
    return false;
}

/**
 * Get current SMS settings
 */
export function getSMSSettings(): SMSSettings {
    return { showNotifications: true };
}

/**
 * Initialize SMS service on app start
 */
export async function initSMSService(): Promise<void> {
    console.log('SMS service initialized.');
}

// Export the service object for easier access
export const smsListenerService = {
    isSMSSupported,
    checkSMSPermissions,
    requestSMSPermissions,
    startSMSListener,
    stopSMSListener,
    getSMSSettings,
    isSMSListenerActive,
    initSMSService,
    scanSMSInbox,
    getScanDuration,
    setScanDuration,
    getAutoTrackEnabled,
    setAutoTrackEnabled,
    handleIncomingSmsTask,
    SMS_EXPENSE_ADDED_EVENT,
};
