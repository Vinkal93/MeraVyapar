import { type Transaction } from "firebase-admin/firestore";
import { getFirestoreDb } from "./firestore-admin";

export type TenantScopeField = "business_id" | "company_business_id";

export interface TenantListOptions {
  scopeField?: TenantScopeField;
  orderByField?: string;
  orderDirection?: "asc" | "desc";
  limit?: number;
  startAfterId?: string;
}

function assertValidTenantId(businessId: string) {
  if (!businessId || typeof businessId !== "string" || !businessId.trim()) {
    throw new Error("Unauthorized: valid businessId is required for Firestore access.");
  }
}

function matchesTenant(
  data: Record<string, unknown>,
  businessId: string,
  scopeField: TenantScopeField
): boolean {
  if (data[scopeField] === businessId) return true;
  if (scopeField === "business_id" && data.company_business_id === businessId) return true;
  return false;
}

export async function listTenantDocs<T extends Record<string, unknown>>(
  collectionName: string,
  businessId: string,
  options: TenantListOptions = {}
): Promise<Array<T & { id: string }>> {
  assertValidTenantId(businessId);
  const db = getFirestoreDb();
  const scopeField = options.scopeField ?? "business_id";
  let query = db.collection(collectionName).where(scopeField, "==", businessId);

  if (options.orderByField) {
    query = query.orderBy(options.orderByField, options.orderDirection ?? "desc");
  }
  if (options.startAfterId) {
    const cursorSnap = await db.collection(collectionName).doc(options.startAfterId).get();
    if (cursorSnap.exists && matchesTenant(cursorSnap.data() ?? {}, businessId, scopeField)) {
      query = query.startAfter(cursorSnap);
    }
  }
  if (options.limit && options.limit > 0) {
    query = query.limit(Math.min(500, options.limit));
  }

  const snap = await query.get();
  return snap.docs.map((d) => ({
    ...(d.data() as T),
    id: d.id,
  }));
}

export async function getTenantDoc<T extends Record<string, unknown>>(
  collectionName: string,
  docId: string,
  businessId: string,
  scopeField: TenantScopeField = "business_id"
): Promise<(T & { id: string }) | null> {
  assertValidTenantId(businessId);
  if (!docId) return null;
  const db = getFirestoreDb();
  const snap = await db.collection(collectionName).doc(docId).get();
  if (!snap.exists) return null;
  const data = snap.data() as T | undefined;
  if (!data || !matchesTenant(data, businessId, scopeField)) {
    return null;
  }
  return { ...data, id: snap.id };
}

export async function upsertTenantDoc<T extends Record<string, unknown>>(
  collectionName: string,
  docId: string,
  businessId: string,
  data: T,
  scopeField: TenantScopeField = "business_id"
): Promise<void> {
  assertValidTenantId(businessId);
  if (!docId) throw new Error("Document ID is required.");
  const db = getFirestoreDb();
  const ref = db.collection(collectionName).doc(docId);

  await db.runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    if (existing.exists) {
      const existingData = existing.data() ?? {};
      if (!matchesTenant(existingData, businessId, scopeField)) {
        throw new Error(`Forbidden: cross-tenant write denied on ${collectionName}/${docId}.`);
      }
    }
    tx.set(ref, {
      ...data,
      [scopeField]: businessId,
      updated_at: new Date().toISOString(),
    }, { merge: true });
  });
}

export async function deleteTenantDoc(
  collectionName: string,
  docId: string,
  businessId: string,
  scopeField: TenantScopeField = "business_id"
): Promise<boolean> {
  assertValidTenantId(businessId);
  if (!docId) return false;
  const db = getFirestoreDb();
  const ref = db.collection(collectionName).doc(docId);

  return db.runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    if (!existing.exists) return false;
    const existingData = existing.data() ?? {};
    if (!matchesTenant(existingData, businessId, scopeField)) {
      throw new Error(`Forbidden: cross-tenant delete denied on ${collectionName}/${docId}.`);
    }
    tx.delete(ref);
    return true;
  });
}

export async function runTenantTransaction<T>(
  fn: (tx: Transaction) => Promise<T>
): Promise<T> {
  const db = getFirestoreDb();
  return db.runTransaction(fn);
}
