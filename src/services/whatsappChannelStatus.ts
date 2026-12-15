import { useEffect, useSyncExternalStore } from "react";
import {
  fetchWhatsAppChannelStatus,
  type WhatsAppChannelStatus,
} from "@/services/whatsappApi";

/** Shared across Agents pages — one network call, reused until TTL expires. */
const TTL_MS = 60_000;

type Snapshot = {
  status: WhatsAppChannelStatus | null;
  loading: boolean;
  failed: boolean;
};

let cache: { at: number; value: WhatsAppChannelStatus } | null = null;
let inflight: Promise<WhatsAppChannelStatus> | null = null;
let failed = false;
let epoch = 0;
const listeners = new Set<() => void>();

/** Stable reference for useSyncExternalStore — never allocate inside getSnapshot. */
let snapshot: Snapshot = {
  status: null,
  loading: false,
  failed: false,
};

function emit() {
  const next: Snapshot = {
    status: cache?.value ?? null,
    loading: Boolean(inflight) && !cache,
    failed,
  };
  if (
    next.status !== snapshot.status ||
    next.loading !== snapshot.loading ||
    next.failed !== snapshot.failed
  ) {
    snapshot = next;
  }
  epoch += 1;
  listeners.forEach((listener) => listener());
}

function getSnapshot(): Snapshot {
  return snapshot;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function loadWhatsAppChannelStatus(options?: {
  force?: boolean;
}): Promise<WhatsAppChannelStatus> {
  const now = Date.now();
  if (!options?.force && cache && now - cache.at < TTL_MS) {
    return cache.value;
  }
  if (inflight) return inflight;

  failed = false;
  inflight = fetchWhatsAppChannelStatus()
    .then((value) => {
      cache = { at: Date.now(), value };
      failed = false;
      inflight = null;
      emit();
      return value;
    })
    .catch((error) => {
      inflight = null;
      failed = true;
      emit();
      throw error;
    });

  emit();
  return inflight;
}

/** Fire-and-forget warm-up (Agents shell / route enter). */
export function prefetchWhatsAppChannelStatus() {
  void loadWhatsAppChannelStatus().catch(() => {
    /* pill shows offline / pending */
  });
}

export function invalidateWhatsAppChannelStatus() {
  cache = null;
  failed = false;
  emit();
}

export function useWhatsAppChannelStatus(options?: { force?: boolean }) {
  const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    void loadWhatsAppChannelStatus({ force: options?.force }).catch(() => {
      /* surfaced via snapshot.failed */
    });
  }, [options?.force]);

  return snap;
}

/** Test/debug helper — not used by UI. */
export function __channelStatusEpoch() {
  return epoch;
}
