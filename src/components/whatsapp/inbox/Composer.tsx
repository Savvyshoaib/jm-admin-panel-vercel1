import { useEffect, useMemo, useRef, useState } from "react";
import { Bot, Loader2, Send, Slash, Sparkles, StickyNote } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Conversation } from "@/lib/inboxModel";
import type { SuggestedReply } from "@/lib/whatsappOps";
import { cn } from "@/lib/utils";

export type ComposerMode = "reply" | "note";
export type SendIntent = "send" | "send_handback" | "note";

const IS_MAC =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = IS_MAC ? "⌘" : "Ctrl";

export function Composer({
  conversation,
  mode,
  onMode,
  draft,
  onDraft,
  canned,
  sending,
  canHandBack,
  onSend,
}: {
  conversation: Conversation;
  mode: ComposerMode;
  onMode: (mode: ComposerMode) => void;
  draft: string;
  onDraft: (value: string) => void;
  canned: SuggestedReply[];
  sending: SendIntent | null;
  canHandBack: boolean;
  onSend: (intent: SendIntent) => void;
}) {
  const textarea = useRef<HTMLTextAreaElement>(null);
  const [cannedIndex, setCannedIndex] = useState(0);
  const blocked = conversation.mode === "blocked";
  const status = conversation.status;
  const isNote = mode === "note";

  const slashQuery = draft.startsWith("/") ? draft.slice(1).toLowerCase() : null;
  const cannedOpen = !isNote && slashQuery !== null;
  const cannedMatches = useMemo(() => {
    if (slashQuery === null) return [];
    return canned.filter(
      (c) =>
        !slashQuery ||
        c.label.toLowerCase().includes(slashQuery) ||
        c.text.toLowerCase().includes(slashQuery),
    );
  }, [canned, slashQuery]);

  useEffect(() => {
    setCannedIndex(0);
  }, [slashQuery]);

  useEffect(() => {
    const el = textarea.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [draft, mode]);

  const applyCanned = (reply: SuggestedReply) => {
    onDraft(reply.text);
    requestAnimationFrame(() => textarea.current?.focus());
  };

  const primaryIntent: SendIntent = isNote ? "note" : "send";
  const primaryLabel = isNote
    ? "Add note"
    : status === "pending"
      ? "Send & take over"
      : "Send";
  const canSend = draft.trim().length > 0 && sending === null && (!blocked || isNote);

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (cannedOpen && cannedMatches.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setCannedIndex((i) => (i + 1) % cannedMatches.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setCannedIndex((i) => (i - 1 + cannedMatches.length) % cannedMatches.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        applyCanned(cannedMatches[cannedIndex]!);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        onDraft("");
        return;
      }
    }
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      if (canSend) onSend(primaryIntent);
    }
  };

  return (
    <footer
      className={cn(
        "shrink-0 border-t border-white/8 bg-background/70 backdrop-blur-sm",
        isNote && "bg-amber-400/[0.04]",
      )}
    >
      <div className="flex items-center gap-1 px-3 pt-2" role="tablist" aria-label="Composer mode">
        {(
          [
            { id: "reply", label: "Reply", icon: Send },
            { id: "note", label: "Private note", icon: StickyNote },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={mode === t.id}
            onClick={() => onMode(t.id)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
              mode === t.id
                ? t.id === "note"
                  ? "bg-amber-400/15 text-amber-200 ring-1 ring-amber-400/30"
                  : "bg-primary/15 text-primary ring-1 ring-primary/25"
                : "text-muted-foreground hover:bg-white/[0.05] hover:text-foreground",
            )}
          >
            <t.icon className="size-3.5" aria-hidden />
            {t.label}
          </button>
        ))}
      </div>

      <div className="relative px-3 pb-3 pt-2">
        {cannedOpen ? (
          <div
            className="absolute bottom-full left-3 right-3 z-10 mb-1 overflow-hidden rounded-xl bg-popover shadow-xl ring-1 ring-white/10"
            role="listbox"
            aria-label="Canned responses"
          >
            <p className="flex items-center gap-1.5 border-b border-white/8 px-3 py-1.5 text-[11px] font-medium text-muted-foreground">
              <Slash className="size-3" aria-hidden /> Canned responses
              <span className="ml-auto">↑↓ to pick · Enter to use</span>
            </p>
            {cannedMatches.length === 0 ? (
              <p className="px-3 py-2 text-xs text-muted-foreground">No matching responses.</p>
            ) : (
              <ul className="jm-scroll max-h-56 overflow-y-auto py-1">
                {cannedMatches.map((reply, i) => (
                  <li key={reply.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={i === cannedIndex}
                      onMouseEnter={() => setCannedIndex(i)}
                      onClick={() => applyCanned(reply)}
                      className={cn(
                        "flex w-full flex-col gap-0.5 px-3 py-2 text-left",
                        i === cannedIndex ? "bg-primary/10" : "hover:bg-white/[0.04]",
                      )}
                    >
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                        {reply.fromJoe ? <Sparkles className="size-3" aria-hidden /> : null}
                        {reply.label}
                      </span>
                      <span className="line-clamp-2 text-xs text-muted-foreground">{reply.text}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}

        <div
          className={cn(
            "rounded-2xl ring-1 transition-shadow focus-within:ring-2",
            isNote
              ? "bg-amber-400/[0.06] ring-amber-400/25 focus-within:ring-amber-400/40"
              : "bg-white/[0.04] ring-white/10 focus-within:ring-primary/40",
          )}
        >
          <label className="sr-only" htmlFor={`inbox-composer-${conversation.id}`}>
            {isNote ? "Private note" : "Reply on WhatsApp"}
          </label>
          <textarea
            id={`inbox-composer-${conversation.id}`}
            ref={textarea}
            rows={2}
            value={draft}
            disabled={sending !== null || (blocked && !isNote)}
            onChange={(e) => onDraft(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={
              blocked && !isNote
                ? "This lead opted out. WhatsApp replies are blocked."
                : isNote
                  ? "Note for the team. The lead never sees this."
                  : `Reply to ${conversation.lead.name.trim().split(/\s+/)[0] || "the lead"}…`
            }
            className="min-h-[44px] w-full resize-none bg-transparent px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70 disabled:opacity-60"
          />
          <div className="flex items-center gap-1 px-2 pb-2">
            {!isNote ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 rounded-lg px-2 text-xs"
                onClick={() => {
                  onDraft("/");
                  requestAnimationFrame(() => textarea.current?.focus());
                }}
                disabled={blocked || canned.length === 0}
                title="Canned responses"
              >
                <Slash className="size-3.5" /> Canned
              </Button>
            ) : null}
            {!isNote && canned.some((c) => c.fromJoe) ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 rounded-lg px-2 text-xs text-primary"
                onClick={() => applyCanned(canned.find((c) => c.fromJoe)!)}
                disabled={blocked}
                title="Use Joe's draft"
              >
                <Sparkles className="size-3.5" /> Joe's draft
              </Button>
            ) : null}
            <span className="ml-auto flex items-center gap-1.5">
              {!isNote && status === "open" ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-lg"
                  disabled={!canSend || !canHandBack}
                  onClick={() => onSend("send_handback")}
                  title={canHandBack ? "Send, then let Joe continue" : "Joe cannot resume this chat yet"}
                >
                  {sending === "send_handback" ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Bot className="size-3.5" />
                  )}
                  Send & hand back
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                className={cn("rounded-lg", isNote && "bg-amber-400 text-black hover:bg-amber-300")}
                disabled={!canSend}
                onClick={() => onSend(primaryIntent)}
              >
                {sending === primaryIntent ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : isNote ? (
                  <StickyNote className="size-3.5" />
                ) : (
                  <Send className="size-3.5" />
                )}
                {primaryLabel}
                <kbd className="ml-1 hidden rounded bg-black/20 px-1 text-[10px] font-normal opacity-80 sm:inline">
                  {MOD} ↵
                </kbd>
              </Button>
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
