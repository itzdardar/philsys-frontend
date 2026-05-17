import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyAXvv2wJ8MSXTaKIc6tWk7fNYJD5hCgBAk",
  authDomain: "philsys-adc6e.firebaseapp.com",
  projectId: "philsys-adc6e",
  storageBucket: "philsys-adc6e.firebasestorage.app",
  messagingSenderId: "627316427023",
  appId: "1:627316427023:web:052363937b5b8732b4167a",
  measurementId: "G-YJ71881WV3"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);