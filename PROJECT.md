# Project: Power Gym Automated Testing Suite

## Architecture
The testing suite consists of two tracks:
1. **Firestore Security Rules Unit Tests**: Validates `firestore.rules` using `@firebase/rules-unit-testing` and Vitest running against the local Firestore emulator.
2. **End-to-End (E2E) Functional Tests**: Validates user flows (Member Login, Admin Edit Profile, Class Booking, etc.) using Playwright running against the local Vite dev server and the Firebase Emulator Suite.

The test infrastructure is launched and coordinated via custom npm scripts configured in `package.json`.

## Code Layout
- `firebase.json` - Firebase Emulator configurations.
- `tests/rules/` - Directory for Firestore security rules unit tests.
- `tests/e2e/` - Directory for Playwright end-to-end tests.
- `playwright.config.js` - Configuration file for Playwright E2E tests.
- `vitest.rules.config.js` - Configuration for Vitest rules tests.
- `bug_report.md` - Report for bugs/vulnerabilities found.

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| 1 | Infra Setup | Configure Firebase Emulators, install Playwright/Vitest, configure configs | None | DONE |
| 2 | Firestore Rules Testing | Write unit tests for all collections in `firestore.rules`, verify RBAC and tenant isolation | M1 | DONE |
| 3 | E2E Functional Testing | Write Playwright tests for member and admin journeys (Auth, profile, class bookings) | M1 | DONE |
| 4 | Bug Finding & Report | Analyze results, document vulnerabilities/bugs in `bug_report.md` | M2, M3 | DONE |
| 5 | Verification & Completion | Run both suites together, ensure all tests execute cleanly, report to Sentinel | M4 | DONE |

## Interface Contracts
### E2E Tests ↔ Local App / Emulator
- Local Vite app runs on `http://localhost:5173`.
- Local Firebase Auth Emulator runs on `http://localhost:9099`.
- Local Firestore Emulator runs on `http://localhost:8080`.
- Local Storage Emulator runs on `http://localhost:9199`.
