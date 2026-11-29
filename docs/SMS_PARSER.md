# Developer Guide: SMS Parser & Auto-Categorization

This guide explains how Android SMS parsing and merchant auto-categorization work in **Mark My Expense**.

---

## Architecture Overview

SMS ingestion is split across three files:

1. **`src/services/smsListenerService.ts`**
   * Manages Android SMS permissions (`READ_SMS`, `RECEIVE_SMS` configured via `plugins/withSmsListener.js`).
   * Scans the Android SMS inbox (`scanSMSInbox`) using the configured scan duration (`today`, `3months`, `thisYear`, `allTime`) stored in `AsyncStorage`.
   * Deduplicates messages using SHA-256 hashes stored in the `processed_sms_hashes` SQLite table.
   * Emits `SMS_EXPENSE_ADDED_EVENT` via `DeviceEventEmitter` so `DashboardScreen` refreshes automatically.

2. **`src/services/smsParser.ts`**
   * Identifies supported bank sender IDs and parses debit/credit transaction details (amount, account/card name, merchant/description, and date).
   * Currently supports: **HDFC**, **ICICI**, **SBI**, **Canara Bank**, **IOB**, and **Indian Bank**.

3. **`src/services/categorizerService.ts`**
   * Maintains learned merchant-to-category rules in the `merchant_rules` SQLite table.
   * When a user edits an expense's category (or imports CSV / initializes on first run), `learnMerchantRule` / `learnRulesFromExistingExpenses` saves the merchant keyword mapping.
   * Parsed SMS transactions default to `"others"` unless a learned merchant rule matches.

---

## Adding Support for a New Bank

1. Update `src/services/smsParser.ts` with the bank's sender ID patterns and message regexes (amount, account/card identifier, merchant extraction).
2. Add or map the bank's icon in `src/utils/bankIcons.ts` (`BANK_ICON_OPTIONS` and `getBankIcon`) so newly auto-created accounts display the right logo.
3. Trigger a manual **Sync SMS** from the Dashboard header on Android to verify parsing and deduplication.
