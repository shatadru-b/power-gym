import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';

async function main() {
  let testEnv = await initializeTestEnvironment({
    projectId: "demo-power-gym-app",
    firestore: {
      rules: readFileSync('firestore.rules', 'utf8'),
      host: '127.0.0.1',
      port: 8080
    },
  });

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await db.doc('users/testOwner').set({
      role: 'owner',
      gymId: 'power_gym_default'
    });
  });

  const ownerDb = testEnv.authenticatedContext('testOwner').firestore();
  try {
    await assertSucceeds(ownerDb.collection('gyms').doc('power_gym_default').collection('branches').get());
    console.log("SUCCESS: Owner can read branches");
  } catch (e) {
    console.error("FAIL: Owner reading branches", e.message);
  }
}
main().catch(console.error);
