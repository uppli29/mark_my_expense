# Mark My Expense

An offline-first mobile expense tracking application built with React Native and Expo. Track daily expenses, manage bank accounts and cards, set budgets, scan transaction SMS on Android, lock the app with your device credentials, and optionally back up or restore your data using Firebase.

## 🚀 Features

### Core Features
- **Dashboard Overview**: Hero monthly spend card with daily average, month-over-month comparison, stacked category summary, accounts spend carousel, recent expenses, and Sync SMS action (Android)
- **Expenses & Analytics**: Date-grouped transaction list with daily subtotals, search, reactive filter chips (This Month, Last Month, 7 Days, Last 3 Months, All Time, Account, Category, Clear), swipe-to-delete, multi-select bulk delete, and an interactive 6-month trend & category breakdown view
- **Budgets**: Monthly, yearly, and one-time budgets with an overall Budgeted / Spent / Left summary and per-category limits
- **Account Handling**: Manage bank accounts and cards with custom bank icons, monthly spend summaries, and per-account expense drill-down
- **Smart SMS Tracking (Android)**: Parse bank transaction SMS and auto-learn merchant categorization rules
- **Android Home-Screen Widget**: Monthly spend widget with quick-add deep link via `react-native-android-widget`
- **Offline-First Storage**: All primary data is stored locally on-device using SQLite

### Security, Backup & Settings
- **🔒 App Lock**: Biometric / device pattern / PIN / password lock (`expo-local-authentication`) on launch and when returning from background
- **☁️ Cloud Backup & Restore**: Optional manual backup and restore via Firebase Auth (Google Sign-In) and Cloud Firestore, plus local JSON snapshot export
- **📊 CSV Import / Export**: Export filtered expenses to CSV, import from CSV, or download a sample template from **Settings → CSV Data**
- **🔔 Push Notifications**: Daily reminders (9 PM) and weekly summaries (Sundays 9 PM)
- **🌓 Appearance**: System, Light, or Dark mode persisted across sessions

## 🛠️ Technology Stack

