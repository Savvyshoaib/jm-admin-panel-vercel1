import { useEffect, useMemo, useRef } from "react";
import { Bot, Check, CheckCheck, Loader2, StickyNote, UserRound } from "lucide-react";
import type { WhatsAppMsgStatus, WhatsAppThreadMessage } from "@/data/whatsappWorkerMock";
import type { Conversation, PrivateNote } from "@/lib/inboxModel";
import { buildTimeline } from "@/lib/inboxModel";
import { formatUkDay, formatUkTime, londonDateKey } from "@/lib/whatsappOps";
import { cn } from "@/lib/utils";
import { leadInitialsFromName } from "@/services/whatsappApi";

function Ticks({ status }: { status?: WhatsAppMsgStatus }) {
  if (!status) return null;
  const Icon = status === "sent" ? Check : CheckCheck;
  return (
    <Icon
      className={cn("size-3.5 shrink-0", status === "read" ? "text-sky-300" : "opacity-70")}
      aria-label={status}
    />
  );
}

function Bubble({
  message,
  leadName,
  sentByPerson,
}: {
  message: WhatsAppThreadMessage;
  leadName: string;
  sentByPerson: boolean;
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
    <div className={cn("flex w-full items-end gap-2", mine ? "justify-end" : "justify-start")}>
      {!mine ? (
        <span
          className="mb-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] font-semibold uppercase ring-1 ring-white/15"
          aria-hidden
        >
          {leadInitialsFromName(leadName)}
        </span>
      ) : null}
      <div
        className={cn(
          "relative max-w-[78%] rounded-2xl px-3.5 py-2 text-[13px] leading-relaxed shadow-sm sm:max-w-[68%]",
          mine
            ? "rounded-br-md bg-primary text-primary-foreground"
            : "rounded-bl-md bg-white/[0.07] text-foreground ring-1 ring-white/10",
        )}
      >
        <p className="whitespace-pre-wrap break-words">{message.body}</p>
        <p
          className={cn(
            "mt-1 flex items-center justify-end gap-1 text-[10px] tabular-nums",
            mine ? "text-primary-foreground/70" : "text-muted-foreground",
          )}
        >
          {mine ? (
            <span className="mr-auto inline-flex items-center gap-1 font-medium">
              {sentByPerson ? <UserRound className="size-3" aria-hidden /> : <Bot className="size-3" aria-hidden />}
              {sentByPerson ? "You" : "Joe"}
            </span>
          ) : null}
          <span>{formatUkTime(message.at)}</span>
          {mine ? <Ticks status={message.status} /> : null}
        </p>
      </div>
      {mine ? (
        <span
          className={cn(
            "mb-0.5 flex size-7 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold uppercase ring-1",
            sentByPerson
              ? "bg-white/10 text-foreground ring-white/15"
              : "bg-primary/25 text-primary ring-primary/30",
          )}
          aria-hidden
        >
          {sentByPerson ? <UserRound className="size-3.5" /> : <Bot className="size-3.5" />}
        </span>
      ) : null}
    </div>
  );
}

function NoteBubble({ note }: { note: PrivateNote }) {
  return (
    <div className="flex w-full justify-end">
      <div className="max-w-[78%] rounded-2xl rounded-br-md border border-amber-400/30 bg-amber-400/10 px-3.5 py-2 text-[13px] leading-relaxed text-amber-50 sm:max-w-[68%]">
        <p className="mb-0.5 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-amber-200/90">
          <StickyNote className="size-3" aria-hidden /> Private note · {note.author}
        </p>
        <p className="whitespace-pre-wrap break-words">{note.body}</p>
        <p className="mt-1 text-right text-[10px] tabular-nums text-amber-200/70">{formatUkTime(note.at)}</p>
      </div>
    </div>
  );
}

export function ConversationThread({
  conversation,
  messages,
  notes,
  personSentIds,
  loading,
}: {
  conversation: Conversation;
  messages: WhatsAppThreadMessage[];
  notes: PrivateNote[];
  /** Message ids a person sent from this inbox (the API does not attribute senders yet). */
  personSentIds: ReadonlySet<string>;
  loading: boolean;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const rows = useMemo(() => buildTimeline(messages, notes, londonDateKey), [messages, notes]);
  const signature = rows.map((r) => r.key).join("|");

  useEffect(() => {
    stick.current = true;
  }, [conversation.id]);

  useEffect(() => {
    if (!stick.current) return;
    const el = scroller.current;
    if (!el) return;
    const frame = requestAnimationFrame(() => {
      el.scrollTo({ top: el.scrollHeight });
    });
    return () => cancelAnimationFrame(frame);
  }, [signature, conversation.id]);

  return (
    <div
      ref={scroller}
      className="jm-scroll relative min-h-0 flex-1 overflow-y-auto bg-[radial-gradient(ellipse_at_top,rgba(252,193,29,0.05),transparent_50%)] px-4 py-4"
      onScroll={() => {
        const el = scroller.current;
        if (!el) return;
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
      }}
      aria-live="polite"
    >
      {loading && rows.length === 0 ? (
        <div className="flex h-full items-center justify-center text-muted-foreground">
          <Loader2 className="size-5 animate-spin" aria-label="Loading messages" />
        </div>
      ) : rows.length === 0 ? (
        <div className="flex h-full min-h-[220px] flex-col items-center justify-center px-6 text-center">
          <p className="text-sm font-medium">No messages yet</p>
          <p className="mt-1 max-w-xs text-xs text-muted-foreground">
            When this lead writes, Joe replies here. Take over only when a person must act.
          </p>
        </div>
      ) : (
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-2">
          {rows.map((row) =>
            row.kind === "day" ? (
              <div key={row.key} className="flex justify-center py-1">
                <span className="rounded-full bg-background/80 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground ring-1 ring-white/10">
                  {formatUkDay(row.at)}
                </span>
              </div>
            ) : row.kind === "note" ? (
              <NoteBubble key={row.key} note={row.note} />
            ) : (
              <Bubble
                key={row.key}
                message={row.message}
                leadName={conversation.lead.name}
                sentByPerson={personSentIds.has(row.message.id)}
              />
            ),
          )}
        </div>
      )}
    </div>
  );
}
