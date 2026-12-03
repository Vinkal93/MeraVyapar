"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { LiveSyncPayload } from "@/lib/live-calc";

interface LiveSyncContextValue {
  syncData: LiveSyncPayload | null;
  syncing: boolean;
  lastSyncedAt: string | null;
  triggerSync: () => Promise<void>;
  mutateSyncData: (updater: (prev: LiveSyncPayload) => LiveSyncPayload) => void;
}

const LiveSyncContext = createContext<LiveSyncContextValue>({
  syncData: null,
  syncing: false,
  lastSyncedAt: null,
  triggerSync: async () => {},
  mutateSyncData: () => {},
});

const SYNC_CHANNEL = "mv-live-sync";
const TENANT_PREFIX = "mv_tenant_";

function tenantKey(userEmail: string, businessId: string) {
  return `${TENANT_PREFIX}${userEmail.toLowerCase()}__${businessId}`;
}

function tenantLatestKey(userEmail: string) {
  return `${TENANT_PREFIX}${userEmail.toLowerCase()}__latest`;
}

export function notifyDataChanged(reason = "mutation") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("mv:sync", { detail: { reason } }));
  try {
    const ch = new BroadcastChannel(SYNC_CHANNEL);
    ch.postMessage({ type: "sync", reason, at: Date.now() });
    ch.close();
  } catch {
    // ignore
  }
}

function hasBusinessRecords(data: Partial<LiveSyncPayload> | null | undefined): boolean {
  if (!data) return false;
  return Boolean(
    (data.products && data.products.length > 0) ||
      (data.customers && data.customers.length > 0) ||
      (data.suppliers && data.suppliers.length > 0) ||
      (data.sales && data.sales.length > 0) ||
      (data.purchases && data.purchases.length > 0)
  );
}

function saveTenantSnapshot(userEmail: string, businessId: string, data: LiveSyncPayload) {
  try {
    const compact = JSON.stringify({
      businessId,
      syncedAt: data.syncedAt,
      transactions: data.transactions?.slice(0, 200) ?? [],
      products: data.products ?? [],
      customers: data.customers ?? [],
      suppliers: data.suppliers ?? [],
      sales: data.sales?.slice(0, 200) ?? [],
      purchases: data.purchases?.slice(0, 200) ?? [],
    });
    localStorage.setItem(tenantKey(userEmail, businessId), compact);
    localStorage.setItem(tenantLatestKey(userEmail), compact);
  } catch {
    // ignore quota errors
  }
}

function loadTenantSnapshot(userEmail: string, businessId: string): LiveSyncPayload | null {
  try {
    const raw =
      localStorage.getItem(tenantKey(userEmail, businessId)) ||
      localStorage.getItem(tenantLatestKey(userEmail));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LiveSyncPayload;
    return hasBusinessRecords(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function LiveSyncProvider({
  businessId,
  userEmail,
  children,
}: {
  businessId: string;
  userEmail: string;
  children: ReactNode;
}) {
  const [syncData, setSyncData] = useState<LiveSyncPayload | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const lastRestoreAtRef = useRef<number>(0);
  const lastFocusSyncRef = useRef<number>(0);
  const lastReasonRef = useRef<string>("init");

  const triggerSync = useCallback(async () => {
    if (inFlightRef.current) return inFlightRef.current;
    const run = (async () => {
      setSyncing(true);
      try {
        const res = await fetch("/api/sync", { cache: "no-store" });
        if (res.ok) {
          let json = (await res.json()) as LiveSyncPayload;

          // Multi-tenant auto-restore if serverless container has empty /tmp DB
          const isIntentionalDelete = lastReasonRef.current.includes("delete");
          const now = Date.now();
          if (
            !hasBusinessRecords(json) &&
            !isIntentionalDelete &&
            now - lastRestoreAtRef.current > 2500
          ) {
            const snap = loadTenantSnapshot(userEmail, businessId);
            if (snap) {
              lastRestoreAtRef.current = now;
              const restoreRes = await fetch("/api/sync/restore", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(snap),
              });
              if (restoreRes.ok) {
                const reRes = await fetch("/api/sync", { cache: "no-store" });
                if (reRes.ok) {
                  json = (await reRes.json()) as LiveSyncPayload;
                }
              }
            }
          }

          if (hasBusinessRecords(json) || isIntentionalDelete) {
            saveTenantSnapshot(userEmail, businessId, json);
          }
          lastReasonRef.current = "sync";
          setSyncData(json);
          setLastSyncedAt(json.syncedAt);
        }
      } catch {
        // Keep cached state on transient error
      } finally {
        setSyncing(false);
        inFlightRef.current = null;
      }
    })();
    inFlightRef.current = run;
    return run;
  }, [businessId, userEmail]);

  const mutateSyncData = useCallback(
    (updater: (prev: LiveSyncPayload) => LiveSyncPayload) => {
      setSyncData((prev) => {
        const base: LiveSyncPayload = prev ?? {
          businessId,
          syncedAt: new Date().toISOString(),
          transactions: [],
          sales: [],
          purchases: [],
          products: [],
          customers: [],
          suppliers: [],
          accounts: null,
          audit: null,
        };
        const next = { ...updater(base), syncedAt: new Date().toISOString() };
        saveTenantSnapshot(userEmail, businessId, next);
        setLastSyncedAt(next.syncedAt);
        return next;
      });
    },
    [businessId, userEmail]
  );

  // Instant 0ms hydration from tenant-scoped local cache, then background sync
  useEffect(() => {
    const cached = loadTenantSnapshot(userEmail, businessId);
    if (cached) {
      setSyncData(cached);
      setLastSyncedAt(cached.syncedAt);
    }
    void triggerSync();
  }, [businessId, userEmail, triggerSync]);

  useEffect(() => {
    const onSyncEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ reason?: string }>).detail;
      if (detail?.reason) lastReasonRef.current = detail.reason;
      void triggerSync();
    };
    const onFocus = () => {
      const now = Date.now();
      if (now - lastFocusSyncRef.current > 10000) {
        lastFocusSyncRef.current = now;
        void triggerSync();
      }
    };

    window.addEventListener("mv:sync", onSyncEvent);
    window.addEventListener("focus", onFocus);

    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel(SYNC_CHANNEL);
      channel.onmessage = () => {
        void triggerSync();
      };
    } catch {
      // ignore
    }

    return () => {
      window.removeEventListener("mv:sync", onSyncEvent);
      window.removeEventListener("focus", onFocus);
      channel?.close();
    };
  }, [triggerSync]);

  return (
    <LiveSyncContext.Provider
      value={{ syncData, syncing, lastSyncedAt, triggerSync, mutateSyncData }}
    >
      {children}
    </LiveSyncContext.Provider>
  );
}

export function useLiveSync() {
  return useContext(LiveSyncContext);
}
