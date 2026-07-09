import { initializeApp } from 'firebase/app';
import { getFirestore, doc } from 'firebase/firestore';

const app = initializeApp({ projectId: "test" });
const db = getFirestore(app);

try {
  doc(db, 'gyms', null, 'branches', 'downtown');
} catch (e) {
  console.log(e.name, e.message);
}
