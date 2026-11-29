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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../constants/theme';
import { CATEGORIES } from '../constants/categories';
import { Budget, BudgetCategory } from '../types';

interface Props {
    visible: boolean;
    onClose: () => void;
    onSubmit: (data: {
        title: string;
        type: 'monthly' | 'yearly' | 'one_time';
        categories: { category: string; limit: number }[];
    }) => void;
    onDelete?: () => void;
    budget?: Budget | null;
    existingLimits?: BudgetCategory[];
}

export const AddBudgetModal: React.FC<Props> = ({
    visible,
    onClose,
    onSubmit,
    onDelete,
    budget,
    existingLimits,
}) => {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();
    const [title, setTitle] = useState('');
    const [type, setType] = useState<'monthly' | 'yearly' | 'one_time'>('monthly');
    const [categoryLimits, setCategoryLimits] = useState<Record<string, string>>({});

    useEffect(() => {
        if (budget && existingLimits) {
            setTitle(budget.title);
            setType(budget.type);
            const limits: Record<string, string> = {};
            existingLimits.forEach((cl) => {
                limits[cl.category] = cl.budget_limit.toString();
            });
            setCategoryLimits(limits);
        } else {
            setTitle('');
            setType('monthly');
            setCategoryLimits({});
        }
    }, [budget, existingLimits, visible]);

    const handleSubmit = () => {
        if (!title.trim()) {
            Alert.alert('Error', 'Please enter a budget title.');
            return;
        }

        const categories = Object.entries(categoryLimits)
            .filter(([_, val]) => val && parseFloat(val) > 0)
            .map(([cat, val]) => ({ category: cat, limit: parseFloat(val) }));

        if (categories.length === 0) {
            Alert.alert('Error', 'Please add a limit for at least one category.');
            return;
        }

        onSubmit({ title: title.trim(), type, categories });
        onClose();
    };

    const handleDelete = () => {
        Alert.alert(
            'Delete Budget',
            'Are you sure you want to delete this budget?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: () => {
                        onDelete?.();
                        onClose();
                    },
                },
            ]
        );
    };

    const updateLimit = (categoryId: string, value: string) => {
        // Only allow numbers and decimal point
        const sanitized = value.replace(/[^0-9.]/g, '');
        setCategoryLimits((prev) => ({ ...prev, [categoryId]: sanitized }));
    };

    return (
        <Modal visible={visible} animationType="slide" transparent>
            <KeyboardAvoidingView
                style={styles.modalOverlay}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <View
                    style={[
                        styles.modalContent,
                        {
                            backgroundColor: colors.background,
                            paddingBottom: Math.max(insets.bottom, 12),
                        },
                    ]}
                >
                    {/* Header */}
                    <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
                        <TouchableOpacity onPress={onClose}>
                            <Ionicons name="close" size={24} color={colors.text} />
                        </TouchableOpacity>
                        <Text style={[styles.modalTitle, { color: colors.text }]}>
                            {budget ? 'Edit Budget' : 'New Budget'}
                        </Text>
                        <TouchableOpacity onPress={handleSubmit}>
                            <Text style={[styles.saveText, { color: colors.primary }]}>Save</Text>
                        </TouchableOpacity>
                    </View>

                    <ScrollView
                        style={styles.formScroll}
                        showsVerticalScrollIndicator={false}
                        keyboardShouldPersistTaps="handled"
                    >
                        {/* Title Input */}
                        <Text style={[styles.label, { color: colors.textSecondary }]}>Title</Text>
                        <TextInput
                            style={[
                                styles.textInput,
                                {
                                    backgroundColor: colors.surfaceVariant,
                                    color: colors.text,
                                    borderColor: colors.border,
                                },
                            ]}
                            value={title}
                            onChangeText={setTitle}
                            placeholder="e.g. Monthly Home Budget"
                            placeholderTextColor={colors.textMuted}
                        />

                        <Text style={[styles.label, { color: colors.textSecondary }]}>Type</Text>
                        <View style={styles.typeRow}>
                            {(['monthly', 'yearly', 'one_time'] as const).map((t) => {
                                const label = t === 'monthly' ? 'Monthly' : t === 'yearly' ? 'Yearly' : 'One Time';
                                const icon = t === 'monthly' ? 'calendar-outline' : t === 'yearly' ? 'calendar' : 'time-outline';
                                return (
                                    <TouchableOpacity
                                        key={t}
                                        style={[
                                            styles.typeButton,
                                            {
                                                backgroundColor:
                                                    type === t ? colors.primary : colors.surfaceVariant,
                                                borderColor: type === t ? colors.primary : colors.border,
                                            },
                                        ]}
                                        onPress={() => setType(t)}
                                    >
                                        <Ionicons
                                            name={icon as any}
                                            size={18}
                                            color={type === t ? '#FFFFFF' : colors.textSecondary}
                                        />
                                        <Text
                                            style={[
                                                styles.typeText,
                                                {
                                                    color: type === t ? '#FFFFFF' : colors.textSecondary,
                                                },
                                            ]}
                                        >
                                            {label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {type === 'one_time' && (
                            <View style={[styles.infoBox, { backgroundColor: colors.primary + '10', borderColor: colors.primary + '30' }]}>
                                <Ionicons name="information-circle-outline" size={18} color={colors.primary} />
                                <Text style={[styles.infoText, { color: colors.textSecondary }]}>
                                    This budget will only track expenses for the current month and won't roll over to subsequent months.
                                </Text>
                            </View>
                        )}

                        {/* Category Limits */}
                        <Text style={[styles.label, { color: colors.textSecondary }]}>
                            Category Limits
                        </Text>
                        <Text style={[styles.hint, { color: colors.textMuted }]}>
                            Set a spending limit for each category you want to track
                        </Text>

                        {CATEGORIES.map((cat) => (
                            <View
                                key={cat.id}
                                style={[
                                    styles.categoryRow,
                                    { borderBottomColor: colors.border },
                                ]}
                            >
                                <View style={styles.categoryInfo}>
                                    <View
                                        style={[
                                            styles.categoryIcon,
                                            { backgroundColor: cat.color + '20' },
                                        ]}
                                    >
                                        <Ionicons
                                            name={cat.icon as any}
                                            size={18}
                                            color={cat.color}
                                        />
                                    </View>
                                    <Text
                                        style={[styles.categoryName, { color: colors.text }]}
                                        numberOfLines={1}
                                    >
                                        {cat.name}
                                    </Text>
                                </View>
                                <TextInput
                                    style={[
                                        styles.limitInput,
                                        {
                                            backgroundColor: colors.surfaceVariant,
                                            color: colors.text,
                                            borderColor: categoryLimits[cat.id]
                                                ? colors.primary
                                                : colors.border,
                                        },
                                    ]}
                                    value={categoryLimits[cat.id] || ''}
                                    onChangeText={(val) => updateLimit(cat.id, val)}
                                    placeholder="0"
                                    placeholderTextColor={colors.textMuted}
                                    keyboardType="numeric"
                                />
                            </View>
                        ))}

                        {/* Delete Button */}
                        {budget && onDelete && (
                            <TouchableOpacity
                                style={[styles.deleteButton, { borderColor: colors.error }]}
                                onPress={handleDelete}
                            >
                                <Ionicons name="trash-outline" size={18} color={colors.error} />
                                <Text style={[styles.deleteText, { color: colors.error }]}>
                                    Delete Budget
                                </Text>
                            </TouchableOpacity>
                        )}

                        <View style={{ height: 40 }} />
                    </ScrollView>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
};

const styles = StyleSheet.create({
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'flex-end',
    },
    modalContent: {
        height: '92%',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingHorizontal: 20,
        paddingTop: 16,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingBottom: 14,
        borderBottomWidth: 1,
        marginBottom: 16,
    },
    modalTitle: {
        fontSize: 18,
        fontFamily: FONTS.bold,
    },
    saveText: {
        fontSize: 16,
        fontFamily: FONTS.semiBold,
    },
    formScroll: {
        flex: 1,
    },
    label: {
        fontSize: 12,
        fontFamily: FONTS.semiBold,
        marginBottom: 8,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    hint: {
        fontSize: 12,
        fontFamily: FONTS.regular,
        marginBottom: 12,
        marginTop: -4,
    },
    textInput: {
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        fontSize: 16,
        fontFamily: FONTS.regular,
        borderWidth: 1,
        marginBottom: 20,
    },
    typeRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 16,
        flexWrap: 'wrap',
    },
    typeButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
        paddingHorizontal: 12,
        borderRadius: 12,
        borderWidth: 1,
        gap: 6,
        minWidth: '30%',
        flex: 1,
    },
    typeText: {
        fontSize: 13,
        fontFamily: FONTS.semiBold,
    },
    infoBox: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        padding: 12,
        borderRadius: 10,
        borderWidth: 1,
        gap: 8,
        marginBottom: 16,
    },
    infoText: {
        fontSize: 12,
        fontFamily: FONTS.regular,
        lineHeight: 18,
        flex: 1,
    },
    categoryRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    categoryInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        marginRight: 12,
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
        fontSize: 14,
        fontFamily: FONTS.medium,
        flex: 1,
    },
    limitInput: {
        width: 100,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 15,
        fontFamily: FONTS.semiBold,
        fontVariant: ['tabular-nums'],
        textAlign: 'right',
        borderWidth: 1,
    },
    deleteButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 14,
        borderRadius: 12,
        borderWidth: 1,
        marginTop: 24,
        gap: 8,
    },
    deleteText: {
        fontSize: 15,
        fontFamily: FONTS.semiBold,
    },
});
