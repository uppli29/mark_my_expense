import React from 'react';
import {
    View,
    Text,
    StyleSheet,
    Modal,
    TouchableOpacity,
    FlatList,
    Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../constants/theme';
import { AccountSummary, ExpenseWithAccount } from '../types';
import { ExpenseListItem } from './ExpenseListItem';
import { ListSkeleton } from './SkeletonLoader';
import { formatCurrency } from '../utils/dateUtils';
import { getBankIcon } from '../utils/bankIcons';

interface AccountExpensesModalProps {
    visible: boolean;
    onClose: () => void;
    account: AccountSummary | null;
    expenses: ExpenseWithAccount[];
    onExpensePress: (expense: ExpenseWithAccount) => void;
    loading?: boolean;
}

export const AccountExpensesModal: React.FC<AccountExpensesModalProps> = ({
    visible,
    onClose,
    account,
    expenses,
    onExpensePress,
    loading = false,
}) => {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();

    if (!account) return null;

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={onClose}
        >
            <View style={[styles.container, { backgroundColor: colors.background }]}>
                {/* Header */}
                <View
                    style={[
                        styles.header,
                        {
                            backgroundColor: colors.surface,
                            borderBottomColor: colors.border,
                            paddingTop: Math.max(insets.top, 16) + 4,
                        },
                    ]}
                >
                    <View style={styles.headerTopRow}>
                        <View style={styles.accountInfo}>
                            <View
                                style={[
                                    styles.iconContainer,
                                    { backgroundColor: colors.surfaceVariant, borderColor: colors.border },
                                ]}
                            >
                                <Image
                                    source={getBankIcon(account.account_name, account.icon)}
                                    style={styles.bankIcon}
                                    resizeMode="contain"
                                />
                            </View>
                            <View>
                                <Text style={[styles.accountName, { color: colors.text }]}>
                                    {account.account_name}
                                </Text>
                                <Text style={[styles.subtitle, { color: colors.textMuted }]}>
                                    This Month
                                </Text>
                            </View>
                        </View>
                        <TouchableOpacity
                            style={[styles.closeButton, { backgroundColor: colors.surfaceVariant }]}
                            onPress={onClose}
                        >
                            <Ionicons name="close" size={22} color={colors.text} />
                        </TouchableOpacity>
                    </View>
                    <View style={styles.amountContainer}>
                        <Text style={[styles.totalLabel, { color: colors.textMuted }]}>Total Spent</Text>
                        <Text style={[styles.totalAmount, { color: colors.primary }]}>
                            {formatCurrency(account.total)}
                        </Text>
                    </View>
                </View>

                {/* Content */}
                {loading ? (
                    <ListSkeleton count={4} />
                ) : (
                    <FlatList
                        data={expenses}
                        keyExtractor={(item) => item.id.toString()}
                        renderItem={({ item }) => (
                            <ExpenseListItem
                                expense={item}
                                onPress={() => onExpensePress(item)}
                            />
                        )}
                        contentContainerStyle={styles.listContent}
                        showsVerticalScrollIndicator={false}
                        ListEmptyComponent={
                            <View style={styles.centerContent}>
                                <Ionicons name="receipt-outline" size={40} color={colors.textMuted} />
                                <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                                    No expenses found for this month
                                </Text>
                            </View>
                        }
                    />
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
        paddingHorizontal: 20,
        paddingBottom: 18,
        borderBottomWidth: 1,
    },
    headerTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 14,
    },
    accountInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    iconContainer: {
        width: 46,
        height: 46,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
    },
    bankIcon: {
        width: 28,
        height: 28,
    },
    accountName: {
        fontSize: 18,
        fontFamily: FONTS.bold,
    },
    subtitle: {
        fontSize: 13,
        fontFamily: FONTS.medium,
    },
    amountContainer: {
        marginTop: 2,
    },
    totalLabel: {
        fontSize: 12,
        fontFamily: FONTS.medium,
        marginBottom: 2,
    },
    totalAmount: {
        fontSize: 28,
        fontFamily: FONTS.bold,
        fontVariant: ['tabular-nums'],
    },
    closeButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        justifyContent: 'center',
        alignItems: 'center',
    },
    listContent: {
        paddingVertical: 14,
        paddingBottom: 40,
    },
    centerContent: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: 60,
        gap: 10,
    },
    emptyText: {
        fontSize: 14,
        fontFamily: FONTS.medium,
    },
});
