# Mark My Expense

An offline-first mobile expense tracking application built with React Native and Expo. Track daily expenses, manage bank accounts and cards, set budgets, scan transaction SMS on Android, and optionally back up or restore your data using Firebase.

## 🚀 Features

### Core Features
- **Dashboard Overview**: Interactive weekly and monthly expense charts with quick-add support
- **Spending Trends & Breakdown**: 6-month spending trend line graph and category breakdown bar chart
- **Expense Management**: Add, edit, swipe-to-delete, multi-select delete, and filter by date range, account, or category
- **Budgets**: Monthly, yearly, and one-time budgets with per-category limits and progress tracking
- **Account Handling**: Manage bank accounts and cards with custom bank icons
- **Smart SMS Tracking (Android)**: Parse bank transaction SMS and auto-learn merchant categorization rules
- **Android Home-Screen Widget**: Monthly spend widget via `react-native-android-widget`
- **Offline-First Storage**: All primary data is stored locally on-device using SQLite

### Security, Backup & Settings
- **☁️ Cloud Backup & Restore**: Optional manual backup and restore via Firebase Auth (Google Sign-In) and Cloud Firestore, plus local JSON snapshot export/import
- **🔒 App Lock**: Biometric / device passcode lock (`expo-local-authentication`) on launch and when returning from background
- **📊 CSV Import / Export**: Export filtered expenses to CSV, import from CSV, or download a sample template from Settings
- **🔔 Push Notifications**: Daily reminders (9 PM) and weekly summaries (Sundays 9 PM)
- **🌓 Dark/Light Mode**: Full theming support based on system preferences or user choice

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
├── src/
│   ├── components/        # Reusable UI components
│   │   ├── AccountCard.tsx
│   │   ├── AccountExpensesModal.tsx
│   │   ├── AccountPicker.tsx
│   │   ├── AddBudgetModal.tsx
│   │   ├── AddExpenseModal.tsx
│   │   ├── AppLockOverlay.tsx      # Biometric/passcode lock overlay
│   │   ├── BudgetCard.tsx
│   │   ├── BudgetDetailModal.tsx
│   │   ├── CategoryFilter.tsx      # Dropdown category filter
│   │   ├── CategoryPicker.tsx
│   │   ├── CloudBackupSection.tsx  # Cloud backup/restore UI
│   │   ├── CsvDataSection.tsx      # CSV import/export UI
│   │   ├── DateRangePicker.tsx
│   │   ├── ExpenseListItem.tsx
│   │   ├── ExpensePieChart.tsx     # Horizontal category bar chart
│   │   ├── ScreenHeader.tsx        # Shared screen header
│   │   ├── SpendingGraph.tsx       # 6-month trend line chart
│   │   └── ThemeToggle.tsx
│   ├── constants/
│   │   ├── categories.ts           # Expense categories
│   │   └── theme.ts                # Light & dark color palettes
│   ├── context/
│   │   └── ThemeContext.tsx        # Dark/Light mode provider
│   ├── database/
│   │   ├── database.ts             # SQLite connection & migrations
│   │   ├── schema.ts               # Table definitions
│   │   └── repositories/
│   │       ├── accountRepository.ts
│   │       ├── budgetRepository.ts
│   │       └── expenseRepository.ts
│   ├── navigation/
│   │   └── AppNavigator.tsx        # 5-tab bottom navigation
│   ├── screens/
│   │   ├── DashboardScreen.tsx     # Home with charts & quick actions
│   │   ├── ExpensesScreen.tsx      # Expense list, filters & multi-select
│   │   ├── BudgetScreen.tsx        # Budget tracking & management
│   │   ├── AccountsScreen.tsx      # Account management
│   │   └── SettingsScreen.tsx      # Cloud backup, CSV, App Lock & notifications
│   ├── services/
│   │   ├── appLockService.ts       # Device authentication wrapper
│   │   ├── authService.ts          # Google Sign-In & Firebase Auth
│   │   ├── categorizerService.ts   # Merchant-to-category rule learning
│   │   ├── cloudBackupService.ts   # Firestore chunked backup & restore
│   │   ├── firebase.ts             # Firebase app/auth/firestore instances
│   │   ├── notificationService.ts  # Push notification logic
│   │   ├── smsListenerService.ts   # Android SMS inbox scanning
│   │   └── smsParser.ts            # Bank SMS transaction parser
│   ├── types/
│   │   ├── backup.ts               # Cloud backup types
│   │   └── index.ts                # Core TypeScript interfaces
│   ├── utils/
│   │   ├── bankIcons.ts            # Bank logo mappings
│   │   ├── csvUtils.ts             # Import/Export utilities
│   │   ├── dateUtils.ts            # Date formatting helpers
│   │   └── widgetStorage.tsx       # Android widget cache helpers
│   └── widgets/
│       ├── MonthlySpendWidget.tsx  # Android home-screen widget UI
│       └── widget-task-handler.tsx # Widget update handler
├── plugins/
│   └── withSmsListener.js          # Expo config plugin for SMS permissions
├── docs/                           # Architecture, SMS parser & widget docs
├── App.tsx                         # Entry point, app lock & service init
├── app.json                        # Expo configuration
├── firebase.json                   # Firebase project configuration
├── firestore.rules                 # Firestore security rules
├── firestore.indexes.json          # Firestore indexes
└── package.json                    # Dependencies
```

## ⚙️ Setup & Installation

### Prerequisites
1. **Node.js** v18+ - [Download](https://nodejs.org/)
2. **Android Studio / Xcode** (required for native builds using `@react-native-firebase/*`, SMS, and widget modules)

### Quick Start

```bash
# Clone and install
git clone <repository_url>
cd mark_my_expense
npm install
```

### Firebase Setup (`google-services.json`)

`google-services.json` is intentionally excluded from Git (via `.gitignore`) so API keys and Firebase credentials are not committed. When setting up the repository on a new machine, obtain `google-services.json` using one of these methods:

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

3. **EAS Build / CI**:
   - Store `google-services.json` as an EAS file secret (`eas secret:create`) so cloud builds inject it automatically without committing it to Git.

> **Google Sign-In on a new machine:** For Android debug builds, add your machine's debug keystore SHA-1 fingerprint in Firebase Console → **Project settings → Your apps → Add fingerprint** (or share the same debug keystore), otherwise Google Sign-In will fail on debug builds.

### Running Locally

```bash
# Start Metro bundler
npm start

# Run native Android dev build
npm run android

# Run native iOS dev build (macOS)
npm run ios
```

> **Note:** Native modules (`@react-native-firebase/*`, `react-native-get-sms-android`, `react-native-android-widget`) require a custom development build (`npx expo run:android` / EAS dev client) rather than Expo Go.

## 📲 Building for Production

```bash
# Install EAS CLI
npm install -g eas-cli

# Login to Expo
eas login

# Build Android APK
eas build -p android --profile preview

# Build iOS (requires macOS)
eas build -p ios --profile preview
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
- **[Architecture Guide](./docs/ARCHITECTURE.md)** - Database schema, component diagrams, data flow
- **[SMS Parser Guide](./docs/SMS_PARSER.md)** - Android SMS parsing details
- **[Widget Guide](./docs/WIDGET.md)** - Android monthly spend widget details
- **[Cloud Backup Design](./cloud-backup-design.md)** - Cloud backup architecture and Firestore design

## 🔔 Notifications

The app includes scheduled push notifications:
- **Daily Reminder** (9 PM): Reminder to log expenses
- **Weekly Summary** (Sunday 9 PM): Weekly spending summary

Manage notifications in **Settings → Notifications**.

## 📊 Data Management & Backup

- **Cloud Backup & Restore**: Sign in with Google in **Settings → Cloud Backup** to back up or restore SQLite tables to Firestore, or export/import a local JSON backup snapshot.
- **CSV Export / Import**: Export expenses to CSV (filtered by date range) or import from CSV in **Settings → Data Management**.
- **Erase**: Delete all local data (**Settings → Danger Zone**).

## 📄 License

MIT License - See LICENSE file for details.
