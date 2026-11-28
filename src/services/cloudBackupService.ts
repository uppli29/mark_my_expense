import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system/legacy';
import * as Network from 'expo-network';
import * as Sharing from 'expo-sharing';
import Constants from 'expo-constants';
import {
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    setDoc,
    waitForPendingWrites,
    writeBatch,
} from '@react-native-firebase/firestore';
import { getDatabase } from '../database/database';
import { learnRulesFromExistingExpenses } from './categorizerService';
import {
    BACKUP_SCHEMA_VERSION,
    BackupAccountRow,
    BackupBudgetCategoryRow,
    BackupBudgetRow,
    BackupChunkDoc,
    BackupCounts,
    BackupExpenseRow,
    BackupManifest,
    BackupProgress,
    BackupResult,
    BackupSmsHashRow,
    BackupSnapshot,
    BackupTableName,
    LatestBackupMeta,
} from '../types/backup';
import { firebaseAuth, firestoreDb } from './firebase';

const MAX_ROWS_PER_CHUNK = 300;
const MAX_CHUNK_BYTES = 512 * 1024; // 512 KiB conservative limit under Firestore's 1 MiB cap
const WRITE_BATCH_LIMIT = 400; // Firestore max is 500 ops per batch
const NETWORK_TIMEOUT_MS = 25000;
const RETENTION_COUNT = 2;

let isBackupRunning = false;

const getAppVersion = (): string => {
    return Constants.expoConfig?.version ?? '1.0.0';
};

const utf8ByteLength = (value: string): number => {
    if (typeof TextEncoder !== 'undefined') {
        return new TextEncoder().encode(value).length;
    }
    return value.length * 2;
};

const withTimeout = async <T>(
    promise: Promise<T>,
    timeoutMs: number,
    timeoutMessage: string
): Promise<T> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([
            promise,
            new Promise<never>((_, reject) => {
                timer = setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs);
            }),
        ]);
    } finally {
        if (timer) clearTimeout(timer);
    }
};

const ensureOnline = async (): Promise<void> => {
    const state = await Network.getNetworkStateAsync();
    if (!state.isConnected || state.isInternetReachable === false) {
        throw new Error(
            'No internet connection detected. Please connect to the internet and try again.'
        );
    }
};

const requireSignedInUid = (expectedUid?: string): string => {
    const user = firebaseAuth.currentUser;
    if (!user) {
        throw new Error('Your session has expired. Please sign in again.');
    }
    if (expectedUid && user.uid !== expectedUid) {
        throw new Error('Signed-in account changed during backup. Operation aborted.');
    }
    return user.uid;
};

const generateBackupId = (): string => {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const suffix = Math.random().toString(36).slice(2, 8);
    return `${timestamp}_${suffix}`;
};

const buildTableChunks = (
    backupId: string,
    table: BackupTableName,
    rows: Record<string, unknown>[],
    startIndex: number
): BackupChunkDoc[] => {
    if (rows.length === 0) return [];

    const chunks: BackupChunkDoc[] = [];
    let currentRows: Record<string, unknown>[] = [];
    let currentBytes = 2; // "[]"

    const flush = () => {
        if (currentRows.length === 0) return;
        chunks.push({
            backupId,
            chunkIndex: startIndex + chunks.length,
            table,
            rows: currentRows,
            rowCount: currentRows.length,
            byteSize: currentBytes,
        });
        currentRows = [];
        currentBytes = 2;
    };

    for (const row of rows) {
        const serializedRow = JSON.stringify(row);
        const rowBytes = utf8ByteLength(serializedRow) + 1;

        if (rowBytes > MAX_CHUNK_BYTES) {
            throw new Error(
                `A single row in "${table}" exceeds the maximum chunk size limit.`
            );
        }

        const wouldExceedCount = currentRows.length >= MAX_ROWS_PER_CHUNK;
        const wouldExceedBytes =
            currentRows.length > 0 && currentBytes + rowBytes > MAX_CHUNK_BYTES;

        if (wouldExceedCount || wouldExceedBytes) {
            flush();
        }

        currentRows.push(row);
        currentBytes += rowBytes;
    }

    flush();
    return chunks;
};

