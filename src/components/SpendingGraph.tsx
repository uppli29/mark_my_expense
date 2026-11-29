import React, { useState } from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import { LineChart } from 'react-native-chart-kit';
import { useTheme } from '../context/ThemeContext';
import { FONTS, getCardSurfaceStyle } from '../constants/theme';
import { formatCurrency } from '../utils/dateUtils';
import { triggerHaptic } from '../utils/haptics';

interface TrendData {
    month: string;
    total: number;
}

interface SpendingGraphProps {
    data: TrendData[];
    title: string;
}

export const SpendingGraph: React.FC<SpendingGraphProps> = ({ data, title }) => {
    const { colors, isDark } = useTheme();
    const cardSurface = getCardSurfaceStyle(colors, isDark);
    const screenWidth = Dimensions.get('window').width;
    const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

    if (!data || data.length === 0) {
        return (
            <View style={[styles.container, cardSurface]}>
                <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
                <View style={styles.emptyContainer}>
                    <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                        No data available for graph
                    </Text>
                </View>
            </View>
        );
    }

    const labels = data.map((item) => {
        const date = new Date(item.month + '-01');
        return date.toLocaleString('default', { month: 'short' });
    });

    const values = data.map((item) => item.total);
    const totalAmount = data.reduce((sum, item) => sum + item.total, 0);

    const activePoint =
        selectedIndex !== null && data[selectedIndex] ? data[selectedIndex] : null;
    const activeLabel = activePoint
        ? new Date(activePoint.month + '-01').toLocaleString('default', {
              month: 'short',
              year: 'numeric',
          })
        : null;

    return (
        <View style={[styles.container, cardSurface]}>
            <View style={styles.headerRow}>
                <View>
                    <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
                    <Text style={[styles.hintText, { color: colors.textMuted }]}>
                        {activePoint ? `${activeLabel}` : 'Tap a point to inspect'}
                    </Text>
                </View>
                <Text style={[styles.totalAmount, { color: colors.primary }]}>
                    {formatCurrency(activePoint ? activePoint.total : totalAmount)}
                </Text>
            </View>
            <View style={styles.chartContainer}>
                <LineChart
                    data={{
                        labels,
                        datasets: [{ data: values }],
                    }}
                    width={screenWidth - 68}
                    height={195}
                    yAxisLabel=""
                    yAxisSuffix=""
                    yAxisInterval={1}
                    onDataPointClick={({ index }) => {
                        triggerHaptic(10);
                        setSelectedIndex((prev) => (prev === index ? null : index));
                    }}
                    chartConfig={{
                        backgroundColor: colors.surface,
                        backgroundGradientFrom: colors.surface,
                        backgroundGradientTo: colors.surface,
                        decimalPlaces: 0,
                        color: () => colors.primary,
                        labelColor: () => colors.textSecondary,
                        style: {
                            borderRadius: 16,
                        },
                        propsForDots: {
                            r: '5',
                            strokeWidth: '2',
                            stroke: colors.surface,
                        },
                        propsForBackgroundLines: {
                            strokeDasharray: '',
                            stroke: colors.border + '60',
                        },
                    }}
                    bezier
                    style={{
                        marginVertical: 4,
                        borderRadius: 16,
                    }}
                    segments={4}
                    formatYLabel={(yValue: string) => {
                        const num = parseInt(yValue, 10);
                        if (num >= 10000) {
                            return Math.round(num / 1000) + 'K';
                        } else if (num >= 1000) {
                            const k = num / 1000;
                            return k % 1 === 0 ? k + 'K' : k.toFixed(1) + 'K';
                        }
                        return num.toString();
                    }}
                />
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        borderRadius: 16,
        padding: 16,
        marginBottom: 16,
        overflow: 'hidden',
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    title: {
        fontSize: 17,
        fontFamily: FONTS.semiBold,
    },
    hintText: {
        fontSize: 11,
        fontFamily: FONTS.medium,
        marginTop: 2,
    },
    totalAmount: {
        fontSize: 20,
        fontFamily: FONTS.bold,
        fontVariant: ['tabular-nums'],
    },
    chartContainer: {
        alignItems: 'center',
        marginHorizontal: -8,
        marginTop: 6,
    },
    emptyContainer: {
        height: 180,
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptyText: {
        fontSize: 14,
        fontFamily: FONTS.regular,
    },
});
