import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import {
  AlarmClock,
  Bell,
  CalendarCheck,
  CheckCheck,
  HandHelping,
  MessageSquare,
  UserCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/contexts/AuthContext";
import type { WhatsAppLead } from "@/data/whatsappWorkerMock";
import {
  buildConversation,
  deriveNotifications,
  type InboxNotification,
  type NotificationKind,
} from "@/lib/inboxModel";
import { inboxActions, useInboxState } from "@/lib/inboxState";
import { formatRelativeTime, useNow, useReplySla } from "@/lib/whatsappOps";
import { cn } from "@/lib/utils";
import { fetchAllWhatsAppLeads } from "@/services/whatsappApi";

const POLL_MS = 45_000;
/** The bell is a glance, not a work queue: the rest is in the inbox. */
const MAX_ROWS = 20;

const KIND_META: Record<NotificationKind, { icon: typeof Bell; tone: string }> = {
  handoff: { icon: HandHelping, tone: "bg-destructive/15 text-destructive" },
  overdue: { icon: AlarmClock, tone: "bg-destructive/15 text-destructive" },
  unanswered: { icon: MessageSquare, tone: "bg-amber-500/15 text-amber-200" },
  assigned: { icon: UserCircle2, tone: "bg-primary/15 text-primary" },
  booked: { icon: CalendarCheck, tone: "bg-emerald-500/15 text-emerald-300" },
};

export function NotificationCenter() {
  const [location, setLocation] = useLocation();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"unread" | "all">("unread");
  const [leads, setLeads] = useState<WhatsAppLead[]>([]);
  const [loaded, setLoaded] = useState(false);
  const seenIds = useRef<Set<string> | null>(null);
  const [slaMinutes] = useReplySla();
  const now = useNow();
  const inbox = useInboxState();
  const onAgents = location === "/whatsapp" || location.startsWith("/whatsapp/");

  useEffect(() => {
    if (!onAgents) return;
    let cancelled = false;
    const load = async () => {
      try {
        const result = await fetchAllWhatsAppLeads();
        if (!cancelled) setLeads(result.items);
      } catch {
        /* keep the last list */
      } finally {
        if (!cancelled) setLoaded(true);
      }
    };
    void load();
    const id = window.setInterval(() => void load(), POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [onAgents]);

  const notifications = useMemo<InboxNotification[]>(() => {
    const readIds = new Set(inbox.readNotificationIds);
    const conversations = leads.map((lead) =>
      buildConversation(lead, {
        webinars: [],
        overrides: inbox.overrides[lead.id],
        slaMinutes,
        now,
      }),
    );
    return deriveNotifications(conversations, { viewerName: user?.name ?? null, readIds, now });
  }, [leads, inbox.overrides, inbox.readNotificationIds, slaMinutes, now, user?.name]);

  const unread = notifications.filter((n) => !n.read);

  // Toast only for notifications that appear after the first successful load.
  useEffect(() => {
    if (!onAgents || !loaded || leads.length === 0) return;
    if (seenIds.current == null) {
      seenIds.current = new Set(notifications.map((n) => n.id));
      return;
    }
    const fresh = unread.filter((n) => !seenIds.current!.has(n.id));
    for (const n of notifications) seenIds.current.add(n.id);
    if (fresh.length === 0) return;
    toast.message(
      fresh.length === 1 ? "A conversation needs attention" : `${fresh.length} conversations need attention`,
      { description: fresh.slice(0, 3).map((n) => `${n.leadName}: ${n.title}`).join(" · ") },
    );
  }, [onAgents, loaded, leads.length, notifications, unread]);

  if (!onAgents) return null;

  const rows = tab === "unread" ? unread : notifications;

  const openConversation = (n: InboxNotification) => {
    inboxActions.markNotificationsRead([n.id]);
    setOpen(false);
    setLocation(`/whatsapp/inbox/${encodeURIComponent(n.leadId)}`);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="relative rounded-xl"
          aria-label={unread.length ? `${unread.length} unread notifications` : "Notifications"}
        >
          <Bell className="size-4" />
          {unread.length > 0 ? (
            <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground">
              {unread.length > 9 ? "9+" : unread.length}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[24rem] p-0">
        <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
          <p className="text-sm font-medium">Notifications</p>
          <div className="ml-auto flex items-center gap-1 rounded-lg bg-white/[0.04] p-0.5 ring-1 ring-white/10" role="tablist">
            {(["unread", "all"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={cn(
                  "rounded-md px-2 py-0.5 text-[11px] font-medium capitalize",
                  tab === t ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t}
                {t === "unread" && unread.length ? ` (${unread.length > 99 ? "99+" : unread.length})` : ""}
              </button>
            ))}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="rounded-lg"
            aria-label="Mark all as read"
            title="Mark all as read"
            disabled={unread.length === 0}
            onClick={() => inboxActions.markNotificationsRead(unread.map((n) => n.id))}
          >
            <CheckCheck className="size-4" />
          </Button>
        </div>
        {rows.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            {tab === "unread" ? "You're all caught up." : "Nothing to show yet."}
          </p>
        ) : (
          <ul className="jm-scroll max-h-[26rem] overflow-y-auto py-1">
            {rows.slice(0, MAX_ROWS).map((n) => {
              const meta = KIND_META[n.kind];
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => openConversation(n)}
                    className={cn(
                      "flex w-full gap-3 px-3 py-2.5 text-left transition-colors hover:bg-white/[0.05]",
                      !n.read && "bg-primary/[0.04]",
                    )}
                  >
                    <span className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full", meta.tone)}>
                      <meta.icon className="size-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className={cn("truncate text-sm", !n.read && "font-semibold")}>{n.leadName}</span>
                        <span className="shrink-0 text-[10px] text-muted-foreground">{formatRelativeTime(n.at, now)}</span>
                      </span>
                      <span className="block text-xs text-foreground/85">{n.title}</span>
                      <span className="line-clamp-1 text-xs text-muted-foreground">{n.detail}</span>
                    </span>
                    {!n.read ? <span className="mt-2 size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" /> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <div className="border-t border-white/10 p-2">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setLocation("/whatsapp/inbox");
            }}
            className="block w-full rounded-lg px-2 py-1.5 text-center text-xs font-medium text-primary hover:bg-white/6"
          >
            {rows.length > MAX_ROWS
              ? `${(rows.length - MAX_ROWS).toLocaleString()} more. Open inbox`
              : "Open inbox"}
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
