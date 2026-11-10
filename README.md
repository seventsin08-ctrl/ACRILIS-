# ACRILIS — Personal OS

A premium, local‑first personal life manager for **Android** and **iPhone**: money, bills, vehicles, groceries, savings, calendar & tasks, household, an encrypted document vault, custom trackers, reminders with 20 original sounds, and an explainable rule‑based assistant.

Built with **Expo SDK 58 · React Native 0.88 · TypeScript · Expo Router · Reanimated 4 · SQLite · Supabase · Zustand · React Hook Form + Zod**.

---

## Contents

1. [Features](#features)
2. [Architecture](#architecture)
3. [Getting started](#getting-started)
4. [Supabase setup (optional cloud accounts & sync)](#supabase-setup)
5. [Building Android APK / AAB and iOS](#building)
6. [Testing](#testing)
7. [Project structure](#project-structure)
8. [Security & privacy](#security--privacy)
9. [What needs external configuration](#what-needs-external-configuration)
10. [Known limitations](#known-limitations)

---

## Features

| Area | What works |
|---|---|
| **Accounts** | Supabase email/password sign‑up & sign‑in, email verification (+ resend), forgot/reset password via deep link (PKCE), change password (re‑auth with current password), change email, profile name & photo, sign out, **account deletion** (Edge Function), session refresh & “session expired” handling. **Device‑only profile** when you don’t want (or haven’t configured) a cloud account. |
| **Security** | Optional Face ID / fingerprint lock with passcode fallback, configurable re‑lock delay (“trusted device” window), blurred lock overlay, sessions in the OS keychain/keystore. |
| **Home** | Greeting, live date/time, today’s priorities, overdue tasks, bills due soon, monthly spending vs budget, savings progress, appointments, vehicle reminders, grocery lists, household due items, birthdays, recent transactions, activity timeline, assistant suggestions, quick‑add. Cards can be **reordered and hidden**. |
| **Vehicles** | Multiple vehicles with photo, VIN, plate, mileage, fuel, insurance & registration. Service log (oil, brakes, tires, battery, coolant, filters, transmission, inspection, wash, custom) with cost, provider, receipt photo, next date/mileage (pre‑filled from typical intervals). Odometer updates, upcoming maintenance, cost trend chart, totals. Optional expense logging. |
| **Bills** | 13 categories, recurrence, payment method, reminders, receipts. Statuses **Upcoming / Due soon / Overdue / Partially paid / Paid** derived from *recorded* payments only. Payment history, monthly total, yearly projection. Fully paid recurring bills roll to the next due date. |
| **Groceries** | Multiple lists, templates, quantity/unit/category/priority, estimated vs actual prices, check‑off while shopping, totals, **duplicate detection**, favorites & recurring items, suggestions from purchase history, monthly grocery budget with 85 % warning, spending history, “finish shopping” → expense. |
| **Finance** | Cash/bank/e‑wallet/savings/credit/investment accounts, income/expense/transfers, categories with budgets, recurring transactions (auto‑generated), debts & loans with payments, search & filters, receipts, monthly/yearly reports, PDF & CSV export, CSV import. **PHP default**, 14 currencies. Integer minor units + decimal.js — no float errors. Configurable start of financial month. |
| **Savings** | Goals (emergency fund, vehicle, home, vacation, education, retirement, electronics, custom), contributions & withdrawals, progress ring, suggested monthly/weekly contribution, pace‑based projection, auto completion. |
| **Calendar & tasks** | Day / Week / Month / Agenda views combining events, tasks, bill due dates, vehicle services and household maintenance. Filters and search. Tasks with priority, category, recurrence, checklists, attachments, completion history. Appointments, birthdays, anniversaries, reminders with alert offsets. |
| **Household** | Appliances, repairs, cleaning schedules, utilities, inventory, recurring maintenance, property expenses, custom categories, warranties, maintenance log with costs. |
| **Document vault** | PDFs/images/text encrypted with **AES‑256‑GCM** (key in keystore), categories, search, expiry reminders, preview, export (with confirmation), **secure deletion**, linking to vehicles/household items. |
| **Custom trackers** | Name, icon, color, any number of fields (number, money, text, date, yes/no), entries, 7‑day chart & totals, recurring reminders. |
| **Notifications** | Local reminders for bills, maintenance, tasks, events, birthdays, warranties/expiries, savings, groceries and custom trackers; snooze & mark‑done actions; notification center with upcoming + history; quiet hours; per‑category toggles; default reminder time; **20 original sounds** with in‑app preview; vibration; test notification. |
| **Assistant** | Rule‑based suggestions from your data (“Your electricity bill is due in 3 days”, “You have used 85 % of your grocery budget”, “You could reach … by contributing ₱2,000 monthly”…). Each one has **“Why?”** with the exact numbers, and can be dismissed, snoozed or turned into a task. Runs entirely on device. |
| **Search** | Global search over vehicles, services, bills, groceries, lists, transactions, tasks, notes, documents, events, goals, household, debts, trackers; type filters, sorting, recently opened. |
| **Settings** | Account, appearance (light/dark/system, 7 accent colors, animations, reduced motion, haptics), notifications & sounds, finance, data & privacy (sync, conflicts, backup/restore, CSV/PDF export, import, hide balances, clear cache, erase data), language (English / Filipino), date & time formats, accessibility, help, about. |
| **Sync** | Optional Supabase sync, user‑scoped, RLS‑protected, offline queue, automatic sync on launch / foreground / reconnect / after edits, **conflicts are never silently overwritten** — you pick “this device” or “cloud”. |

## Architecture

```
UI (Expo Router screens, design system)  ──►  Zustand stores (auth, settings, lock)
        │                                            │
        ▼                                            ▼
Feature services (finance, assistant, notifications, sync, dataTransfer, files…)
        │
        ▼
Repository layer (user‑scoped, column‑whitelisted, soft deletes, change events)
        │
        ▼
SQLite (expo‑sqlite, WAL) ── versioned migrations + additive column reconciliation
        │
        └──► optional Supabase `records` table (RLS) via `push_record` RPC
```

* **Local‑first:** every module reads/writes SQLite; the app is fully usable offline.
* **Reactive data:** writes emit table change events; `useLiveQuery` re‑runs affected queries.
* **One form engine:** `src/features/entities.ts` declares every record type (fields, validation, side effects); `app/edit/[entity].tsx` renders, validates (Zod) and saves it.
* **Pure, tested core:** money, dates/recurrence, bill status, savings math, reminder planning, suggestions, CSV and form conversion are pure modules with unit tests.

## Getting started

Requirements: **Node 20+** (22 LTS recommended), npm, and either a physical device or Android Studio / Xcode for simulators. An [Expo account](https://expo.dev) is needed for EAS cloud builds.

```bash
npm install
cp .env.example .env.local        # optional: add Supabase URL + anon key
npm run typecheck && npm test     # sanity checks
```

This app uses native modules (SQLite, SecureStore, notifications with custom sounds, biometrics), so use a **development build** rather than Expo Go:

```bash
# Local native run (needs Android Studio / Xcode)
npx expo run:android
npx expo run:ios

# …or build a dev client in the cloud and install it on your phone
npx eas-cli@latest build --profile development --platform android
npx expo start --dev-client
```

Regenerate the bundled assets (optional — they are committed):

```bash
node scripts/generate-sounds.js     # 20 original notification sounds → assets/sounds
node scripts/generate-icons.js      # app icon / adaptive icon / splash from the logo (needs Playwright)
```

A **web preview** (`npx expo start --web`) is available for UI review only. Notifications, biometrics and the keychain are not available in browsers, and web is not a supported production target.

## Supabase setup

Cloud accounts and sync are optional. Without them the app offers a device‑only profile.

1. Create a project at [supabase.com](https://supabase.com).
2. Apply the schema: `supabase db push` (Supabase CLI), or paste `supabase/migrations/20261110000000_acrilis_init.sql` into the SQL editor. It creates the `records` table with Row Level Security and the `push_record` function.
3. **Auth → URL configuration:** add `acrilis://auth-callback` to *Redirect URLs*. Keep *Confirm email* on to require verification.
4. Deploy account deletion (uses the service‑role key **only on the server**):
   ```bash
   supabase functions deploy delete-account
   ```
5. Put the public values in `.env.local` (and in EAS environment variables for cloud builds):
   ```
   EXPO_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   ```
   ```bash
   npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPABASE_URL --value https://… --environment production --visibility plaintext
   npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value … --environment production --visibility plaintext
   ```
   Never put the `service_role` key in the app or in `EXPO_PUBLIC_*` variables.

## Building

One‑time: `npx eas-cli@latest login` then `npx eas-cli@latest init` (writes your EAS project id into `app.json`). Change `ios.bundleIdentifier` / `android.package` (`com.acrilis.app`) if you need your own identifiers.

| Output | Command | Notes |
|---|---|---|
| Android **APK** (sideload / testers) | `npm run build:apk` → `eas build -p android --profile preview` | Installable `.apk` download link. |
| Android **AAB** (Google Play) | `npm run build:aab` → `eas build -p android --profile production` | Upload to Play Console (or `eas submit -p android`). EAS manages the upload keystore. |
| **iOS** (TestFlight / App Store) | `npm run build:ios` → `eas build -p ios --profile production` | Requires a paid **Apple Developer Program** account; EAS creates/uses distribution certificates and provisioning profiles. Then `eas submit -p ios` for TestFlight. |
| Dev client | `npm run build:dev` | For day‑to‑day development on device. |

There is no such thing as an iOS APK — iPhones install signed `.ipa` builds through TestFlight, the App Store, or ad‑hoc/internal distribution with registered devices.

Local release builds without EAS are also possible: `npx expo prebuild` then build `android/` with Gradle (`./gradlew assembleRelease` / `bundleRelease`) using your own keystore, or archive `ios/` in Xcode.

## Testing

```bash
npm test           # Jest — 60 tests (logic + real SQLite integration + sync conflict scenarios)
npm run typecheck  # TypeScript strict
npm run lint       # ESLint (expo config)
```

See **[docs/TESTING.md](docs/TESTING.md)** for exactly what was executed, what was verified visually, and what still needs on‑device testing.

## Project structure

```
src/
  app/                 Expo Router routes
    (auth)/            welcome, sign-in, sign-up, forgot-password, verify-email
    (tabs)/            Home, Finances, Calendar, Trackers, Settings (+ custom floating tab bar)
    edit/[entity].tsx  shared create/edit screen for every record type
    vehicles/ bills/ groceries/ savings/ household/ documents/ custom/ finance/ tasks/ notes/ settings/
    notifications.tsx  search.tsx  quick-add.tsx  assistant.tsx
  components/          UI kit (ui, fields, Sheet, Screen, charts, TabBar, LockScreen, Logo…)
  db/                  schema, migrations, driver, repository, models, live-query hook
  features/            entity registry, form kit, option lists, auth schemas
  lib/                 pure logic: money, dates, bills, savings, reminders, suggestions, csv, format
  services/            finance, notifications, sounds, sync, assistant, dashboard, calendar,
                       groceries, search, files (vault), dataTransfer, supabase, bootstrap
  stores/              auth, settings, lock
  theme/               tokens + ThemeProvider
  i18n/                English + Filipino strings
assets/                icon, adaptive icon, splash, logo.svg, sounds/*.wav
supabase/              SQL migration + delete-account Edge Function
scripts/               sound & icon generators
__tests__/             Jest suites (+ Node SQLite test driver)
```

## Security & privacy

* Only the Supabase **anon** key ships in the app; data access is enforced by **Row Level Security** (`user_id = auth.uid()`), and every local query is additionally scoped to the signed‑in user.
* Auth sessions live in the iOS Keychain / Android Keystore (SecureStore, chunked).
* Documents are encrypted at rest with AES‑256‑GCM; the key never leaves the device keystore. Deletion overwrites ciphertext before unlinking.
* No analytics, tracking or AI services. The assistant runs locally.
* Backups are plain JSON you control; enabling “Include document files” embeds **decrypted** copies — store such backups securely.
* CSV exports escape spreadsheet formulas (CSV‑injection safe).

## What needs external configuration

| Item | Why | Where |
|---|---|---|
| Supabase project + env vars | Cloud accounts, email verification, password reset, sync | `.env.local`, EAS env |
| `delete-account` Edge Function | Server‑side account deletion with the service‑role key | `supabase functions deploy delete-account` |
| Supabase redirect URL `acrilis://auth-callback` | Email verification / reset links open the app | Supabase → Auth → URL configuration |
| Expo account + `eas init` | Cloud builds | `app.json → extra.eas.projectId` |
| Apple Developer Program | iOS signing, TestFlight, App Store | EAS credentials |
| Google Play Console | Publishing the AAB | Play Console |

## Known limitations

* No bank integrations — balances come from what you record.
* Remote push notifications are not implemented (local notifications only); iOS allows 64 pending local notifications, so ACRILIS keeps the next 60 scheduled and re‑plans after changes and on launch.
* Custom notification tones require an installed build (not Expo Go). On Android each tone uses its own channel; users can still change channel sounds in system settings. iOS honours Focus/silent modes.
* Attachments and vault files are not uploaded to the cloud (only record metadata syncs); use backups to move them between devices.
* The Filipino translation covers navigation, greetings, section titles and common actions; detailed screen copy is English.
* The web build is a preview for UI review, not a production target.
