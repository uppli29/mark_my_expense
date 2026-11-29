import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    Modal,
    TouchableOpacity,
    ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { FONTS, getCardSurfaceStyle } from '../constants/theme';
import { Budget, BudgetCategoryProgress } from '../types';
import { budgetRepository } from '../database/repositories/budgetRepository';
import { getCategoryById } from '../constants/categories';
import { formatCurrency } from '../utils/dateUtils';
import { ListSkeleton } from './SkeletonLoader';

interface Props {
    visible: boolean;
    onClose: () => void;
    budget: Budget | null;
    onEdit: () => void;
}

export const BudgetDetailModal: React.FC<Props> = ({
    visible,
    onClose,
    budget,
    onEdit,
}) => {
    const { colors, isDark } = useTheme();
    const insets = useSafeAreaInsets();
    const [progress, setProgress] = useState<BudgetCategoryProgress[]>([]);
    const [loading, setLoading] = useState(true);
    const [totalLimit, setTotalLimit] = useState(0);
    const [totalSpent, setTotalSpent] = useState(0);

    useEffect(() => {
        if (visible && budget) {
            loadProgress();
        }
    }, [visible, budget]);

    const loadProgress = async () => {
        if (!budget) return;
        setLoading(true);
        try {
            const [categoryProgress, totals] = await Promise.all([
                budgetRepository.getProgress(budget.id),
                budgetRepository.getTotalProgress(budget.id),
            ]);
            setProgress(categoryProgress);
            setTotalLimit(totals.totalLimit);
            setTotalSpent(totals.totalSpent);
        } catch (error) {
            console.error('Failed to load budget detail:', error);
        } finally {
            setLoading(false);
        }
    };

    const getProgressColor = (spent: number, limit: number) => {
        const ratio = limit > 0 ? spent / limit : 0;
        if (ratio > 1) return colors.error;
        if (ratio > 0.75) return colors.warning;
        return colors.success;
    };

    const overallPercent = totalLimit > 0 ? Math.min(totalSpent / totalLimit, 1) : 0;
    const overallColor = getProgressColor(totalSpent, totalLimit);
    const cardSurface = getCardSurfaceStyle(colors, isDark);

    if (!budget) return null;

    return (
        <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
            <View style={[styles.container, { backgroundColor: colors.background }]}>
                {/* Header */}
                <View
                    style={[
                        styles.header,
                        {
                            backgroundColor: colors.surface,
                            borderBottomColor: colors.border,
                            paddingTop: Math.max(insets.top, 12) + 6,
                        },
                    ]}
                >
                    <TouchableOpacity onPress={onClose} style={styles.headerButton}>
                        <Ionicons name="arrow-back" size={24} color={colors.text} />
                    </TouchableOpacity>
                    <View style={styles.headerCenter}>
                        <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
                            {budget.title}
                        </Text>
                        <View style={[styles.badge, { backgroundColor: colors.primary + '18' }]}>
                            <Text style={[styles.badgeText, { color: colors.primary }]}>
                                {budget.type === 'monthly'
                                    ? 'Monthly'
                                    : budget.type === 'yearly'
                                        ? 'Yearly'
                                        : budget.reference_month
                                            ? (() => {
                                                const [y, m] = budget.reference_month.split('-');
                                                const d = new Date(parseInt(y), parseInt(m) - 1);
                                                return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
                                            })()
                                            : 'One Time'}
                            </Text>
                        </View>
                    </View>
                    <TouchableOpacity onPress={onEdit} style={styles.headerButton}>
                        <Ionicons name="create-outline" size={22} color={colors.primary} />
                    </TouchableOpacity>
                </View>

                {loading ? (
                    <ListSkeleton count={4} />
                ) : (
                    <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
                        {/* Overall Summary Card */}
                        <View style={[styles.summaryCard, cardSurface]}>
                            <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>
                                Overall Budget
                            </Text>
                            <Text style={[styles.summaryAmount, { color: overallColor }]}>
                                {formatCurrency(totalSpent)}
                            </Text>
                            <Text style={[styles.summaryLimit, { color: colors.textMuted }]}>
                                of {formatCurrency(totalLimit)}
                            </Text>
                            <View style={[styles.overallProgressTrack, { backgroundColor: colors.surfaceVariant }]}>
                                <View
                                    style={[
                                        styles.overallProgressFill,
                                        {
                                            backgroundColor: overallColor,
                                            width: `${overallPercent * 100}%`,
                                        },
                                    ]}
                                />
                            </View>
                            <Text style={[styles.percentText, { color: overallColor }]}>
                                {totalLimit > 0 ? `${Math.round((totalSpent / totalLimit) * 100)}%` : '0%'} used
                            </Text>
                        </View>

                        {/* Category Breakdown */}
                        <Text style={[styles.sectionTitle, { color: colors.text }]}>
                            Category Breakdown
                        </Text>

                        {progress.map((item) => {
                            const cat = getCategoryById(item.category);
                            const ratio = item.budget_limit > 0 ? item.spent / item.budget_limit : 0;
                            const barPercent = Math.min(ratio, 1);
                            const barColor = getProgressColor(item.spent, item.budget_limit);
                            const isOver = ratio > 1;

                            return (
                                <View key={item.category} style={[styles.categoryCard, cardSurface]}>
                                    <View style={styles.categoryHeader}>
                                        <View style={styles.categoryInfo}>
                                            <View style={[styles.categoryIcon, { backgroundColor: cat.color + '20' }]}>
                                                <Ionicons name={cat.icon as any} size={18} color={cat.color} />
                                            </View>
                                            <Text style={[styles.categoryName, { color: colors.text }]}>
                                                {cat.name}
                                            </Text>
                                        </View>
                                        {isOver && (
                                            <View style={[styles.overBadge, { backgroundColor: colors.error + '15' }]}>
                                                <Ionicons name="warning" size={12} color={colors.error} />
                                                <Text style={[styles.overBadgeText, { color: colors.error }]}>
                                                    Over
                                                </Text>
                                            </View>
                                        )}
                                    </View>

                                    <View style={[styles.categoryProgressTrack, { backgroundColor: colors.surfaceVariant }]}>
                                        <View
                                            style={[
                                                styles.categoryProgressFill,
                                                {
                                                    backgroundColor: barColor,
                                                    width: `${barPercent * 100}%`,
                                                },
                                            ]}
                                        />
                                    </View>

                                    <View style={styles.categoryAmounts}>
                                        <Text style={[styles.categorySpent, { color: barColor }]}>
                                            {formatCurrency(item.spent)}
                                        </Text>
                                        <Text style={[styles.categoryLimit, { color: colors.textMuted }]}>
                                            / {formatCurrency(item.budget_limit)}
                                        </Text>
                                    </View>
                                </View>
                            );
                        })}

                        <View style={{ height: 40 }} />
                    </ScrollView>
                )}
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingBottom: 14,
        borderBottomWidth: 1,
    },
    headerButton: {
        padding: 8,
    },
    headerCenter: {
        flex: 1,
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 18,
        fontFamily: FONTS.bold,
        marginBottom: 4,
    },
    badge: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    badgeText: {
        fontSize: 11,
        fontFamily: FONTS.semiBold,
        textTransform: 'uppercase',
        letterSpacing: 0.3,
    },
    content: {
        flex: 1,
        paddingTop: 16,
    },
    summaryCard: {
        marginHorizontal: 16,
        borderRadius: 16,
        padding: 20,
        alignItems: 'center',
        marginBottom: 24,
    },
    summaryLabel: {
        fontSize: 12,
        fontFamily: FONTS.semiBold,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginBottom: 8,
    },
    summaryAmount: {
        fontSize: 36,
        fontFamily: FONTS.bold,
        fontVariant: ['tabular-nums'],
    },
    summaryLimit: {
        fontSize: 14,
        fontFamily: FONTS.medium,
        marginTop: 4,
        marginBottom: 16,
        fontVariant: ['tabular-nums'],
    },
    overallProgressTrack: {
        width: '100%',
        height: 10,
        borderRadius: 5,
        overflow: 'hidden',
    },
    overallProgressFill: {
        height: '100%',
        borderRadius: 5,
    },
    percentText: {
        fontSize: 14,
        fontFamily: FONTS.semiBold,
        marginTop: 8,
        fontVariant: ['tabular-nums'],
    },
    sectionTitle: {
        fontSize: 17,
        fontFamily: FONTS.semiBold,
        marginLeft: 20,
        marginBottom: 12,
    },
    categoryCard: {
        marginHorizontal: 16,
        marginBottom: 10,
        borderRadius: 14,
        padding: 14,
    },
    categoryHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 10,
    },
    categoryInfo: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    categoryIcon: {
        width: 34,
        height: 34,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 10,
    },
    categoryName: {
        fontSize: 15,
        fontFamily: FONTS.semiBold,
    },
    overBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
        gap: 4,
    },
    overBadgeText: {
        fontSize: 11,
        fontFamily: FONTS.bold,
    },
    categoryProgressTrack: {
        height: 6,
        borderRadius: 3,
        overflow: 'hidden',
        marginBottom: 8,
    },
    categoryProgressFill: {
        height: '100%',
        borderRadius: 3,
    },
    categoryAmounts: {
        flexDirection: 'row',
        alignItems: 'baseline',
    },
    categorySpent: {
        fontSize: 15,
        fontFamily: FONTS.bold,
        fontVariant: ['tabular-nums'],
    },
    categoryLimit: {
        fontSize: 13,
        fontFamily: FONTS.medium,
        marginLeft: 4,
        fontVariant: ['tabular-nums'],
    },
});
