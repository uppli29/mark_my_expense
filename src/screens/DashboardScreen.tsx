import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    Platform,
    Alert,
    FlatList,
    Dimensions,
    RefreshControl,
    Image,
    DeviceEventEmitter,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { ScreenHeader } from '../components/ScreenHeader';
import { ExpenseListItem } from '../components/ExpenseListItem';
import { AddExpenseModal } from '../components/AddExpenseModal';
import { AccountExpensesModal } from '../components/AccountExpensesModal';
import { getBankIcon } from '../utils/bankIcons';
import { getCategoryById } from '../constants/categories';
import { FONTS, getCardSurfaceStyle } from '../constants/theme';
import { DashboardSkeleton } from '../components/SkeletonLoader';
import { triggerHaptic } from '../utils/haptics';
import { expenseRepository } from '../database/repositories/expenseRepository';
import { accountRepository } from '../database/repositories/accountRepository';
import { Account, ExpenseWithAccount, CategorySummary, AccountSummary } from '../types';
import { getStartOfMonth, getToday, formatCurrency } from '../utils/dateUtils';
import { saveWidgetData } from '../utils/widgetStorage';
import { learnMerchantRule } from '../services/categorizerService';
import { useDeepLink } from '../../App';
import { smsListenerService } from '../services/smsListenerService';

