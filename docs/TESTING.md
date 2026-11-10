# ACRILIS — Test report

Date: 2026‑11‑10 · Expo SDK 58 · React Native 0.88 · Node 22

This report separates what was **actually executed** from what still **requires a real device or external services**. Nothing below is marked as tested unless it was run.

## 1. Automated checks (executed, all passing)

| Check | Command | Result |
|---|---|---|
| TypeScript strict typecheck (app + tests) | `npm run typecheck` | ✅ 0 errors |
| ESLint (eslint-config-expo, React Compiler rules) | `npm run lint` | ✅ 0 errors, 0 warnings |
| Jest unit + integration tests | `npm test` | ✅ **60 / 60 passing** (7 suites) |
| Android JS bundle (Metro, Hermes bytecode) | `npx expo export --platform android` | ✅ builds |
| iOS JS bundle (Metro, Hermes bytecode) | `npx expo export --platform ios` | ✅ builds |
| Expo config resolution & plugins | `npx expo config` | ✅ resolves (expo-doctor: 18/20 — the 2 failures are network checks against the Expo API, which was unreachable from the build machine) |

### Jest suites

| Suite | What it covers |
|---|---|
| `money.test.ts` | Decimal‑safe parsing (0.1+0.2), half‑up rounding, invalid input, JPY zero‑decimals, PHP formatting/grouping/signs/compact/privacy mask, round‑trip, percent, ceil division, savings rate with realistic amounts. |
| `dates.test.ts` | Month‑end clamping without drift, leap years, yearly birthdays, biweekly/quarterly/semiannual, day math, financial month with custom start day, quiet hours across midnight, 12/24h formatting. |
| `bills-savings.test.ts` | All 5 bill statuses across 7 scenarios (never paid without recorded payments), monthly projections, savings plan (₱24,000 over 12 months → ₱2,000/mo), pace projection, completed/overdue goals. |
| `csv-form.test.ts` | CSV quoting/newlines round‑trip, formula‑injection escaping, BOM handling; form validation (required, money, ranges, dates), conditional fields, form↔record conversion. |
| `reminders-suggestions.test.ts` | Bill lead/due reminders (skipped once paid), quiet‑hours shifting, disabled categories, past times dropped, ordering, vehicle service/insurance/birthday pre‑alerts; assistant: bill due in 3 days, 85 % grocery budget, goal contribution with reason text, mileage‑based maintenance, insurance next month, overdue tasks, severity ordering. |
| `database.test.ts` (real SQLite engine) | Migrations create all tables & version; idempotent re‑run keeps data; additive column reconciliation; CRUD + soft delete + change events; column whitelist (injection‑safe keys); **account isolation** (read/update across users blocked); signed‑out guard; default seeding; balances incl. transfers & opening balance; monthly summary; category spending; search; recurring transactions idempotency; partial → full bill payment rolls the bill forward; goal completion/reopen; debt payment & reversal; service interval pre‑fill & odometer bump; recurring task completion history; transfer validation. |
| `sync-backup.test.ts` (real SQLite + fake Supabase with the same `push_record` semantics) | Push then pull on a second device; **concurrent edits produce a conflict without overwriting either side**; resolve “cloud”; resolve “this device” re‑uploads; remote edits apply to clean rows; deletions propagate as tombstones; backup merge (insert missing / keep newer local / skip invalid); restore never touches another account’s rows; wipe only affects the current user. |

The sync suite found a real bug during development (a conflicted row could be overwritten during the pull phase); it was fixed and is covered by the test.

## 2. UI verification in the browser preview (executed)

The app was run with `expo start --web` and driven with Playwright (Chromium) at **390×844** (iPhone 14‑class) and **320×640** (small phones), in **light and dark** themes. Real flows were performed through the UI and persisted in SQLite (WebAssembly):

* ✅ Welcome → create device‑only profile → Home dashboard
* ✅ Quick add → new bill (validation, select, date fields) → appears on Home, Bills, Calendar dot
* ✅ Quick add → expense and income → dashboard spending card, Finances balance, net cash flow, savings rate update
* ✅ Bill detail → Record payment sheet → payment history, bill rolls to next month
* ✅ Vehicle create → detail → Log service (vehicle + odometer pre‑filled)
* ✅ Grocery list create → add items → duplicate “eggs” blocked
* ✅ Savings goal create; custom tracker create; search; documents; assistant; calendar agenda; reports
* ✅ Tabs: Home / Finances / Calendar / Trackers / Settings; settings sub‑pages (notifications & 20 sounds list)
* ✅ No runtime page errors during the tours

Bugs found and fixed by this pass: missing tabs layout, collapsed quick‑action buttons, SVG prop invalid on web, dark‑mode hero cards, tab bar overflow at 320 px, truncated bill titles on small screens, `GO_BACK` when a form is opened by deep link.

## 3. Not yet verified — needs a device / external services

These are implemented but **were not executed** in this environment (no Android/iOS device, simulator, or Supabase project available):

| Item | How to verify |
|---|---|
| Native run on Android & iOS (layout under notches / Dynamic Island / gesture bar, keyboard avoidance) | `npx expo run:android` / `run:ios` or an EAS development build |
| Local notifications firing, Snooze / Mark done actions, notification channels, custom sounds as notification tones, vibration | Settings › Notifications › “Send a test notification”, then create a bill due tomorrow |
| In‑app sound previews (expo‑audio) | Settings › Notifications › tap each tone |
| Face ID / fingerprint lock & re‑lock delay | Settings › Security |
| Image picker / camera, document picker, PDF preview, AES vault encrypt/decrypt with native crypto | Add a receipt photo; add a PDF to Documents and open it |
| PDF export (expo‑print) and share sheets | Finance › Reports › Export PDF / CSV |
| Supabase sign‑up, email verification link, password reset link, session expiry, account deletion Edge Function, live sync between two phones | Configure Supabase (README) and test with two devices |
| EAS builds (APK, AAB, iOS) and store submission | `npm run build:apk`, `build:aab`, `build:ios` with your Expo/Apple accounts |
| Screen reader pass (VoiceOver / TalkBack), large text sizes | Device accessibility settings |
| Performance on a mid‑range Android device | Profile with a release build |

## 4. Manual test checklist for device QA

- [ ] Sign up → receive verification email → open link on phone → signed in
- [ ] Sign out → sign in → data still present; airplane mode → add records → reconnect → syncs
- [ ] Two phones edit the same record offline → conflict shown → resolve both ways
- [ ] Forgot password → link → choose new password
- [ ] Delete account (cloud & device‑only)
- [ ] Biometric lock on → background 1+ min → lock screen → unlock
- [ ] Bill due in 3 days → reminder at default time; quiet hours move it; snooze 10 min
- [ ] Task with time → “Mark done” from notification marks it complete
- [ ] Each of the 20 sounds previews; selected sound plays for reminders
- [ ] Theme: light / dark / system; accent colors; reduced motion
- [ ] Backup with documents → erase data → restore → documents open
- [ ] CSV import with a sample bank export
- [ ] Small (iPhone SE) and large (Pro Max / Android tablet‑phone) layouts
