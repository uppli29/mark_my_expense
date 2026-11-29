import React, { useState, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { getCardSurfaceStyle, FONTS } from '../constants/theme';
import { ScreenHeader } from '../components/ScreenHeader';
import { ListSkeleton } from '../components/SkeletonLoader';
import { Budget, BudgetCategory } from '../types';
import { budgetRepository } from '../database/repositories/budgetRepository';
import { formatCurrency } from '../utils/dateUtils';
import { BudgetCard } from '../components/BudgetCard';
import { BudgetDetailModal } from '../components/BudgetDetailModal';
import { AddBudgetModal } from '../components/AddBudgetModal';

export const BudgetScreen: React.FC = () => {
    const { colors, isDark } = useTheme();
    const insets = useSafeAreaInsets();
    const [loading, setLoading] = useState(true);
    const [budgets, setBudgets] = useState<Budget[]>([]);
    const [refreshKey, setRefreshKey] = useState(0);
    const [summary, setSummary] = useState({ totalLimit: 0, totalSpent: 0 });

    // Modal states
    const [showAddBudget, setShowAddBudget] = useState(false);
    const [showDetail, setShowDetail] = useState(false);
    const [selectedBudget, setSelectedBudget] = useState<Budget | null>(null);
    const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
    const [editingLimits, setEditingLimits] = useState<BudgetCategory[]>([]);

    const loadBudgets = useCallback(async () => {
        try {
            const data = await budgetRepository.getAll();
            setBudgets(data);
            const progresses = await Promise.all(
                data.map((b) => budgetRepository.getTotalProgress(b.id))
            );
            const totalLimit = progresses.reduce((sum, p) => sum + p.totalLimit, 0);
            const totalSpent = progresses.reduce((sum, p) => sum + p.totalSpent, 0);
            setSummary({ totalLimit, totalSpent });
        } catch (error) {
            console.error('Failed to load budgets:', error);
        } finally {
            setLoading(false);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadBudgets();
            setRefreshKey((k) => k + 1);
        }, [loadBudgets])
    );

    const handleCreateBudget = async (data: {
        title: string;
        type: 'monthly' | 'yearly' | 'one_time';
        categories: { category: string; limit: number }[];
    }) => {
        const refMonth = data.type === 'one_time'
            ? `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
            : undefined;
        await budgetRepository.create(data.title, data.type, data.categories, refMonth);
        loadBudgets();
    };

    const handleUpdateBudget = async (data: {
        title: string;
        type: 'monthly' | 'yearly' | 'one_time';
        categories: { category: string; limit: number }[];
    }) => {
        if (editingBudget) {
            const refMonth = data.type === 'one_time'
                ? (editingBudget.reference_month || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`)
                : undefined;
            await budgetRepository.update(
                editingBudget.id,
                data.title,
                data.type,
                data.categories,
                refMonth
            );
            if (selectedBudget && selectedBudget.id === editingBudget.id) {
                const updated = await budgetRepository.getById(editingBudget.id);
                setSelectedBudget(updated);
            }
            loadBudgets();
        }
    };

    const handleDeleteBudget = async () => {
        if (editingBudget) {
            await budgetRepository.delete(editingBudget.id);
            setShowDetail(false);
            setSelectedBudget(null);
            loadBudgets();
        }
    };

    const handleBudgetPress = (budget: Budget) => {
        setSelectedBudget(budget);
        setShowDetail(true);
    };

    const handleEditFromDetail = async () => {
        if (selectedBudget) {
            const limits = await budgetRepository.getCategoryLimits(selectedBudget.id);
            setEditingBudget(selectedBudget);
            setEditingLimits(limits);
            setShowAddBudget(true);
        }
    };

    const handleNewBudget = () => {
        setEditingBudget(null);
        setEditingLimits([]);
        setShowAddBudget(true);
    };

    const handleLongPress = async (budget: Budget) => {
        const limits = await budgetRepository.getCategoryLimits(budget.id);
        setEditingBudget(budget);
        setEditingLimits(limits);
        setShowAddBudget(true);
    };

    if (loading) {
        return (
            <View style={[styles.container, { backgroundColor: colors.background }]}>
                <ScreenHeader title="Budgets" />
                <ListSkeleton count={4} />
            </View>
        );
    }

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <ScreenHeader
                title="Budgets"
                subtitle={budgets.length > 0 ? `${budgets.length} active budget${budgets.length !== 1 ? 's' : ''}` : undefined}
            />

            {budgets.length === 0 ? (
                <View style={styles.emptyState}>
                    <View
                        style={[
                            styles.emptyIconContainer,
                            { backgroundColor: colors.primary + '15' },
                        ]}
                    >
                        <Ionicons name="pie-chart-outline" size={48} color={colors.primary} />
                    </View>
                    <Text style={[styles.emptyTitle, { color: colors.text }]}>
                        No Budgets Yet
                    </Text>
                    <Text style={[styles.emptySubtitle, { color: colors.textMuted }]}>
                        Create a budget to track your spending{'\n'}against category limits
                    </Text>
                    <TouchableOpacity
                        style={[styles.emptyButton, { backgroundColor: colors.primary }]}
                        onPress={handleNewBudget}
                    >
                        <Ionicons name="add" size={20} color="#FFFFFF" />
                        <Text style={styles.emptyButtonText}>Create Budget</Text>
                    </TouchableOpacity>
                </View>
            ) : (
                <ScrollView
                    style={styles.content}
                    showsVerticalScrollIndicator={false}
                >
                    {/* Overall Budget Summary */}
                    <View style={[styles.summaryCard, getCardSurfaceStyle(colors, isDark)]}>
                        <View style={styles.summaryCol}>
                            <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>Budgeted</Text>
                            <Text style={[styles.summaryValue, { color: colors.text }]}>
                                {formatCurrency(summary.totalLimit)}
                            </Text>
                        </View>
                        <View style={[styles.summaryDivider, { backgroundColor: colors.border }]} />
                        <View style={styles.summaryCol}>
                            <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>Spent</Text>
                            <Text style={[styles.summaryValue, { color: colors.primary }]}>
                                {formatCurrency(summary.totalSpent)}
                            </Text>
                        </View>
                        <View style={[styles.summaryDivider, { backgroundColor: colors.border }]} />
                        <View style={styles.summaryCol}>
                            <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>
                                {summary.totalSpent > summary.totalLimit ? 'Over' : 'Left'}
                            </Text>
                            <Text
                                style={[
                                    styles.summaryValue,
                                    {
                                        color:
                                            summary.totalSpent > summary.totalLimit
                                                ? colors.error
                                                : colors.success,
                                    },
                                ]}
                            >
                                {formatCurrency(Math.abs(summary.totalLimit - summary.totalSpent))}
                            </Text>
                        </View>
                    </View>
                    {budgets.map((budget) => (
                        <BudgetCard
                            key={budget.id}
                            budget={budget}
                            onPress={() => handleBudgetPress(budget)}
                            onLongPress={() => handleLongPress(budget)}
                            refreshKey={refreshKey}
                        />
                    ))}
                    <View style={{ height: 100 }} />
                </ScrollView>
            )}

            {/* FAB */}
            {budgets.length > 0 && (
                <TouchableOpacity
                    style={[
                        styles.fab,
                        {
                            backgroundColor: colors.primary,
                            bottom: 20 + Math.max(insets.bottom, 0),
                        },
                    ]}
                    onPress={handleNewBudget}
                    activeOpacity={0.85}
                >
                    <Ionicons name="add" size={28} color="#FFFFFF" />
                </TouchableOpacity>
            )}

            {/* Add/Edit Budget Modal */}
            <AddBudgetModal
                visible={showAddBudget}
                onClose={() => {
                    setShowAddBudget(false);
                    setEditingBudget(null);
                    setEditingLimits([]);
                }}
                onSubmit={editingBudget ? handleUpdateBudget : handleCreateBudget}
                onDelete={editingBudget ? handleDeleteBudget : undefined}
                budget={editingBudget}
                existingLimits={editingLimits}
            />

            {/* Budget Detail Modal */}
            <BudgetDetailModal
                visible={showDetail}
                onClose={() => {
                    setShowDetail(false);
                    setSelectedBudget(null);
                }}
                budget={selectedBudget}
                onEdit={handleEditFromDetail}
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
    summaryCard: {
        flexDirection: 'row',
        alignItems: 'center',
        marginHorizontal: 16,
        marginTop: 16,
        marginBottom: 14,
        paddingVertical: 14,
        paddingHorizontal: 12,
        borderRadius: 16,
    },
    summaryCol: {
        flex: 1,
        alignItems: 'center',
    },
    summaryLabel: {
        fontSize: 11,
        fontFamily: FONTS.semiBold,
        textTransform: 'uppercase',
        letterSpacing: 0.4,
        marginBottom: 4,
    },
    summaryValue: {
        fontSize: 15,
        fontFamily: FONTS.bold,
        fontVariant: ['tabular-nums'],
    },
    summaryDivider: {
        width: 1,
        height: 28,
    },
    emptyState: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 40,
    },
    emptyIconContainer: {
        width: 96,
        height: 96,
        borderRadius: 32,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 20,
    },
    emptyTitle: {
        fontSize: 22,
        fontWeight: '700',
        marginBottom: 8,
    },
    emptySubtitle: {
        fontSize: 14,
        textAlign: 'center',
        lineHeight: 22,
        marginBottom: 24,
    },
    emptyButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 24,
        paddingVertical: 14,
        borderRadius: 14,
        gap: 8,
    },
    emptyButtonText: {
        color: '#FFFFFF',
        fontSize: 16,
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
