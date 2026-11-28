import React, { useState, useMemo } from 'react';
import DateTimePicker from '@react-native-community/datetimepicker';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { formatDateShort } from '../utils/dateUtils';

interface DateRangePickerProps {
    startDate: Date;
    endDate: Date;
    onStartDateChange: (date: Date) => void;
    onEndDateChange: (date: Date) => void;
}

export const DateRangePicker: React.FC<DateRangePickerProps> = ({
    startDate,
    endDate,
    onStartDateChange,
    onEndDateChange,
}) => {
    const { colors } = useTheme();

    const [showStartPicker, setShowStartPicker] = useState(false);
    const [showEndPicker, setShowEndPicker] = useState(false);

    const onStartChange = (event: any, selectedDate?: Date) => {
        setShowStartPicker(false);
        if (selectedDate) {
            // Ensure start date is not after end date
            if (selectedDate > endDate) {
                // If start is after end, maybe just don't update or set end to start?
                // Better UX: just don't update or update and let user fix end. 
                // Following existing logic: newDate <= endDate
                return;
            }
            onStartDateChange(selectedDate);
        }
    };

    const onEndChange = (event: any, selectedDate?: Date) => {
        setShowEndPicker(false);
        if (selectedDate) {
            // Ensure end date is not before start date and not in future
            const today = new Date();
            today.setHours(23, 59, 59, 999);

            if (selectedDate < startDate || selectedDate > today) {
                return;
            }
            onEndDateChange(selectedDate);
        }
    };

    const setPreset = (preset: 'week' | 'month' | 'lastMonth' | '3months' | 'all') => {
        const today = new Date();
        let start = new Date();
        let end = today;

        switch (preset) {
            case 'week':
                start.setDate(today.getDate() - 7);
                break;
            case 'month':
                start = new Date(today.getFullYear(), today.getMonth(), 1);
                break;
            case 'lastMonth':
                start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
                end = new Date(today.getFullYear(), today.getMonth(), 0, 23, 59, 59, 999);
                break;
            case '3months':
                start = new Date(today.getFullYear(), today.getMonth() - 2, 1);
                break;
            case 'all':
                start = new Date(2020, 0, 1);
                break;
        }

        onStartDateChange(start);
        onEndDateChange(end);
    };

    const activePreset = useMemo(() => {
        const today = new Date();

        const lastMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
        const lastMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);
        if (
            startDate.toDateString() === lastMonthStart.toDateString() &&
            endDate.toDateString() === lastMonthEnd.toDateString()
        ) {
            return 'lastMonth';
        }

        if (endDate.toDateString() !== today.toDateString()) return null;

        const weekStart = new Date();
        weekStart.setDate(today.getDate() - 7);
        if (startDate.toDateString() === weekStart.toDateString()) return 'week';

        const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
        if (startDate.toDateString() === monthStart.toDateString()) return 'month';

        const threeMonthsStart = new Date(today.getFullYear(), today.getMonth() - 2, 1);
        if (startDate.toDateString() === threeMonthsStart.toDateString()) return '3months';

        const allStart = new Date(2020, 0, 1);
        if (startDate.toDateString() === allStart.toDateString()) return 'all';

        return null;
    }, [startDate, endDate]);

    return (
        <View style={styles.container}>
            {/* Preset Buttons */}
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.presets}
            >
                {(
                    [
                        { key: 'month', label: 'This Month' },
                        { key: 'lastMonth', label: 'Last Month' },
                        { key: 'week', label: '7 Days' },
                        { key: '3months', label: 'Last 3 Months' },
                        { key: 'all', label: 'All Time' },
                    ] as const
                ).map((preset) => {
                    const isActive = activePreset === preset.key;
                    return (
                        <TouchableOpacity
                            key={preset.key}
                            style={[
                                styles.presetButton,
                                {
                                    backgroundColor: isActive ? colors.primary : colors.surfaceVariant,
                                    borderColor: isActive ? colors.primary : colors.border,
                                },
                            ]}
                            onPress={() => setPreset(preset.key)}
                        >
                            <Text
                                style={[
                                    styles.presetText,
                                    { color: isActive ? '#FFFFFF' : colors.text },
                                ]}
                            >
                                {preset.label}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </ScrollView>

            {/* Date Range Selector */}
            <View style={styles.dateRange}>
                {/* Start Date */}
                <TouchableOpacity
                    style={[styles.dateBox, { backgroundColor: colors.surface, borderColor: colors.border }]}
                    onPress={() => setShowStartPicker(true)}
                >
                    <View style={styles.dateContent}>
                        <Text style={[styles.dateLabel, { color: colors.textMuted }]}>From</Text>
                        <Text style={[styles.dateValue, { color: colors.text }]}>
                            {formatDateShort(startDate)}
                        </Text>
                    </View>
                    <Ionicons name="calendar-outline" size={18} color={colors.primary} style={styles.calendarIcon} />
                </TouchableOpacity>

                <Ionicons name="arrow-forward" size={20} color={colors.textMuted} />

                {/* End Date */}
                <TouchableOpacity
                    style={[styles.dateBox, { backgroundColor: colors.surface, borderColor: colors.border }]}
                    onPress={() => setShowEndPicker(true)}
                >
                    <View style={styles.dateContent}>
                        <Text style={[styles.dateLabel, { color: colors.textMuted }]}>To</Text>
                        <Text style={[styles.dateValue, { color: colors.text }]}>
                            {formatDateShort(endDate)}
                        </Text>
                    </View>
                    <Ionicons name="calendar-outline" size={18} color={colors.primary} style={styles.calendarIcon} />
                </TouchableOpacity>
            </View>

            {showStartPicker && (
                <DateTimePicker
                    testID="dateTimePicker"
                    value={startDate}
                    mode="date"
                    is24Hour={true}
                    display="default"
                    onChange={onStartChange}
                    maximumDate={endDate}
                />
            )}

            {showEndPicker && (
                <DateTimePicker
                    testID="dateTimePicker"
                    value={endDate}
                    mode="date"
                    is24Hour={true}
                    display="default"
                    onChange={onEndChange}
                    minimumDate={startDate}
                    maximumDate={new Date()}
                />
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        padding: 16,
    },
    presets: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 12,
    },
    presetButton: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 20,
        borderWidth: 1,
    },
    presetText: {
        fontSize: 12,
        fontWeight: '500',
    },
    dateRange: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    dateBox: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 12,
        borderWidth: 1,
        overflow: 'hidden',
    },
    calendarIcon: {
        marginRight: 12,
    },
    dateContent: {
        flex: 1,
        paddingVertical: 12,
        paddingLeft: 16,
        alignItems: 'flex-start',
    },
    dateLabel: {
        fontSize: 10,
        fontWeight: '500',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    dateValue: {
        fontSize: 14,
        fontWeight: '600',
        marginTop: 2,
    },
});