export const DashboardScreen: React.FC = () => {
    const { colors, isDark } = useTheme();
    const navigation = useNavigation<any>();
    const insets = useSafeAreaInsets();
    const { shouldShowAddExpense, setShouldShowAddExpense } = useDeepLink();
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [showAddExpense, setShowAddExpense] = useState(false);

    useEffect(() => {
        if (shouldShowAddExpense) {
            setSelectedExpense(null);
            setShowAddExpense(true);
            setShouldShowAddExpense(false);
        }
    }, [shouldShowAddExpense, setShouldShowAddExpense]);

    const [monthlyData, setMonthlyData] = useState<CategorySummary[]>([]);
    const [monthlyTotal, setMonthlyTotal] = useState(0);
    const [lastMonthSamePeriodTotal, setLastMonthSamePeriodTotal] = useState(0);
    const [recentExpenses, setRecentExpenses] = useState<ExpenseWithAccount[]>([]);
    const [accounts, setAccounts] = useState<Account[]>([]);
    const [accountSpends, setAccountSpends] = useState<AccountSummary[]>([]);
    const [activeAccountIndex, setActiveAccountIndex] = useState(0);

    // Edit State
    const [selectedExpense, setSelectedExpense] = useState<ExpenseWithAccount | null>(null);

    // Account Expenses Modal State
    const [selectedAccountForExpenses, setSelectedAccountForExpenses] = useState<AccountSummary | null>(null);
    const [accountExpenses, setAccountExpenses] = useState<ExpenseWithAccount[]>([]);
    const [accountExpensesLoading, setAccountExpensesLoading] = useState(false);
    const [showAccountExpensesModal, setShowAccountExpensesModal] = useState(false);

    // SMS Scanning State
    const [isScanning, setIsScanning] = useState(false);

    const loadData = useCallback(async () => {
        try {
            const today = getToday();
            const monthStart = getStartOfMonth();
            const lastMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
            const lastMonthDaysInMonth = new Date(today.getFullYear(), today.getMonth(), 0).getDate();
            const lastMonthSameDay = new Date(
                today.getFullYear(),
                today.getMonth() - 1,
                Math.min(today.getDate(), lastMonthDaysInMonth),
                23,
                59,
                59,
                999
            );

            const [
                monthly,
                monthTotal,
                lastMonthTotal,
                recent,
                accts,
                acctSpends,
            ] = await Promise.all([
                expenseRepository.getCategorySummary(monthStart, today),
                expenseRepository.getTotalSpend(monthStart, today),
                expenseRepository.getTotalSpend(lastMonthStart, lastMonthSameDay),
                expenseRepository.getRecent(5),
                accountRepository.getAll(),
                accountRepository.getWithMonthlySpend(),
            ]);

            setMonthlyData(monthly);
            setMonthlyTotal(monthTotal);
            setLastMonthSamePeriodTotal(lastMonthTotal);
            setRecentExpenses(recent);
            setAccounts(accts);
            setAccountSpends(acctSpends);

            saveWidgetData(monthTotal);
        } catch (error) {
            console.error('Failed to load dashboard data:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [loadData])
    );

    useEffect(() => {
        const subscription = DeviceEventEmitter.addListener(
            smsListenerService.SMS_EXPENSE_ADDED_EVENT,
            () => {
                loadData();
            }
        );
        return () => subscription.remove();
    }, [loadData]);

    const handleRefresh = useCallback(() => {
        setRefreshing(true);
        loadData();
    }, [loadData]);

    const handleAddExpense = async (data: {
        amount: number;
        category: string;
        account_id: number;
        date: Date;
        description: string;
    }) => {
        await expenseRepository.create(
            data.account_id,
            data.amount,
            data.category,
            data.date,
            data.description
        );
        triggerHaptic(15);
        if (selectedAccountForExpenses) {
            await loadAccountExpenses(selectedAccountForExpenses);
        }
        loadData();
    };

    const handleUpdateExpense = async (data: {
        amount: number;
        category: string;
        account_id: number;
        date: Date;
        description: string;
    }) => {
        if (selectedExpense) {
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
        } else {
            await handleAddExpense(data);
        }
        if (selectedAccountForExpenses) {
            await loadAccountExpenses(selectedAccountForExpenses);
        }
        loadData();
    };

    const handleDeleteExpense = async () => {
        if (selectedExpense) {
            await expenseRepository.delete(selectedExpense.id);
            if (selectedAccountForExpenses) {
                await loadAccountExpenses(selectedAccountForExpenses);
            }
            loadData();
        }
    };

    const handleAccountPress = async (account: AccountSummary) => {
        setSelectedAccountForExpenses(account);
        setShowAccountExpensesModal(true);
        loadAccountExpenses(account);
    };

    const loadAccountExpenses = async (account: AccountSummary) => {
        setAccountExpensesLoading(true);
        try {
            const expenses = await expenseRepository.getByDateRange(
                getStartOfMonth(),
                getToday(),
                account.account_id
            );
            setAccountExpenses(expenses);
        } catch (error) {
            console.error('Error loading account expenses:', error);
            Alert.alert('Error', 'Failed to load account expenses');
        } finally {
            setAccountExpensesLoading(false);
        }
    };

    const handleExpensePress = (expense: ExpenseWithAccount) => {
        setSelectedExpense(expense);
        setShowAddExpense(true);
    };

    const handleSMSScan = async () => {
        if (Platform.OS !== 'android') {
            Alert.alert('Not Supported', 'SMS scanning is only available on Android devices.');
            return;
        }

        const permissions = await smsListenerService.checkSMSPermissions();
        if (!permissions.hasReadSmsPermission) {
            Alert.alert(
                'Permission Required',
                'Please grant SMS permission in Settings to scan your messages.',
                [{ text: 'OK' }]
            );
            return;
        }

        setIsScanning(true);
        try {
            const result = await smsListenerService.scanSMSInbox();
            if (result.processed > 0) {
                Alert.alert(
                    'Scan Complete',
                    `Found ${result.processed} new transaction${result.processed > 1 ? 's' : ''} from SMS.`,
                    [{ text: 'OK' }]
                );
                loadData();
            } else {
                Alert.alert(
                    'Scan Complete',
                    'No new transactions found in your SMS.',
                    [{ text: 'OK' }]
                );
            }
        } catch (error) {
            console.error('SMS scan error:', error);
            Alert.alert('Error', 'Failed to scan SMS. Please try again.');
        } finally {
            setIsScanning(false);
        }
    };

    const topCategories = useMemo(() => {
        return [...monthlyData].sort((a, b) => b.total - a.total).slice(0, 4);
    }, [monthlyData]);

    const currentMonthLabel = useMemo(
        () => new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        []
    );

    const cardSurface = getCardSurfaceStyle(colors, isDark);

    const dailyAverage = useMemo(() => {
        const dayOfMonth = Math.max(new Date().getDate(), 1);
        return monthlyTotal / dayOfMonth;
    }, [monthlyTotal]);

    if (loading) {
        return (
            <View style={[styles.container, { backgroundColor: colors.background }]}>
                <ScreenHeader title="Dashboard" subtitle={currentMonthLabel} />
                <DashboardSkeleton />
            </View>
        );
    }

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <ScreenHeader
                title="Dashboard"
                subtitle={currentMonthLabel}
                rightAction={
                    Platform.OS === 'android' ? (
                        <TouchableOpacity
                            style={[
                                styles.smsSyncPill,
                                {
                                    backgroundColor: colors.primary + '15',
                                    borderColor: colors.primary + '35',
                                },
                            ]}
                            onPress={handleSMSScan}
                            disabled={isScanning}
                            activeOpacity={0.75}
                        >
                            {isScanning ? (
                                <ActivityIndicator size="small" color={colors.primary} />
                            ) : (
                                <Ionicons name="sync-outline" size={16} color={colors.primary} />
                            )}
                            <Text style={[styles.smsSyncText, { color: colors.primary }]}>
                                {isScanning ? 'Scanning...' : 'Sync SMS'}
                            </Text>
                        </TouchableOpacity>
                    ) : undefined
                }
            />

            <ScrollView
                style={styles.content}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={handleRefresh}
                        colors={[colors.primary]}
                        tintColor={colors.primary}
                    />
                }
            >
                {/* Hero Monthly Summary Card */}
                <View style={styles.heroWrapper}>
                    <View style={[styles.heroCard, cardSurface]}>
                        <View style={styles.heroHeaderRow}>
                            <Text style={[styles.heroLabel, { color: colors.textSecondary }]}>
                                Spent This Month
                            </Text>
                            <TouchableOpacity
                                style={styles.breakdownLink}
                                onPress={() => navigation.navigate('Expenses')}
                            >
                                <Text style={[styles.breakdownLinkText, { color: colors.primary }]}>
                                    Analytics
                                </Text>
                                <Ionicons name="chevron-forward" size={14} color={colors.primary} />
                            </TouchableOpacity>
                        </View>

                        <Text style={[styles.heroAmount, { color: colors.text }]}>
                            {formatCurrency(monthlyTotal)}
                        </Text>

                        <View style={styles.heroMetaRow}>
                            <View style={[styles.dailyAvgBadge, { backgroundColor: colors.surfaceVariant }]}>
                                <Ionicons name="today-outline" size={14} color={colors.textSecondary} />
                                <Text style={[styles.dailyAvgText, { color: colors.textSecondary }]}>
                                    {formatCurrency(dailyAverage)}/day avg
                                </Text>
                            </View>
                        </View>

                        {lastMonthSamePeriodTotal > 0 && (() => {
                            const diff = monthlyTotal - lastMonthSamePeriodTotal;
                            const pct = Math.round((Math.abs(diff) / lastMonthSamePeriodTotal) * 100);
                            const isHigher = diff > 0;
                            const trendColor = isHigher ? colors.error : colors.success;
                            return (
                                <View style={[styles.comparisonBadge, { backgroundColor: trendColor + '15' }]}>
                                    <Ionicons
                                        name={isHigher ? 'trending-up' : 'trending-down'}
                                        size={15}
                                        color={trendColor}
                                    />
                                    <Text style={[styles.comparisonText, { color: trendColor }]}>
                                        {pct}% {isHigher ? 'more' : 'less'} than same period last month ({formatCurrency(lastMonthSamePeriodTotal)})
                                    </Text>
                                </View>
                            );
                        })()}

                        {/* Compact Stacked Category Bar & Top Categories */}
                        {monthlyTotal > 0 && topCategories.length > 0 && (
                            <View style={styles.categorySummarySection}>
                                <View style={[styles.stackedBar, { backgroundColor: colors.surfaceVariant }]}>
                                    {monthlyData.map((item) => {
                                        const cat = getCategoryById(item.category);
                                        const pct = Math.max((item.total / monthlyTotal) * 100, 2);
                                        return (
                                            <View
                                                key={item.category}
                                                style={{
                                                    width: `${pct}%`,
                                                    height: '100%',
                                                    backgroundColor: cat.color,
                                                }}
                                            />
                                        );
                                    })}
                                </View>
                                <View style={styles.topCategoriesGrid}>
                                    {topCategories.map((item) => {
                                        const cat = getCategoryById(item.category);
                                        const pct = Math.round((item.total / monthlyTotal) * 100);
                                        return (
                                            <View key={item.category} style={styles.topCategoryPill}>
                                                <View style={[styles.dotIndicator, { backgroundColor: cat.color }]} />
                                                <Text
                                                    style={[styles.topCategoryName, { color: colors.textSecondary }]}
                                                    numberOfLines={1}
                                                >
                                                    {cat.name}
                                                </Text>
                                                <Text style={[styles.topCategoryAmount, { color: colors.text }]}>
                                                    {pct}%
                                                </Text>
                                            </View>
                                        );
                                    })}
                                </View>
                            </View>
                        )}
                    </View>
                </View>

                {/* Accounts Overview - Paged Carousel */}
                {accountSpends.length > 0 && (
                    <View style={styles.accountsSection}>
                        <View style={styles.sectionHeaderRow}>
                            <Text style={[styles.sectionTitle, { color: colors.text }]}>
                                Accounts
                            </Text>
                            <TouchableOpacity onPress={() => navigation.navigate('Accounts')}>
                                <Text style={[styles.seeAllText, { color: colors.primary }]}>Manage</Text>
                            </TouchableOpacity>
                        </View>
                        <FlatList
                            data={accountSpends}
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            keyExtractor={(item) => item.account_id.toString()}
                            snapToInterval={Dimensions.get('window').width - 32}
                            snapToAlignment="center"
                            decelerationRate="fast"
                            onScroll={(e) => {
                                const index = Math.round(
                                    e.nativeEvent.contentOffset.x / (Dimensions.get('window').width - 32)
                                );
                                setActiveAccountIndex(index);
                            }}
                            scrollEventThrottle={16}
                            contentContainerStyle={styles.accountsCarousel}
                            renderItem={({ item }) => (
                                <TouchableOpacity
                                    style={[
                                        styles.accountSpendCard,
                                        cardSurface,
                                        { width: Dimensions.get('window').width - 64 },
                                    ]}
                                    activeOpacity={0.85}
                                    onPress={() => handleAccountPress(item)}
                                >
                                    <View style={[styles.accountIconCircle, { backgroundColor: colors.surfaceVariant }]}>
                                        <Image
                                            source={getBankIcon(item.account_name, item.icon)}
                                            style={styles.bankIcon}
                                            resizeMode="contain"
                                        />
                                    </View>
                                    <Text
                                        style={[styles.accountSpendName, { color: colors.text }]}
                                        numberOfLines={1}
                                    >
                                        {item.account_name}
                                    </Text>
                                    <Text style={[styles.accountSpendAmount, { color: colors.primary }]}>
                                        {formatCurrency(item.total)}
                                    </Text>
                                    <Text style={[styles.accountSpendLabel, { color: colors.textMuted }]}>
                                        {item.transaction_count} transaction{item.transaction_count !== 1 ? 's' : ''} this month
                                    </Text>
                                </TouchableOpacity>
                            )}
                        />
                        {accountSpends.length > 1 && (
                            <View style={styles.dotContainer}>
                                {accountSpends.map((_, index) => (
                                    <View
                                        key={index}
                                        style={[
                                            styles.dot,
                                            {
                                                backgroundColor:
                                                    index === activeAccountIndex
                                                        ? colors.primary
                                                        : colors.textMuted + '40',
                                            },
                                        ]}
                                    />
                                ))}
                            </View>
                        )}
                    </View>
                )}

                {/* Recent Expenses */}
                <View style={styles.recentSection}>
                    <View style={styles.sectionHeaderRow}>
                        <Text style={[styles.sectionTitle, { color: colors.text }]}>
                            Recent Expenses
                        </Text>
                        {recentExpenses.length > 0 && (
                            <TouchableOpacity onPress={() => navigation.navigate('Expenses')}>
                                <Text style={[styles.seeAllText, { color: colors.primary }]}>See All</Text>
                            </TouchableOpacity>
                        )}
                    </View>

                    {recentExpenses.length === 0 ? (
                        <View style={[styles.emptyRecentCard, cardSurface]}>
                            <Ionicons name="receipt-outline" size={36} color={colors.textMuted} />
                            <Text style={[styles.emptyRecentTitle, { color: colors.text }]}>
                                No expenses yet
                            </Text>
                            <Text style={[styles.emptyRecentSubtitle, { color: colors.textMuted }]}>
                                Tap the + button to log your first expense
                            </Text>
                        </View>
                    ) : (
                        recentExpenses.map((expense) => (
                            <ExpenseListItem
                                key={expense.id}
                                expense={expense}
                                onPress={() => handleExpensePress(expense)}
                            />
                        ))
                    )}
                </View>

                <View style={styles.bottomPadding} />
            </ScrollView>

            {/* Floating Add Button */}
            <TouchableOpacity
                style={[
                    styles.fab,
                    {
                        backgroundColor: colors.primary,
                        bottom: 20 + Math.max(insets.bottom, 0),
                    },
                ]}
                onPress={() => {
                    setSelectedExpense(null);
                    setShowAddExpense(true);
                }}
                activeOpacity={0.85}
            >
                <Ionicons name="add" size={28} color="#FFFFFF" />
            </TouchableOpacity>

            <AddExpenseModal
                visible={showAddExpense}
                onClose={() => {
                    setShowAddExpense(false);
                    setSelectedExpense(null);
                }}
                onSubmit={selectedExpense ? handleUpdateExpense : handleAddExpense}
                onDelete={selectedExpense ? handleDeleteExpense : undefined}
                accounts={accounts}
                expense={selectedExpense}
            />

            <AccountExpensesModal
                visible={showAccountExpensesModal}
                onClose={() => setShowAccountExpensesModal(false)}
                account={selectedAccountForExpenses}
                expenses={accountExpenses}
                onExpensePress={(expense) => {
                    setSelectedExpense(expense);
                    setShowAddExpense(true);
                }}
                loading={accountExpensesLoading}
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
    content: {
        flex: 1,
    },
    smsSyncPill: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        borderWidth: 1,
        gap: 6,
    },
    smsSyncText: {
        fontSize: 12,
        fontWeight: '600',
    },
    heroWrapper: {
        paddingHorizontal: 16,
        paddingTop: 16,
    },
    heroCard: {
        borderRadius: 20,
        padding: 20,
    },
    heroHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    heroLabel: {
        fontSize: 12,
        fontFamily: FONTS.semiBold,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    breakdownLink: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
    },
    breakdownLinkText: {
        fontSize: 13,
        fontFamily: FONTS.semiBold,
    },
    heroAmount: {
        fontSize: 36,
        fontFamily: FONTS.bold,
        letterSpacing: -0.5,
        fontVariant: ['tabular-nums'],
    },
    heroMetaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 8,
    },
    dailyAvgBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
        gap: 5,
    },
    dailyAvgText: {
        fontSize: 12,
        fontFamily: FONTS.semiBold,
        fontVariant: ['tabular-nums'],
    },
    comparisonBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 10,
        marginTop: 10,
        gap: 6,
    },
    comparisonText: {
        fontSize: 12,
        fontFamily: FONTS.semiBold,
        flexShrink: 1,
    },
    categorySummarySection: {
        marginTop: 18,
    },
    stackedBar: {
        height: 8,
        borderRadius: 4,
        flexDirection: 'row',
        overflow: 'hidden',
        marginBottom: 12,
    },
    topCategoriesGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    topCategoryPill: {
        flexDirection: 'row',
        alignItems: 'center',
        width: '48%',
        gap: 6,
    },
    dotIndicator: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    topCategoryName: {
        fontSize: 12,
        fontWeight: '500',
        flex: 1,
    },
    topCategoryAmount: {
        fontSize: 12,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
    },
    accountsSection: {
        marginTop: 24,
    },
    sectionHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        marginBottom: 12,
    },
    sectionTitle: {
        fontSize: 18,
        fontFamily: FONTS.bold,
    },
    seeAllText: {
        fontSize: 14,
        fontFamily: FONTS.semiBold,
    },
    accountsCarousel: {
        paddingHorizontal: 16,
        paddingBottom: 6,
    },
    accountSpendCard: {
        marginHorizontal: 8,
        padding: 16,
        borderRadius: 16,
        alignItems: 'center',
    },
    accountIconCircle: {
        width: 44,
        height: 44,
        borderRadius: 22,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 10,
    },
    bankIcon: {
        width: 26,
        height: 26,
    },
    accountSpendName: {
        fontSize: 15,
        fontFamily: FONTS.semiBold,
        marginBottom: 4,
        textAlign: 'center',
    },
    accountSpendLabel: {
        fontSize: 12,
        fontFamily: FONTS.regular,
        marginTop: 6,
    },
    accountSpendAmount: {
        fontSize: 26,
        fontFamily: FONTS.bold,
        fontVariant: ['tabular-nums'],
    },
    dotContainer: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 10,
        gap: 6,
    },
    dot: {
        width: 7,
        height: 7,
        borderRadius: 3.5,
    },
    recentSection: {
        marginTop: 24,
    },
    emptyRecentCard: {
        marginHorizontal: 16,
        borderRadius: 16,
        padding: 28,
        alignItems: 'center',
    },
    emptyRecentTitle: {
        fontSize: 16,
        fontWeight: '600',
        marginTop: 10,
    },
    emptyRecentSubtitle: {
        fontSize: 13,
        marginTop: 4,
        textAlign: 'center',
    },
    bottomPadding: {
        height: 100,
    },
    fab: {
        position: 'absolute',
        right: 20,
        width: 58,
        height: 58,
        borderRadius: 29,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 8,
        elevation: 6,
        zIndex: 999,
    },
});
