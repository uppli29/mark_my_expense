# Mark My Expense - Architecture Guide

This document provides an overview of the application's architecture, database schema, component structure, and data flow.

---

## 1. Application Overview

Mark My Expense is an offline-first React Native (Expo SDK 54) application following a layered architecture:

```mermaid
graph TD
    subgraph UI Layer
        A[Screens] --> B[Components & Modals]
        B --> C[ThemeContext]
    end

    subgraph Business Layer
        D[Repositories] --> E[Services]
    end

    subgraph Data & Cloud Layer
        F[(SQLite Database)]
        G[(Cloud Firestore - Optional Backup)]
    end

    A --> D
    D --> F
    E --> D
    E --> G
```

| Layer | Purpose | Location |
|-------|---------|----------|
| **UI Layer** | Screens, modals, charts, skeletons, navigation | `src/screens/`, `src/components/`, `src/navigation/` |
| **Business Layer** | Repositories, SMS parser, categorizer, app lock, notifications, cloud backup | `src/database/repositories/`, `src/services/` |
| **Data Layer** | SQLite schema, initialization, migrations, `clearAllData` | `src/database/` |

---

## 2. Database Schema

SQLite (`expense_tracker.db`) is initialized in `src/database/database.ts` with schemas in `src/database/schema.ts`. Foreign keys are enabled (`PRAGMA foreign_keys = ON`).

```mermaid
erDiagram
    ACCOUNTS ||--o{ EXPENSES : "has many"
    BUDGETS ||--o{ BUDGET_CATEGORIES : "has many"

    ACCOUNTS {
        INTEGER id PK
        TEXT name
        TEXT type "bank | card"
        TEXT icon "Optional icon key"
        DATETIME created_at
    }

    EXPENSES {
        INTEGER id PK
        INTEGER account_id FK
        REAL amount
        TEXT category
        TEXT description
        DATE date
        DATETIME created_at
    }

    BUDGETS {
        INTEGER id PK
        TEXT title
        TEXT type "monthly | yearly | one_time"
        TEXT reference_month "YYYY-MM for one_time"
        DATETIME created_at
    }

    BUDGET_CATEGORIES {
        INTEGER id PK
        INTEGER budget_id FK
        TEXT category
        REAL budget_limit
    }

    PROCESSED_SMS_HASHES {
        INTEGER id PK
        TEXT hash UK
        TEXT processed_at
    }

    MERCHANT_RULES {
        TEXT merchant_key PK
        TEXT category
        TEXT updated_at
    }
```

### Indexes
```sql
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date);
CREATE INDEX IF NOT EXISTS idx_expenses_account ON expenses(account_id);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category);
CREATE INDEX IF NOT EXISTS idx_sms_hash ON processed_sms_hashes(hash);
```

---

## 3. Navigation & Component Architecture

`App.tsx` wraps the app in `SafeAreaProvider` and `ThemeProvider`, loads `Inter` fonts, initializes SQLite + services, handles `markmyexpense://` deep links, and renders `AppLockOverlay` when locked.

```mermaid
graph TD
    App[App.tsx] --> SafeAreaProvider
    SafeAreaProvider --> ThemeProvider
    ThemeProvider --> AppContent
    AppContent --> NavigationContainer
    AppContent --> AppLockOverlay

    NavigationContainer --> AppNavigator[AppNavigator - 5 Tabs]
    AppNavigator --> Dashboard[DashboardScreen]
    AppNavigator --> Expenses[ExpensesScreen]
    AppNavigator --> Budget[BudgetScreen]
    AppNavigator --> Accounts[AccountsScreen]
    AppNavigator --> Settings[SettingsScreen]
```

### Key Components

