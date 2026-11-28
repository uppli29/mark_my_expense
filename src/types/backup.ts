export const BACKUP_SCHEMA_VERSION = 1;

export type BackupStatus = 'uploading' | 'complete' | 'failed';

export type BackupTableName =
    | 'accounts'
    | 'expenses'
    | 'budgets'
    | 'budget_categories'
    | 'processed_sms_hashes';

export interface BackupAccountRow {
    id: number;
    name: string;
    type: 'bank' | 'card';
    icon: string | null;
    created_at: string;
}

export interface BackupExpenseRow {
    id: number;
    account_id: number;
    amount: number;
    category: string;
    description: string | null;
    date: string;
    created_at: string;
}

export interface BackupBudgetRow {
    id: number;
    title: string;
    type: 'monthly' | 'yearly' | 'one_time';
    reference_month: string | null;
    created_at: string;
}

export interface BackupBudgetCategoryRow {
    id: number;
    budget_id: number;
    category: string;
    budget_limit: number;
}

export interface BackupSmsHashRow {
    id: number;
    hash: string;
    processed_at: string;
}

export interface BackupCounts {
    accounts: number;
    expenses: number;
    budgets: number;
    budget_categories: number;
    processed_sms_hashes: number;
}

export interface BackupTables {
    accounts: BackupAccountRow[];
    expenses: BackupExpenseRow[];
    budgets: BackupBudgetRow[];
    budget_categories: BackupBudgetCategoryRow[];
    processed_sms_hashes: BackupSmsHashRow[];
}

export interface BackupSnapshot {
    schemaVersion: number;
    createdAt: string;
    appVersion: string;
    counts: BackupCounts;
    tables: BackupTables;
}

export interface BackupManifest {
    backupId: string;
    status: BackupStatus;
    schemaVersion: number;
    createdAt: string;
    completedAt: string | null;
    appVersion: string;
    counts: BackupCounts;
    chunkCount: number;
    checksum: string;
    encryption: 'firebase-managed';
}

export interface BackupChunkDoc {
    backupId: string;
    chunkIndex: number;
    table: BackupTableName;
    rows: Record<string, unknown>[];
    rowCount: number;
    byteSize: number;
}

export interface LatestBackupMeta {
    backupId: string;
    completedAt: string;
    schemaVersion: number;
    counts: BackupCounts;
    checksum: string;
}

export interface BackupProgress {
    step:
        | 'checking'
        | 'snapshotting'
        | 'uploading'
        | 'verifying'
        | 'cleaning'
        | 'downloading'
        | 'restoring';
    message: string;
    completedChunks: number;
    totalChunks: number;
}

export interface BackupResult {
    backupId: string;
    completedAt: string;
    counts: BackupCounts;
    chunkCount: number;
}
