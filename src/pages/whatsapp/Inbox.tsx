import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useParams, useSearch } from "wouter";
import { ArrowLeft, Inbox as InboxIcon, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/admin/EmptyState";
import { Button } from "@/components/ui/button";
import { Composer, type ComposerMode, type SendIntent } from "@/components/whatsapp/inbox/Composer";
import { ContactPanel } from "@/components/whatsapp/inbox/ContactPanel";
import { ConversationHeader } from "@/components/whatsapp/inbox/ConversationHeader";
import { ConversationList } from "@/components/whatsapp/inbox/ConversationList";
import { ConversationThread } from "@/components/whatsapp/inbox/ConversationThread";
import { InboxSidebar, type InboxView } from "@/components/whatsapp/inbox/InboxSidebar";
import { JoeInsightTab } from "@/components/whatsapp/inbox/JoeInsightTab";
import { useAuth } from "@/contexts/AuthContext";
import type {
  KnowledgeDocument,
  WhatsAppLead,
  WhatsAppThreadMessage,
  WhatsAppWebinar,
} from "@/data/whatsappWorkerMock";
import { ApiError } from "@/lib/apiClient";
import {
  ATTENTION_REASONS,
  buildConversation,
  filterConversations,
  FOLDERS,
  NO_ADVANCED_FILTERS,
  tabCounts,
  type AdvancedFilters,
  type Conversation,
  type FolderId,
  type ListTab,
  type SortId,
  type StatusFilter,
} from "@/lib/inboxModel";
import { inboxActions, useInboxState, useLeadNotes } from "@/lib/inboxState";
import { useExecutionLog } from "@/lib/whatsappGovernance";
import { readConversation } from "@/lib/whatsappIntelligence";
import { useReviewGuidance } from "@/lib/whatsappWorkerConfig";
import { suggestedReplies, useNow, useReplySla, type SuggestedReply } from "@/lib/whatsappOps";
import { cn } from "@/lib/utils";
import type { InternalUser } from "@/models";
import { fetchAgents } from "@/services/usersApi";
import {
  fetchAllWhatsAppLeadMessages,
  fetchAllWhatsAppLeads,
  fetchKnowledgeDocuments,
  fetchWhatsAppLeadThread,
  fetchWhatsAppWebinars,
  handoffWhatsAppLead,
  resumeWhatsAppLeadHandoff,
  sendWhatsAppLeadMessage,
} from "@/services/whatsappApi";
import { useWhatsAppChannelStatus } from "@/services/whatsappChannelStatus";

const LIST_POLL_MS = 30_000;
const THREAD_POLL_MS = 3_000;
const CUSTOM_LABELS = ["Hot lead", "Needs brochure", "Mortgage query", "Follow up Monday", "VIP"];

function errorText(err: unknown, fallback: string) {
  return err instanceof ApiError ? err.message : err instanceof Error ? err.message : fallback;
}

function mergeMessages(
  current: WhatsAppThreadMessage[],
  incoming: WhatsAppThreadMessage[],
): WhatsAppThreadMessage[] {
  const byId = new Map<string, WhatsAppThreadMessage>();
  for (const m of incoming) if (m.id) byId.set(m.id, m);
  const now = Date.now();
  for (const m of current) {
    if (!m.id.startsWith("local-")) {
      // Keep history already loaded (the poll only re-reads the first and last pages).
      if (m.id && !byId.has(m.id)) byId.set(m.id, m);
      continue;
    }
    if (now - new Date(m.at).getTime() > 60_000) continue;
    const echoed = incoming.some(
      (row) => row.role === m.role && row.body.trim() === m.body.trim() &&
        Math.abs(new Date(row.at).getTime() - new Date(m.at).getTime()) < 120_000,
    );
    if (!echoed) byId.set(m.id, m);
  }
  return [...byId.values()].sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

type ThreadTab = "messages" | "joe";

export function WhatsAppInboxPage() {
  const params = useParams<{ id?: string }>();
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const viewerName = user?.name ?? null;
  const inbox = useInboxState();
  const [slaMinutes] = useReplySla();
  const now = useNow(15_000);
  const [guidance] = useReviewGuidance();
  const channel = useWhatsAppChannelStatus();
  const executionLog = useExecutionLog();

  const [leads, setLeads] = useState<WhatsAppLead[]>([]);
  const [webinars, setWebinars] = useState<WhatsAppWebinar[]>([]);
  const [agents, setAgents] = useState<InternalUser[]>([]);
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Deep links from the Overview board: /whatsapp/inbox?tab=unassigned&folder=overdue&status=open
  const searchString = useSearch();
  const initial = useMemo(() => {
    const q = new URLSearchParams(searchString);
    const tab = q.get("tab");
    const folder = q.get("folder");
    const status = q.get("status");
    const tabs: ListTab[] = ["mine", "unassigned", "all"];
    const attention = q.get("attention");
    const sorts: SortId[] = ["latest", "waiting", "priority", "attention"];
    const statuses: StatusFilter[] = ["open", "pending", "snoozed", "resolved"];
    return {
      tab: tabs.find((t) => t === tab) ?? "all",
      folder: (FOLDERS.find((f) => f.id === folder)?.id ?? "all") as FolderId,
      status: statuses.find((s) => s === status) ?? ("all" as StatusFilter),
      assignee: q.get("assignee")?.trim() || null,
      attention:
        attention === "any" || ATTENTION_REASONS.some((r) => r.id === attention) ? attention! : "all",
      sort: sorts.find((s) => s === q.get("sort")) ?? ("latest" as SortId),
    };
    // Only the first render seeds the view; later navigation keeps the user's own filters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [view, setView] = useState<InboxView>({ tab: initial.tab, folder: initial.folder, label: null, assignee: initial.assignee });
  const [status, setStatus] = useState<StatusFilter>(initial.status);
  const [sort, setSort] = useState<SortId>(initial.sort);
  const [search, setSearch] = useState("");
  const [advanced, setAdvanced] = useState<AdvancedFilters>({
    ...NO_ADVANCED_FILTERS,
    attention: initial.attention,
  });
  const [pool, setPool] = useState({ total: 0, truncated: false });
  const [sidebarMobileOpen, setSidebarMobileOpen] = useState(false);
  const [contactMobileOpen, setContactMobileOpen] = useState(false);

  const selectedId = params.id ? decodeURIComponent(params.id) : null;
  const [messages, setMessages] = useState<WhatsAppThreadMessage[]>([]);
  const [threadLoading, setThreadLoading] = useState(false);
  const [threadTotal, setThreadTotal] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [threadTab, setThreadTab] = useState<ThreadTab>("messages");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [composerMode, setComposerMode] = useState<ComposerMode>("reply");
  const [sending, setSending] = useState<SendIntent | null>(null);
  const [busy, setBusy] = useState(false);
  const [personSentIds, setPersonSentIds] = useState<Set<string>>(() => new Set());
  const messagesRef = useRef<WhatsAppThreadMessage[]>([]);

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [leadRes, webinarRes] = await Promise.all([
        fetchAllWhatsAppLeads(),
        fetchWhatsAppWebinars({ limit: 50, offset: 0 }).catch(() => ({ items: [] as WhatsAppWebinar[] })),
      ]);
      setLeads(leadRes.items);
      setPool({ total: leadRes.total, truncated: leadRes.truncated });
      setWebinars(webinarRes.items);
    } catch (err) {
      const message = errorText(err, "Unable to load conversations.");
      setError(message);
      if (!silent) toast.error(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, LIST_POLL_MS);
    return () => window.clearInterval(id);
  }, [load]);

  useEffect(() => {
    void fetchAgents()
      .then(({ items }) =>
        setAgents(
          items
            .filter((u) => u.status === "active" || u.status === "invited")
            .sort((a, b) => a.name.localeCompare(b.name)),
        ),
      )
      .catch(() => setAgents([]));
    void fetchKnowledgeDocuments()
      .then((res) => setDocuments(Array.isArray(res) ? res : (res as { items?: KnowledgeDocument[] }).items ?? []))
      .catch(() => setDocuments([]));
  }, []);

  const conversations = useMemo<Conversation[]>(
    () =>
      leads.map((lead) =>
        buildConversation(lead, { webinars, overrides: inbox.overrides[lead.id], slaMinutes, now }),
      ),
    [leads, webinars, inbox.overrides, slaMinutes, now],
  );

  const filtered = useMemo(
    () =>
      filterConversations(conversations, {
        tab: view.tab,
        status,
        folder: view.folder,
        label: view.label,
        assignee: view.assignee,
        search,
        viewerName,
        sort,
        advanced,
      }),
    [conversations, view, status, search, viewerName, sort, advanced],
  );
  const counts = useMemo(() => tabCounts(conversations, viewerName), [conversations, viewerName]);
  const selected = useMemo(
    () => conversations.find((c) => c.id === selectedId) ?? null,
    [conversations, selectedId],
  );
  const notes = useLeadNotes(selectedId);

  // Thread: load on selection, poll while visible.
  useEffect(() => {
    messagesRef.current = [];
    setMessages([]);
    setThreadTotal(0);
    setThreadTab("messages");
    if (!selectedId) return;
    inboxActions.markRead(selectedId);
    let cancelled = false;
    let timer: number | null = null;
    let inFlight = false;
    setThreadLoading(true);
    const tick = async () => {
      if (cancelled || inFlight || document.visibilityState === "hidden") return;
      inFlight = true;
      try {
        const res = await fetchWhatsAppLeadThread(selectedId);
        if (cancelled) return;
        const merged = mergeMessages(messagesRef.current, res.items);
        messagesRef.current = merged;
        setMessages(merged);
        setThreadTotal(res.total);
      } catch {
        /* next poll retries */
      } finally {
        inFlight = false;
        if (!cancelled) setThreadLoading(false);
      }
    };
    const schedule = () => {
      if (cancelled) return;
      timer = window.setTimeout(() => void tick().finally(schedule), THREAD_POLL_MS);
    };
    void tick().finally(schedule);
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [selectedId]);

  // Mark read whenever a new inbound message lands while the thread is open.
  useEffect(() => {
    if (selectedId && messages.length) inboxActions.markRead(selectedId);
  }, [selectedId, messages.length]);

  const insight = useMemo(() => {
    if (!selected) return null;
    return readConversation({
      lead: selected.lead,
      messages,
      documents,
      webinars,
      slaMinutes,
      now,
      channelConnected: channel.status?.connected ?? null,
      guidance,
    });
  }, [selected, messages, documents, webinars, slaMinutes, now, channel.status?.connected, guidance]);

  const canned = useMemo<SuggestedReply[]>(() => {
    if (!selected) return [];
    const base = suggestedReplies(selected.lead, messages);
    if (insight?.reply && !base.some((b) => b.text === insight.reply)) {
      base.push({ id: `insight-${insight.scenario}`, label: insight.replyLabel, text: insight.reply, fromJoe: false });
    }
    return base;
  }, [selected, messages, insight]);

  const observations = useMemo(
    () => (selectedId ? executionLog.filter((row) => row.leadId === selectedId) : []),
    [executionLog, selectedId],
  );

  const loadHistory = async () => {
    if (!selectedId) return;
    const leadId = selectedId;
    setHistoryLoading(true);
    try {
      const res = await fetchAllWhatsAppLeadMessages(leadId);
      if (leadId !== selectedId) return;
      const merged = mergeMessages(messagesRef.current, res.items);
      messagesRef.current = merged;
      setMessages(merged);
      setThreadTotal(res.total);
    } catch (err) {
      toast.error(errorText(err, "Could not load earlier messages."));
    } finally {
      setHistoryLoading(false);
    }
  };

  const select = (id: string) => setLocation(`/whatsapp/inbox/${encodeURIComponent(id)}`);
  const draft = selectedId ? drafts[selectedId] ?? "" : "";
  const setDraft = (value: string) => {
    if (!selectedId) return;
    setDrafts((d) => ({ ...d, [selectedId]: value }));
  };

  const patchLead = (next: WhatsAppLead | null, id: string) => {
    if (next) setLeads((rows) => rows.map((l) => (l.id === id ? { ...l, ...next } : l)));
    else void load(true);
  };

  const takeOver = async (reason = "Taken over from the inbox") => {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await handoffWhatsAppLead(selected.id, reason);
      patchLead(res.lead, selected.id);
      inboxActions.reopen(selected.id);
      toast.success(res.message || "You own this chat. Joe is paused.");
    } catch (err) {
      toast.error(errorText(err, "Could not take over this chat."));
    } finally {
      setBusy(false);
    }
  };

  const handBack = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await resumeWhatsAppLeadHandoff(selected.id);
      patchLead(res.lead, selected.id);
      toast.success(res.message || "Joe will continue this chat.");
    } catch (err) {
      toast.error(errorText(err, "Joe could not resume this chat."));
    } finally {
      setBusy(false);
    }
  };

  const send = async (intent: SendIntent) => {
    if (!selected || !selectedId) return;
    const text = draft.trim();
    if (!text) return;
    const author = user?.name?.trim() || user?.email || "Admin";
    if (intent === "note") {
      inboxActions.addNote({ leadId: selectedId, body: text, author });
      setDraft("");
      toast.success("Note added");
      return;
    }
    setSending(intent);
    try {
      if (selected.status === "pending") {
        // Chatwoot semantics: a person replying takes the conversation from the bot.
        try {
          const res = await handoffWhatsAppLead(selectedId, "Replied from the inbox");
          patchLead(res.lead, selectedId);
        } catch {
          /* The send still goes through; Joe may also reply. Surface below. */
        }
      }
      const result = await sendWhatsAppLeadMessage(
        selectedId,
        { text, sentBy: author },
        `inbox-${selectedId}-${Date.now()}`,
      );
      const fallback: WhatsAppThreadMessage = {
        id: `local-${Date.now()}`,
        leadId: selectedId,
        role: "joe",
        body: text,
        at: new Date().toISOString(),
        status: "sent",
      };
      const next: WhatsAppThreadMessage = result.item
        ? { ...fallback, ...result.item, id: result.item.id || fallback.id, body: result.item.body || text, role: "joe" }
        : fallback;
      const merged = [...messagesRef.current.filter((m) => m.id !== next.id), next];
      messagesRef.current = merged;
      setMessages(merged);
      setPersonSentIds((ids) => new Set(ids).add(next.id));
      setDraft("");
      if (inbox.overrides[selectedId]?.resolvedAt) inboxActions.reopen(selectedId);
      if (intent === "send_handback") {
        try {
          const res = await resumeWhatsAppLeadHandoff(selectedId);
          patchLead(res.lead, selectedId);
          toast.success(res.message || "Sent. Joe continues this chat.");
        } catch (err) {
          toast.error(errorText(err, "Sent, but Joe did not resume."));
        }
      } else {
        toast.success("Sent on WhatsApp.");
      }
      setLeads((rows) =>
        rows.map((l) => (l.id === selectedId ? { ...l, lastContactedAt: next.at } : l)),
      );
    } catch (err) {
      toast.error(errorText(err, "Unable to send the reply."));
    } finally {
      setSending(null);
    }
  };

  // j / k and arrow keys move through the list when focus is not in a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "TEXTAREA" || target.tagName === "INPUT" || target.isContentEditable)) return;
      if (!["ArrowDown", "ArrowUp", "j", "k"].includes(e.key)) return;
      if (filtered.length === 0) return;
      const index = filtered.findIndex((c) => c.id === selectedId);
      const dir = e.key === "ArrowDown" || e.key === "j" ? 1 : -1;
      const nextIndex = index === -1 ? 0 : Math.min(filtered.length - 1, Math.max(0, index + dir));
      e.preventDefault();
      select(filtered[nextIndex]!.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const canHandBack = Boolean(selected && selected.lead.canResumeAutomation);
  const contactOpen = inbox.contactPanelOpen;
  const wide = () => window.matchMedia("(min-width: 1280px)").matches;
  const toggleContact = () => {
    // Wide screens pin the contact panel; narrower ones overlay it.
    if (wide()) inboxActions.setContactPanelOpen(!contactOpen);
    else setContactMobileOpen((open) => !open);
  };

  if (error && !loading && leads.length === 0) {
    return (
      <EmptyState
        title="Could not load the inbox"
        description={error}
        action={<Button className="rounded-xl" onClick={() => void load()}>Retry</Button>}
      />
    );
  }

  return (
    <div className="-mx-4 -my-4 flex min-h-0 flex-1 overflow-hidden sm:-mx-6 lg:-my-4">
      {/* Folders */}
      <InboxSidebar
        conversations={conversations}
        view={view}
        onView={(next) => {
          setView(next);
          setSidebarMobileOpen(false);
        }}
        viewerName={viewerName}
        onClose={() => {
          setSidebarMobileOpen(false);
          inboxActions.setSidebarOpen(false);
        }}
        className={cn(
          sidebarMobileOpen
            ? "absolute inset-y-0 left-0 z-20 flex bg-background shadow-2xl"
            : inbox.sidebarOpen
              ? "hidden 2xl:flex"
              : "hidden",
        )}
      />
      {sidebarMobileOpen ? (
        <button
          type="button"
          aria-label="Close folders"
          className="absolute inset-0 z-10 bg-black/40 2xl:hidden"
          onClick={() => setSidebarMobileOpen(false)}
        />
      ) : null}

      {/* List */}
      <ConversationList
        conversations={filtered}
        poolSize={conversations.length}
        poolTruncated={pool.truncated}
        poolTotal={pool.total}
        resetKey={JSON.stringify([view, status, sort, search, advanced])}
        search={search}
        onSearch={setSearch}
        advanced={advanced}
        onAdvanced={setAdvanced}
        counts={counts}
        tab={view.tab}
        onTab={(tab) => setView((v) => ({ ...v, tab }))}
        status={status}
        onStatus={setStatus}
        sort={sort}
        onSort={setSort}
        selectedId={selectedId}
        onSelect={select}
        loading={loading}
        refreshing={refreshing}
        onRefresh={() => void load(true)}
        now={now}
        onOpenSidebar={() => {
          // Wide screens pin the folder rail; narrower ones overlay it.
          if (window.matchMedia("(min-width: 1536px)").matches) inboxActions.setSidebarOpen(!inbox.sidebarOpen);
          else setSidebarMobileOpen((open) => !open);
        }}
        className={cn(selectedId ? "hidden lg:flex" : "flex w-full lg:w-[20rem]")}
      />

      {/* Thread */}
      <main className={cn("relative flex min-w-0 flex-1 flex-col", !selectedId && "hidden lg:flex")}>
        {selected ? (
          <>
            <div className="flex items-center lg:hidden">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="m-1 rounded-lg"
                onClick={() => setLocation("/whatsapp/inbox")}
              >
                <ArrowLeft className="size-4" /> Conversations
              </Button>
            </div>
            <ConversationHeader
              conversation={selected}
              busy={busy}
              canHandBack={canHandBack}
              contactPanelOpen={contactOpen || contactMobileOpen}
              onToggleContactPanel={toggleContact}
              onTakeOver={() => void takeOver()}
              onHandBack={() => void handBack()}
              onSnooze={(until) => {
                inboxActions.snooze(selected.id, until);
                toast.success("Snoozed");
              }}
              onResolve={() => {
                inboxActions.resolve(selected.id);
                toast.success("Resolved");
              }}
              onReopen={() => inboxActions.reopen(selected.id)}
              now={now}
            />
            <div className="flex items-center gap-1 border-b border-white/8 px-3" role="tablist" aria-label="Thread view">
              {(
                [
                  { id: "messages", label: "Messages", icon: InboxIcon },
                  { id: "joe", label: "Joe's reasoning", icon: Sparkles },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={threadTab === t.id}
                  onClick={() => setThreadTab(t.id)}
                  className={cn(
                    "-mb-px inline-flex items-center gap-1.5 border-b-2 px-2.5 py-2 text-xs font-medium transition-colors",
                    threadTab === t.id
                      ? "border-primary text-primary"
                      : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  <t.icon className="size-3.5" aria-hidden />
                  {t.label}
                </button>
              ))}
              {insight && !insight.keepAutomation && threadTab === "messages" ? (
                <span className="ml-auto hidden text-[11px] text-destructive sm:inline">{insight.title}</span>
              ) : null}
            </div>
            {threadTab === "messages" ? (
              <>
                <ConversationThread
                  conversation={selected}
                  messages={messages}
                  notes={notes}
                  personSentIds={personSentIds}
                  loading={threadLoading}
                  totalMessages={threadTotal}
                  loadingHistory={historyLoading}
                  onLoadHistory={() => void loadHistory()}
                />
                <Composer
                  conversation={selected}
                  mode={composerMode}
                  onMode={setComposerMode}
                  draft={draft}
                  onDraft={setDraft}
                  canned={canned}
                  sending={sending}
                  canHandBack={canHandBack}
                  onSend={(intent) => void send(intent)}
                />
              </>
            ) : (
              <JoeInsightTab conversation={selected} insight={insight} observations={observations} />
            )}
          </>
        ) : loading ? (
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">Loading…</div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            <span className="mb-3 inline-flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/25">
              <InboxIcon className="size-5" aria-hidden />
            </span>
            <p className="font-serif text-lg">Select a conversation</p>
            <p className="mt-1 text-xs text-muted-foreground">↑ ↓ moves through the list</p>
          </div>
        )}
      </main>

      {/* Contact panel */}
      {selected && contactMobileOpen ? (
        <button
          type="button"
          aria-label="Close contact panel"
          className="absolute inset-0 z-10 bg-black/40 xl:hidden"
          onClick={() => setContactMobileOpen(false)}
        />
      ) : null}
      {selected && (contactOpen || contactMobileOpen) ? (
        <ContactPanel
          conversation={selected}
          agents={agents}
          notes={notes}
          labelOptions={CUSTOM_LABELS}
          onAssign={(agent) =>
            inboxActions.setAssignee(selected.id, agent ? { id: agent.id, name: agent.name } : { id: null, name: null })
          }
          onPriority={(priority) => inboxActions.setPriority(selected.id, priority)}
          onToggleLabel={(label) => inboxActions.toggleLabel(selected.id, label)}
          onClose={() => {
            setContactMobileOpen(false);
            inboxActions.setContactPanelOpen(false);
          }}
          now={now}
          className={cn(
            contactMobileOpen
              ? "absolute inset-y-0 right-0 z-20 flex bg-background shadow-2xl"
              : contactOpen
                ? "hidden xl:flex"
                : "hidden",
          )}
        />
      ) : null}
    </div>
  );
}