| Component | Location | Purpose |
|-----------|----------|---------|
| `ScreenHeader` | `src/components/ScreenHeader.tsx` | Safe-area-aware screen header with optional subtitle & right action |
| `AddExpenseModal` | `src/components/AddExpenseModal.tsx` | Add/edit expense modal with wrapped category/account chips, searchable 3-col category grid, and quick date chips |
| `ExpenseListItem` | `src/components/ExpenseListItem.tsx` | Swipe-to-delete and multi-select expense row |
| `ExpensePieChart` | `src/components/ExpensePieChart.tsx` | Horizontal bar breakdown by category |
| `SpendingGraph` | `src/components/SpendingGraph.tsx` | Interactive 6-month trend line chart (tap dot to inspect) |
| `DateRangePicker` | `src/components/DateRangePicker.tsx` | Date range selector with presets (`This Month`, `Last Month`, `7 Days`, `Last 3 Months`, `All Time`) |
| `BudgetCard` | `src/components/BudgetCard.tsx` | Budget progress card with remaining/over indicator |
| `BudgetDetailModal` | `src/components/BudgetDetailModal.tsx` | Per-category budget breakdown modal |
| `AddBudgetModal` | `src/components/AddBudgetModal.tsx` | Create/edit budget and category limits |
| `AccountExpensesModal` | `src/components/AccountExpensesModal.tsx` | Per-account monthly expense drill-down |
| `CloudBackupSection` | `src/components/CloudBackupSection.tsx` | Google Sign-In, manual Firestore backup/restore & JSON export |
| `CsvDataSection` | `src/components/CsvDataSection.tsx` | CSV export, import, and sample template download |
| `AppLockOverlay` | `src/components/AppLockOverlay.tsx` | Fullscreen lock overlay using `appLockService` |
| `SkeletonLoader` | `src/components/SkeletonLoader.tsx` | `DashboardSkeleton` and `ListSkeleton` loading placeholders |

---

## 4. Screen Workflows

* **DashboardScreen**: Displays the Hero Monthly Spend card (total, daily average, month-over-month comparison, stacked category bar), Accounts monthly carousel, Recent Expenses, header **Sync SMS** pill (Android), and floating `+` button.
* **ExpensesScreen**: Defaults to **This Month**. Features a **`Transactions` | `Analytics`** segmented toggle, search input, reactive filter chips (Date, Account, Category, Clear), date-grouped `SectionList` with daily subtotals, swipe-to-delete with `LayoutAnimation`, multi-select bulk delete, and floating `+` button.
* **BudgetScreen**: Shows an overall **Budgeted / Spent / Left** summary card, list of `BudgetCard`s, and `BudgetDetailModal` / `AddBudgetModal`.
* **AccountsScreen**: Lists accounts with monthly spend & transaction counts, unified Add/Edit/Merge modal, and `AccountExpensesModal` drill-down.
* **SettingsScreen**: Grouped into **Appearance** (`System` / `Light` / `Dark`), **Security** (App Lock), **Cloud Backup**, **CSV Data**, **Notifications**, **SMS Sync** (Android), **Danger Zone** (Erase All Data), and **About & Privacy**.

---

## 5. Services

| Service | Location | Responsibility |
|---------|----------|----------------|
| `appLockService` | `src/services/appLockService.ts` | Device biometric / PIN / pattern lock via `expo-local-authentication` |
| `authService` | `src/services/authService.ts` | Google Sign-In & Firebase Auth state |
| `cloudBackupService` | `src/services/cloudBackupService.ts` | Chunked Firestore backup, restore & JSON export |
| `smsListenerService` | `src/services/smsListenerService.ts` | Android SMS permissions, inbox scan & scan duration settings |
| `smsParser` | `src/services/smsParser.ts` | Bank SMS transaction parsing (HDFC, ICICI, SBI, Canara, IOB, Indian Bank) |
| `categorizerService` | `src/services/categorizerService.ts` | Learns and applies merchant-to-category rules |
| `notificationService` | `src/services/notificationService.ts` | Daily 9 PM reminder & Sunday 9 PM weekly summary |
