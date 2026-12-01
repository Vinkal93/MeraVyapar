export const FIREBASE_CONFIG = {
  apiKey:
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY ??
    "AIzaSyDHz_fgHEqYAoa3BFTcl9hEcX444HE199c",
  authDomain:
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ??
    "mera-vyapar-f6b18.firebaseapp.com",
  projectId:
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "mera-vyapar-f6b18",
  storageBucket:
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ??
    "mera-vyapar-f6b18.firebasestorage.app",
  messagingSenderId:
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "346540676455",
  appId:
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID ??
    "1:346540676455:web:7e73f3dc8b7e582354cbc2",
  measurementId:
    process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID ?? "G-B7123PNQ6G",
} as const;
