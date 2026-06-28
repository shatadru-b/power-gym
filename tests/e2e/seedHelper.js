import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';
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


const PROJECT_ID = 'power-gym-app-c10b3';
const AUTH_EMULATOR = 'http://127.0.0.1:9099';

let testEnv;

async function getTestEnv() {
  if (!testEnv) {
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        host: '127.0.0.1',
        port: 8080,
      },
    });
  }
  return testEnv;
}

export async function setFirestoreDoc(path, data) {
  const env = await getTestEnv();
  await env.withSecurityRulesDisabled(async (context) => {
    const adminDb = context.firestore();
    await setDoc(doc(adminDb, path), data);
  });
}

export async function clearEmulators() {
  // Clear Firestore
  const env = await getTestEnv();
  await env.clearFirestore();

  // Clear Auth
  const authRes = await fetch(
    `${AUTH_EMULATOR}/emulator/v1/projects/${PROJECT_ID}/accounts`,
    { method: 'DELETE' }
  );
  if (!authRes.ok) {
    console.error('Failed to clear Auth emulator:', await authRes.text());
  }
}

export async function seedMockData() {
  await clearEmulators();

  console.log('Seeding mock users...');

  const usersToCreate = [
    { email: 'superuser@test.com', role: 'superuser', gymId: 'global', displayName: 'Super User' },
    { email: 'owner@test.com', role: 'owner', gymId: 'power_gym_default', displayName: 'Gym Owner' },
    { email: 'admin@test.com', role: 'admin', gymId: 'power_gym_default', displayName: 'Gym Admin' },
    { email: 'member@test.com', role: 'member', gymId: 'power_gym_default', displayName: 'Test Member', phone: '123-456-7890', emergencyContact: '911', membershipStatus: 'active' },
    { email: 'banned@test.com', role: 'member', gymId: 'power_gym_default', displayName: 'Banned Member', phone: '000-000-0000', emergencyContact: 'None', membershipStatus: 'banned' },
    { email: 'suspended_owner@test.com', role: 'owner', gymId: 'power_gym_default', displayName: 'Suspended Owner' },
  ];

  const uids = {};

  for (const u of usersToCreate) {
    // Create Auth User
    const authUrl = `${AUTH_EMULATOR}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`;
    const authRes = await fetch(authUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: u.email,
        password: 'password123',
        returnSecureToken: true,
      }),
    });

    if (!authRes.ok) {
      const text = await authRes.text();
      throw new Error(`Failed to create auth user ${u.email}: ${authRes.status} ${text}`);
    }

    const authData = await authRes.json();
    const uid = authData.localId;
    uids[u.email] = uid;

    // Create corresponding Firestore /users/{uid} document
    const userDoc = {
      email: u.email,
      role: u.role,
      gymId: u.gymId,
      displayName: u.displayName,
      membershipStatus: u.membershipStatus || 'active',
      membershipTier: u.role === 'member' ? 'basic' : 'n/a',
      joinedAt: new Date(),
      streakDays: 0,
      branchId: u.role === 'member' ? 'downtown' : null,
    };

    if (u.phone) userDoc.phone = u.phone;
    if (u.emergencyContact) userDoc.emergencyContact = u.emergencyContact;

    await setFirestoreDoc(`users/${uid}`, userDoc);
  }

  // Write UIDs map to local file
  fs.writeFileSync('tests/e2e/uids.json', JSON.stringify(uids, null, 2));

  console.log('Seeding gym and branch configs...');
  // Seed gym
  await setFirestoreDoc('gyms/power_gym_default', {
    gymId: 'power_gym_default',
    name: 'Power Gym',
    status: 'active',
    theme: {
      accentStart: '#FF6B4A',
      accentEnd: '#FF3366',
      bgGradient: 'linear-gradient(135deg, #e0e5f1 0%, #d0daf0 25%, #e0d0e8 65%, #f0dff0 100%)',
    },
    features: {
      paymentsEnabled: false,
      pushNotifications: false,
    },
    contact: {
      email: 'info@powergym.com',
      phone: '+1234567890',
    },
    createdAt: new Date(),
  });

  // Seed branches
  await setFirestoreDoc('gyms/power_gym_default/branches/downtown', {
    name: 'Downtown',
    address: '123 Main St',
    currentOccupancy: 0,
    maxCapacity: 100,
    gymId: 'power_gym_default',
  });

  console.log('Seeding classes...');
  // Seed classes (using tomorrow's date to make sure it displays in the classes list and is future/active)
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(18, 0, 0, 0);

  await setFirestoreDoc('classes/class_test_1', {
    name: 'CrossFit Power E2E',
    date: tomorrow,
    trainer: 'Sarah K.',
    branchId: 'downtown',
    duration: 60,
    category: 'High Intensity',
    capacity: 20,
    bookedSlots: 0,
    gymId: 'power_gym_default',
    isActive: true,
  });

  console.log('Seed completed successfully.');
}
