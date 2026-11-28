import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Modal,
    Alert,
    ActivityIndicator,
    SafeAreaView,
    ScrollView,
    Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTheme } from '../context/ThemeContext';
import { getCardSurfaceStyle } from '../constants/theme';
import { accountRepository } from '../database/repositories/accountRepository';
import { expenseRepository } from '../database/repositories/expenseRepository';
import { exportToCSV, parseCSV, mapCategoryNameToId } from '../utils/csvUtils';
import { formatDate } from '../utils/dateUtils';
import { learnRulesFromExistingExpenses } from '../services/categorizerService';

export const CsvDataSection: React.FC = () => {
    const { colors, isDark } = useTheme();
    const [showExportModal, setShowExportModal] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [isImporting, setIsImporting] = useState(false);

    const [exportStartDate, setExportStartDate] = useState(
        new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    );
    const [exportEndDate, setExportEndDate] = useState(new Date());
    const [showStartPicker, setShowStartPicker] = useState(false);
    const [showEndPicker, setShowEndPicker] = useState(false);
    const [selectedPreset, setSelectedPreset] = useState<string>('thisMonth');

    const datePresets = [
        { key: 'thisMonth', label: 'This Month' },
        { key: 'last3Months', label: 'Last 3 Months' },
        { key: 'thisYear', label: 'This Year' },
        { key: 'lastYear', label: 'Last Year' },
        { key: 'allTime', label: 'All Time' },
        { key: 'custom', label: 'Custom' },
    ];

    const applyPreset = (preset: string) => {
        const now = new Date();
        let start: Date;
        let end: Date = new Date();

        switch (preset) {
            case 'thisMonth':
                start = new Date(now.getFullYear(), now.getMonth(), 1);
                break;
            case 'last3Months':
                start = new Date(now.getFullYear(), now.getMonth() - 2, 1);
                break;
            case 'thisYear':
                start = new Date(now.getFullYear(), 0, 1);
                break;
            case 'lastYear':
                start = new Date(now.getFullYear() - 1, 0, 1);
                end = new Date(now.getFullYear() - 1, 11, 31);
                break;
            case 'allTime':
                start = new Date(2000, 0, 1);
                break;
            default:
                setSelectedPreset('custom');
                return;
        }

        setExportStartDate(start);
        setExportEndDate(end);
        setSelectedPreset(preset);
    };

    const handleExport = async () => {
        setIsExporting(true);
        try {
            const expenses = await expenseRepository.getByDateRange(exportStartDate, exportEndDate);

            if (expenses.length === 0) {
                Alert.alert('No Data', 'No expenses found in the selected date range');
                setIsExporting(false);
                return;
            }

            const csvContent = exportToCSV(expenses);
            const fileName = `expenses_${formatDate(exportStartDate).replace(/\s/g, '_')}_to_${formatDate(exportEndDate).replace(/\s/g, '_')}.csv`;

            if (Platform.OS === 'android') {
                const permissions = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();

                if (permissions.granted) {
                    try {
                        const uri = await FileSystem.StorageAccessFramework.createFileAsync(
                            permissions.directoryUri,
                            fileName,
                            'text/csv'
                        );
                        await FileSystem.writeAsStringAsync(uri, csvContent, {
                            encoding: FileSystem.EncodingType.UTF8,
                        });
                        Alert.alert('Success', `Exported ${expenses.length} expenses successfully`);
                    } catch (e) {
                        console.error('Export save error', e);
                        Alert.alert('Error', 'Failed to save export file');
                    }
                }
            } else {
                const filePath = `${FileSystem.cacheDirectory}${fileName}`;
                await FileSystem.writeAsStringAsync(filePath, csvContent, {
                    encoding: FileSystem.EncodingType.UTF8,
                });

                if (await Sharing.isAvailableAsync()) {
                    await Sharing.shareAsync(filePath, {
                        mimeType: 'text/csv',
                        dialogTitle: 'Export Expenses',
                        UTI: 'public.comma-separated-values-text',
                    });
                } else {
                    Alert.alert('Success', `Exported ${expenses.length} expenses to ${fileName}`);
                }
            }

            setShowExportModal(false);
        } catch (error) {
            console.error('Export error:', error);
            Alert.alert('Error', 'Failed to export expenses');
        } finally {
            setIsExporting(false);
        }
    };

    const handleImport = async () => {
        setIsImporting(true);
        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: ['text/csv', 'text/comma-separated-values', 'application/csv', '*/*'],
                copyToCacheDirectory: true,
            });

            if (result.canceled) {
                setIsImporting(false);
                return;
            }

            const file = result.assets[0];
            if (!file.name?.toLowerCase().endsWith('.csv')) {
                Alert.alert('Invalid File', 'Please select a CSV file (.csv extension)');
                setIsImporting(false);
                return;
            }

            const content = await FileSystem.readAsStringAsync(file.uri);
            const parsedRows = parseCSV(content);

            const expensesToCreate: Array<{
                accountId: number;
                amount: number;
                category: string;
                date: string;
                description?: string;
            }> = [];

            const missingAccounts: string[] = [];
            const createdAccounts: string[] = [];

            for (const row of parsedRows) {
                if (row.account === '' || row.account === null) {
                    continue;
                }

                let account = await accountRepository.getByName(row.account);

                if (!account) {
                    try {
                        const newAccountId = await accountRepository.create(row.account, 'bank');
                        account = await accountRepository.getById(newAccountId);
                        if (account && !createdAccounts.includes(row.account)) {
                            createdAccounts.push(row.account);
                        }
                    } catch (createError) {
                        if (!missingAccounts.includes(row.account)) {
                            missingAccounts.push(row.account);
                        }
                        continue;
                    }
                }

                if (!account) {
                    if (!missingAccounts.includes(row.account)) {
                        missingAccounts.push(row.account);
                    }
                    continue;
                }

                expensesToCreate.push({
                    accountId: account.id,
                    amount: row.amount,
                    category: mapCategoryNameToId(row.category),
                    date: row.date,
                    description: row.description,
                });
            }

            if (expensesToCreate.length === 0) {
                const msg =
                    missingAccounts.length > 0
                        ? `No expenses imported. Failed to create accounts: ${missingAccounts.join(', ')}`
                        : 'No valid expenses found in CSV';
                Alert.alert('Import Failed', msg);
                setIsImporting(false);
                return;
            }

            const insertedCount = await expenseRepository.bulkCreate(expensesToCreate);
            if (insertedCount > 0) {
                await learnRulesFromExistingExpenses();
            }

            let successMsg = `Successfully imported ${insertedCount} expenses`;
            if (createdAccounts.length > 0) {
                successMsg += `\n\nAuto-created accounts: ${createdAccounts.join(', ')}`;
            }
            if (missingAccounts.length > 0) {
                successMsg += `\n\nSkipped rows with failed accounts: ${missingAccounts.join(', ')}`;
            }

            Alert.alert('Import Complete', successMsg);
        } catch (error) {
            console.error('Import error:', error);
            const errorMessage = error instanceof Error ? error.message : 'Failed to import expenses';
            Alert.alert('Import Failed', errorMessage);
        } finally {
            setIsImporting(false);
        }
    };

    const handleDownloadSampleCSV = async () => {
        try {
            const sampleCSV = `Account,Category,Amount,Date,Description
"HDFC Savings","Food & Dining",250.00,2024-01-15,"Lunch at restaurant"
"ICICI Credit Card","Shopping",1500.00,2024-01-16,"Online shopping"
"SBI Account","Transportation",100.00,2024-01-17,"Cab fare"
"HDFC Savings","Groceries",800.00,2024-01-18,"Weekly groceries"
"ICICI Credit Card","Entertainment",350.00,2024-01-19,"Movie tickets"`;

            const fileName = 'sample_expenses_template.csv';

            if (Platform.OS === 'android') {
                const permissions = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();

                if (permissions.granted) {
                    try {
                        const uri = await FileSystem.StorageAccessFramework.createFileAsync(
                            permissions.directoryUri,
                            fileName,
                            'text/csv'
                        );
                        await FileSystem.writeAsStringAsync(uri, sampleCSV, {
                            encoding: FileSystem.EncodingType.UTF8,
                        });
                        Alert.alert('Success', 'Sample CSV saved successfully');
                    } catch (e) {
                        Alert.alert('Error', 'Failed to save file');
                    }
                }
            } else {
                const filePath = `${FileSystem.cacheDirectory}${fileName}`;
                await FileSystem.writeAsStringAsync(filePath, sampleCSV, {
                    encoding: FileSystem.EncodingType.UTF8,
                });

                if (await Sharing.isAvailableAsync()) {
                    await Sharing.shareAsync(filePath, {
                        mimeType: 'text/csv',
                        dialogTitle: 'Download Sample CSV Template',
                        UTI: 'public.comma-separated-values-text',
                    });
                } else {
                    Alert.alert('Error', 'Sharing is not available on this device');
                }
            }
        } catch (error) {
            Alert.alert('Error', 'Failed to create sample CSV');
        }
    };

    const cardSurface = getCardSurfaceStyle(colors, isDark);

    return (
        <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>CSV Data</Text>
            <View style={[styles.card, cardSurface]}>
                <TouchableOpacity
                    style={styles.row}
                    onPress={() => setShowExportModal(true)}
                    disabled={isExporting}
                >
                    <View style={[styles.iconBox, { backgroundColor: colors.primary + '20' }]}>
                        <Ionicons name="download-outline" size={20} color={colors.primary} />
                    </View>
                    <View style={styles.textBlock}>
                        <Text style={[styles.label, { color: colors.text }]}>Export to CSV</Text>
                        <Text style={[styles.description, { color: colors.textMuted }]}>
                            Save expenses for a custom date range
                        </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </TouchableOpacity>

                <View style={[styles.divider, { backgroundColor: colors.border }]} />

                <TouchableOpacity
                    style={styles.row}
                    onPress={handleImport}
                    disabled={isImporting}
                >
                    <View style={[styles.iconBox, { backgroundColor: colors.success + '20' }]}>
                        <Ionicons name="folder-open-outline" size={20} color={colors.success} />
                    </View>
                    <View style={styles.textBlock}>
                        <Text style={[styles.label, { color: colors.text }]}>Import from CSV</Text>
                        <Text style={[styles.description, { color: colors.textMuted }]}>
                            Bulk import expenses from a spreadsheet
                        </Text>
                    </View>
                    {isImporting ? (
                        <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                    )}
                </TouchableOpacity>

                <View style={[styles.divider, { backgroundColor: colors.border }]} />

                <TouchableOpacity style={styles.row} onPress={handleDownloadSampleCSV}>
                    <View style={[styles.iconBox, { backgroundColor: colors.surfaceVariant }]}>
                        <Ionicons name="document-text-outline" size={20} color={colors.textSecondary} />
                    </View>
                    <View style={styles.textBlock}>
                        <Text style={[styles.label, { color: colors.text }]}>Sample CSV Template</Text>
                        <Text style={[styles.description, { color: colors.textMuted }]}>
                            Download the expected column format
                        </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </TouchableOpacity>
            </View>

            {/* Export Date Range Modal */}
            <Modal
                visible={showExportModal}
                transparent
                animationType="slide"
                onRequestClose={() => setShowExportModal(false)}
            >
                <View style={styles.modalOverlay}>
                    <SafeAreaView style={[styles.modalContent, { backgroundColor: colors.background }]}>
                        <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
                            <Text style={[styles.modalTitle, { color: colors.text }]}>Export Expenses</Text>
                            <TouchableOpacity onPress={() => setShowExportModal(false)}>
                                <Ionicons name="close" size={24} color={colors.text} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
                            <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Quick Presets</Text>
                            <View style={styles.presetsGrid}>
                                {datePresets.map((preset) => (
                                    <TouchableOpacity
                                        key={preset.key}
                                        style={[
                                            styles.presetChip,
                                            {
                                                backgroundColor:
                                                    selectedPreset === preset.key ? colors.primary : colors.surface,
                                                borderColor:
                                                    selectedPreset === preset.key ? colors.primary : colors.border,
                                            },
                                        ]}
                                        onPress={() => applyPreset(preset.key)}
                                    >
                                        <Text
                                            style={[
                                                styles.presetChipText,
                                                {
                                                    color:
                                                        selectedPreset === preset.key ? '#FFFFFF' : colors.text,
                                                },
                                            ]}
                                        >
                                            {preset.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            <Text style={[styles.inputLabel, { color: colors.textSecondary, marginTop: 16 }]}>
                                Date Range
                            </Text>
                            <View style={styles.dateRow}>
                                <TouchableOpacity
                                    style={[
                                        styles.dateBox,
                                        { backgroundColor: colors.surface, borderColor: colors.border },
                                    ]}
                                    onPress={() => {
                                        setSelectedPreset('custom');
                                        setShowStartPicker(true);
                                    }}
                                >
                                    <Text style={[styles.dateBoxLabel, { color: colors.textMuted }]}>From</Text>
                                    <Text style={[styles.dateBoxValue, { color: colors.text }]}>
                                        {formatDate(exportStartDate)}
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[
                                        styles.dateBox,
                                        { backgroundColor: colors.surface, borderColor: colors.border },
                                    ]}
                                    onPress={() => {
                                        setSelectedPreset('custom');
                                        setShowEndPicker(true);
                                    }}
                                >
                                    <Text style={[styles.dateBoxLabel, { color: colors.textMuted }]}>To</Text>
                                    <Text style={[styles.dateBoxValue, { color: colors.text }]}>
                                        {formatDate(exportEndDate)}
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            {showStartPicker && (
                                <DateTimePicker
                                    value={exportStartDate}
                                    mode="date"
                                    display="default"
                                    maximumDate={exportEndDate}
                                    onChange={(_e, date) => {
                                        setShowStartPicker(false);
                                        if (date) setExportStartDate(date);
                                    }}
                                />
                            )}

                            {showEndPicker && (
                                <DateTimePicker
                                    value={exportEndDate}
                                    mode="date"
                                    display="default"
                                    minimumDate={exportStartDate}
                                    maximumDate={new Date()}
                                    onChange={(_e, date) => {
                                        setShowEndPicker(false);
                                        if (date) setExportEndDate(date);
                                    }}
                                />
                            )}
                        </ScrollView>

                        <View style={styles.modalFooter}>
                            <TouchableOpacity
                                style={[styles.submitButton, { backgroundColor: colors.primary }]}
                                onPress={handleExport}
                                disabled={isExporting}
                            >
                                {isExporting ? (
                                    <ActivityIndicator size="small" color="#FFFFFF" />
                                ) : (
                                    <>
                                        <Ionicons name="download-outline" size={20} color="#FFFFFF" />
                                        <Text style={styles.submitButtonText}>Export CSV</Text>
                                    </>
                                )}
                            </TouchableOpacity>
                        </View>
                    </SafeAreaView>
                </View>
            </Modal>
        </View>
    );
};

const styles = StyleSheet.create({
    section: {
        marginTop: 20,
        paddingHorizontal: 16,
    },
    sectionTitle: {
        fontSize: 15,
        fontWeight: '600',
        marginBottom: 10,
        marginLeft: 4,
    },
    card: {
        borderRadius: 16,
        overflow: 'hidden',
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
    },
    iconBox: {
        width: 40,
        height: 40,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 14,
    },
    textBlock: {
        flex: 1,
    },
    label: {
        fontSize: 15,
        fontWeight: '600',
        marginBottom: 2,
    },
    description: {
        fontSize: 12,
    },
    divider: {
        height: 1,
        marginHorizontal: 16,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'flex-end',
    },
    modalContent: {
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        maxHeight: '80%',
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
    inputLabel: {
        fontSize: 12,
        fontWeight: '600',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginBottom: 10,
    },
    presetsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    presetChip: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        borderWidth: 1,
    },
    presetChipText: {
        fontSize: 13,
        fontWeight: '600',
    },
    dateRow: {
        flexDirection: 'row',
        gap: 12,
    },
    dateBox: {
        flex: 1,
        padding: 14,
        borderRadius: 12,
        borderWidth: 1,
    },
    dateBoxLabel: {
        fontSize: 11,
        fontWeight: '600',
        textTransform: 'uppercase',
        marginBottom: 4,
    },
    dateBoxValue: {
        fontSize: 14,
        fontWeight: '600',
    },
    modalFooter: {
        padding: 20,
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