const chunkSnapshot = (
    backupId: string,
    snapshot: BackupSnapshot
): BackupChunkDoc[] => {
    const tableOrder: BackupTableName[] = [
        'accounts',
        'expenses',
        'budgets',
        'budget_categories',
        'processed_sms_hashes',
    ];

    const allChunks: BackupChunkDoc[] = [];
    for (const table of tableOrder) {
        const rows = snapshot.tables[table] as unknown as Record<string, unknown>[];
        const tableChunks = buildTableChunks(backupId, table, rows, allChunks.length);
        allChunks.push(...tableChunks);
    }
    return allChunks;
};

const deleteBackupDocumentAndChunks = async (
    uid: string,
    backupId: string
): Promise<void> => {
    const chunksRef = collection(firestoreDb, 'users', uid, 'backups', backupId, 'chunks');
    const chunkSnap = await withTimeout(
        getDocs(chunksRef),
        NETWORK_TIMEOUT_MS,
        'Timed out while cleaning up old backup chunks.'
    );

    const chunkDocs = chunkSnap.docs;
    for (let i = 0; i < chunkDocs.length; i += WRITE_BATCH_LIMIT) {
        const batch = writeBatch(firestoreDb);
        const slice = chunkDocs.slice(i, i + WRITE_BATCH_LIMIT);
        for (const chunkDoc of slice) {
            batch.delete(chunkDoc.ref);
        }
        await withTimeout(
            batch.commit(),
            NETWORK_TIMEOUT_MS,
            'Timed out while deleting backup chunks.'
        );
    }

    const backupDocRef = doc(firestoreDb, 'users', uid, 'backups', backupId);
    await withTimeout(
        deleteDoc(backupDocRef),
        NETWORK_TIMEOUT_MS,
        'Timed out while deleting backup manifest.'
    );
};

const cleanupStaleAndOldBackups = async (
    uid: string,
    protectedBackupId?: string
): Promise<void> => {
    const backupsRef = collection(firestoreDb, 'users', uid, 'backups');
    const backupsSnap = await withTimeout(
        getDocs(backupsRef),
        NETWORK_TIMEOUT_MS,
        'Timed out while checking existing cloud backups.'
    );

    const completeBackups: { id: string; createdAt: string }[] = [];

    for (const docSnap of backupsSnap.docs) {
        const data = docSnap.data() as Partial<BackupManifest>;
        if (docSnap.id === protectedBackupId) continue;

        if (data.status !== 'complete') {
            await deleteBackupDocumentAndChunks(uid, docSnap.id);
        } else {
            completeBackups.push({
                id: docSnap.id,
                createdAt: data.createdAt ?? '',
            });
        }
    }

    if (protectedBackupId) {
        completeBackups.push({ id: protectedBackupId, createdAt: new Date().toISOString() });
    }

    completeBackups.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const toDelete = completeBackups.slice(RETENTION_COUNT);
    for (const oldBackup of toDelete) {
        if (oldBackup.id === protectedBackupId) continue;
        await deleteBackupDocumentAndChunks(uid, oldBackup.id);
    }
};

