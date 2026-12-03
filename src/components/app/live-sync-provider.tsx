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
}

const LiveSyncContext = createContext<LiveSyncContextValue>({
  syncData: null,
  syncing: false,
  lastSyncedAt: null,
  triggerSync: async () => {},
});

const SYNC_CHANNEL = "mv-live-sync";
const SNAPSHOT_PREFIX = "mv_snapshot_";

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

function saveLocalSnapshot(businessId: string, data: LiveSyncPayload) {
  try {
    const compact = JSON.stringify({
      businessId,
      syncedAt: data.syncedAt,
      products: data.products,
      customers: data.customers,
      suppliers: data.suppliers,
      sales: data.sales,
      purchases: data.purchases,
    });
    localStorage.setItem(`${SNAPSHOT_PREFIX}${businessId}`, compact);
    localStorage.setItem(`${SNAPSHOT_PREFIX}last`, compact);
  } catch {
    // ignore quota errors
  }
}

function loadLocalSnapshot(businessId: string): Partial<LiveSyncPayload> | null {
  try {
    const raw =
      localStorage.getItem(`${SNAPSHOT_PREFIX}${businessId}`) ||
      localStorage.getItem(`${SNAPSHOT_PREFIX}last`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LiveSyncPayload>;
    return hasBusinessRecords(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function notifyDataChanged(reason = "mutation") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("mv:sync", { detail: { reason } }));
  try {
    const ch = new BroadcastChannel(SYNC_CHANNEL);
    ch.postMessage({ type: "sync", reason, at: Date.now() });
    ch.close();
  } catch {
    // BroadcastChannel not supported in some environments
  }
}

export function LiveSyncProvider({
  businessId,
  children,
}: {
  businessId: string;
  children: ReactNode;
}) {
  const [syncData, setSyncData] = useState<LiveSyncPayload | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const lastRestoreAtRef = useRef<number>(0);
  const lastReasonRef = useRef<string>("init");

  const triggerSync = useCallback(async () => {
    if (inFlightRef.current) return inFlightRef.current;
    const run = (async () => {
      setSyncing(true);
      try {
        const res = await fetch("/api/sync", { cache: "no-store" });
        if (res.ok) {
          let json = (await res.json()) as LiveSyncPayload;

          // If server DB was wiped or hit a fresh serverless lambda (/tmp), auto-restore from local snapshot!
          const isIntentionalDelete = lastReasonRef.current.includes("delete");
          const now = Date.now();
          if (
            !hasBusinessRecords(json) &&
            !isIntentionalDelete &&
            now - lastRestoreAtRef.current > 2500
          ) {
            const snap = loadLocalSnapshot(businessId);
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
            saveLocalSnapshot(businessId, json);
          }
          lastReasonRef.current = "sync";
          setSyncData(json);
          setLastSyncedAt(json.syncedAt);
        }
      } catch {
        // Keep last good state on transient network error
      } finally {
        setSyncing(false);
        inFlightRef.current = null;
      }
    })();
    inFlightRef.current = run;
    return run;
  }, [businessId]);

  useEffect(() => {
    void triggerSync();
  }, [businessId, triggerSync]);

  useEffect(() => {
    const onSyncEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ reason?: string }>).detail;
      if (detail?.reason) lastReasonRef.current = detail.reason;
      void triggerSync();
    };
    const onFocus = () => {
      void triggerSync();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void triggerSync();
      }
    };

    window.addEventListener("mv:sync", onSyncEvent);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);

    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel(SYNC_CHANNEL);
      channel.onmessage = () => {
        void triggerSync();
      };
    } catch {
      // ignore
    }

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void triggerSync();
      }
    }, 20000);

    return () => {
      window.removeEventListener("mv:sync", onSyncEvent);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      channel?.close();
      window.clearInterval(timer);
    };
  }, [triggerSync]);

  return (
    <LiveSyncContext.Provider
      value={{ syncData, syncing, lastSyncedAt, triggerSync }}
    >
      {children}
    </LiveSyncContext.Provider>
  );
}

export function useLiveSync() {
  return useContext(LiveSyncContext);
}
