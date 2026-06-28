# Firestore Security Rules & Logical Bugs Report

This report outlines key security vulnerabilities and logical bugs identified within the `firestore.rules` configuration for the **Power Gym** application. 

---

## Vulnerability 1: Cross-Tenant Data Leakage (Permissive Reads)

- **Severity:** Medium
- **Target Collections:** `/classes`, `/products`, `/subscriptionPlans`
- **Rule Locations:** 
  - `firestore.rules` line 77 (`/classes/{classId}`)
  - `firestore.rules` line 133 (previously referenced as line 129 in target configurations) (`/subscriptionPlans/{planId}`)
  - `firestore.rules` line 140 (previously referenced as line 136 in target configurations) (`/products/{productId}`)
- **Impact:** Any registered and authenticated user of any gym can read the classes, products, and subscription plans belonging to any other gym on the platform. This violates the tenant isolation boundary.
- **Description:**
  The read rules for these collections currently only check if the request is authenticated:
  ```javascript
  allow read: if isAuthenticated();
  ```
  Since there is no check matching the document's gym association with the user's registered gym, cross-tenant data leakage is possible.
- **Suggested Fix:**
  Incorporate the `belongsToGym` helper function to verify tenant boundary alignment:
  ```javascript
  allow read: if isAuthenticated() && (resource == null || belongsToGym(resource.data.gymId));
  ```

---

## Vulnerability 2: Admin Privilege Escalation

- **Severity:** High
- **Target Collection:** `/users/{userId}`
- **Rule Location:** `firestore.rules` lines 68-72
- **Impact:** An administrator or gym owner can promote themselves to `superuser` or demote the absolute `owner` of the gym to a regular member, bypassing role hierarchy constraints.
- **Description:**
  The update rule for user profiles is defined as:
  ```javascript
  allow update: if isSuperuser()
                || (isAdminOrAbove() && resource.data.gymId == userGymId())
                || (isOwnDocument(userId)
                    && request.resource.data.diff(resource.data).affectedKeys()
                       .hasOnly(['displayName', 'photoURL', 'phone', 'emergencyContact']));
  ```
  While regular members are restricted in which fields they can update, administrators and owners (`isAdminOrAbove()`) within the same gym can update all fields of any user document in their gym without restriction. This allows them to alter the `role` field.
- **Suggested Fix:**
  Ensure that non-superusers cannot modify user roles (or at least cannot modify roles to a level above their own or modify roles at all via simple updates):
  ```javascript
  allow update: if isSuperuser()
                || (isAdminOrAbove() 
                    && resource.data.gymId == userGymId() 
                    && request.resource.data.role == resource.data.role)
                || (isOwnDocument(userId)
                    && request.resource.data.diff(resource.data).affectedKeys()
                       .hasOnly(['displayName', 'photoURL', 'phone', 'emergencyContact']));
  ```

---

## Bug 3: Broken Admin Delete User Operation

- **Severity:** High
- **Target Collection:** `/users/{userId}`
- **Rule Location:** `firestore.rules` line 65
- **Impact:** Administrators and Owners are unable to delete users from their gym. Attempts to delete result in permission denied errors.
- **Description:**
  The creation and deletion rules are combined under a single rule definition:
  ```javascript
  allow create, delete: if isSuperuser()
                        || (isAdminOrAbove() && request.resource.data.gymId == userGymId());
  ```
  During a `delete` operation, the document is being removed, meaning `request.resource` is `null`. Attempting to access property fields on a null object (`request.resource.data.gymId`) triggers an evaluation error in Firestore, causing the rule to fail and block the deletion.
- **Suggested Fix:**
  Split the `create` and `delete` rules so that `delete` evaluates the existing document (`resource`) instead of the non-existent incoming document (`request.resource`):
  ```javascript
  allow create: if isSuperuser()
                || (isAdminOrAbove() && request.resource.data.gymId == userGymId());
                
  allow delete: if isSuperuser()
                || (isAdminOrAbove() && resource.data.gymId == userGymId());
  ```
