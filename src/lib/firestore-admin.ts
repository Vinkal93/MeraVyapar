import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

declare global {
  var __mvFirebaseAdminApp: App | undefined;
  var __mvFirestore: Firestore | undefined;
}

function getServiceAccountConfig() {
  const projectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    ""
  ).trim();
  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || "").trim();
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || "")
    .replace(/\\n/g, "\n")
    .trim();

  if (!projectId || !clientEmail || !privateKey) {
    return null;
  }

  return { projectId, clientEmail, privateKey };
}

export function isFirestoreConfigured(): boolean {
  return getServiceAccountConfig() !== null;
}

export function getFirebaseAdminApp(): App {
  if (globalThis.__mvFirebaseAdminApp) {
    return globalThis.__mvFirebaseAdminApp;
  }

  const existing = getApps();
  if (existing.length > 0) {
    globalThis.__mvFirebaseAdminApp = existing[0];
    return existing[0];
  }

  const creds = getServiceAccountConfig();
  if (!creds) {
    throw new Error(
      "Firebase Admin credentials (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY) are not configured."
    );
  }

  const app = initializeApp({
    credential: cert({
      projectId: creds.projectId,
      clientEmail: creds.clientEmail,
      privateKey: creds.privateKey,
    }),
  });
  globalThis.__mvFirebaseAdminApp = app;
  return app;
}

export function getFirestoreDb(): Firestore {
  if (!globalThis.__mvFirestore) {
    const db = getFirestore(getFirebaseAdminApp());
    db.settings({ ignoreUndefinedProperties: true });
    globalThis.__mvFirestore = db;
  }
  return globalThis.__mvFirestore;
}
