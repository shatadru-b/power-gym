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
    await assertSucceeds(ownerDb.collection('gyms').doc('power_gym_default').collection('branches').doc('newBranch').set({
      name: 'Test Branch',
      maxCapacity: 100,
      address: 'Test Addr'
    }));
    console.log("SUCCESS: Owner can ADD branches");
  } catch (e) {
    console.error("FAIL: Owner ADDING branches", e.message);
  }
}
main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
