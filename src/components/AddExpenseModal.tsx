import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    Modal,
    TouchableOpacity,
    TextInput,
    ScrollView,
    KeyboardAvoidingView,
    Platform,
    Alert,
    ActivityIndicator,
    Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { CATEGORIES } from '../constants/categories';
import { Account, ExpenseWithAccount } from '../types';
import { formatDate, isToday, isYesterday } from '../utils/dateUtils';
import { getBankIcon } from '../utils/bankIcons';

interface AddExpenseModalProps {
    visible: boolean;
    onClose: () => void;
    onSubmit: (data: {
        amount: number;
        category: string;
        account_id: number;
        date: Date;
        description: string;
    }) => Promise<void>;
    onDelete?: () => Promise<void>;
    accounts: Account[];
    expense?: ExpenseWithAccount | null;
}

export const AddExpenseModal: React.FC<AddExpenseModalProps> = ({
    visible,
    onClose,
    onSubmit,
    onDelete,
    accounts,
    expense,
}) => {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();
    const [amount, setAmount] = useState('');
    const [category, setCategory] = useState('food');
    const [accountId, setAccountId] = useState<number | null>(null);
    const [date, setDate] = useState(new Date());
    const [description, setDescription] = useState('');
    const [loading, setLoading] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [showDatePicker, setShowDatePicker] = useState(false);

    useEffect(() => {
        if (visible) {
            if (expense) {
                setAmount(expense.amount.toString());
                setCategory(expense.category);
                setAccountId(expense.account_id);
                setDate(new Date(expense.date));
                setDescription(expense.description || '');
            } else {
                setAmount('');
                setCategory('food');
                setAccountId(accounts.length > 0 ? accounts[0].id : null);
                setDate(new Date());
                setDescription('');
            }
        }
    }, [visible, accounts, expense]);

    const handleSubmit = async () => {
        if (!amount || parseFloat(amount) <= 0) {
            Alert.alert('Error', 'Please enter a valid amount');
            return;
        }
        if (!accountId) {
            Alert.alert('Error', 'Please select an account');
            return;
        }

        setLoading(true);
        try {
            await onSubmit({
                amount: parseFloat(amount),
                category,
                account_id: accountId,
                date,
                description: description.trim(),
            });
            onClose();
        } catch (error) {
            Alert.alert('Error', expense ? 'Failed to update expense' : 'Failed to add expense');
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async () => {
        if (!onDelete) return;

        Alert.alert(
            'Delete Expense',
            'Are you sure you want to delete this expense?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        setDeleting(true);
                        try {
                            await onDelete();
                            onClose();
                        } catch (error) {
                            Alert.alert('Error', 'Failed to delete expense');
                        } finally {
                            setDeleting(false);
                        }
                    },
                },
            ]
        );
    };

    const setToday = () => {
        setDate(new Date());
    };

    const setYesterday = () => {
        const d = new Date();
        d.setDate(d.getDate() - 1);
        setDate(d);
    };

    const todaySelected = isToday(date);
    const yesterdaySelected = isYesterday(date);
    const customDateSelected = !todaySelected && !yesterdaySelected;

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={onClose}
        >
            <View style={[styles.container, { backgroundColor: colors.background }]}>
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    style={styles.keyboardView}
                >
                    {/* Header */}
                    <View
                        style={[
                            styles.header,
                            {
                                borderBottomColor: colors.border,
                                paddingTop: Platform.OS === 'android' ? Math.max(insets.top, 16) + 8 : 16,
                            },
                        ]}
                    >
                        <TouchableOpacity onPress={onClose} style={styles.closeButton}>
                            <Ionicons name="close" size={24} color={colors.text} />
                        </TouchableOpacity>
                        <Text style={[styles.headerTitle, { color: colors.text }]}>
                            {expense ? 'Edit Expense' : 'Add Expense'}
                        </Text>
                        <View style={styles.headerRight}>
                            {expense && onDelete ? (
                                <TouchableOpacity onPress={handleDelete} disabled={deleting} style={styles.deleteIconBtn}>
                                    {deleting ? (
                                        <ActivityIndicator size="small" color={colors.error} />
                                    ) : (
                                        <Ionicons name="trash-outline" size={22} color={colors.error} />
                                    )}
                                </TouchableOpacity>
                            ) : null}
                        </View>
                    </View>

                    <ScrollView
                        style={styles.content}
                        showsVerticalScrollIndicator={false}
                        keyboardShouldPersistTaps="handled"
                    >
                        {/* Amount Input */}
                        <View style={styles.amountContainer}>
                            <Text style={[styles.currencySymbol, { color: colors.primary }]}>₹</Text>
                            <TextInput
                                style={[styles.amountInput, { color: colors.text }]}
                                value={amount}
                                onChangeText={setAmount}
                                placeholder="0"
                                placeholderTextColor={colors.textMuted}
                                keyboardType="decimal-pad"
                                autoFocus={!expense}
                            />
                        </View>

                        {/* Inline Category Chips */}
                        <View style={styles.formSection}>
                            <Text style={[styles.label, { color: colors.textSecondary }]}>Category</Text>
                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={styles.chipsRow}
                            >
                                {CATEGORIES.map((cat) => {
                                    const active = category === cat.id;
                                    return (
                                        <TouchableOpacity
                                            key={cat.id}
                                            style={[
                                                styles.chip,
                                                {
                                                    backgroundColor: active ? cat.color + '20' : colors.surface,
                                                    borderColor: active ? cat.color : colors.border,
                                                },
                                            ]}
                                            onPress={() => setCategory(cat.id)}
                                            activeOpacity={0.75}
                                        >
                                            <Ionicons
                                                name={cat.icon as any}
                                                size={16}
                                                color={active ? cat.color : colors.textSecondary}
                                            />
                                            <Text
                                                style={[
                                                    styles.chipText,
                                                    { color: active ? cat.color : colors.text },
                                                ]}
                                            >
                                                {cat.name}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </ScrollView>
                        </View>

                        {/* Inline Account Pills */}
                        <View style={styles.formSection}>
                            <Text style={[styles.label, { color: colors.textSecondary }]}>Account</Text>
                            {accounts.length === 0 ? (
                                <View style={[styles.emptyAccountsBox, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}>
                                    <Ionicons name="wallet-outline" size={18} color={colors.textMuted} />
                                    <Text style={[styles.emptyAccountsText, { color: colors.textMuted }]}>
                                        No accounts yet. Add one in the Accounts tab.
                                    </Text>
                                </View>
                            ) : (
                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={styles.chipsRow}
                                >
                                    {accounts.map((acct) => {
                                        const active = accountId === acct.id;
                                        return (
                                            <TouchableOpacity
                                                key={acct.id}
                                                style={[
                                                    styles.chip,
                                                    {
                                                        backgroundColor: active ? colors.primary + '18' : colors.surface,
                                                        borderColor: active ? colors.primary : colors.border,
                                                    },
                                                ]}
                                                onPress={() => setAccountId(acct.id)}
                                                activeOpacity={0.75}
                                            >
                                                <Image
                                                    source={getBankIcon(acct.name, acct.icon)}
                                                    style={styles.accountIcon}
                                                    resizeMode="contain"
                                                />
                                                <Text
                                                    style={[
                                                        styles.chipText,
                                                        { color: active ? colors.primary : colors.text },
                                                    ]}
                                                >
                                                    {acct.name}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </ScrollView>
                            )}
                        </View>

                        {/* Quick Date Chips + Custom Picker */}
                        <View style={styles.formSection}>
                            <Text style={[styles.label, { color: colors.textSecondary }]}>Date</Text>
                            <View style={styles.dateChipsRow}>
                                <TouchableOpacity
                                    style={[
                                        styles.dateChip,
                                        {
                                            backgroundColor: todaySelected ? colors.primary + '18' : colors.surface,
                                            borderColor: todaySelected ? colors.primary : colors.border,
                                        },
                                    ]}
                                    onPress={setToday}
                                >
                                    <Text
                                        style={[
                                            styles.chipText,
                                            { color: todaySelected ? colors.primary : colors.text },
                                        ]}
                                    >
                                        Today
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[
                                        styles.dateChip,
                                        {
                                            backgroundColor: yesterdaySelected ? colors.primary + '18' : colors.surface,
                                            borderColor: yesterdaySelected ? colors.primary : colors.border,
                                        },
                                    ]}
                                    onPress={setYesterday}
                                >
                                    <Text
                                        style={[
                                            styles.chipText,
                                            { color: yesterdaySelected ? colors.primary : colors.text },
                                        ]}
                                    >
                                        Yesterday
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[
                                        styles.dateChip,
                                        styles.customDateChip,
                                        {
                                            backgroundColor: customDateSelected ? colors.primary + '18' : colors.surface,
                                            borderColor: customDateSelected ? colors.primary : colors.border,
                                        },
                                    ]}
                                    onPress={() => setShowDatePicker(true)}
                                >
                                    <Ionicons
                                        name="calendar-outline"
                                        size={16}
                                        color={customDateSelected ? colors.primary : colors.textSecondary}
                                    />
                                    <Text
                                        style={[
                                            styles.chipText,
                                            { color: customDateSelected ? colors.primary : colors.text },
                                        ]}
                                    >
                                        {customDateSelected ? formatDate(date) : 'Pick Date'}
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            {showDatePicker && (
                                <DateTimePicker
                                    value={date}
                                    mode="date"
                                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                    maximumDate={new Date()}
                                    onChange={(event, selectedDate) => {
                                        setShowDatePicker(false);
                                        if (selectedDate) {
                                            setDate(selectedDate);
                                        }
                                    }}
                                />
                            )}
                        </View>

                        {/* Description */}
                        <View style={styles.formSection}>
                            <Text style={[styles.label, { color: colors.textSecondary }]}>
                                Note (optional)
                            </Text>
                            <TextInput
                                style={[
                                    styles.descriptionInput,
                                    {
                                        backgroundColor: colors.surface,
                                        borderColor: colors.border,
                                        color: colors.text,
                                    },
                                ]}
                                value={description}
                                onChangeText={setDescription}
                                placeholder="Where or what was this for?"
                                placeholderTextColor={colors.textMuted}
                                multiline
                                numberOfLines={2}
                            />
                        </View>
                    </ScrollView>

                    {/* Submit Button */}
                    <View
                        style={[
                            styles.footer,
                            {
                                borderTopColor: colors.border,
                                paddingBottom: Math.max(insets.bottom, 16) + 8,
                            },
                        ]}
                    >
                        <TouchableOpacity
                            style={[styles.submitButton, { backgroundColor: colors.primary }]}
                            onPress={handleSubmit}
                            disabled={loading}
                            activeOpacity={0.85}
                        >
                            <Ionicons
                                name={expense ? 'checkmark-circle' : 'add-circle'}
                                size={22}
                                color="#FFFFFF"
                            />
                            <Text style={styles.submitButtonText}>
                                {loading ? 'Saving...' : expense ? 'Save Changes' : 'Add Expense'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </KeyboardAvoidingView>
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    keyboardView: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingBottom: 14,
        borderBottomWidth: 1,
    },
    closeButton: {
        padding: 8,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '600',
    },
    headerRight: {
        width: 40,
        alignItems: 'flex-end',
    },
    deleteIconBtn: {
        padding: 8,
    },
    content: {
        flex: 1,
        paddingHorizontal: 20,
    },
    amountContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginVertical: 20,
    },
    currencySymbol: {
        fontSize: 36,
        fontWeight: '400',
        marginRight: 6,
    },
    amountInput: {
        fontSize: 52,
        fontWeight: '700',
        minWidth: 100,
        textAlign: 'center',
        fontVariant: ['tabular-nums'],
    },
    formSection: {
        marginBottom: 20,
    },
    label: {
        fontSize: 12,
        fontWeight: '600',
        marginBottom: 10,
        textTransform: 'uppercase',
        letterSpacing: 0.6,
    },
    chipsRow: {
        gap: 8,
        paddingRight: 8,
    },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 12,
        borderWidth: 1.5,
        gap: 6,
    },
    chipText: {
        fontSize: 13,
        fontWeight: '600',
    },
    accountIcon: {
        width: 18,
        height: 18,
    },
    emptyAccountsBox: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 14,
        borderRadius: 12,
        borderWidth: 1,
        gap: 8,
    },
    emptyAccountsText: {
        fontSize: 13,
    },
    dateChipsRow: {
        flexDirection: 'row',
        gap: 8,
    },
    dateChip: {
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 12,
        borderWidth: 1.5,
        alignItems: 'center',
        justifyContent: 'center',
    },
    customDateChip: {
        flex: 1,
        flexDirection: 'row',
        gap: 6,
    },
    descriptionInput: {
        borderRadius: 12,
        borderWidth: 1,
        padding: 14,
        fontSize: 15,
        minHeight: 74,
        textAlignVertical: 'top',
    },
    footer: {
        paddingHorizontal: 20,
        paddingTop: 12,
        borderTopWidth: 1,
    },
    submitButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        borderRadius: 14,
        gap: 8,
    },
    submitButtonText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '600',
    },
});
