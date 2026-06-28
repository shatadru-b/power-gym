import {
  doc,
  setDoc,
  addDoc,
  collection,
  getDocs,
  getDoc,
  Timestamp,
  serverTimestamp,
} from 'firebase/firestore';

/**
 * Build a Firestore Timestamp for today (or +dayOffset) at the given hour & minute.
 */
function makeClassTime(hour, minute, dayOffset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return Timestamp.fromDate(d);
}

/**
 * Seed the Firestore database with a default gym config, branches, classes,
 * and an initial superuser document.
 *
 * Idempotent — skips if the gym document already exists.
 */
export async function seedDatabase(db, targetGymId = 'power_gym_default') {
  // Safety: never seed in production
  if (import.meta.env.PROD) {
    console.warn('[seedDatabase] ⚠️ Skipping seed — production environment detected.');
    return;
  }

  const gymRef = doc(db, 'gyms', targetGymId);
  const gymSnap = await getDoc(gymRef);

  if (gymSnap.exists()) {
    console.log('[seedDatabase] Gym config already exists — skipping seed.');
    return;
  }

  console.log('[seedDatabase] Seeding gym config, branches & classes…');

  // ── Gym Config ──
  await setDoc(gymRef, {
    gymId: targetGymId,
    name: 'Power Gym',
    logo: null,
    theme: {
      accentStart: '#FF6B4A',
      accentEnd: '#FF3366',
      bgGradient:
        'linear-gradient(135deg, #e0e5f1 0%, #d0daf0 25%, #e0d0e8 65%, #f0dff0 100%)',
    },
    features: {
      paymentsEnabled: false,
      pushNotifications: false,
    },
    contact: {
      email: 'info@powergym.com',
      phone: '+1234567890',
    },
    createdAt: serverTimestamp(),
  });

  // ── Branches (subcollection of gym) ──
  const branchesRef = collection(db, 'gyms', targetGymId, 'branches');

  await setDoc(doc(branchesRef, 'downtown'), {
    name: 'Downtown',
    address: '123 Main St',
    currentOccupancy: 0,
    maxCapacity: 100,
    gymId: targetGymId,
  });

  await setDoc(doc(branchesRef, 'westside'), {
    name: 'Westside',
    address: '456 West Ave',
    currentOccupancy: 0,
    maxCapacity: 80,
    gymId: targetGymId,
  });

  // ── Classes ──
  const classesRef = collection(db, 'classes');

  const classes = [
    {
      name: 'CrossFit Power',
      date: makeClassTime(18, 0, 0),
      trainer: 'Sarah K.',
      branchId: 'downtown',
      duration: 60,
      category: 'High Intensity',
      capacity: 20,
      bookedSlots: 0,
      gymId: targetGymId,
      isActive: true,
    },
    {
      name: 'Power Yoga',
      date: makeClassTime(19, 30, 0),
      trainer: 'Mike L.',
      branchId: 'downtown',
      duration: 75,
      category: 'Yoga',
      capacity: 15,
      bookedSlots: 0,
      gymId: targetGymId,
      isActive: true,
    },
    {
      name: 'HIIT Burn',
      date: makeClassTime(8, 0, 1),
      trainer: 'Jake R.',
      branchId: 'downtown',
      duration: 45,
      category: 'High Intensity',
      capacity: 25,
      bookedSlots: 0,
      gymId: targetGymId,
      isActive: true,
    },
    {
      name: 'Spin Cycle',
      date: makeClassTime(17, 30, 2),
      trainer: 'Anna T.',
      branchId: 'downtown',
      duration: 50,
      category: 'Cardio',
      capacity: 30,
      bookedSlots: 0,
      gymId: targetGymId,
      isActive: true,
    },
    {
      name: 'Boxing Fundamentals',
      date: makeClassTime(18, 0, 3),
      trainer: 'Carlos M.',
      branchId: 'downtown',
      duration: 60,
      category: 'Strength',
      capacity: 16,
      bookedSlots: 0,
      gymId: targetGymId,
      isActive: true,
    },
    {
      name: 'Pilates Core',
      date: makeClassTime(9, 0, 4),
      trainer: 'Lisa N.',
      branchId: 'westside',
      duration: 55,
      category: 'Flexibility',
      capacity: 20,
      bookedSlots: 0,
      gymId: targetGymId,
      isActive: true,
    },
  ];

  await Promise.all(classes.map((cls) => addDoc(classesRef, cls)));

  console.log(
    '[seedDatabase] ✓ Seeded gym config, 2 branches, and 6 classes.'
  );
}
