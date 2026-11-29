# Mark My Expense - Installation Guide

## Quick Start

### Prerequisites

1. **Node.js** (v18 or later; v24 recommended for EAS builds) - [Download](https://nodejs.org/)
2. **Android Studio / Xcode** (required to build native modules like `@react-native-firebase/*`, `expo-local-authentication`, `react-native-get-sms-android`, and `react-native-android-widget`)

---

## Installation Steps

### Step 1: Clone & Install

```bash
# Clone the repository
git clone <repository_url>
cd mark_my_expense

# Install dependencies
npm install
```

> **Note**: `.npmrc` includes `legacy-peer-deps=true` to avoid optional peer dependency conflicts during `npm ci` / `npm install`.

### Step 2: Configure Firebase (`google-services.json`)

`google-services.json` is excluded from Git for security. On a new machine, place it in the project root (`./google-services.json`) using one of these methods:

- **Firebase Console**: Open [Firebase Console](https://console.firebase.google.com/) → project `mark-my-expense-b1398` → **Project settings** → **Your apps** → select `com.zenitsu29.expense_tracker_mobile` → **Download `google-services.json`**.
- **Firebase CLI**:
  ```bash
  firebase login
  firebase apps:sdkconfig android -p mark-my-expense-b1398 > google-services.json
  ```
- **Google Sign-In Debug Builds**: Add your machine's debug keystore SHA-1 fingerprint under **Project settings → Your apps → Add fingerprint** in Firebase Console so Google Sign-In works in debug builds.

### Step 3: Run Locally (Native Development Build)

Because the app uses native modules (Firebase, Biometric/App Lock, SMS Reader, Android Widget), use a native build rather than Expo Go:

```bash
# Build and run on Android
npm run android

# Build and run on iOS (macOS)
npm run ios

# Or start Metro bundler for an already-installed dev client
npm start
```

---

## Building APKs (EAS Build)

### Option A: From Your Machine
```bash
# Login to Expo account
npx eas-cli login

# Build preview APK
npx eas-cli build -p android --profile preview

# Build production APK
npx eas-cli build -p android --profile production
```

### Option B: On-Demand via GitHub Actions
1. In GitHub **Settings → Secrets and variables → Actions**, add:
   - `EXPO_TOKEN`: Your Expo access token
   - `GOOGLE_SERVICES_JSON`: Full contents of `./google-services.json`
2. Open **GitHub → Actions → EAS Android Build → Run workflow**, choose `preview` or `production`, and click **Run workflow**.

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Google Sign-In fails on debug build | Add your debug keystore SHA-1 in Firebase Console |
| App stuck on splash | Shake device → Reload, or clear Metro cache |
| Metro bundler error | Run `npx expo start --clear` |
| SQLite error on web | Use Android/iOS — SQLite & native modules target mobile |
| Notifications not working | Check app notification permissions in device settings |

### Clear Cache

```bash
npx expo start --clear
```

---

## App Features Overview

### Dashboard
- Hero monthly spend card with daily average, month-over-month comparison, and stacked category summary
- Accounts monthly spend carousel (tap an account to view its expenses)
- Recent expenses list with **See All** link
- **Sync SMS** button in header (Android) and floating `+` add button

### Expenses
- **`Transactions` | `Analytics`** segmented view
- Defaults to **This Month**, with date presets (**This Month**, **Last Month**, **7 Days**, **Last 3 Months**, **All Time**), Account/Category filter sheets, search, and **Clear** chip
- Date-grouped list with daily subtotals, edit, swipe-to-delete, multi-select bulk delete, and floating `+` button
- Interactive 6-month **Spending Trend** chart (tap a point to inspect) and **Expenses by Category** breakdown

### Budgets
- Overall **Budgeted / Spent / Left** summary card
- Monthly, yearly, and one-time budgets with per-category limits and progress tracking

### Accounts
- Add, edit, merge, and delete bank accounts and cards with custom bank icons
- Displays monthly spend & transaction count per account (tap to view expenses)

### Settings
- **Appearance**: System, Light, or Dark mode
- **Security (App Lock)**: Require device pattern, PIN, password, or fingerprint on launch and background resume
- **Cloud Backup**: Google Sign-In, Firestore backup/restore, and JSON snapshot export
- **CSV Data**: Export expenses to CSV, import from CSV, and download sample CSV template
- **Notifications**: Daily reminder (9 PM) and Weekly summary (Sunday 9 PM), plus test/preview actions
- **SMS Sync (Android)**: Permission status, auto-track toggle, and scan duration
- **Danger Zone**: Erase all local data

---

## Data Storage

All primary data is stored **locally on your device** using SQLite (`expense_tracker.db`):
1. **accounts**: Bank accounts and cards
2. **expenses**: All expense records
3. **budgets** & **budget_categories**: Budget definitions and category limits
4. **processed_sms_hashes**: SMS deduplication hashes
5. **merchant_rules**: Learned merchant-to-category rules

See [Architecture Guide](./docs/ARCHITECTURE.md) for the full schema.
