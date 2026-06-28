import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import { doc, getDoc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import fs from 'fs';
import http from 'http';

// Workaround for Node 18+ undici fetch socket closed issues with emulators
global.fetch = async function(url, options = {}) {
  return new Promise((resolve, reject) => {
    const urlObj = typeof url === 'string' ? new URL(url) : url;
    const reqOptions = {
      method: options.method || 'GET',
      hostname: urlObj.hostname,
      port: urlObj.port,
      path: urlObj.pathname + urlObj.search,
      headers: {
        ...options.headers,
        'Connection': 'close'
      }
    };
    let bodyData = options.body;
    if (bodyData) {
      reqOptions.headers['Content-Length'] = Buffer.byteLength(bodyData);
    }
    const req = http.request(reqOptions, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        resolve({
          ok: res.statusCode >= 200 && res.statusCode < 300,
          status: res.statusCode,
          text: async () => data,
          json: async () => JSON.parse(data)
        });
      });
    });
    req.on('error', reject);
    if (bodyData) req.write(bodyData);
    req.end();
  });
};

describe('Firestore security rules comprehensive test suite', () => {
  let testEnv;

  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: 'power-gym-app-c10b3',
      firestore: {
        host: '127.0.0.1',
        port: 8080,
        rules: fs.readFileSync('firestore.rules', 'utf8'),
      },
    });
  });

  afterAll(async () => {
    if (testEnv) {
      await testEnv.cleanup();
    }
  });

  beforeEach(async () => {
    if (testEnv) {
      await testEnv.clearFirestore();

      // Seed all baseline data with security rules disabled
      await testEnv.withSecurityRulesDisabled(async (context) => {
        const adminDb = context.firestore();

        // 1. Seed users across two gyms (gym_a and gym_b)
        const users = {
          superuser_user: { role: 'superuser', gymId: 'gym_a' },
          owner_a: { role: 'owner', gymId: 'gym_a' },
          owner_b: { role: 'owner', gymId: 'gym_b' },
          admin_a: { role: 'admin', gymId: 'gym_a' },
          admin_b: { role: 'admin', gymId: 'gym_b' },
          member_a: { role: 'member', gymId: 'gym_a', displayName: 'Member A', phone: '123-456-7890' },
          member_b: { role: 'member', gymId: 'gym_b', displayName: 'Member B', phone: '987-654-3210' },
        };

        for (const [userId, data] of Object.entries(users)) {
          await setDoc(doc(adminDb, `users/${userId}`), data);
        }

        // 2. Seed gyms
        await setDoc(doc(adminDb, 'gyms/gym_a'), { name: 'Gym A' });
        await setDoc(doc(adminDb, 'gyms/gym_b'), { name: 'Gym B' });

        // 3. Seed branches
        await setDoc(doc(adminDb, 'gyms/gym_a/branches/branch_a1'), { name: 'Branch A1' });
        await setDoc(doc(adminDb, 'gyms/gym_b/branches/branch_b1'), { name: 'Branch B1' });

        // 4. Seed classes
        await setDoc(doc(adminDb, 'classes/class_a1'), { gymId: 'gym_a', name: 'Spin Class' });
        await setDoc(doc(adminDb, 'classes/class_b1'), { gymId: 'gym_b', name: 'Yoga Class' });

        // 5. Seed check-ins
        await setDoc(doc(adminDb, 'checkins/checkin_a_member_a'), { userId: 'member_a', gymId: 'gym_a' });
        await setDoc(doc(adminDb, 'checkins/checkin_b_member_b'), { userId: 'member_b', gymId: 'gym_b' });

        // 6. Seed bookings
        await setDoc(doc(adminDb, 'bookings/booking_a_member_a'), { userId: 'member_a', gymId: 'gym_a', status: 'active' });
        await setDoc(doc(adminDb, 'bookings/booking_b_member_b'), { userId: 'member_b', gymId: 'gym_b', status: 'active' });

        // 7. Seed announcements
        await setDoc(doc(adminDb, 'announcements/ann_a1'), { gymId: 'gym_a', title: 'Announcement A1' });
        await setDoc(doc(adminDb, 'announcements/ann_b1'), { gymId: 'gym_b', title: 'Announcement B1' });

        // 8. Seed subscription plans
        await setDoc(doc(adminDb, 'subscriptionPlans/plan_a1'), { gymId: 'gym_a', name: 'Gold Plan' });
        await setDoc(doc(adminDb, 'subscriptionPlans/plan_b1'), { gymId: 'gym_b', name: 'Silver Plan' });

        // 9. Seed products
        await setDoc(doc(adminDb, 'products/product_a1'), { gymId: 'gym_a', name: 'Protein Shake' });
        await setDoc(doc(adminDb, 'products/product_b1'), { gymId: 'gym_b', name: 'Water Bottle' });

        // 10. Seed orders
        await setDoc(doc(adminDb, 'orders/order_a_member_a'), { userId: 'member_a', gymId: 'gym_a', total: 50 });
        await setDoc(doc(adminDb, 'orders/order_b_member_b'), { userId: 'member_b', gymId: 'gym_b', total: 30 });

        // 11. Seed audit logs
        await setDoc(doc(adminDb, 'audit_log/log_1'), { action: 'delete_user', userId: 'superuser_user' });
      });
    }
  });

  // Helper to get db instance under specific auth user
  const getDb = (userId) => {
    if (userId === null) {
      return testEnv.unauthenticatedContext().firestore();
    }
    return testEnv.authenticatedContext(userId).firestore();
  };

  // ── 1. Gyms and Branches Collections ──
  describe('/gyms and /gyms/{gymId}/branches', () => {
    it('superuser can read gyms', async () => {
      await assertSucceeds(getDoc(doc(getDb('superuser_user'), 'gyms/gym_a')));
      await assertSucceeds(getDoc(doc(getDb('superuser_user'), 'gyms/gym_b')));
    });

    it('owner can read own gym but not others', async () => {
      await assertSucceeds(getDoc(doc(getDb('owner_a'), 'gyms/gym_a')));
      await assertFails(getDoc(doc(getDb('owner_a'), 'gyms/gym_b')));
    });

    it('admin can read own gym but not others', async () => {
      await assertSucceeds(getDoc(doc(getDb('admin_a'), 'gyms/gym_a')));
      await assertFails(getDoc(doc(getDb('admin_a'), 'gyms/gym_b')));
    });

    it('member can read own gym but not others', async () => {
      await assertSucceeds(getDoc(doc(getDb('member_a'), 'gyms/gym_a')));
      await assertFails(getDoc(doc(getDb('member_a'), 'gyms/gym_b')));
    });

    it('unauthenticated users cannot read gyms', async () => {
      await assertFails(getDoc(doc(getDb(null), 'gyms/gym_a')));
    });

    it('verifies write permissions for gyms', async () => {
      // WRITES (Gym creation/updates)
      // Only Superuser can write to gyms
      await assertSucceeds(setDoc(doc(getDb('superuser_user'), 'gyms/new_gym'), { name: 'New Gym' }));
      await assertFails(setDoc(doc(getDb('owner_a'), 'gyms/new_gym'), { name: 'Owner New Gym' }));
      await assertFails(setDoc(doc(getDb('admin_a'), 'gyms/new_gym'), { name: 'Admin New Gym' }));
      await assertFails(setDoc(doc(getDb('member_a'), 'gyms/new_gym'), { name: 'Member New Gym' }));
      await assertFails(setDoc(doc(getDb(null), 'gyms/new_gym'), { name: 'Unauth New Gym' }));
    });

    it('gym updates succeed for owner without sensitive fields, fail with sensitive fields', async () => {
      // Owner A updating non-sensitive field name succeeds
      await assertSucceeds(updateDoc(doc(getDb('owner_a'), 'gyms/gym_a'), { name: 'Owner Updated Gym' }));

      // Owner A updating sensitive fields fails
      await assertFails(updateDoc(doc(getDb('owner_a'), 'gyms/gym_a'), { status: 'suspended' }));
      await assertFails(updateDoc(doc(getDb('owner_a'), 'gyms/gym_a'), { features: ['new_feature'] }));
      await assertFails(updateDoc(doc(getDb('owner_a'), 'gyms/gym_a'), { createdAt: 'now' }));
      await assertFails(updateDoc(doc(getDb('owner_a'), 'gyms/gym_a'), { gymId: 'gym_b' }));
    });

    it('verifies read and write permissions for branches', async () => {
      // READS
      // Superuser can read any branch
      await assertSucceeds(getDoc(doc(getDb('superuser_user'), 'gyms/gym_a/branches/branch_a1')));
      await assertSucceeds(getDoc(doc(getDb('superuser_user'), 'gyms/gym_b/branches/branch_b1')));

      // Owner A / Admin A / Member A can read branches in gym_a but not gym_b (Cross-tenant isolation)
      await assertSucceeds(getDoc(doc(getDb('owner_a'), 'gyms/gym_a/branches/branch_a1')));
      await assertFails(getDoc(doc(getDb('owner_a'), 'gyms/gym_b/branches/branch_b1')));

      await assertSucceeds(getDoc(doc(getDb('admin_a'), 'gyms/gym_a/branches/branch_a1')));
      await assertFails(getDoc(doc(getDb('admin_a'), 'gyms/gym_b/branches/branch_b1')));

      await assertSucceeds(getDoc(doc(getDb('member_a'), 'gyms/gym_a/branches/branch_a1')));
      await assertFails(getDoc(doc(getDb('member_a'), 'gyms/gym_b/branches/branch_b1')));

      // WRITES (Branch creation/updates)
      // Superuser can write branches anywhere
      await assertSucceeds(setDoc(doc(getDb('superuser_user'), 'gyms/gym_a/branches/new_branch'), { name: 'Branch' }));
      await assertSucceeds(setDoc(doc(getDb('superuser_user'), 'gyms/gym_b/branches/new_branch'), { name: 'Branch' }));

      // Owner A can write branch in gym_a but not gym_b
      await assertSucceeds(setDoc(doc(getDb('owner_a'), 'gyms/gym_a/branches/new_branch_owner'), { name: 'New Branch' }));
      await assertFails(setDoc(doc(getDb('owner_a'), 'gyms/gym_b/branches/new_branch_owner'), { name: 'New Branch' }));

      // Admin A cannot write branches in gym_a (requires Owner or above)
      await assertFails(setDoc(doc(getDb('admin_a'), 'gyms/gym_a/branches/new_branch_admin'), { name: 'New Branch' }));
      await assertFails(setDoc(doc(getDb('member_a'), 'gyms/gym_a/branches/new_branch_member'), { name: 'New Branch' }));
    });
  });

  // ── 2. Users Collection ──
  describe('/users', () => {
    it('verifies reads: self-read, admin/owner cross-tenant isolation, superuser access', async () => {
      // Self-read is allowed for everyone
      await assertSucceeds(getDoc(doc(getDb('member_a'), 'users/member_a')));
      await assertSucceeds(getDoc(doc(getDb('admin_a'), 'users/admin_a')));

      // Superuser can read any user doc
      await assertSucceeds(getDoc(doc(getDb('superuser_user'), 'users/member_a')));
      await assertSucceeds(getDoc(doc(getDb('superuser_user'), 'users/member_b')));

      // Admin A can read users in gym_a but not gym_b (Cross-tenant isolation)
      await assertSucceeds(getDoc(doc(getDb('admin_a'), 'users/member_a')));
      await assertFails(getDoc(doc(getDb('admin_a'), 'users/member_b')));

      // Member A cannot read another user's document
      await assertFails(getDoc(doc(getDb('member_a'), 'users/member_b')));
      await assertFails(getDoc(doc(getDb('member_a'), 'users/admin_a')));

      // Unauthenticated cannot read any user doc
      await assertFails(getDoc(doc(getDb(null), 'users/member_a')));
    });

    it('verifies user creation limits: members/unauth cannot create, admin/superuser can create', async () => {
      // Member A or Unauthenticated cannot create a user document
      await assertFails(setDoc(doc(getDb('member_a'), 'users/new_user_1'), { role: 'member', gymId: 'gym_a' }));
      await assertFails(setDoc(doc(getDb(null), 'users/new_user_2'), { role: 'member', gymId: 'gym_a' }));

      // Superuser can create user document anywhere
      await assertSucceeds(setDoc(doc(getDb('superuser_user'), 'users/new_user_su'), { role: 'member', gymId: 'gym_b' }));

      // Admin A can create a user document in gym_a but NOT gym_b
      await assertSucceeds(setDoc(doc(getDb('admin_a'), 'users/new_user_admin_ok'), { role: 'member', gymId: 'gym_a' }));
      await assertFails(setDoc(doc(getDb('admin_a'), 'users/new_user_admin_fail'), { role: 'member', gymId: 'gym_b' }));
    });

    it('verifies user deletions: succeeds for admin deleting member, fails for admin deleting owner/admin, passes for superuser', async () => {
      // Member A cannot delete users
      await assertFails(deleteDoc(doc(getDb('member_a'), 'users/member_a')));

      // Admin A trying to delete member_a SUCCEEDS
      await assertSucceeds(deleteDoc(doc(getDb('admin_a'), 'users/member_a')));

      // Superuser can delete successfully
      await assertSucceeds(deleteDoc(doc(getDb('superuser_user'), 'users/member_b')));
    });

    it('verifies self-service modifications: member can edit limited fields, fails on role/gymId', async () => {
      // Member A can update only 'displayName', 'photoURL', 'phone', 'emergencyContact' on self
      await assertSucceeds(updateDoc(doc(getDb('member_a'), 'users/member_a'), { displayName: 'Updated Name', phone: '111-222-3333' }));

      // Member A fails if changing role, gymId or other fields on self
      await assertFails(updateDoc(doc(getDb('member_a'), 'users/member_a'), { role: 'admin' }));
      await assertFails(updateDoc(doc(getDb('member_a'), 'users/member_a'), { gymId: 'gym_b' }));
      await assertFails(updateDoc(doc(getDb('member_a'), 'users/member_a'), { displayName: 'Name', role: 'owner' }));

      // Member A cannot update any field on member_b
      await assertFails(updateDoc(doc(getDb('member_a'), 'users/member_b'), { displayName: 'Hacked Name' }));
    });

    it('verifies privilege escalation fails: Admin A cannot update profiles or elevate roles of other admins/owners', async () => {
      // Admin A cannot demote Owner A
      await assertFails(updateDoc(doc(getDb('admin_a'), 'users/owner_a'), { role: 'member' }));

      // Admin A cannot elevate themselves or another admin to 'owner' or 'superuser'
      await assertFails(updateDoc(doc(getDb('admin_a'), 'users/admin_a'), { role: 'owner' }));
    });

    it('Admin cannot edit owner profile or delete owner', async () => {
      // Admin A trying to edit Owner A profile fails
      await assertFails(updateDoc(doc(getDb('admin_a'), 'users/owner_a'), { displayName: 'Hacked Owner' }));

      // Admin A trying to delete Owner A fails
      await assertFails(deleteDoc(doc(getDb('admin_a'), 'users/owner_a')));
    });

    it('Member can toggle active/paused but not banned/suspended', async () => {
      // Member A toggling status to paused succeeds
      await assertSucceeds(updateDoc(doc(getDb('member_a'), 'users/member_a'), { membershipStatus: 'paused' }));

      // Member A toggling status back to active succeeds
      await assertSucceeds(updateDoc(doc(getDb('member_a'), 'users/member_a'), { membershipStatus: 'active' }));

      // Member A trying to set status to banned fails
      await assertFails(updateDoc(doc(getDb('member_a'), 'users/member_a'), { membershipStatus: 'banned' }));

      // Member A trying to set status to suspended fails
      await assertFails(updateDoc(doc(getDb('member_a'), 'users/member_a'), { membershipStatus: 'suspended' }));
    });
  });

  // ── 3. Classes Collection ──
  describe('/classes', () => {
    it('verifies reading classes: cross-tenant reads of classes fail', async () => {
      // Member A (gym_a) cannot read classes in gym_b
      await assertFails(getDoc(doc(getDb('member_a'), 'classes/class_b1')));

      // Unauthenticated cannot read
      await assertFails(getDoc(doc(getDb(null), 'classes/class_a1')));
    });

    it('verifies writing classes: admin restricted by gymId', async () => {
      // Superuser can write classes anywhere
      await assertSucceeds(setDoc(doc(getDb('superuser_user'), 'classes/new_class_su'), { gymId: 'gym_b', name: 'Spin' }));

      // Admin A can write classes for gym_a, but NOT gym_b
      await assertSucceeds(setDoc(doc(getDb('admin_a'), 'classes/new_class_ok'), { gymId: 'gym_a', name: 'Spin' }));
      await assertFails(setDoc(doc(getDb('admin_a'), 'classes/new_class_fail'), { gymId: 'gym_b', name: 'Spin' }));

      // Member A cannot write classes
      await assertFails(setDoc(doc(getDb('member_a'), 'classes/new_class_member'), { gymId: 'gym_a', name: 'Spin' }));
    });
  });

  // ── 4. Check-ins Collection ──
  describe('/checkins', () => {
    it('verifies reads: members read own check-ins, admins read gym check-ins', async () => {
      // Member A can read own check-in
      await assertSucceeds(getDoc(doc(getDb('member_a'), 'checkins/checkin_a_member_a')));
      // Member A cannot read Member B's check-in
      await assertFails(getDoc(doc(getDb('member_a'), 'checkins/checkin_b_member_b')));

      // Admin A can read check-ins in gym_a but NOT gym_b (Cross-tenant isolation)
      await assertSucceeds(getDoc(doc(getDb('admin_a'), 'checkins/checkin_a_member_a')));
      await assertFails(getDoc(doc(getDb('admin_a'), 'checkins/checkin_b_member_b')));

      // Superuser can read any check-in
      await assertSucceeds(getDoc(doc(getDb('superuser_user'), 'checkins/checkin_b_member_b')));

      // Unauth cannot read check-ins
      await assertFails(getDoc(doc(getDb(null), 'checkins/checkin_a_member_a')));
    });

    it('verifies creation: members can create own, fails for cross-gym/other user creation', async () => {
      // Member A can create a check-in for themselves in gym_a
      await assertSucceeds(setDoc(doc(getDb('member_a'), 'checkins/new_checkin_ok'), { userId: 'member_a', gymId: 'gym_a' }));

      // Member A cannot create check-in for themselves in gym_b
      await assertFails(setDoc(doc(getDb('member_a'), 'checkins/new_checkin_wrong_gym'), { userId: 'member_a', gymId: 'gym_b' }));

      // Member A cannot create check-in for Member B
      await assertFails(setDoc(doc(getDb('member_a'), 'checkins/new_checkin_other_user'), { userId: 'member_b', gymId: 'gym_a' }));
    });

    it('verifies updates/deletions: admins can update/delete gym check-ins, members cannot', async () => {
      // Member A cannot update or delete their own check-in
      await assertFails(updateDoc(doc(getDb('member_a'), 'checkins/checkin_a_member_a'), { gymId: 'gym_b' }));
      await assertFails(deleteDoc(doc(getDb('member_a'), 'checkins/checkin_a_member_a')));

      // Admin A can update/delete gym_a check-ins, but NOT gym_b check-ins
      await assertSucceeds(updateDoc(doc(getDb('admin_a'), 'checkins/checkin_a_member_a'), { notes: 'Updated notes' }));
      await assertSucceeds(deleteDoc(doc(getDb('admin_a'), 'checkins/checkin_a_member_a')));

      // Admin A cannot update gym_b check-ins
      await assertFails(updateDoc(doc(getDb('admin_a'), 'checkins/checkin_b_member_b'), { notes: 'Updated notes' }));
      await assertFails(deleteDoc(doc(getDb('admin_a'), 'checkins/checkin_b_member_b')));
    });
  });

  // ── 5. Bookings Collection ──
  describe('/bookings', () => {
    it('verifies reads: members read own bookings, admins read gym bookings', async () => {
      // Member A can read own booking
      await assertSucceeds(getDoc(doc(getDb('member_a'), 'bookings/booking_a_member_a')));
      // Member A cannot read Member B's booking
      await assertFails(getDoc(doc(getDb('member_a'), 'bookings/booking_b_member_b')));

      // Admin A can read bookings in gym_a but NOT gym_b (Cross-tenant isolation)
      await assertSucceeds(getDoc(doc(getDb('admin_a'), 'bookings/booking_a_member_a')));
      await assertFails(getDoc(doc(getDb('admin_a'), 'bookings/booking_b_member_b')));

      // Unauth cannot read bookings
      await assertFails(getDoc(doc(getDb(null), 'bookings/booking_a_member_a')));
    });

    it('verifies creation: members can create own booking', async () => {
      // Member A can create a booking for themselves in gym_a
      await assertSucceeds(setDoc(doc(getDb('member_a'), 'bookings/new_booking_ok'), { userId: 'member_a', gymId: 'gym_a' }));

      // Member A cannot create booking for themselves in gym_b
      await assertFails(setDoc(doc(getDb('member_a'), 'bookings/new_booking_wrong_gym'), { userId: 'member_a', gymId: 'gym_b' }));

      // Member A cannot create booking for Member B
      await assertFails(setDoc(doc(getDb('member_a'), 'bookings/new_booking_other_user'), { userId: 'member_b', gymId: 'gym_a' }));
    });

    it('verifies updates: member can cancel own booking, admins can update/delete gym bookings', async () => {
      // Member A can update only 'status' and 'cancelledAt' on own booking
      await assertSucceeds(updateDoc(doc(getDb('member_a'), 'bookings/booking_a_member_a'), { status: 'cancelled', cancelledAt: 'now' }));
      // Member A cannot change other fields (e.g. userId or gymId)
      await assertFails(updateDoc(doc(getDb('member_a'), 'bookings/booking_a_member_a'), { userId: 'member_b' }));
      // Member A cannot update Member B's booking
      await assertFails(updateDoc(doc(getDb('member_a'), 'bookings/booking_b_member_b'), { status: 'cancelled' }));

      // Admin A can update/delete gym_a bookings, but NOT gym_b bookings
      await assertSucceeds(updateDoc(doc(getDb('admin_a'), 'bookings/booking_a_member_a'), { status: 'confirmed' }));
      await assertSucceeds(deleteDoc(doc(getDb('admin_a'), 'bookings/booking_a_member_a')));

      await assertFails(updateDoc(doc(getDb('admin_a'), 'bookings/booking_b_member_b'), { status: 'confirmed' }));
      await assertFails(deleteDoc(doc(getDb('admin_a'), 'bookings/booking_b_member_b')));
    });
  });

  // ── 6. Announcements Collection ──
  describe('/announcements', () => {
    it('verifies reads: members and admins read announcements of their own gym', async () => {
      // Member A can read gym_a announcements but NOT gym_b (Cross-tenant isolation)
      await assertSucceeds(getDoc(doc(getDb('member_a'), 'announcements/ann_a1')));
      await assertFails(getDoc(doc(getDb('member_a'), 'announcements/ann_b1')));

      // Admin A can read gym_a announcements but NOT gym_b (Cross-tenant isolation)
      await assertSucceeds(getDoc(doc(getDb('admin_a'), 'announcements/ann_a1')));
      await assertFails(getDoc(doc(getDb('admin_a'), 'announcements/ann_b1')));

      // Superuser can read any announcements
      await assertSucceeds(getDoc(doc(getDb('superuser_user'), 'announcements/ann_b1')));

      // Unauth cannot read announcements
      await assertFails(getDoc(doc(getDb(null), 'announcements/ann_a1')));
    });

    it('verifies writes: admins write announcements for own gym', async () => {
      // Admin A can write announcement for gym_a, but NOT gym_b
      await assertSucceeds(setDoc(doc(getDb('admin_a'), 'announcements/new_ann_ok'), { gymId: 'gym_a', title: 'New A' }));
      await assertFails(setDoc(doc(getDb('admin_a'), 'announcements/new_ann_fail'), { gymId: 'gym_b', title: 'New B' }));

      // Member A cannot write announcements
      await assertFails(setDoc(doc(getDb('member_a'), 'announcements/new_ann_member'), { gymId: 'gym_a', title: 'New A' }));
    });
  });

  // ── 7. Subscription Plans Collection ──
  describe('/subscriptionPlans', () => {
    it('verifies reading plans: cross-tenant reads of plans fail', async () => {
      // Member A (gym_a) cannot read plans in gym_b
      await assertFails(getDoc(doc(getDb('member_a'), 'subscriptionPlans/plan_b1')));

      // Unauthenticated cannot read
      await assertFails(getDoc(doc(getDb(null), 'subscriptionPlans/plan_a1')));
    });

    it('verifies writing plans: admin restricted by gymId', async () => {
      // Superuser can write plans anywhere
      await assertSucceeds(setDoc(doc(getDb('superuser_user'), 'subscriptionPlans/new_plan_su'), { gymId: 'gym_b', name: 'Gold' }));

      // Admin A can write plans for gym_a, but NOT gym_b
      await assertSucceeds(setDoc(doc(getDb('admin_a'), 'subscriptionPlans/new_plan_ok'), { gymId: 'gym_a', name: 'Gold' }));
      await assertFails(setDoc(doc(getDb('admin_a'), 'subscriptionPlans/new_plan_fail'), { gymId: 'gym_b', name: 'Gold' }));

      // Member A cannot write plans
      await assertFails(setDoc(doc(getDb('member_a'), 'subscriptionPlans/new_plan_member'), { gymId: 'gym_a', name: 'Gold' }));
    });
  });

  // ── 8. Products Collection ──
  describe('/products', () => {
    it('verifies reading products: cross-tenant reads of products fail', async () => {
      // Member A (gym_a) cannot read products in gym_b
      await assertFails(getDoc(doc(getDb('member_a'), 'products/product_b1')));

      // Unauthenticated cannot read
      await assertFails(getDoc(doc(getDb(null), 'products/product_a1')));
    });

    it('verifies writing products: admin restricted by gymId', async () => {
      // Superuser can write products anywhere
      await assertSucceeds(setDoc(doc(getDb('superuser_user'), 'products/new_prod_su'), { gymId: 'gym_b', name: 'Drink' }));

      // Admin A can write products for gym_a, but NOT gym_b
      await assertSucceeds(setDoc(doc(getDb('admin_a'), 'products/new_prod_ok'), { gymId: 'gym_a', name: 'Drink' }));
      await assertFails(setDoc(doc(getDb('admin_a'), 'products/new_prod_fail'), { gymId: 'gym_b', name: 'Drink' }));

      // Member A cannot write products
      await assertFails(setDoc(doc(getDb('member_a'), 'products/new_prod_member'), { gymId: 'gym_a', name: 'Drink' }));
    });
  });

  // ── 9. Orders Collection ──
  describe('/orders', () => {
    it('verifies reads: members read own orders, admins read gym orders', async () => {
      // Member A can read own order
      await assertSucceeds(getDoc(doc(getDb('member_a'), 'orders/order_a_member_a')));
      // Member A cannot read Member B's order
      await assertFails(getDoc(doc(getDb('member_a'), 'orders/order_b_member_b')));

      // Admin A can read orders in gym_a but NOT gym_b (Cross-tenant isolation)
      await assertSucceeds(getDoc(doc(getDb('admin_a'), 'orders/order_a_member_a')));
      await assertFails(getDoc(doc(getDb('admin_a'), 'orders/order_b_member_b')));

      // Unauth cannot read orders
      await assertFails(getDoc(doc(getDb(null), 'orders/order_a_member_a')));
    });

    it('verifies creation: members can create own order', async () => {
      // Member A can create an order for themselves in gym_a
      await assertSucceeds(setDoc(doc(getDb('member_a'), 'orders/new_order_ok'), { userId: 'member_a', gymId: 'gym_a' }));

      // Member A cannot create order for themselves in gym_b
      await assertFails(setDoc(doc(getDb('member_a'), 'orders/new_order_wrong_gym'), { userId: 'member_a', gymId: 'gym_b' }));

      // Member A cannot create order for Member B
      await assertFails(setDoc(doc(getDb('member_a'), 'orders/new_order_other_user'), { userId: 'member_b', gymId: 'gym_a' }));
    });

    it('verifies updates/deletions: admins can update/delete gym orders, members cannot', async () => {
      // Member A cannot update or delete their own order
      await assertFails(updateDoc(doc(getDb('member_a'), 'orders/order_a_member_a'), { total: 0 }));
      await assertFails(deleteDoc(doc(getDb('member_a'), 'orders/order_a_member_a')));

      // Admin A can update/delete gym_a orders, but NOT gym_b orders
      await assertSucceeds(updateDoc(doc(getDb('admin_a'), 'orders/order_a_member_a'), { status: 'completed' }));
      await assertSucceeds(deleteDoc(doc(getDb('admin_a'), 'orders/order_a_member_a')));

      await assertFails(updateDoc(doc(getDb('admin_a'), 'orders/order_b_member_b'), { status: 'completed' }));
      await assertFails(deleteDoc(doc(getDb('admin_a'), 'orders/order_b_member_b')));
    });
  });

  // ── 10. Audit Log ──
  describe('/audit_log', () => {
    it('verifies only superusers can read/write audit logs', async () => {
      // Superuser read/write ok
      await assertSucceeds(getDoc(doc(getDb('superuser_user'), 'audit_log/log_1')));
      await assertSucceeds(setDoc(doc(getDb('superuser_user'), 'audit_log/log_2'), { action: 'test' }));

      // Owners, Admins, Members, and Unauthenticated users cannot read or write
      await assertFails(getDoc(doc(getDb('owner_a'), 'audit_log/log_1')));
      await assertFails(setDoc(doc(getDb('owner_a'), 'audit_log/log_2'), { action: 'test' }));

      await assertFails(getDoc(doc(getDb('admin_a'), 'audit_log/log_1')));
      await assertFails(setDoc(doc(getDb('admin_a'), 'audit_log/log_2'), { action: 'test' }));

      await assertFails(getDoc(doc(getDb('member_a'), 'audit_log/log_1')));
      await assertFails(setDoc(doc(getDb('member_a'), 'audit_log/log_2'), { action: 'test' }));

      await assertFails(getDoc(doc(getDb(null), 'audit_log/log_1')));
      await assertFails(setDoc(doc(getDb(null), 'audit_log/log_2'), { action: 'test' }));
    });
  });
});
