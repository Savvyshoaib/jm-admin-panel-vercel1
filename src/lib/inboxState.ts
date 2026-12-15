/**
 * Local inbox state. Holds what the Joe API does not expose yet: assignment,
 * priority, labels, snooze/resolve, private notes, read cursors and the
 * notification read set. Persisted in localStorage so the UI can be exercised
 * end-to-end; swap the writers for API calls when the backend lands.
 */
import { useSyncExternalStore } from "react";
import type {
  ConversationOverrides,
  PrivateNote,
  Priority,
} from "@/lib/inboxModel";

const STORAGE_KEY = "jm-inbox-state-v1";

export type InboxState = {
  overrides: Record<string, ConversationOverrides>;
  notes: PrivateNote[];
  readNotificationIds: string[];
  /** Layout prefs */
  sidebarOpen: boolean;
  contactPanelOpen: boolean;
};

const EMPTY: InboxState = {
  overrides: {},
  notes: [],
  readNotificationIds: [],
  sidebarOpen: true,
  contactPanelOpen: true,
};

let cached: InboxState | null = null;
const listeners = new Set<() => void>();

function read(): InboxState {
  if (cached) return cached;
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(STORAGE_KEY) : null;
    cached = raw ? { ...EMPTY, ...(JSON.parse(raw) as Partial<InboxState>) } : EMPTY;
  } catch {
    cached = EMPTY;
  }
  return cached;
}

function write(next: InboxState) {
  cached = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* Private mode: keep in memory. */
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function patchOverride(leadId: string, patch: ConversationOverrides) {
  const state = read();
  write({
    ...state,
    overrides: {
      ...state.overrides,
      [leadId]: { ...(state.overrides[leadId] ?? {}), ...patch },
    },
  });
}

export const inboxActions = {
  setAssignee(leadId: string, assignee: { id: string | null; name: string | null }) {
    patchOverride(leadId, { assigneeId: assignee.id, assigneeName: assignee.name });
  },
  setPriority(leadId: string, priority: Priority) {
    patchOverride(leadId, { priority });
  },
  toggleLabel(leadId: string, label: string) {
    const current = read().overrides[leadId]?.labels ?? [];
    const next = current.includes(label)
      ? current.filter((l) => l !== label)
      : [...current, label];
    patchOverride(leadId, { labels: next });
  },
  snooze(leadId: string, until: string | null) {
    patchOverride(leadId, {
      snoozedUntil: until,
      snoozedAt: until ? new Date().toISOString() : null,
      resolvedAt: null,
    });
  },
  resolve(leadId: string) {
    patchOverride(leadId, { resolvedAt: new Date().toISOString(), snoozedUntil: null });
  },
  reopen(leadId: string) {
    patchOverride(leadId, { resolvedAt: null, snoozedUntil: null });
  },
  markRead(leadId: string) {
    patchOverride(leadId, { readAt: new Date().toISOString() });
  },
  addNote(input: { leadId: string; body: string; author: string }): PrivateNote {
    const note: PrivateNote = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      leadId: input.leadId,
      body: input.body.trim(),
      at: new Date().toISOString(),
      author: input.author,
    };
    const state = read();
    write({ ...state, notes: [...state.notes, note] });
    return note;
  },
  markNotificationsRead(ids: string[]) {
    const state = read();
    const set = new Set([...state.readNotificationIds, ...ids]);
    // Keep the set bounded.
    write({ ...state, readNotificationIds: [...set].slice(-500) });
  },
  setSidebarOpen(open: boolean) {
    write({ ...read(), sidebarOpen: open });
  },
  setContactPanelOpen(open: boolean) {
    write({ ...read(), contactPanelOpen: open });
  },
  reset() {
    write(EMPTY);
  },
};

export function useInboxState(): InboxState {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function useLeadNotes(leadId: string | null): PrivateNote[] {
  const state = useInboxState();
  return leadId ? state.notes.filter((note) => note.leadId === leadId) : [];
}

export function useInboxActions() {
  return inboxActions;
}
