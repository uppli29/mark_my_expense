import React, { useState, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    SectionList,
    ScrollView,
    Alert,
    TouchableOpacity,
    TextInput,
    Modal,
    FlatList,
    SafeAreaView,
    LayoutAnimation,
    Platform,
    UIManager,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { ScreenHeader } from '../components/ScreenHeader';
import { ExpensePieChart } from '../components/ExpensePieChart';
import { SpendingGraph } from '../components/SpendingGraph';
import { ExpenseListItem } from '../components/ExpenseListItem';
import { DateRangePicker } from '../components/DateRangePicker';
import { AddExpenseModal } from '../components/AddExpenseModal';
import { expenseRepository } from '../database/repositories/expenseRepository';
import { accountRepository } from '../database/repositories/accountRepository';
import { Account, ExpenseWithAccount, CategorySummary } from '../types';
import {
    getStartOfMonth,
    getToday,
    formatCurrency,
    formatDateShort,
    getRelativeDay,
    subMonths,
    toSQLDate,
} from '../utils/dateUtils';
import { learnMerchantRule } from '../services/categorizerService';
import { CATEGORIES, getCategoryById } from '../constants/categories';
import { FONTS } from '../constants/theme';
import { ListSkeleton } from '../components/SkeletonLoader';
import { triggerHaptic } from '../utils/haptics';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

type ActiveTab = 'transactions' | 'analytics';

interface ExpenseSection {
    title: string;
    dateKey: string;
    dayTotal: number;
    data: ExpenseWithAccount[];
}

export const ExpensesScreen: React.FC = () => {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<ActiveTab>('transactions');

    const [startDate, setStartDate] = useState(getStartOfMonth());
    const [endDate, setEndDate] = useState(getToday());
    const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null);
    const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');

    // Filter Modals
    const [showDateModal, setShowDateModal] = useState(false);
    const [showAccountModal, setShowAccountModal] = useState(false);
    const [showCategoryModal, setShowCategoryModal] = useState(false);

    const [expenses, setExpenses] = useState<ExpenseWithAccount[]>([]);
    const [categorySummary, setCategorySummary] = useState<CategorySummary[]>([]);
    const [trendData, setTrendData] = useState<{ month: string; total: number }[]>([]);
    const [accounts, setAccounts] = useState<Account[]>([]);
    const [total, setTotal] = useState(0);

    // Edit Modal State
    const [modalVisible, setModalVisible] = useState(false);
    const [selectedExpense, setSelectedExpense] = useState<ExpenseWithAccount | null>(null);

    // Multi-select State
    const [isSelecting, setIsSelecting] = useState(false);
    const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

    const loadData = useCallback(async () => {
        try {
            const durationMs = endDate.getTime() - startDate.getTime();
            const daysDiff = durationMs / (1000 * 3600 * 24);
            const trendStart = daysDiff > 88 ? startDate : subMonths(endDate, 6);

            const [expensesList, summary, totalSpend, accts, trend] = await Promise.all([
                expenseRepository.getByDateRange(startDate, endDate, selectedAccountId || undefined),
                expenseRepository.getCategorySummary(startDate, endDate, selectedAccountId || undefined),
                expenseRepository.getTotalSpend(startDate, endDate, selectedAccountId || undefined),
                accountRepository.getAll(),
                expenseRepository.getMonthlyTrend(trendStart, endDate, selectedAccountId || undefined),
            ]);

            setExpenses(expensesList);
            setCategorySummary(summary);
            setTotal(totalSpend);
            setAccounts(accts);
            setTrendData(trend);
        } catch (error) {
            console.error('Failed to load expenses:', error);
        } finally {
            setLoading(false);
        }
    }, [startDate, endDate, selectedAccountId]);

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [loadData])
    );

    const handleExpensePress = (expense: ExpenseWithAccount) => {
        setSelectedExpense(expense);
        setModalVisible(true);
    };

    const handleModalClose = () => {
        setModalVisible(false);
        setSelectedExpense(null);
    };

    const handleSubmitExpense = async (data: {
        amount: number;
        category: string;
        account_id: number;
        date: Date;
        description: string;
    }) => {
        try {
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
                await expenseRepository.create(
                    data.account_id,
                    data.amount,
                    data.category,
                    data.date,
                    data.description
                );
            }
            loadData();
        } catch (error) {
            console.error('Failed to save expense:', error);
            throw error;
        }
    };

    const handleDeleteExpense = async () => {
        if (!selectedExpense) return;
        try {
            await expenseRepository.delete(selectedExpense.id);
            loadData();
        } catch (error) {
            console.error('Failed to delete expense:', error);
            throw error;
        }
    };

    const handleSwipeDelete = useCallback(async (id: number) => {
        try {
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            await expenseRepository.delete(id);
            triggerHaptic(15);
            loadData();
        } catch (error) {
            console.error('Failed to delete expense:', error);
        }
    }, [loadData]);

    const handleLongPress = useCallback((id: number) => {
        setIsSelecting(true);
        setSelectedIds(new Set([id]));
    }, []);

    const handleToggleSelect = useCallback((id: number) => {
        setSelectedIds(prev => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    }, []);

    const handleCancelSelection = useCallback(() => {
        setIsSelecting(false);
        setSelectedIds(new Set());
    }, []);

    const filteredExpenses = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();
        return expenses.filter((e) => {
            if (selectedCategory && e.category !== selectedCategory) return false;
            if (!query) return true;
            const categoryName = getCategoryById(e.category).name.toLowerCase();
            return (
                (e.description && e.description.toLowerCase().includes(query)) ||
                (e.account_name && e.account_name.toLowerCase().includes(query)) ||
                categoryName.includes(query) ||
                e.amount.toString().includes(query)
            );
        });
    }, [expenses, selectedCategory, searchQuery]);

    const groupedSections: ExpenseSection[] = useMemo(() => {
        const groups = new Map<string, { title: string; dayTotal: number; data: ExpenseWithAccount[] }>();

        for (const item of filteredExpenses) {
            const d = new Date(item.date);
            const dateKey = toSQLDate(d);
            const existing = groups.get(dateKey);
            if (existing) {
                existing.dayTotal += item.amount;
                existing.data.push(item);
            } else {
                groups.set(dateKey, {
                    title: getRelativeDay(item.date),
                    dayTotal: item.amount,
                    data: [item],
                });
            }
        }

        return Array.from(groups.entries()).map(([dateKey, group]) => ({
            dateKey,
            ...group,
        }));
    }, [filteredExpenses]);

    const filteredTotal = useMemo(
        () => filteredExpenses.reduce((sum, e) => sum + e.amount, 0),
        [filteredExpenses]
    );

    const handleSelectAll = useCallback(() => {
        const allIds = new Set(filteredExpenses.map(e => e.id));
        setSelectedIds(prev => (prev.size === filteredExpenses.length ? new Set() : allIds));
    }, [filteredExpenses]);

    const handleBulkDelete = useCallback(() => {
        if (selectedIds.size === 0) return;
        Alert.alert(
            'Delete Expenses',
            `Are you sure you want to delete ${selectedIds.size} expense${selectedIds.size > 1 ? 's' : ''}?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await expenseRepository.deleteMany(Array.from(selectedIds));
                            handleCancelSelection();
                            loadData();
                        } catch (error) {
                            console.error('Failed to bulk delete:', error);
                            Alert.alert('Error', 'Failed to delete expenses.');
                        }
                    },
                },
            ]
        );
    }, [selectedIds, handleCancelSelection, loadData]);

    const selectedAccountName = useMemo(() => {
        if (!selectedAccountId) return 'All Accounts';
        return accounts.find(a => a.id === selectedAccountId)?.name || 'Account';
    }, [selectedAccountId, accounts]);

    const selectedCategoryObj = useMemo(() => {
        if (!selectedCategory) return null;
        return getCategoryById(selectedCategory);
    }, [selectedCategory]);

    const renderEmpty = () => {
        const hasSearch = searchQuery.trim().length > 0;
        return (
            <View style={styles.emptyContainer}>
                <Ionicons name="receipt-outline" size={44} color={colors.textMuted} />
                <Text style={[styles.emptyText, { color: colors.text }]}>
                    {hasSearch
                        ? 'No matching expenses'
                        : selectedCategory
                            ? 'No expenses in this category'
                            : 'No expenses found'}
                </Text>
                <Text style={[styles.emptySubtext, { color: colors.textMuted }]}>
                    {hasSearch
                        ? 'Try a different search term or filter'
                        : selectedCategory
                            ? 'Try selecting a different category or date range'
                            : 'Add your first expense from the Dashboard'}
                </Text>
            </View>
        );
    };

    if (loading) {
        return (
            <View style={[styles.container, { backgroundColor: colors.background }]}>
                <ScreenHeader title="Expenses" />
                <ListSkeleton count={6} />
            </View>
        );
    }

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            {/* Header */}
            {isSelecting ? (
                <View
                    style={[
                        styles.selectionHeader,
                        {
                            backgroundColor: colors.primary,
                            paddingTop: Math.max(insets.top, 12) + 8,
                        },
                    ]}
                >
                    <TouchableOpacity onPress={handleCancelSelection} style={styles.selectionAction}>
                        <Ionicons name="close" size={24} color="#FFFFFF" />
                    </TouchableOpacity>
                    <Text style={styles.selectionTitle}>
                        {selectedIds.size} selected
                    </Text>
                    <View style={styles.selectionActions}>
                        <TouchableOpacity onPress={handleSelectAll} style={styles.selectionAction}>
                            <Ionicons
                                name={selectedIds.size === filteredExpenses.length ? 'checkbox' : 'checkbox-outline'}
                                size={22}
                                color="#FFFFFF"
                            />
                        </TouchableOpacity>
                        <TouchableOpacity onPress={handleBulkDelete} style={styles.selectionAction}>
                            <Ionicons name="trash-outline" size={22} color="#FFFFFF" />
                        </TouchableOpacity>
                    </View>
                </View>
            ) : (
                <ScreenHeader
                    title="Expenses"
                    subtitle={`${formatDateShort(startDate)} – ${formatDateShort(endDate)}`}
                    rightAction={
                        <View style={[styles.totalPill, { backgroundColor: colors.primary + '15' }]}>
                            <Text style={[styles.totalPillText, { color: colors.primary }]}>
                                {formatCurrency(selectedCategory || searchQuery.trim() ? filteredTotal : total)}
                            </Text>
                        </View>
                    }
                />
            )}

            {/* Segmented Control + Search + Filter Chips */}
            <View style={[styles.controlsContainer, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
                <View style={[styles.segmentedControl, { backgroundColor: colors.surfaceVariant }]}>
                    <TouchableOpacity
                        style={[
                            styles.segmentBtn,
                            activeTab === 'transactions' && [styles.segmentBtnActive, { backgroundColor: colors.surface }],
                        ]}
                        onPress={() => setActiveTab('transactions')}
                    >
                        <Text
                            style={[
                                styles.segmentText,
                                { color: activeTab === 'transactions' ? colors.text : colors.textMuted },
                            ]}
                        >
                            Transactions ({filteredExpenses.length})
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[
                            styles.segmentBtn,
                            activeTab === 'analytics' && [styles.segmentBtnActive, { backgroundColor: colors.surface }],
                        ]}
                        onPress={() => setActiveTab('analytics')}
                    >
                        <Text
                            style={[
                                styles.segmentText,
                                { color: activeTab === 'analytics' ? colors.text : colors.textMuted },
                            ]}
                        >
                            Analytics
                        </Text>
                    </TouchableOpacity>
                </View>

                {activeTab === 'transactions' && (
                    <View style={[styles.searchContainer, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}>
                        <Ionicons name="search" size={17} color={colors.textMuted} />
                        <TextInput
                            style={[styles.searchInput, { color: colors.text }]}
                            placeholder="Search merchant, note, account, amount..."
                            placeholderTextColor={colors.textMuted}
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                            returnKeyType="search"
                        />
                        {searchQuery.length > 0 && (
                            <TouchableOpacity onPress={() => setSearchQuery('')}>
                                <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                            </TouchableOpacity>
                        )}
                    </View>
                )}

                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.filterChipsRow}
                >
                    <TouchableOpacity
                        style={[
                            styles.filterChip,
                            { backgroundColor: colors.primary + '14', borderColor: colors.primary + '40' },
                        ]}
                        onPress={() => setShowDateModal(true)}
                    >
                        <Ionicons name="calendar-outline" size={14} color={colors.primary} />
                        <Text style={[styles.filterChipText, { color: colors.primary }]}>
                            {formatDateShort(startDate)} – {formatDateShort(endDate)}
                        </Text>
                        <Ionicons name="chevron-down" size={14} color={colors.primary} />
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[
                            styles.filterChip,
                            {
                                backgroundColor: selectedAccountId ? colors.primary + '14' : colors.surfaceVariant,
                                borderColor: selectedAccountId ? colors.primary + '40' : colors.border,
                            },
                        ]}
                        onPress={() => setShowAccountModal(true)}
                    >
                        <Ionicons
                            name="card-outline"
                            size={14}
                            color={selectedAccountId ? colors.primary : colors.textSecondary}
                        />
                        <Text
                            style={[
                                styles.filterChipText,
                                { color: selectedAccountId ? colors.primary : colors.text },
                            ]}
                        >
                            {selectedAccountName}
                        </Text>
                        <Ionicons
                            name="chevron-down"
                            size={14}
                            color={selectedAccountId ? colors.primary : colors.textMuted}
                        />
                    </TouchableOpacity>

                    {activeTab === 'transactions' && (
                        <TouchableOpacity
                            style={[
                                styles.filterChip,
                                {
                                    backgroundColor: selectedCategoryObj
                                        ? selectedCategoryObj.color + '18'
                                        : colors.surfaceVariant,
                                    borderColor: selectedCategoryObj
                                        ? selectedCategoryObj.color + '50'
                                        : colors.border,
                                },
                            ]}
                            onPress={() => setShowCategoryModal(true)}
                        >
                            {selectedCategoryObj ? (
                                <View style={[styles.catDot, { backgroundColor: selectedCategoryObj.color }]} />
                            ) : (
                                <Ionicons name="apps-outline" size={14} color={colors.textSecondary} />
                            )}
                            <Text
                                style={[
                                    styles.filterChipText,
                                    { color: selectedCategoryObj ? selectedCategoryObj.color : colors.text },
                                ]}
                            >
                                {selectedCategoryObj ? selectedCategoryObj.name : 'All Categories'}
                            </Text>
                            <Ionicons
                                name="chevron-down"
                                size={14}
                                color={selectedCategoryObj ? selectedCategoryObj.color : colors.textMuted}
                            />
                        </TouchableOpacity>
                    )}

                    {(selectedAccountId !== null || selectedCategory !== null || searchQuery.trim().length > 0) && (
                        <TouchableOpacity
                            style={[
                                styles.filterChip,
                                {
                                    backgroundColor: colors.error + '14',
                                    borderColor: colors.error + '40',
                                },
                            ]}
                            onPress={() => {
                                setSelectedAccountId(null);
                                setSelectedCategory(null);
                                setSearchQuery('');
                            }}
                        >
                            <Ionicons name="close-circle-outline" size={14} color={colors.error} />
                            <Text style={[styles.filterChipText, { color: colors.error }]}>
                                Clear
                            </Text>
                        </TouchableOpacity>
                    )}
                </ScrollView>
            </View>

            {/* Main Content */}
            {activeTab === 'transactions' ? (
                <SectionList
                    sections={groupedSections}
                    keyExtractor={(item) => item.id.toString()}
                    renderSectionHeader={({ section }) => (
                        <View style={[styles.sectionHeader, { backgroundColor: colors.background }]}>
                            <Text style={[styles.sectionHeaderTitle, { color: colors.textSecondary }]}>
                                {section.title}
                            </Text>
                            <Text style={[styles.sectionHeaderTotal, { color: colors.textMuted }]}>
                                {formatCurrency(section.dayTotal)}
                            </Text>
                        </View>
                    )}
                    renderItem={({ item }) => (
                        <ExpenseListItem
                            expense={item}
                            onPress={() => handleExpensePress(item)}
                            onDelete={handleSwipeDelete}
                            onLongPress={() => handleLongPress(item.id)}
                            isSelecting={isSelecting}
                            isSelected={selectedIds.has(item.id)}
                            onToggleSelect={handleToggleSelect}
                            hideDate
                        />
                    )}
                    ListEmptyComponent={renderEmpty}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={[styles.listContent, { paddingBottom: 100 }]}
                    showsVerticalScrollIndicator={false}
                    stickySectionHeadersEnabled={false}
                    initialNumToRender={12}
                    maxToRenderPerBatch={10}
                    windowSize={7}
                />
            ) : (
                <ScrollView
                    style={styles.analyticsScroll}
                    contentContainerStyle={styles.analyticsContent}
                    showsVerticalScrollIndicator={false}
                >
                    <SpendingGraph data={trendData} title="Spending Trend" />
                    <ExpensePieChart data={categorySummary} title="Expenses by Category" total={total} />
                    <View style={{ height: 40 }} />
                </ScrollView>
            )}

            {/* Date Range Modal */}
            <Modal
                visible={showDateModal}
                transparent
                animationType="slide"
                onRequestClose={() => setShowDateModal(false)}
            >
                <View style={styles.modalOverlay}>
                    <SafeAreaView style={[styles.sheetContent, { backgroundColor: colors.background }]}>
                        <View style={[styles.sheetHeader, { borderBottomColor: colors.border }]}>
                            <Text style={[styles.sheetTitle, { color: colors.text }]}>Date Range</Text>
                            <TouchableOpacity onPress={() => setShowDateModal(false)}>
                                <Ionicons name="close" size={24} color={colors.text} />
                            </TouchableOpacity>
                        </View>
                        <DateRangePicker
                            startDate={startDate}
                            endDate={endDate}
                            onStartDateChange={setStartDate}
                            onEndDateChange={setEndDate}
                        />
                        <View style={styles.sheetFooter}>
                            <TouchableOpacity
                                style={[styles.doneBtn, { backgroundColor: colors.primary }]}
                                onPress={() => setShowDateModal(false)}
                            >
                                <Text style={styles.doneBtnText}>Done</Text>
                            </TouchableOpacity>
                        </View>
                    </SafeAreaView>
                </View>
            </Modal>

            {/* Account Filter Modal */}
            <Modal
                visible={showAccountModal}
                transparent
                animationType="slide"
                onRequestClose={() => setShowAccountModal(false)}
            >
                <View style={styles.modalOverlay}>
                    <SafeAreaView style={[styles.sheetContent, { backgroundColor: colors.background, maxHeight: '70%' }]}>
                        <View style={[styles.sheetHeader, { borderBottomColor: colors.border }]}>
                            <Text style={[styles.sheetTitle, { color: colors.text }]}>Filter by Account</Text>
                            <TouchableOpacity onPress={() => setShowAccountModal(false)}>
                                <Ionicons name="close" size={24} color={colors.text} />
                            </TouchableOpacity>
                        </View>
                        <FlatList
                            data={[{ id: 0, name: 'All Accounts', type: 'bank' as const, icon: null, created_at: '' }, ...accounts]}
                            keyExtractor={(item) => item.id.toString()}
                            contentContainerStyle={styles.sheetList}
                            renderItem={({ item }) => {
                                const isActive = (selectedAccountId || 0) === item.id;
                                return (
                                    <TouchableOpacity
                                        style={[
                                            styles.sheetOption,
                                            {
                                                backgroundColor: colors.surface,
                                                borderColor: isActive ? colors.primary : colors.border,
                                            },
                                        ]}
                                        onPress={() => {
                                            setSelectedAccountId(item.id === 0 ? null : item.id);
                                            setShowAccountModal(false);
                                        }}
                                    >
                                        <Text style={[styles.sheetOptionText, { color: colors.text }]}>
                                            {item.name}
                                        </Text>
                                        {isActive && (
                                            <Ionicons name="checkmark-circle" size={22} color={colors.primary} />
                                        )}
                                    </TouchableOpacity>
                                );
                            }}
                        />
                    </SafeAreaView>
                </View>
            </Modal>

            {/* Category Filter Modal */}
            <Modal
                visible={showCategoryModal}
                transparent
                animationType="slide"
                onRequestClose={() => setShowCategoryModal(false)}
            >
                <View style={styles.modalOverlay}>
                    <SafeAreaView style={[styles.sheetContent, { backgroundColor: colors.background, maxHeight: '75%' }]}>
                        <View style={[styles.sheetHeader, { borderBottomColor: colors.border }]}>
                            <Text style={[styles.sheetTitle, { color: colors.text }]}>Filter by Category</Text>
                            <TouchableOpacity onPress={() => setShowCategoryModal(false)}>
                                <Ionicons name="close" size={24} color={colors.text} />
                            </TouchableOpacity>
                        </View>
                        <FlatList
                            data={[{ id: null as string | null, name: 'All Categories', icon: 'apps', color: colors.primary }, ...CATEGORIES]}
                            keyExtractor={(item) => item.id || 'all'}
                            contentContainerStyle={styles.sheetList}
                            renderItem={({ item }) => {
                                const isActive = selectedCategory === item.id;
                                return (
                                    <TouchableOpacity
                                        style={[
                                            styles.sheetOption,
                                            {
                                                backgroundColor: colors.surface,
                                                borderColor: isActive ? item.color : colors.border,
                                            },
                                        ]}
                                        onPress={() => {
                                            setSelectedCategory(item.id);
                                            setShowCategoryModal(false);
                                        }}
                                    >
                                        <View style={styles.sheetOptionLeft}>
                                            <View style={[styles.catIconBox, { backgroundColor: item.color + '20' }]}>
                                                <Ionicons name={item.icon as any} size={18} color={item.color} />
                                            </View>
                                            <Text style={[styles.sheetOptionText, { color: colors.text }]}>
                                                {item.name}
                                            </Text>
                                        </View>
                                        {isActive && (
                                            <Ionicons name="checkmark-circle" size={22} color={item.color} />
                                        )}
                                    </TouchableOpacity>
                                );
                            }}
                        />
                    </SafeAreaView>
                </View>
            </Modal>

            {/* Floating Add Button */}
            {!isSelecting && (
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
                        setModalVisible(true);
                    }}
                    activeOpacity={0.85}
                >
                    <Ionicons name="add" size={28} color="#FFFFFF" />
                </TouchableOpacity>
            )}

            <AddExpenseModal
                visible={modalVisible}
                onClose={handleModalClose}
                onSubmit={handleSubmitExpense}
                onDelete={selectedExpense ? handleDeleteExpense : undefined}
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
    selectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingBottom: 14,
    },
    selectionTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: '#FFFFFF',
    },
    selectionAction: {
        width: 40,
        height: 40,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
    },
    selectionActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    totalPill: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
    },
    totalPillText: {
        fontSize: 14,
        fontFamily: FONTS.bold,
        fontVariant: ['tabular-nums'],
    },
    controlsContainer: {
        paddingTop: 12,
        paddingBottom: 12,
        borderBottomWidth: 1,
        gap: 10,
    },
    segmentedControl: {
        flexDirection: 'row',
        marginHorizontal: 16,
        padding: 4,
        borderRadius: 12,
    },
    segmentBtn: {
        flex: 1,
        paddingVertical: 8,
        borderRadius: 9,
        alignItems: 'center',
    },
    segmentBtnActive: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.08,
        shadowRadius: 3,
        elevation: 1,
    },
    segmentText: {
        fontSize: 13,
        fontFamily: FONTS.semiBold,
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 8,
        marginHorizontal: 16,
        gap: 8,
    },
    searchInput: {
        flex: 1,
        fontSize: 14,
        paddingVertical: 2,
    },
    filterChipsRow: {
        paddingHorizontal: 16,
        gap: 8,
    },
    filterChip: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        borderWidth: 1,
        gap: 6,
    },
    filterChipText: {
        fontSize: 12,
        fontWeight: '600',
    },
    catDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 6,
    },
    sectionHeaderTitle: {
        fontSize: 12,
        fontFamily: FONTS.bold,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    sectionHeaderTotal: {
        fontSize: 12,
        fontFamily: FONTS.semiBold,
        fontVariant: ['tabular-nums'],
    },
    listContent: {
        paddingTop: 4,
    },
    analyticsScroll: {
        flex: 1,
    },
    analyticsContent: {
        padding: 16,
    },
    emptyContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        padding: 48,
    },
    emptyText: {
        fontSize: 16,
        fontWeight: '600',
        textAlign: 'center',
        marginTop: 12,
    },
    emptySubtext: {
        fontSize: 13,
        textAlign: 'center',
        marginTop: 6,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'flex-end',
    },
    sheetContent: {
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
    },
    sheetHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 20,
        borderBottomWidth: 1,
    },
    sheetTitle: {
        fontSize: 18,
        fontWeight: '600',
    },
    sheetFooter: {
        padding: 16,
    },
    doneBtn: {
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
    },
    doneBtnText: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '600',
    },
    sheetList: {
        padding: 16,
        gap: 8,
    },
    sheetOption: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 14,
        borderRadius: 12,
        borderWidth: 1.5,
    },
    sheetOptionLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    catIconBox: {
        width: 36,
        height: 36,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    sheetOptionText: {
        fontSize: 15,
        fontWeight: '600',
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
