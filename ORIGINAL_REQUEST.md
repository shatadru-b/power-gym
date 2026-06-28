# Original User Request

## Initial Request — 2026-06-14T23:27:16Z

Build an end-to-end testing suite for the Power Gym application, covering comprehensive functional coverage and rigorous testing of Firestore Security Rules and core DB logic.

Working directory: /Users/shatadrubhattacharyya/power-gym
Integrity mode: development

## Requirements

### R1. Functional & End-to-End Testing
Create an automated test suite to verify core user journeys (e.g., authentication, check-ins, class bookings, admin actions). The team may choose the best testing framework.

### R2. Database Security Rules Testing
Create an automated test suite specifically to validate the Firestore Security Rules (`firestore.rules`). Verify RBAC (Superuser, Owner, Admin, Member) and cross-tenant isolation.

### R3. Safe Execution Environment
All database tests must run against the Firebase Local Emulator Suite to prevent modifying the production database.

### R4. Bug Finding
Actively discover, reproduce, and document bugs or security loopholes found during the test creation process.

## Acceptance Criteria

### Functional Coverage
- [ ] A test runner script exists and successfully executes the functional test suite.
- [ ] The functional test suite verifies at least 3 core workflows (e.g. Member login, Admin edit profile, Class booking).

### Database Security Coverage
- [ ] A test runner script exists and successfully executes the Firestore security rules tests against the local emulator.
- [ ] Tests explicitly assert that Owners cannot access other Gyms' data, and Members cannot modify Admin profiles.

### Bug Report
- [ ] A `bug_report.md` artifact is created detailing any discovered vulnerabilities or failing edge cases.

## Follow-up — 2026-06-15T23:39:45+01:00

# Teamwork Project Prompt — Draft

> Status: Launched
> Goal: Craft prompt → get user approval → delegate to teamwork_preview

Implement a comprehensive Role-Based Access Control (RBAC) system across all Firestore collections and frontend UI components in the Power Gym application, enforcing strict rules based on the provided access matrix.

Working directory: /Users/shatadrubhattacharyya/power-gym

## Requirements

### R1. Implement Firestore Security Rules
Update `firestore.rules` to perfectly reflect the provided access matrix for Gyms, Branches, Users, Classes, Check-ins, Bookings, Announcements, Products, Subscriptions, Orders, and Audit Logs. Ensure that permissions differentiate between Superuser, Owner (own gym), Admin (own gym), and Member (self).

### R2. Implement Frontend UI Access Control
Update all relevant React components (pages, navbars, forms, and buttons) to dynamically hide, disable, or redirect users based on the RBAC matrix. Ensure Admins and Members cannot access restricted views or trigger unauthorized actions.

## Acceptance Criteria

### Security Rules Verification
- [ ] Running the test suite (if available) or manual emulator tests proves that an Admin cannot update Gym Core Info, create Branches, or read Audit Logs.
- [ ] A Member can only read their own user profile, create their own check-ins and bookings, and read classes/announcements without modifying them.

### UI Verification
- [ ] UI controls (e.g., 'Add Branch' button, 'Delete User' button) automatically hide when the logged-in user lacks the required permission according to the matrix.