| Technology | Purpose |
|------------|---------|
| [React Native](https://reactnative.dev/) (0.81) | Cross-platform mobile framework |
| [Expo](https://expo.dev/) (SDK 54) | Development platform & build tools |
| [TypeScript](https://www.typescriptlang.org/) | Type-safe JavaScript |
| [Expo SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/) | Local database storage |
| [React Navigation 7](https://reactnavigation.org/) | Bottom-tab navigation |
| [React Native Firebase](https://rnfirebase.io/) & Google Sign-In | Optional cloud backup & auth |
| [Expo Local Authentication](https://docs.expo.dev/versions/latest/sdk/local-authentication/) | Biometric / device passcode app lock |
| [Expo Notifications](https://docs.expo.dev/versions/latest/sdk/notifications/) | Scheduled push notifications |
| [react-native-android-widget](https://saleksovski.github.io/react-native-android-widget/) | Android home-screen widget |
| [Ionicons](https://icons.expo.fyi/) & [Inter Font](https://fonts.google.com/specimen/Inter) | Icons & typography |

## 📂 Project Structure

```
mark_my_expense/
├── .github/
│   └── workflows/
│       └── eas-build.yml          # On-demand GitHub Actions EAS Android build
├── src/
│   ├── components/                # Reusable UI components & modals
│   │   ├── AccountCard.tsx
│   │   ├── AccountExpensesModal.tsx
│   │   ├── AddBudgetModal.tsx
│   │   ├── AddExpenseModal.tsx    # Wrapped category/account chips + 3-col category grid
│   │   ├── AppLockOverlay.tsx     # Biometric/passcode lock overlay
│   │   ├── BudgetCard.tsx
│   │   ├── BudgetDetailModal.tsx
│   │   ├── CloudBackupSection.tsx # Cloud backup/restore UI
│   │   ├── CsvDataSection.tsx     # CSV import/export UI
│   │   ├── DateRangePicker.tsx    # Date range & presets modal content
│   │   ├── ExpenseListItem.tsx
│   │   ├── ExpensePieChart.tsx    # Horizontal category bar breakdown
│   │   ├── ScreenHeader.tsx       # Safe-area shared screen header
│   │   ├── SkeletonLoader.tsx     # Pulsing skeleton placeholders
│   │   └── SpendingGraph.tsx      # Interactive 6-month trend line chart
│   ├── constants/
│   │   ├── categories.ts          # Expense categories
│   │   └── theme.ts               # Light/dark palettes, card tokens & FONTS
│   ├── context/
│   │   └── ThemeContext.tsx       # System / Light / Dark mode provider
│   ├── database/
│   │   ├── database.ts            # SQLite connection, migrations & clearAllData
│   │   ├── schema.ts              # Core table definitions
│   │   └── repositories/
│   │       ├── accountRepository.ts
│   │       ├── budgetRepository.ts
│   │       └── expenseRepository.ts
│   ├── navigation/
│   │   └── AppNavigator.tsx       # 5-tab bottom navigation
│   ├── screens/
│   │   ├── DashboardScreen.tsx    # Home hero summary, accounts & recent expenses
│   │   ├── ExpensesScreen.tsx     # Grouped list, filters, analytics & multi-select
│   │   ├── BudgetScreen.tsx       # Budget summary & category limit tracking
│   │   ├── AccountsScreen.tsx     # Account management & monthly spend
│   │   └── SettingsScreen.tsx     # Appearance, App Lock, backup, CSV & SMS sync
│   ├── services/
│   │   ├── appLockService.ts      # Device authentication wrapper
│   │   ├── authService.ts         # Google Sign-In & Firebase Auth
│   │   ├── categorizerService.ts  # Merchant-to-category rule learning
│   │   ├── cloudBackupService.ts  # Firestore chunked backup & restore
│   │   ├── firebase.ts            # Firebase app/auth/firestore instances
│   │   ├── notificationService.ts # Push notification logic
│   │   ├── smsListenerService.ts  # Android SMS inbox scanning
│   │   └── smsParser.ts           # Bank SMS transaction parser
│   ├── types/
│   │   ├── backup.ts              # Cloud backup types
│   │   └── index.ts               # Core TypeScript interfaces
│   ├── utils/
│   │   ├── bankIcons.ts           # Bank logo mappings
│   │   ├── csvUtils.ts            # Import/Export utilities
│   │   ├── dateUtils.ts           # Date & currency formatting helpers
│   │   ├── haptics.ts             # Tactile vibration helper
│   │   └── widgetStorage.tsx      # Android widget cache helpers
│   └── widgets/
│       ├── MonthlySpendWidget.tsx # Android home-screen widget UI
│       └── widget-task-handler.tsx # Widget update handler
├── plugins/
│   └── withSmsListener.js         # Expo config plugin for SMS permissions
├── docs/                          # Architecture, SMS parser & widget docs
├── App.tsx                        # Entry point, SafeArea, app lock & service init
├── app.json                       # Expo configuration
├── eas.json                       # EAS build profiles
├── firebase.json                  # Firebase project configuration
├── firestore.rules                # Firestore security rules
├── firestore.indexes.json         # Firestore indexes
└── package.json                   # Dependencies
```

## ⚙️ Setup & Installation

### Prerequisites
1. **Node.js** v18+ (Node 24 recommended for EAS builds) - [Download](https://nodejs.org/)
2. **Android Studio / Xcode** (required for native builds using `@react-native-firebase/*`, `expo-local-authentication`, SMS, and widget modules)

### Quick Start

```bash
# Clone and install
git clone <repository_url>
cd mark_my_expense
npm install
```

### Firebase Setup (`google-services.json`)

`google-services.json` is excluded from Git (via `.gitignore`) so API keys and Firebase credentials are not committed. When setting up the repository on a new machine, obtain `google-services.json` using one of these methods:

1. **Firebase Console (Easiest)**:
   - Open the [Firebase Console](https://console.firebase.google.com/) and select your project (`mark-my-expense-b1398`).
   - Go to **Project settings** (gear icon) → **General** → **Your apps**.
   - Select the Android app (`com.zenitsu29.expense_tracker_mobile`).
   - Click **Download `google-services.json`** and place it in the project root (`./google-services.json`, matching `android.googleServicesFile` in `app.json`).

2. **Firebase CLI**:
   ```bash
   firebase login
   firebase apps:sdkconfig android -p mark-my-expense-b1398 > google-services.json
   ```

3. **GitHub Actions On-Demand EAS Build**:
   - Add `EXPO_TOKEN` and `GOOGLE_SERVICES_JSON` as repository secrets in **GitHub → Settings → Secrets and variables → Actions**.
   - Trigger builds anytime from **GitHub → Actions → EAS Android Build → Run workflow** (`preview` or `production`).

> **Google Sign-In on a new machine:** For Android debug builds, add your machine's debug keystore SHA-1 fingerprint under **Firebase Console → Project settings → Your apps → Add fingerprint**, otherwise Google Sign-In will fail on debug builds.

### Running Locally

```bash
# Start Metro bundler
npm start

# Run native Android dev build
npm run android

# Run native iOS dev build (macOS)
npm run ios
```

> **Note:** Native modules (`@react-native-firebase/*`, `expo-local-authentication`, `react-native-get-sms-android`, `react-native-android-widget`) require a custom development build (`npx expo run:android` / EAS build) rather than Expo Go.

## 📲 Building for Production

```bash
# Build Android APK locally via EAS CLI
npx eas-cli build -p android --profile preview

# Build production Android binary
npx eas-cli build -p android --profile production

# Or trigger on-demand in GitHub Actions → EAS Android Build → Run workflow
```

## 📝 Scripts

| Script | Description |
|--------|-------------|
| `npm start` | Start Expo development server |
| `npm run android` | Build and run on Android |
| `npm run ios` | Build and run on iOS |
| `npm run web` | Start in web browser |

## 📖 Documentation

For detailed documentation, see:
- **[Installation Guide](./INSTALL.md)** - Step-by-step setup, Firebase config, and troubleshooting
- **[Architecture Guide](./docs/ARCHITECTURE.md)** - Database schema, component diagrams, and data flow
- **[SMS Parser Guide](./docs/SMS_PARSER.md)** - Android SMS parsing and merchant rule learning
- **[Widget Guide](./docs/WIDGET.md)** - Android monthly spend widget details

## 🔔 Notifications

The app includes scheduled push notifications:
- **Daily Reminder** (9 PM): Reminder to log expenses
- **Weekly Summary** (Sunday 9 PM): Weekly spending summary

Manage notifications in **Settings → Notifications**.

## 📊 Data Management & Backup

- **Cloud Backup & Restore**: Sign in with Google in **Settings → Cloud Backup** to back up or restore SQLite tables to Firestore, or export a local JSON backup snapshot.
- **CSV Export / Import**: Export expenses to CSV (filtered by date range) or import from CSV in **Settings → CSV Data**.
- **Erase**: Delete all local data (**Settings → Danger Zone**).

## 📄 License

MIT License - See LICENSE file for details.
