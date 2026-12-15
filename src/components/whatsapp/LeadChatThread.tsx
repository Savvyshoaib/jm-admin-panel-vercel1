import { useEffect, useMemo, useRef, useState } from "react";
import { Check, CheckCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { InteraktPill } from "@/components/whatsapp/InteraktPill";
import { useAuth } from "@/contexts/AuthContext";
import type {
  WhatsAppLead,
  WhatsAppMsgStatus,
  WhatsAppThreadMessage,
} from "@/data/whatsappWorkerMock";
import { ApiError } from "@/lib/apiClient";
import type { ConversationInsight } from "@/lib/whatsappIntelligence";
import {
  automationMode,
  conversationFlags,
  formatUkDay,
  formatUkTime,
  londonDateKey,
  suggestedReplies,
  useNow,
  useReplySla,
  type SuggestedReply,
} from "@/lib/whatsappOps";
import { cn } from "@/lib/utils";
import {
  fetchWhatsAppLeadMessages,
  handoffWhatsAppLead,
  resumeWhatsAppLeadHandoff,
  sendWhatsAppLeadMessage,
} from "@/services/whatsappApi";

/** Poll while chat is open — no websocket in the WhatsApp collection. */
const LIVE_POLL_MS = 3000;

function sameMessageFingerprint(a: WhatsAppThreadMessage, b: WhatsAppThreadMessage) {
  return (
    a.role === b.role &&
    a.body.trim() === b.body.trim() &&
    Math.abs(new Date(a.at).getTime() - new Date(b.at).getTime()) < 120_000
  );
}

function mergeThreadMessages(
  current: WhatsAppThreadMessage[],
  incoming: WhatsAppThreadMessage[],
): WhatsAppThreadMessage[] {
  const byId = new Map<string, WhatsAppThreadMessage>();
  for (const msg of incoming) {
    if (!msg.id) continue;
    byId.set(msg.id, msg);
  }

  // Keep short-lived optimistic bubbles until the server echo arrives.
  const now = Date.now();
  for (const msg of current) {
    if (!msg.id.startsWith("local-")) continue;
    const age = now - new Date(msg.at).getTime();
    if (age > 60_000) continue;
    const echoed = incoming.some((row) => sameMessageFingerprint(msg, row));
    if (!echoed && !byId.has(msg.id)) byId.set(msg.id, msg);
  }

  return [...byId.values()].sort((a, b) =>
    String(a.at).localeCompare(String(b.at)),
  );
}

function threadSignature(messages: WhatsAppThreadMessage[]): string {
  return messages.map((m) => `${m.id}:${m.status ?? ""}:${m.body.length}`).join("|");
}

function errorText(err: unknown, fallback: string) {
  return err instanceof ApiError
    ? err.message
    : err instanceof Error
      ? err.message
      : fallback;
}

function Ticks({ status }: { status?: WhatsAppMsgStatus }) {
  if (!status) return null;
  const Icon = status === "sent" ? Check : CheckCheck;
  return (
    <Icon
      className={cn(
        "size-3.5 shrink-0",
        status === "read" ? "text-sky-300" : "text-primary-foreground/75",
      )}
      aria-label={status}
    />
  );
}

function Bubble({
  message,
  leadName,
}: {
  message: WhatsAppThreadMessage;
  leadName: string;
}) {
  if (message.role === "system") {
    return (
      <div className="flex w-full justify-center px-4 py-1">
        <p className="max-w-[85%] rounded-full bg-black/25 px-3 py-1 text-center text-[11px] leading-snug text-muted-foreground ring-1 ring-white/8">
          {message.body}
        </p>
      </div>
    );
  }

  const mine = message.role === "joe";

  return (
    <div
      className={cn(
        "flex w-full items-end gap-2 px-1",
        mine ? "justify-end" : "justify-start",
      )}
    >
      {!mine ? (
        <span
          className="mb-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] font-semibold uppercase text-primary ring-1 ring-white/15"
          aria-hidden
        >
          {(leadName.trim()[0] || "L").toUpperCase()}
        </span>
      ) : null}

      <div
        className={cn(
          "relative max-w-[78%] px-3 py-2 text-[13px] leading-relaxed shadow-sm sm:max-w-[72%]",
          mine
            ? "rounded-2xl rounded-br-md bg-primary text-primary-foreground"
            : "rounded-2xl rounded-bl-md bg-[#2a2a2a] text-foreground ring-1 ring-white/10",
        )}
      >
        <p
          className={cn(
            "mb-1 text-[10px] font-semibold uppercase tracking-wider",
            mine ? "text-primary-foreground/70" : "text-primary/90",
          )}
        >
          {mine ? "Joe / Agent" : leadName}
        </p>
        <p className="whitespace-pre-wrap break-words text-left">{message.body}</p>
        <p
          className={cn(
            "mt-1 flex items-center gap-1 text-[10px] tabular-nums",
            mine
              ? "justify-end text-primary-foreground/70"
              : "justify-end text-muted-foreground",
          )}
        >
          <span>{formatUkTime(message.at)}</span>
          {mine ? <Ticks status={message.status} /> : null}
        </p>
      </div>

      {mine ? (
        <span
          className="mb-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/25 text-[10px] font-semibold uppercase text-primary ring-1 ring-primary/30"
          aria-hidden
        >
          J
        </span>
      ) : null}
    </div>
  );
}

export function LeadChatThread({
  lead,
  messages,
  className,
  compactHeader,
  live = true,
  active = true,
  allowResume = false,
  automationPending = false,
  onMessagesChange,
  guidance = null,
  onPauseJoe,
  onHandBack,
  onConversationUpdated,
}: {
  lead: WhatsAppLead;
  messages: WhatsAppThreadMessage[];
  className?: string;
  /** Hide outer chrome when nested in a sheet/drawer. */
  compactHeader?: boolean;
  /** Poll GET messages while this chat is visible. */
  live?: boolean;
  /** When the parent sheet/modal opens, force scroll to latest. */
  active?: boolean;
  /** Hand back to Joe is allowed for this handoff. */
  allowResume?: boolean;
  automationPending?: boolean;
  onMessagesChange?: (messages: WhatsAppThreadMessage[]) => void;
  /** What this latest message is, and whether Joe should stay on it. */
  guidance?: ConversationInsight | null;
  onPauseJoe?: () => void;
  onHandBack?: () => void;
  onConversationUpdated?: () => void;
}) {
  const { user } = useAuth();
  const scroller = useRef<HTMLDivElement>(null);
  const localRef = useRef(messages);
  const stickToBottomRef = useRef(true);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState<"reply" | "resume" | null>(null);
  const [localMessages, setLocalMessages] = useState(messages);
  const [slaMinutes] = useReplySla();
  const now = useNow();
  const blocked = lead.optedOut;
  const mode = automationMode(lead);
  const flags = conversationFlags(lead, slaMinutes, now);
  const suggestions = useMemo(() => {
    const fromApi = lead.suggestedReply?.trim()
      ? [
          {
            id: "joe",
            label: "Joe's draft",
            text: lead.suggestedReply.trim(),
            fromJoe: true,
          },
        ]
      : [];
    if (guidance?.reply) {
      return [
        ...fromApi,
        {
          id: guidance.scenario,
          label: guidance.replyLabel,
          text: guidance.reply,
          fromJoe: false,
        },
      ].slice(0, 2);
    }
    return fromApi.length ? fromApi : suggestedReplies(lead, localMessages);
  }, [lead, localMessages, guidance]);
  const resumeLocked =
    blocked || (mode !== "active" && !allowResume) || automationPending;

  const scrollToLatest = (behavior: ScrollBehavior = "auto") => {
    const el = scroller.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  };

  useEffect(() => {
    localRef.current = localMessages;
  }, [localMessages]);

  // Mount, lead change, or sheet reopen → jump to latest chats.
  useEffect(() => {
    if (!active) return;
    stickToBottomRef.current = true;
    const timers: number[] = [];
    const frame = requestAnimationFrame(() => {
      scrollToLatest("auto");
      // Sheet open animation can finish after first paint.
      timers.push(window.setTimeout(() => scrollToLatest("auto"), 50));
      timers.push(window.setTimeout(() => scrollToLatest("auto"), 180));
    });
    return () => {
      cancelAnimationFrame(frame);
      for (const id of timers) window.clearTimeout(id);
    };
  }, [lead.id, active]);

  useEffect(() => {
    const next = mergeThreadMessages(localRef.current, messages);
    if (threadSignature(next) === threadSignature(localRef.current)) return;
    setLocalMessages(next);
  }, [messages]);

  useEffect(() => {
    if (!live || !lead.id) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let inFlight = false;

    const applyIncoming = (incoming: WhatsAppThreadMessage[]) => {
      const merged = mergeThreadMessages(localRef.current, incoming);
      if (threadSignature(merged) === threadSignature(localRef.current)) return;
      setLocalMessages(merged);
      onMessagesChange?.(merged);
    };

    const tick = async () => {
      if (cancelled || inFlight) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      inFlight = true;
      try {
        const result = await fetchWhatsAppLeadMessages(lead.id, {
          limit: 100,
          offset: 0,
        });
        if (!cancelled) applyIncoming(result.items);
      } catch {
        /* Keep the open thread; next poll retries. */
      } finally {
        inFlight = false;
      }
    };

    const schedule = () => {
      if (cancelled) return;
      timer = setTimeout(() => {
        void tick().finally(() => {
          schedule();
        });
      }, LIVE_POLL_MS);
    };

    void tick().finally(() => {
      schedule();
    });

    const onVisibility = () => {
      if (document.visibilityState === "visible") void tick();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [live, lead.id, onMessagesChange]);

  const grouped = useMemo(() => {
    const rows: Array<
      | { kind: "day"; key: string; label: string }
      | { kind: "msg"; key: string; message: WhatsAppThreadMessage }
    > = [];
    let lastDay = "";
    for (const message of localMessages) {
      const day = londonDateKey(message.at);
      if (day !== lastDay) {
        lastDay = day;
        rows.push({
          kind: "day",
          key: `day-${day}`,
          label: formatUkDay(message.at),
        });
      }
      rows.push({ kind: "msg", key: message.id, message });
    }
    return rows;
  }, [localMessages]);

  useEffect(() => {
    if (!stickToBottomRef.current) return;
    const frame = requestAnimationFrame(() => {
      scrollToLatest("auto");
    });
    return () => cancelAnimationFrame(frame);
  }, [localMessages]);

  const applySuggestion = (suggestion: SuggestedReply) => {
    setDraft(suggestion.text);
    document.getElementById(`wa-reply-${lead.id}`)?.focus();
  };

  const onSend = async (intent: "reply" | "resume") => {
    if (blocked || sending || automationPending) return;
    if (intent === "resume" && resumeLocked) {
      toast.error("Joe cannot resume this chat yet.");
      return;
    }
    const text = draft.trim();
    if (!text) return;
    const sentBy = user?.name?.trim() || user?.email || "Admin";
    setSending(intent);
    stickToBottomRef.current = true;
    try {
      const result = await sendWhatsAppLeadMessage(
        lead.id,
        { text, sentBy },
        `wa-reply-${lead.id}-${Date.now()}`,
      );
      const fallback: WhatsAppThreadMessage = {
        id: `local-${Date.now()}`,
        leadId: lead.id,
        role: "joe",
        body: text,
        at: new Date().toISOString(),
        status: "sent",
      };
      const nextMessage: WhatsAppThreadMessage = result.item
        ? {
            ...result.item,
            id: result.item.id || fallback.id,
            leadId: result.item.leadId || lead.id,
            body: result.item.body || text,
            at: result.item.at || fallback.at,
            role: result.item.role || "joe",
          }
        : fallback;
      const next = [
        ...localMessages.filter((m) => m.id !== nextMessage.id),
        nextMessage,
      ];
      setLocalMessages(next);
      onMessagesChange?.(next);
      setDraft("");
      requestAnimationFrame(() => scrollToLatest("smooth"));

      if (intent === "resume") {
        try {
          const resumed = await resumeWhatsAppLeadHandoff(lead.id);
          toast.success(
            resumed.message || "Sent. Joe will continue this chat.",
          );
          onConversationUpdated?.();
        } catch (err) {
          if (mode === "active") {
            toast.success("Sent. Joe keeps replying.");
          } else {
            toast.error(
              errorText(err, "Message sent, but Joe did not resume."),
            );
            onConversationUpdated?.();
          }
        }
      } else if (mode === "active" && guidance && !guidance.keepAutomation) {
        const paused = await handoffWhatsAppLead(
          lead.id,
          guidance.title || "A person needs to reply",
        );
        toast.success(paused.message || "Sent. A person has this chat.");
        onConversationUpdated?.();
      } else {
        const stayedOn =
          mode === "active" && (guidance == null || guidance.keepAutomation);
        toast.success(
          stayedOn
            ? "Sent. Joe stays on this chat."
            : typeof result.message === "string" && result.message.trim()
              ? result.message
              : "Sent. You're still in control.",
        );
      }
    } catch (err) {
      toast.error(errorText(err, "Unable to send WhatsApp reply."));
    } finally {
      setSending(null);
    }
  };

  return (
    <section
      className={cn(
        "flex min-h-0 flex-1 flex-col overflow-hidden",
        !compactHeader &&
          "glass-panel rounded-2xl ring-1 ring-white/8",
        className,
      )}
    >
      <header
        className={cn(
          "flex shrink-0 items-center justify-between gap-3 border-b border-white/8",
          compactHeader ? "pr-12 pl-4 pt-4 pb-3" : "px-4 py-2.5",
        )}
      >
        <p className="label-eyebrow">Conversation</p>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
          {mode === "active" && onPauseJoe ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-xl"
              disabled={automationPending || sending != null}
              onClick={onPauseJoe}
            >
              {automationPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : null}
              Pause Joe
            </Button>
          ) : null}
          {(mode === "human" || mode === "paused") && onHandBack ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-xl"
              disabled={!allowResume || automationPending || sending != null}
              onClick={onHandBack}
            >
              {automationPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : null}
              Hand back to Joe
            </Button>
          ) : null}
          <InteraktPill />
        </div>
      </header>

      <div
        ref={scroller}
        className="jm-scroll relative min-h-0 flex-1 overflow-y-auto bg-[radial-gradient(ellipse_at_top,rgba(252,193,29,0.05),transparent_50%)] px-2 py-4 sm:px-3"
        onScroll={() => {
          const el = scroller.current;
          if (!el) return;
          const distanceFromBottom =
            el.scrollHeight - el.scrollTop - el.clientHeight;
          stickToBottomRef.current = distanceFromBottom < 120;
        }}
      >
        {grouped.length === 0 ? (
          <div className="flex h-full min-h-[220px] flex-col items-center justify-center px-6 text-center">
            <p className="text-sm font-medium text-foreground">
              No messages yet
            </p>
            <p className="mt-1 max-w-xs text-xs text-muted-foreground">
              Joe can open this beyond budget, market, timeline, and funding.
              A person takes over only when the situation needs one.
            </p>
          </div>
        ) : (
          <div className="mx-auto flex w-full max-w-2xl flex-col gap-2">
            {grouped.map((row) =>
              row.kind === "day" ? (
                <div key={row.key} className="flex justify-center py-1">
                  <span className="rounded-full bg-background/80 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground ring-1 ring-white/10">
                    {row.label}
                  </span>
                </div>
              ) : (
                <Bubble
                  key={row.key}
                  message={row.message}
                  leadName={lead.name}
                />
              ),
            )}
          </div>
        )}
      </div>

      <footer className="shrink-0 space-y-2 border-t border-white/8 bg-background/80 p-3">
        {guidance ? (
          <p
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs ring-1",
              mode === "human" || mode === "paused"
                ? "bg-amber-500/10 text-amber-950 ring-amber-500/25 dark:text-amber-100"
                : flags.overdue
                  ? "bg-destructive/10 text-destructive ring-destructive/25"
                  : "bg-white/[0.04] text-muted-foreground ring-white/10",
            )}
          >
            <span className="font-medium text-foreground">
              {guidance.delayHeadline}
            </span>
            {guidance.delayDetail ? ` · ${guidance.delayDetail}` : null}
          </p>
        ) : flags.overdue ? (
          <p className="rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive ring-1 ring-destructive/25">
            Reply is overdue. The alert is {slaMinutes} minutes.
          </p>
        ) : null}
        {blocked ? (
          <p className="rounded-xl bg-destructive/10 px-3 py-2 text-center text-xs text-destructive ring-1 ring-destructive/25">
            Opted out — WhatsApp replies are blocked.
          </p>
        ) : (
          <>
            {suggestions.length > 0 ? (
              <div className="jm-scroll max-h-24 space-y-1 overflow-y-auto">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion.id}
                    type="button"
                    className="w-full rounded-lg bg-white/[0.04] px-3 py-1.5 text-left text-xs leading-relaxed ring-1 ring-white/10 transition-colors hover:bg-white/8"
                    onClick={() => applySuggestion(suggestion)}
                  >
                    <span className="font-medium text-primary">
                      {suggestion.label}
                    </span>
                    <span className="text-muted-foreground"> · {suggestion.text}</span>
                  </button>
                ))}
              </div>
            ) : null}
            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                void onSend("reply");
              }}
            >
              <label className="sr-only" htmlFor={`wa-reply-${lead.id}`}>
                Reply on WhatsApp
              </label>
              <textarea
                id={`wa-reply-${lead.id}`}
                rows={2}
                value={draft}
                disabled={sending != null}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  mode === "human" || mode === "paused"
                    ? "You're in control — write a reply…"
                    : "Reply on WhatsApp…"
                }
                className="min-h-[44px] w-full resize-none rounded-2xl bg-white/[0.04] px-3 py-2.5 text-sm text-foreground outline-none ring-1 ring-white/10 placeholder:text-muted-foreground focus-visible:ring-primary/40 disabled:opacity-60"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void onSend("reply");
                  }
                }}
              />
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  type="submit"
                  size="sm"
                  className="rounded-xl sm:flex-1"
                  disabled={!draft.trim() || sending != null || automationPending}
                >
                  {sending === "reply" ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : null}
                  Reply
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="rounded-xl sm:flex-1"
                  disabled={
                    !draft.trim() || sending != null || resumeLocked
                  }
                  onClick={() => void onSend("resume")}
                >
                  {sending === "resume" ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : null}
                  Reply & resume Joe
                </Button>
              </div>
            </form>
            <p className="text-[11px] text-muted-foreground">
              {mode === "human" || mode === "paused"
                ? "You're in control. Reply sends your note. Reply & resume hands the chat back to Joe."
                : guidance && !guidance.keepAutomation
                  ? "Reply pauses Joe. Reply & resume sends the note, then Joe continues."
                  : "Reply leaves Joe on. Pause Joe when a person must take the chat."}
            </p>
          </>
        )}
      </footer>
    </section>
  );
}
