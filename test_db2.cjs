const { initializeApp } = require("firebase/app");
const { getFirestore, collection, getDocs } = require("firebase/firestore");
const app = initializeApp({ apiKey: undefined, authDomain: undefined, projectId: undefined });
const firestore = getFirestore(app);
async function test() {
  await getDocs(collection(firestore, "users"));
}
test().catch(e => console.error(e.message));
