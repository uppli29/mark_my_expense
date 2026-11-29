import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { FONTS, getCardSurfaceStyle } from '../constants/theme';
import { Budget } from '../types';
import { budgetRepository } from '../database/repositories/budgetRepository';
import { formatCurrency } from '../utils/dateUtils';

interface Props {
    budget: Budget;
    onPress: () => void;
    onLongPress?: () => void;
    refreshKey?: number;
}

export const BudgetCard: React.FC<Props> = ({ budget, onPress, onLongPress, refreshKey }) => {
    const { colors, isDark } = useTheme();
    const [totalLimit, setTotalLimit] = useState(0);
    const [totalSpent, setTotalSpent] = useState(0);

    useEffect(() => {
        loadProgress();
    }, [budget.id, refreshKey]);

    const loadProgress = async () => {
        try {
            const progress = await budgetRepository.getTotalProgress(budget.id);
            setTotalLimit(progress.totalLimit);
            setTotalSpent(progress.totalSpent);
        } catch (error) {
            console.error('Failed to load budget progress:', error);
        }
    };

    const rawPercent = totalLimit > 0 ? Math.round((totalSpent / totalLimit) * 100) : 0;
    const displayPercent = totalLimit > 0 ? Math.min(totalSpent / totalLimit, 1) : 0;
    const isOver = totalLimit > 0 && totalSpent > totalLimit;
    const isWarning = !isOver && totalLimit > 0 && totalSpent / totalLimit > 0.75;
    const progressColor = isOver ? colors.error : isWarning ? colors.warning : colors.success;
    const remaining = totalLimit - totalSpent;

    const cardSurface = getCardSurfaceStyle(colors, isDark);

    return (
        <TouchableOpacity
            style={[styles.card, cardSurface]}
            onPress={onPress}
            onLongPress={onLongPress}
            activeOpacity={0.85}
        >
            <View style={styles.headerRow}>
                <View style={[styles.iconContainer, { backgroundColor: colors.primary + '15' }]}>
                    <Ionicons name="pie-chart" size={22} color={colors.primary} />
                </View>
                <View style={styles.headerText}>
                    <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
                        {budget.title}
                    </Text>
                    <View style={styles.badgesRow}>
                        <View style={[styles.badge, { backgroundColor: colors.primaryLight + '20' }]}>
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
                        <View style={[styles.badge, { backgroundColor: progressColor + '18' }]}>
                            <Text style={[styles.badgeText, { color: progressColor }]}>
                                {rawPercent}%
                            </Text>
                        </View>
                    </View>
                </View>
                <View style={styles.rightCol}>
                    <Text style={[styles.remainingText, { color: progressColor }]}>
                        {isOver
                            ? `-${formatCurrency(Math.abs(remaining))}`
                            : `${formatCurrency(Math.max(remaining, 0))}`}
                    </Text>
                    <Text style={[styles.remainingSub, { color: colors.textMuted }]}>
                        {isOver ? 'over' : 'left'}
                    </Text>
                </View>
            </View>

            {/* Progress Bar */}
            <View style={styles.progressSection}>
                <View style={[styles.progressTrack, { backgroundColor: colors.surfaceVariant }]}>
                    <View
                        style={[
                            styles.progressFill,
                            {
                                backgroundColor: progressColor,
                                width: `${displayPercent * 100}%`,
                            },
                        ]}
                    />
                </View>
                <View style={styles.amountsRow}>
                    <Text style={[styles.spentText, { color: colors.textSecondary }]}>
                        {formatCurrency(totalSpent)} spent
                    </Text>
                    <Text style={[styles.limitText, { color: colors.textMuted }]}>
                        of {formatCurrency(totalLimit)}
                    </Text>
                </View>
            </View>
        </TouchableOpacity>
    );
};

const styles = StyleSheet.create({
    card: {
        marginHorizontal: 16,
        marginBottom: 12,
        borderRadius: 16,
        padding: 16,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 14,
    },
    iconContainer: {
        width: 44,
        height: 44,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    headerText: {
        flex: 1,
        marginRight: 8,
    },
    title: {
        fontSize: 16,
        fontFamily: FONTS.bold,
        marginBottom: 4,
    },
    badgesRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    badge: {
        alignSelf: 'flex-start',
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
    rightCol: {
        alignItems: 'flex-end',
    },
    remainingText: {
        fontSize: 15,
        fontFamily: FONTS.bold,
        fontVariant: ['tabular-nums'],
    },
    remainingSub: {
        fontSize: 11,
        fontFamily: FONTS.medium,
    },
    progressSection: {
        gap: 8,
    },
    progressTrack: {
        height: 8,
        borderRadius: 4,
        overflow: 'hidden',
    },
    progressFill: {
        height: '100%',
        borderRadius: 4,
    },
    amountsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    spentText: {
        fontSize: 13,
        fontFamily: FONTS.semiBold,
        fontVariant: ['tabular-nums'],
    },
    limitText: {
        fontSize: 13,
        fontFamily: FONTS.medium,
        fontVariant: ['tabular-nums'],
    },
});
