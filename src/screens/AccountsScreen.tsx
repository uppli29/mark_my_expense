import React, { useState, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    TouchableOpacity,
    TextInput,
    Modal,
    Alert,
    ActivityIndicator,
    ScrollView,
    Image,
    KeyboardAvoidingView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { ScreenHeader } from '../components/ScreenHeader';
import { AccountExpensesModal } from '../components/AccountExpensesModal';
import { AddExpenseModal } from '../components/AddExpenseModal';
import { getCardSurfaceStyle, FONTS } from '../constants/theme';
import { ListSkeleton } from '../components/SkeletonLoader';
import { accountRepository } from '../database/repositories/accountRepository';
import { expenseRepository } from '../database/repositories/expenseRepository';
import { Account, AccountSummary, ExpenseWithAccount } from '../types';
import { formatCurrency, getStartOfMonth, getToday } from '../utils/dateUtils';
import { getBankIcon, BANK_ICON_OPTIONS } from '../utils/bankIcons';
import { learnMerchantRule } from '../services/categorizerService';

export const AccountsScreen: React.FC = () => {
    const { colors, isDark } = useTheme();
    const insets = useSafeAreaInsets();
    const [loading, setLoading] = useState(true);
    const [accounts, setAccounts] = useState<Account[]>([]);
    const [accountSpends, setAccountSpends] = useState<AccountSummary[]>([]);

    // Unified Add/Edit Modal State
    const [showAccountModal, setShowAccountModal] = useState(false);
    const [editingAccount, setEditingAccount] = useState<Account | null>(null);
    const [accountName, setAccountName] = useState('');
    const [accountType, setAccountType] = useState<'bank' | 'card'>('bank');
    const [accountIcon, setAccountIcon] = useState<string | null>(null);

    // Account Expenses Modal State
    const [selectedAccountSummary, setSelectedAccountSummary] = useState<AccountSummary | null>(null);
    const [accountExpenses, setAccountExpenses] = useState<ExpenseWithAccount[]>([]);
    const [accountExpensesLoading, setAccountExpensesLoading] = useState(false);
    const [showAccountExpensesModal, setShowAccountExpensesModal] = useState(false);

    // Edit Expense State (from AccountExpensesModal)
    const [selectedExpense, setSelectedExpense] = useState<ExpenseWithAccount | null>(null);
    const [showEditExpenseModal, setShowEditExpenseModal] = useState(false);

    const loadData = useCallback(async () => {
        try {
            const [accountsList, spendsList] = await Promise.all([
                accountRepository.getAll(),
                accountRepository.getWithMonthlySpend(),
            ]);
            setAccounts(accountsList);
            setAccountSpends(spendsList);
        } catch (error) {
            console.error('Failed to load accounts:', error);
        } finally {
            setLoading(false);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [loadData])
    );

    const spendMap = useMemo(() => {
        const map = new Map<number, AccountSummary>();
        for (const s of accountSpends) {
            map.set(s.account_id, s);
        }
        return map;
    }, [accountSpends]);

    const openAddModal = () => {
        setEditingAccount(null);
        setAccountName('');
        setAccountType('bank');
        setAccountIcon(null);
        setShowAccountModal(true);
    };

    const openEditModal = (account: Account) => {
        setEditingAccount(account);
        setAccountName(account.name);
        setAccountType(account.type);
        setAccountIcon(account.icon);
        setShowAccountModal(true);
    };

    const handleSaveAccount = async () => {
        if (!accountName.trim()) {
            Alert.alert('Error', 'Please enter an account name');
            return;
        }

        try {
            if (editingAccount) {
                const existingAccount = await accountRepository.findByNameAndType(
                    accountName.trim(),
                    accountType,
                    editingAccount.id
                );

                if (existingAccount) {
                    Alert.alert(
                        'Account Already Exists',
                        `An account with the name "${accountName.trim()}" and type "${accountType === 'bank' ? 'Bank Account' : 'Card'}" already exists.\n\nRenaming will merge all expenses from "${editingAccount.name}" into "${existingAccount.name}" and delete this account.\n\nDo you want to continue?`,
                        [
                            { text: 'Cancel', style: 'cancel' },
                            {
                                text: 'Merge',
                                style: 'destructive',
                                onPress: async () => {
                                    try {
                                        await accountRepository.mergeAccounts(editingAccount.id, existingAccount.id);
                                        setShowAccountModal(false);
                                        setEditingAccount(null);
                                        loadData();
                                        Alert.alert('Success', 'Accounts merged successfully');
                                    } catch (mergeError) {
                                        console.error('Merge error:', mergeError);
                                        Alert.alert('Error', 'Failed to merge accounts');
                                    }
                                },
                            },
                        ]
                    );
                    return;
                }

                await accountRepository.update(editingAccount.id, accountName.trim(), accountType, accountIcon);
            } else {
                await accountRepository.create(accountName.trim(), accountType, accountIcon);
            }

            setShowAccountModal(false);
            setEditingAccount(null);
            loadData();
        } catch (error) {
            Alert.alert('Error', editingAccount ? 'Failed to update account' : 'Failed to add account');
        }
    };

    const handleDeleteAccount = (accountId: number, name: string) => {
        Alert.alert(
            'Delete Account',
            `Are you sure you want to delete "${name}"? All expenses linked to this account will also be deleted.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await accountRepository.delete(accountId);
                            loadData();
                        } catch (error) {
                            Alert.alert('Error', 'Failed to delete account');
                        }
                    },
                },
            ]
        );
    };

    const loadAccountExpenses = async (accountId: number) => {
        setAccountExpensesLoading(true);
        try {
            const expenses = await expenseRepository.getByDateRange(
                getStartOfMonth(),
                getToday(),
                accountId
            );
            setAccountExpenses(expenses);
        } catch (error) {
            console.error('Error loading account expenses:', error);
            Alert.alert('Error', 'Failed to load account expenses');
        } finally {
            setAccountExpensesLoading(false);
        }
    };

    const handleAccountPress = (account: Account) => {
        const summary = spendMap.get(account.id) || {
            account_id: account.id,
            account_name: account.name,
            account_type: account.type,
            icon: account.icon,
            total: 0,
            transaction_count: 0,
        };
        setSelectedAccountSummary(summary);
        setShowAccountExpensesModal(true);
        loadAccountExpenses(account.id);
    };

    const handleUpdateExpense = async (data: {
        amount: number;
        category: string;
        account_id: number;
        date: Date;
        description: string;
    }) => {
        if (!selectedExpense) return;
        await expenseRepository.update(
            selectedExpense.id,
            data.account_id,
            data.amount,
            data.category,
            data.date,
            data.description
        );
        if (data.category !== selectedExpense.category) {
            await learnMerchantRule(
                data.description || selectedExpense.description,
                data.category
            );
        }
        if (selectedAccountSummary) {
            await loadAccountExpenses(selectedAccountSummary.account_id);
        }
        loadData();
    };

    const handleDeleteExpense = async () => {
        if (!selectedExpense) return;
        await expenseRepository.delete(selectedExpense.id);
        if (selectedAccountSummary) {
            await loadAccountExpenses(selectedAccountSummary.account_id);
        }
        loadData();
    };

    const cardSurface = getCardSurfaceStyle(colors, isDark);

    const renderAccountItem = ({ item }: { item: Account }) => {
        const bankIcon = getBankIcon(item.name, item.icon);
        const summary = spendMap.get(item.id);
        const monthlySpend = summary?.total ?? 0;
        const txCount = summary?.transaction_count ?? 0;

        return (
            <TouchableOpacity
                style={[styles.accountCard, cardSurface]}
                onPress={() => handleAccountPress(item)}
                activeOpacity={0.85}
            >
                <View style={[styles.accountIcon, { backgroundColor: colors.surfaceVariant }]}>
                    <Image source={bankIcon} style={styles.bankLogo} resizeMode="contain" />
                </View>
                <View style={styles.accountInfo}>
                    <Text style={[styles.accountName, { color: colors.text }]} numberOfLines={1}>
                        {item.name}
                    </Text>
                    <Text style={[styles.accountType, { color: colors.textMuted }]}>
                        {item.type === 'card' ? 'Credit/Debit Card' : 'Bank Account'} • {txCount} this month
                    </Text>
                    <Text style={[styles.accountSpend, { color: colors.primary }]}>
                        {formatCurrency(monthlySpend)}
                    </Text>
                </View>
                <View style={styles.accountActions}>
                    <TouchableOpacity
                        onPress={() => openEditModal(item)}
                        style={styles.actionBtn}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                        <Ionicons name="pencil-outline" size={19} color={colors.primary} />
                    </TouchableOpacity>
                    <TouchableOpacity
                        onPress={() => handleDeleteAccount(item.id, item.name)}
                        style={styles.actionBtn}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                        <Ionicons name="trash-outline" size={19} color={colors.error} />
                    </TouchableOpacity>
                </View>
            </TouchableOpacity>
        );
    };

    const renderEmpty = () => (
        <View style={styles.emptyContainer}>
            <Ionicons name="wallet-outline" size={56} color={colors.textMuted} />
            <Text style={[styles.emptyText, { color: colors.text }]}>
                No accounts yet
            </Text>
            <Text style={[styles.emptySubtext, { color: colors.textMuted }]}>
                Add your first bank account or card to start tracking
            </Text>
            <TouchableOpacity
                style={[styles.emptyAddBtn, { backgroundColor: colors.primary }]}
                onPress={openAddModal}
            >
                <Ionicons name="add" size={20} color="#FFFFFF" />
                <Text style={styles.emptyAddBtnText}>Add Account</Text>
            </TouchableOpacity>
        </View>
    );

    if (loading) {
        return (
            <View style={[styles.container, { backgroundColor: colors.background }]}>
                <ScreenHeader title="Accounts" />
                <ListSkeleton count={4} />
            </View>
        );
    }

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <ScreenHeader
                title="Accounts"
                subtitle={accounts.length > 0 ? `${accounts.length} linked account${accounts.length !== 1 ? 's' : ''}` : undefined}
                rightAction={
                    <TouchableOpacity
                        style={[styles.addHeaderBtn, { backgroundColor: colors.primary }]}
                        onPress={openAddModal}
                        activeOpacity={0.85}
                    >
                        <Ionicons name="add" size={18} color="#FFFFFF" />
                        <Text style={styles.addHeaderBtnText}>Add</Text>
                    </TouchableOpacity>
                }
            />

            <FlatList
                data={accounts}
                keyExtractor={(item) => item.id.toString()}
                renderItem={renderAccountItem}
                ListEmptyComponent={renderEmpty}
                contentContainerStyle={[styles.listContent, { paddingBottom: 100 }]}
                showsVerticalScrollIndicator={false}
            />

            {/* Unified Add/Edit Account Modal */}
            <Modal
                visible={showAccountModal}
                transparent
                animationType="slide"
                onRequestClose={() => setShowAccountModal(false)}
            >
                <KeyboardAvoidingView
                    behavior="padding"
                    style={styles.modalOverlay}
                    keyboardVerticalOffset={0}
                >
                    <TouchableOpacity
                        style={styles.modalDismissArea}
                        activeOpacity={1}
                        onPress={() => setShowAccountModal(false)}
                    />
                    <View
                        style={[
                            styles.modalContent,
                            {
                                backgroundColor: colors.background,
                                paddingBottom: Math.max(insets.bottom, 16),
                            },
                        ]}
                    >
                        <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
                            <Text style={[styles.modalTitle, { color: colors.text }]}>
                                {editingAccount ? 'Edit Account' : 'Add Account'}
                            </Text>
                            <TouchableOpacity onPress={() => setShowAccountModal(false)}>
                                <Ionicons name="close" size={24} color={colors.text} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView
                            style={styles.modalBody}
                            keyboardShouldPersistTaps="handled"
                            showsVerticalScrollIndicator={false}
                        >
                            <View style={styles.inputSection}>
                                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                                    Account Name
                                </Text>
                                <TextInput
                                    style={[
                                        styles.textInput,
                                        {
                                            backgroundColor: colors.surface,
                                            borderColor: colors.border,
                                            color: colors.text,
                                        },
                                    ]}
                                    value={accountName}
                                    onChangeText={setAccountName}
                                    placeholder="e.g., HDFC Savings, ICICI Credit Card"
                                    placeholderTextColor={colors.textMuted}
                                    autoFocus={!editingAccount}
                                />
                            </View>

                            <View style={styles.inputSection}>
                                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                                    Account Type
                                </Text>
                                <View style={styles.typeSelector}>
                                    <TouchableOpacity
                                        style={[
                                            styles.typeButton,
                                            { backgroundColor: colors.surface, borderColor: colors.border },
                                            accountType === 'bank' && {
                                                backgroundColor: colors.primary + '15',
                                                borderColor: colors.primary,
                                            },
                                        ]}
                                        onPress={() => setAccountType('bank')}
                                    >
                                        <Ionicons
                                            name="business"
                                            size={22}
                                            color={accountType === 'bank' ? colors.primary : colors.textMuted}
                                        />
                                        <Text
                                            style={[
                                                styles.typeText,
                                                { color: colors.text },
                                                accountType === 'bank' && { color: colors.primary, fontWeight: '600' },
                                            ]}
                                        >
                                            Bank
                                        </Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={[
                                            styles.typeButton,
                                            { backgroundColor: colors.surface, borderColor: colors.border },
                                            accountType === 'card' && {
                                                backgroundColor: colors.primary + '15',
                                                borderColor: colors.primary,
                                            },
                                        ]}
                                        onPress={() => setAccountType('card')}
                                    >
                                        <Ionicons
                                            name="card"
                                            size={22}
                                            color={accountType === 'card' ? colors.primary : colors.textMuted}
                                        />
                                        <Text
                                            style={[
                                                styles.typeText,
                                                { color: colors.text },
                                                accountType === 'card' && { color: colors.primary, fontWeight: '600' },
                                            ]}
                                        >
                                            Card
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>

                            <View style={styles.inputSection}>
                                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                                    Bank Icon (Optional)
                                </Text>
                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={styles.iconPickerContent}
                                >
                                    {BANK_ICON_OPTIONS.map((option) => (
                                        <TouchableOpacity
                                            key={option.key}
                                            style={[
                                                styles.iconOption,
                                                { borderColor: colors.border, backgroundColor: colors.surface },
                                                (accountIcon === option.key || (!accountIcon && option.key === 'default')) && {
                                                    borderColor: colors.primary,
                                                    backgroundColor: colors.primary + '15',
                                                },
                                            ]}
                                            onPress={() => setAccountIcon(option.key === 'default' ? null : option.key)}
                                        >
                                            <Image
                                                source={option.icon}
                                                style={styles.iconOptionImage}
                                                resizeMode="contain"
                                            />
                                        </TouchableOpacity>
                                    ))}
                                </ScrollView>
                            </View>
                        </ScrollView>

                        <View style={styles.modalFooter}>
                            <TouchableOpacity
                                style={[styles.submitButton, { backgroundColor: colors.primary }]}
                                onPress={handleSaveAccount}
                            >
                                <Ionicons
                                    name={editingAccount ? 'checkmark-circle' : 'add-circle'}
                                    size={22}
                                    color="#FFFFFF"
                                />
                                <Text style={styles.submitButtonText}>
                                    {editingAccount ? 'Save Changes' : 'Add Account'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>

            <AccountExpensesModal
                visible={showAccountExpensesModal}
                onClose={() => setShowAccountExpensesModal(false)}
                account={selectedAccountSummary}
                expenses={accountExpenses}
                onExpensePress={(expense) => {
                    setSelectedExpense(expense);
                    setShowEditExpenseModal(true);
                }}
                loading={accountExpensesLoading}
            />

            <AddExpenseModal
                visible={showEditExpenseModal}
                onClose={() => {
                    setShowEditExpenseModal(false);
                    setSelectedExpense(null);
                }}
                onSubmit={handleUpdateExpense}
                onDelete={handleDeleteExpense}
                accounts={accounts}
                expense={selectedExpense}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    addHeaderBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        gap: 4,
    },
    addHeaderBtnText: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: '600',
    },
    listContent: {
        padding: 16,
    },
    accountCard: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        borderRadius: 16,
        marginBottom: 12,
    },
    accountIcon: {
        width: 48,
        height: 48,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 14,
    },
    bankLogo: {
        width: 30,
        height: 30,
    },
    accountInfo: {
        flex: 1,
        marginRight: 8,
    },
    accountName: {
        fontSize: 16,
        fontFamily: FONTS.semiBold,
        marginBottom: 2,
    },
    accountType: {
        fontSize: 12,
        fontFamily: FONTS.regular,
        marginBottom: 4,
    },
    accountSpend: {
        fontSize: 15,
        fontFamily: FONTS.bold,
        fontVariant: ['tabular-nums'],
    },
    accountActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    actionBtn: {
        padding: 8,
    },
    emptyContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 64,
        paddingHorizontal: 32,
    },
    emptyText: {
        fontSize: 18,
        fontWeight: '700',
        marginTop: 16,
    },
    emptySubtext: {
        fontSize: 14,
        marginTop: 6,
        textAlign: 'center',
        lineHeight: 20,
    },
    emptyAddBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 12,
        borderRadius: 12,
        marginTop: 20,
        gap: 6,
    },
    emptyAddBtnText: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '600',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'flex-end',
    },
    modalDismissArea: {
        flex: 1,
    },
    modalContent: {
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        maxHeight: '85%',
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
        fontWeight: '600',
    },
    modalBody: {
        padding: 20,
    },
    inputSection: {
        marginBottom: 20,
    },
    inputLabel: {
        fontSize: 12,
        fontWeight: '600',
        marginBottom: 8,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    textInput: {
        borderRadius: 12,
        borderWidth: 1,
        padding: 14,
        fontSize: 16,
    },
    typeSelector: {
        flexDirection: 'row',
        gap: 12,
    },
    typeButton: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 14,
        borderRadius: 12,
        borderWidth: 1.5,
        gap: 8,
    },
    typeText: {
        fontSize: 15,
    },
    iconPickerContent: {
        gap: 10,
        paddingVertical: 4,
    },
    iconOption: {
        width: 56,
        height: 56,
        borderRadius: 14,
        borderWidth: 2,
        justifyContent: 'center',
        alignItems: 'center',
    },
    iconOptionImage: {
        width: 34,
        height: 34,
    },
    modalFooter: {
        paddingHorizontal: 20,
        paddingTop: 12,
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
