import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import fs from 'fs';

describe('Debug test', () => {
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
      await testEnv.withSecurityRulesDisabled(async (context) => {
        const adminDb = context.firestore();
        await setDoc(doc(adminDb, 'users/superuser_user'), { role: 'superuser', gymId: 'gym_a' });
        await setDoc(doc(adminDb, 'gyms/gym_a'), { name: 'Gym A' });
        await setDoc(doc(adminDb, 'gyms/gym_b'), { name: 'Gym B' });
      });
    }
  });

  it('superuser can read gym_a and gym_b', async () => {
    const db = testEnv.authenticatedContext('superuser_user').firestore();
    await assertSucceeds(getDoc(doc(db, 'gyms/gym_a')));
    await assertSucceeds(getDoc(doc(db, 'gyms/gym_b')));
  });
});