export const cloudBackupService = {
    isBackupInProgress(): boolean {
        return isBackupRunning;
    },

    async readLocalSnapshot(): Promise<BackupSnapshot> {
        const database = await getDatabase();
        let accounts: BackupAccountRow[] = [];
        let expenses: BackupExpenseRow[] = [];
        let budgets: BackupBudgetRow[] = [];
        let budgetCategories: BackupBudgetCategoryRow[] = [];
        let smsHashes: BackupSmsHashRow[] = [];

        await database.withTransactionAsync(async () => {
            accounts = await database.getAllAsync<BackupAccountRow>(
                'SELECT id, name, type, icon, created_at FROM accounts ORDER BY id ASC'
            );
            expenses = await database.getAllAsync<BackupExpenseRow>(
                'SELECT id, account_id, amount, category, description, date, created_at FROM expenses ORDER BY id ASC'
            );
            budgets = await database.getAllAsync<BackupBudgetRow>(
                'SELECT id, title, type, reference_month, created_at FROM budgets ORDER BY id ASC'
            );
            budgetCategories = await database.getAllAsync<BackupBudgetCategoryRow>(
                'SELECT id, budget_id, category, budget_limit FROM budget_categories ORDER BY id ASC'
            );
            smsHashes = await database.getAllAsync<BackupSmsHashRow>(
                'SELECT id, hash, processed_at FROM processed_sms_hashes ORDER BY id ASC'
            );
        });

        this.validateSnapshotIntegrity({
            accounts,
            expenses,
            budgets,
            budget_categories: budgetCategories,
            processed_sms_hashes: smsHashes,
        });

        const counts: BackupCounts = {
            accounts: accounts.length,
            expenses: expenses.length,
            budgets: budgets.length,
            budget_categories: budgetCategories.length,
            processed_sms_hashes: smsHashes.length,
        };

        return {
            schemaVersion: BACKUP_SCHEMA_VERSION,
            createdAt: new Date().toISOString(),
            appVersion: getAppVersion(),
            counts,
            tables: {
                accounts,
                expenses,
                budgets,
                budget_categories: budgetCategories,
                processed_sms_hashes: smsHashes,
            },
        };
    },

    validateSnapshotIntegrity(tables: BackupSnapshot['tables']): void {
        const accountIds = new Set(tables.accounts.map((a) => a.id));
        for (const expense of tables.expenses) {
            if (!accountIds.has(expense.account_id)) {
                throw new Error(
                    `Data integrity error: expense #${expense.id} references missing account #${expense.account_id}.`
                );
            }
        }

        const budgetIds = new Set(tables.budgets.map((b) => b.id));
        for (const item of tables.budget_categories) {
            if (!budgetIds.has(item.budget_id)) {
                throw new Error(
                    `Data integrity error: budget category #${item.id} references missing budget #${item.budget_id}.`
                );
            }
        }
    },

    isSnapshotEmpty(counts: BackupCounts): boolean {
        return (
            counts.accounts === 0 &&
            counts.expenses === 0 &&
            counts.budgets === 0 &&
            counts.budget_categories === 0
        );
    },

    async computeChecksum(snapshot: BackupSnapshot): Promise<string> {
        // Canonicalize object key order because Firestore does not preserve map key ordering.
        const stableStringify = (value: unknown): string => {
            if (value === null || typeof value !== 'object') {
                return JSON.stringify(value);
            }
            if (Array.isArray(value)) {
                return `[${value.map((item) => (item === undefined ? 'null' : stableStringify(item))).join(',')}]`;
            }
            const record = value as Record<string, unknown>;
            const keys = Object.keys(record)
                .filter((k) => record[k] !== undefined)
                .sort();
            const entries = keys.map((k) => `${JSON.stringify(k)}:${stableStringify(record[k])}`);
            return `{${entries.join(',')}}`;
        };

        const payload = stableStringify(snapshot.tables);
        return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, payload);
    },

    async getLatestBackupMeta(uid: string): Promise<LatestBackupMeta | null> {
        const latestRef = doc(firestoreDb, 'users', uid, 'meta', 'latest');
        const snap = await withTimeout(
            getDoc(latestRef),
            NETWORK_TIMEOUT_MS,
            'Timed out while fetching last backup status.'
        );
        if (!snap.exists()) return null;
        return snap.data() as LatestBackupMeta;
    },

    async runManualBackup(
        onProgress?: (progress: BackupProgress) => void
    ): Promise<BackupResult> {
        if (isBackupRunning) {
            throw new Error('A backup is already in progress.');
        }

        isBackupRunning = true;
        const uid = requireSignedInUid();
        const backupId = generateBackupId();
        let manifestCreated = false;

        try {
            onProgress?.({
                step: 'checking',
                message: 'Checking internet connection...',
                completedChunks: 0,
                totalChunks: 0,
            });
            await ensureOnline();
            requireSignedInUid(uid);

            onProgress?.({
                step: 'snapshotting',
                message: 'Reading local database...',
                completedChunks: 0,
                totalChunks: 0,
            });
            const snapshot = await this.readLocalSnapshot();
            const checksum = await this.computeChecksum(snapshot);
            const chunks = chunkSnapshot(backupId, snapshot);

            // Clean up any stale incomplete uploads before starting a new backup.
            await cleanupStaleAndOldBackups(uid);
            requireSignedInUid(uid);

            const manifestRef = doc(firestoreDb, 'users', uid, 'backups', backupId);
            const initialManifest: BackupManifest = {
                backupId,
                status: 'uploading',
                schemaVersion: snapshot.schemaVersion,
                createdAt: snapshot.createdAt,
                completedAt: null,
                appVersion: snapshot.appVersion,
                counts: snapshot.counts,
                chunkCount: chunks.length,
                checksum,
                encryption: 'firebase-managed',
            };

            await withTimeout(
                setDoc(manifestRef, initialManifest),
                NETWORK_TIMEOUT_MS,
                'Timed out while creating backup manifest.'
            );
            manifestCreated = true;

            for (let i = 0; i < chunks.length; i++) {
                requireSignedInUid(uid);
                await ensureOnline();

                const chunk = chunks[i];
                onProgress?.({
                    step: 'uploading',
                    message: `Uploading chunk ${i + 1} of ${chunks.length}...`,
                    completedChunks: i,
                    totalChunks: chunks.length,
                });

                const chunkRef = doc(
                    firestoreDb,
                    'users',
                    uid,
                    'backups',
                    backupId,
                    'chunks',
                    String(chunk.chunkIndex)
                );
                await withTimeout(
                    setDoc(chunkRef, chunk),
                    NETWORK_TIMEOUT_MS,
                    `Timed out while uploading chunk ${i + 1}.`
                );
            }

            onProgress?.({
                step: 'verifying',
                message: 'Confirming server upload...',
                completedChunks: chunks.length,
                totalChunks: chunks.length,
            });

            await withTimeout(
                waitForPendingWrites(firestoreDb),
                NETWORK_TIMEOUT_MS,
                'Backup could not be confirmed by the server before timeout.'
            );
            requireSignedInUid(uid);

            const completedAt = new Date().toISOString();
            const completeManifest: BackupManifest = {
                ...initialManifest,
                status: 'complete',
                completedAt,
            };

            await withTimeout(
                setDoc(manifestRef, completeManifest),
                NETWORK_TIMEOUT_MS,
                'Timed out while finalizing backup.'
            );

            const latestMeta: LatestBackupMeta = {
                backupId,
                completedAt,
                schemaVersion: snapshot.schemaVersion,
                counts: snapshot.counts,
                checksum,
            };
            const latestRef = doc(firestoreDb, 'users', uid, 'meta', 'latest');
            await withTimeout(
                setDoc(latestRef, latestMeta),
                NETWORK_TIMEOUT_MS,
                'Timed out while updating latest backup pointer.'
            );

            await withTimeout(
                waitForPendingWrites(firestoreDb),
                NETWORK_TIMEOUT_MS,
                'Timed out while confirming backup completion.'
            );

            onProgress?.({
                step: 'cleaning',
                message: 'Cleaning up older snapshots...',
                completedChunks: chunks.length,
                totalChunks: chunks.length,
            });
            try {
                await cleanupStaleAndOldBackups(uid, backupId);
            } catch {
                // Non-fatal: new backup is already complete and latest pointer updated.
            }

            return {
                backupId,
                completedAt,
                counts: snapshot.counts,
                chunkCount: chunks.length,
            };
        } catch (error) {
            if (manifestCreated && firebaseAuth.currentUser?.uid === uid) {
                try {
                    await deleteBackupDocumentAndChunks(uid, backupId);
                } catch {
                    // Best-effort cleanup; stale uploads are also cleaned on the next backup.
                }
            }
            throw error instanceof Error
                ? error
                : new Error('Backup failed. Please try again.');
        } finally {
            isBackupRunning = false;
        }
    },

    async deleteAllCloudBackups(uid: string): Promise<void> {
        await ensureOnline();
        const backupsRef = collection(firestoreDb, 'users', uid, 'backups');
        const backupsSnap = await withTimeout(
            getDocs(backupsRef),
            NETWORK_TIMEOUT_MS,
            'Timed out while listing cloud backups for deletion.'
        );

        for (const backupDoc of backupsSnap.docs) {
            await deleteBackupDocumentAndChunks(uid, backupDoc.id);
        }

        const latestRef = doc(firestoreDb, 'users', uid, 'meta', 'latest');
        await withTimeout(
            deleteDoc(latestRef),
            NETWORK_TIMEOUT_MS,
            'Timed out while deleting latest backup metadata.'
        );
    },

    /**
     * Internal importer for round-trip validation and future restore UI.
     * Replaces all local SQLite tables atomically inside one transaction.
     */
    async importSnapshot(snapshot: BackupSnapshot): Promise<void> {
        if (snapshot.schemaVersion !== BACKUP_SCHEMA_VERSION) {
            throw new Error(`Unsupported backup schema version: ${snapshot.schemaVersion}`);
        }
        this.validateSnapshotIntegrity(snapshot.tables);

        const database = await getDatabase();
        await database.withTransactionAsync(async () => {
            await database.execAsync('DELETE FROM budget_categories;');
            await database.execAsync('DELETE FROM budgets;');
            await database.execAsync('DELETE FROM expenses;');
            await database.execAsync('DELETE FROM accounts;');
            await database.execAsync('DELETE FROM processed_sms_hashes;');

            for (const acc of snapshot.tables.accounts) {
                await database.runAsync(
                    'INSERT INTO accounts (id, name, type, icon, created_at) VALUES (?, ?, ?, ?, ?)',
                    [acc.id, acc.name, acc.type, acc.icon, acc.created_at]
                );
            }

            for (const exp of snapshot.tables.expenses) {
                await database.runAsync(
                    'INSERT INTO expenses (id, account_id, amount, category, description, date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                    [
                        exp.id,
                        exp.account_id,
                        exp.amount,
                        exp.category,
                        exp.description,
                        exp.date,
                        exp.created_at,
                    ]
                );
            }

            for (const budget of snapshot.tables.budgets) {
                await database.runAsync(
                    'INSERT INTO budgets (id, title, type, reference_month, created_at) VALUES (?, ?, ?, ?, ?)',
                    [
                        budget.id,
                        budget.title,
                        budget.type,
                        budget.reference_month,
                        budget.created_at,
                    ]
                );
            }

            for (const cat of snapshot.tables.budget_categories) {
                await database.runAsync(
                    'INSERT INTO budget_categories (id, budget_id, category, budget_limit) VALUES (?, ?, ?, ?)',
                    [cat.id, cat.budget_id, cat.category, cat.budget_limit]
                );
            }

            for (const sms of snapshot.tables.processed_sms_hashes) {
                await database.runAsync(
                    'INSERT INTO processed_sms_hashes (id, hash, processed_at) VALUES (?, ?, ?)',
                    [sms.id, sms.hash, sms.processed_at]
                );
            }
        });

        await learnRulesFromExistingExpenses();
    },

    async downloadLatestBackupSnapshot(
        onProgress?: (progress: BackupProgress) => void
    ): Promise<{ snapshot: BackupSnapshot; manifest: BackupManifest }> {
        const uid = requireSignedInUid();
        onProgress?.({
            step: 'checking',
            message: 'Checking internet connection...',
            completedChunks: 0,
            totalChunks: 0,
        });
        await ensureOnline();

        onProgress?.({
            step: 'downloading',
            message: 'Fetching latest backup metadata...',
            completedChunks: 0,
            totalChunks: 0,
        });

        const latestMeta = await this.getLatestBackupMeta(uid);
        if (!latestMeta) {
            throw new Error('No cloud backup found for this account.');
        }

        const manifestRef = doc(firestoreDb, 'users', uid, 'backups', latestMeta.backupId);
        const manifestSnap = await withTimeout(
            getDoc(manifestRef),
            NETWORK_TIMEOUT_MS,
            'Timed out while fetching backup manifest.'
        );
        if (!manifestSnap.exists()) {
            throw new Error('Latest backup manifest is missing.');
        }

        const manifest = manifestSnap.data() as BackupManifest;
        if (manifest.status !== 'complete') {
            throw new Error('Latest backup is incomplete and cannot be restored.');
        }
        if (manifest.schemaVersion !== BACKUP_SCHEMA_VERSION) {
            throw new Error(`Unsupported backup schema version: ${manifest.schemaVersion}`);
        }

        const chunksRef = collection(
            firestoreDb,
            'users',
            uid,
            'backups',
            latestMeta.backupId,
            'chunks'
        );
        const chunksSnap = await withTimeout(
            getDocs(chunksRef),
            NETWORK_TIMEOUT_MS,
            'Timed out while downloading backup chunks.'
        );

        const chunkDocs: BackupChunkDoc[] = chunksSnap.docs
            .map((d: { data: () => unknown }) => d.data() as BackupChunkDoc)
            .sort((a: BackupChunkDoc, b: BackupChunkDoc) => a.chunkIndex - b.chunkIndex);

        if (chunkDocs.length !== manifest.chunkCount) {
            throw new Error(
                `Backup appears incomplete (${chunkDocs.length} of ${manifest.chunkCount} chunks found).`
            );
        }

        onProgress?.({
            step: 'verifying',
            message: 'Verifying backup integrity...',
            completedChunks: chunkDocs.length,
            totalChunks: manifest.chunkCount,
        });

        const tables: BackupSnapshot['tables'] = {
            accounts: [],
            expenses: [],
            budgets: [],
            budget_categories: [],
            processed_sms_hashes: [],
        };

        for (const chunk of chunkDocs) {
            switch (chunk.table) {
                case 'accounts':
                    tables.accounts.push(...(chunk.rows as unknown as BackupAccountRow[]));
                    break;
                case 'expenses':
                    tables.expenses.push(...(chunk.rows as unknown as BackupExpenseRow[]));
                    break;
                case 'budgets':
                    tables.budgets.push(...(chunk.rows as unknown as BackupBudgetRow[]));
                    break;
                case 'budget_categories':
                    tables.budget_categories.push(
                        ...(chunk.rows as unknown as BackupBudgetCategoryRow[])
                    );
                    break;
                case 'processed_sms_hashes':
                    tables.processed_sms_hashes.push(
                        ...(chunk.rows as unknown as BackupSmsHashRow[])
                    );
                    break;
            }
        }

        const snapshot: BackupSnapshot = {
            schemaVersion: manifest.schemaVersion,
            createdAt: manifest.createdAt,
            appVersion: manifest.appVersion,
            counts: manifest.counts,
            tables,
        };

        const computedChecksum = await this.computeChecksum(snapshot);
        if (computedChecksum !== manifest.checksum) {
            throw new Error('Backup checksum verification failed. Data may be corrupted.');
        }

        this.validateSnapshotIntegrity(snapshot.tables);

        return { snapshot, manifest };
    },

    async restoreFromCloudBackup(
        onProgress?: (progress: BackupProgress) => void
    ): Promise<BackupResult> {
        if (isBackupRunning) {
            throw new Error('A backup or restore operation is already in progress.');
        }

        isBackupRunning = true;
        try {
            const { snapshot, manifest } = await this.downloadLatestBackupSnapshot(onProgress);

            onProgress?.({
                step: 'restoring',
                message: 'Restoring local database...',
                completedChunks: manifest.chunkCount,
                totalChunks: manifest.chunkCount,
            });

            await this.importSnapshot(snapshot);

            return {
                backupId: manifest.backupId,
                completedAt: manifest.completedAt ?? manifest.createdAt,
                counts: snapshot.counts,
                chunkCount: manifest.chunkCount,
            };
        } finally {
            isBackupRunning = false;
        }
    },

    async exportLatestBackupJson(
        onProgress?: (progress: BackupProgress) => void
    ): Promise<void> {
        if (isBackupRunning) {
            throw new Error('A backup or restore operation is already in progress.');
        }

        isBackupRunning = true;
        try {
            const { snapshot, manifest } = await this.downloadLatestBackupSnapshot(onProgress);
            const filename = `mark-my-expense-backup-${manifest.backupId}.json`;
            const fileUri = `${FileSystem.cacheDirectory ?? FileSystem.documentDirectory}${filename}`;

            await FileSystem.writeAsStringAsync(
                fileUri,
                JSON.stringify({ manifest, snapshot }, null, 2),
                { encoding: FileSystem.EncodingType.UTF8 }
            );

            const canShare = await Sharing.isAvailableAsync();
            if (!canShare) {
                throw new Error('File sharing is not available on this device.');
            }

            await Sharing.shareAsync(fileUri, {
                mimeType: 'application/json',
                dialogTitle: 'Save Cloud Backup JSON',
                UTI: 'public.json',
            });
        } finally {
            isBackupRunning = false;
        }
    },
};
