# Project Context: Mark My Expense

Use this document as background when discussing or planning a new implementation in this repository. Treat the source code as authoritative when it differs from this summary or the older documentation.

## What the app does

Mark My Expense is an offline-first personal expense tracker built with React Native, Expo, and TypeScript. It stores accounts, expenses, and budgets in a local SQLite database. The current app includes a dashboard, expense history and filters, account management with CSV import/export, budgets, settings and notifications, manual Android SMS inbox scanning, and an Android monthly-spend home-screen widget.

There is no backend or cloud synchronization in the current implementation. Most app data stays on the device.

## Stack and entry points

- Expo SDK 54, React Native 0.81, React 19, TypeScript 5.9.
- Bottom-tab navigation from React Navigation 7.
- SQLite via `expo-sqlite`.
- Notifications via `expo-notifications`.
- Android SMS scanning via `react-native-get-sms-android`.
- Android widget via `react-native-android-widget`.
- `index.ts` registers the Expo root component and widget task handler.
- `App.tsx` initializes the database and services, loads Inter fonts, provides theme context, handles the `markmyexpense://` deep link, and mounts navigation.

## Main structure

- `src/screens/`: `DashboardScreen`, `ExpensesScreen`, `AccountsScreen`, `BudgetScreen`, `SettingsScreen`.
- `src/components/`: reusable expense, account, budget, chart, picker, modal, and theme UI.
- `src/database/`: SQLite schema, connection initialization, and repositories for expenses, accounts, and budgets.
- `src/services/`: notification scheduling and SMS parsing/scanning.
- `src/utils/`: date/currency helpers, CSV conversion, bank icon mapping, and widget cache/update helpers.
- `src/constants/`: category definitions and light/dark theme palettes.
- `src/widgets/`: monthly spend widget and Android widget task handler.
- `src/types/index.ts`: shared TypeScript models.
- `docs/`: architecture, SMS parser, and widget documentation.

Navigation currently exposes five tabs: Dashboard, Expenses, Budgets, Accounts, and Settings.

## Data model

SQLite is initialized in `src/database/database.ts`; table definitions are in `src/database/schema.ts`.

- `accounts`: `id`, `name`, `type` (`bank` or `card`), optional `icon`, `created_at`.
- `expenses`: `id`, `account_id`, `amount`, `category`, optional `description`, `date`, `created_at`; account deletion cascades to expenses.
- `budgets`: `id`, `title`, `type` (`monthly`, `yearly`, `one_time`), optional `reference_month`, `created_at`.
- `budget_categories`: `id`, `budget_id`, `category`, `budget_limit`; budget deletion cascades to its category rows.
- `processed_sms_hashes`: created by database initialization for duplicate SMS prevention (`hash`, `processed_at`).

Repositories are the normal data access layer. Screens and components use these repositories for queries and mutations. Be mindful of existing SQLite migration behavior when changing schemas: `initDatabase()` currently uses additive `ALTER TABLE` attempts for older account and budget columns.

## Important implementation flows

- **Expenses:** Dashboard and Expenses screens load repository data; `AddExpenseModal` creates or edits expenses; `ExpenseListItem` supports row actions. Data refresh is generally triggered by screen callbacks/focus effects.
- **Accounts and CSV:** `AccountsScreen` manages accounts and uses `csvUtils.ts` plus Expo document picker, filesystem, and sharing APIs to import/export expenses.
- **Budgets:** `BudgetScreen` uses the budget repository and budget create/detail components. Budget progress is calculated against expenses by the repository.
- **SMS:** SMS support is Android-specific. The app requests permissions and offers manual inbox scans; parsing lives in `src/services/smsParser.ts`. Parsed SMS can create expenses and prevent duplicates using stored message hashes. The old real-time listener functions are deprecated no-op stubs; manual scanning is the active flow.
- **Notifications:** `notificationService.ts` schedules daily reminders and weekly summaries; Settings controls schedules and offers test actions. App startup invokes the service initialization/scheduling flow.
- **Widget:** Dashboard monthly total is cached and used to refresh the Android widget. The widget's quick-add deep link is handled in `App.tsx` and consumed by Dashboard.
- **Theme:** `ThemeProvider` and `useTheme()` provide colors and theme controls to the UI.

## Product and platform constraints

- Offline/local-first behavior is a core assumption. New cloud-dependent features would require a separate sync/backend design.
- Android-only capabilities include SMS inbox access and the home-screen widget. Keep platform guards and provide sensible behavior on iOS/web.
- Expo Go is insufficient for native SMS/widget functionality; use a native development or production build for those flows.
- Currency formatting is INR (`en-IN`), and dates use local date parts in SQL conversion to avoid timezone shifts.
- Categories are predefined in `src/constants/categories.ts`; stored expenses and budgets refer to category IDs.
- Account icons are resolved through `src/utils/bankIcons.ts`, which maps icon keys to bundled bank image assets.

## Source of truth and documentation caveats

Some docs may lag behind the code. For example, `docs/ARCHITECTURE.md` predates the current Budget screen and SMS/widget additions in places, and `docs/SMS_PARSER.md` describes a registry-based parser layout that does not match the current single-file `src/services/smsParser.ts` implementation. Verify details in the actual source before relying on those docs.

## Guidance for proposing a new implementation

Before designing a change, identify the relevant screen/component, repository or service, and any affected schema or native configuration. Preserve existing offline behavior unless the request explicitly changes it. For database changes, include migration/backward-compatibility handling. For native or platform-specific features, account for Android/iOS/web differences and Expo build requirements. Keep types in `src/types/` when shared, and update docs when a change materially alters architecture or setup.

The repository currently has only basic npm scripts for starting Expo and launching Android/iOS/web; it does not define test, lint, or typecheck scripts in `package.json`.
