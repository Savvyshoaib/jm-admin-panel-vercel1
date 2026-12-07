import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/admin/PageHeader";
import { FilterBar } from "@/components/admin/FilterBar";
import { DataTable } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { LoadingBlock } from "@/components/admin/LoadingBlock";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ActivityEvent, AuditRecord } from "@/models";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { isThunkConditionError } from "@/store/thunkUtils";
import {
  ensureActivity,
  ensureAudit,
} from "@/store/slices/activitySlice";
import { ensureInvestors } from "@/store/slices/investorsSlice";

const AUDIT_PAGE_SIZE = 12;
const ACTIVITY_PAGE_SIZE = 12;

const ENTITY_LABELS: Record<string, string> = {
  InternalUser: "Team user",
  Investor: "Investor",
  Property: "Property",
  Development: "Development",
  Document: "Document",
  PortfolioOwnership: "Ownership",
  ContentBlock: "Content",
  Enquiry: "Enquiry",
  Setting: "Setting",
  CalculatorFlow: "Calculator",
  Invitation: "Invitation",
};

/** Recursively stringify nested audit payloads (no [object Object]). */
function stringifyAuditNode(value: unknown): string {
  if (value == null || value === "") return "—";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value !== "object") return String(value);

  if (Array.isArray(value)) {
    if (value.length === 0) return "—";
    return value.map(stringifyAuditNode).join(", ");
  }

  const record = value as Record<string, unknown>;
  const entries = Object.entries(record);
  if (entries.length === 0) return "—";

  // Common sort_updated shape: { id, sortOrder }
  if (
    "id" in record &&
    "sortOrder" in record &&
    (entries.length === 2 ||
      (entries.length === 3 && "name" in record))
  ) {
    const label =
      record.name != null && record.name !== ""
        ? String(record.name)
        : String(record.id);
    return `#${record.sortOrder} → ${label}`;
  }

  return entries
    .map(([k, v]) => `${k}: ${stringifyAuditNode(v)}`)
    .join(" · ");
}

/**
 * Backend sometimes stores Python repr strings, e.g.
 * `{'agent': 12, 'status': <AccountStatus.inactive: 'inactive'>}`.
 * Normalize enums + single quotes so we can show readable key/value text.
 */
function normalizeAuditPayload(raw: string): string {
  let s = raw.trim();
  s = s.replace(/<[A-Za-z_][\w.]*:\s*'([^']*)'>/g, "'$1'");
  s = s.replace(/<[A-Za-z_][\w.]*:\s*"([^"]*)">/g, '"$1"');
  s = s.replace(/<[A-Za-z_][\w.]*:\s*([^>]+)>/g, "$1");
  return s;
}

/** Turn audit previous/new payloads into readable text. Null → —. */
function formatAuditValue(value: unknown): string {
  if (value == null || value === "") return "—";

  if (typeof value === "object") {
    return stringifyAuditNode(value);
  }

  const trimmed = normalizeAuditPayload(String(value));
  if (!trimmed) return "—";

  const looksStructured =
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"));

  if (looksStructured) {
    try {
      return stringifyAuditNode(JSON.parse(trimmed));
    } catch {
      /* try Python-ish next */
    }

    const asJson = trimmed
      .replace(/\bNone\b/g, "null")
      .replace(/\bTrue\b/g, "true")
      .replace(/\bFalse\b/g, "false")
      .replace(/'/g, '"');
    try {
      return stringifyAuditNode(JSON.parse(asJson));
    } catch {
      /* fall through */
    }
  }

  const enumOnly = trimmed.match(/^<[^:>]+:\s*'([^']*)'>$/);
  if (enumOnly) return enumOnly[1] || "—";

  return trimmed;
}

function humanizeAuditAction(action: string): string {
  const cleaned = action
    .replace(/[._]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  if (!cleaned) return "Unknown action";
  return cleaned.replace(/\b\w/g, (c) => c.toUpperCase());
}

function entityLabel(entityType: string): string {
  return ENTITY_LABELS[entityType] ?? entityType.replace(/([a-z])([A-Z])/g, "$1 $2");
}

type AuditTone = "added" | "changed" | "removed" | "other";

function auditActionTone(action: string): AuditTone {
  const a = action.toLowerCase();
  if (
    /(delete|deleted|unassign|unassigned|archiv|revoke|unpublished)/.test(a)
  ) {
    return "removed";
  }
  if (
    /(create|created|upload|uploaded|invite|invited|assign|assigned|publish|published|sent)/.test(
      a,
    )
  ) {
    return "added";
  }
  if (/(update|updated|resent|sort|unarchiv)/.test(a)) {
    return "changed";
  }
  return "other";
}

const AUDIT_TONE_CLASS: Record<AuditTone, string> = {
  added: "border-primary/35 bg-gold-soft text-primary",
  changed: "border-border bg-foreground/10 text-foreground",
  removed: "border-destructive/30 bg-destructive/10 text-destructive",
  other: "border-border bg-muted/60 text-muted-foreground",
};

function AuditActionBadge({ action }: { action: string }) {
  const tone = auditActionTone(action);
  return (
    <Badge
      variant="outline"
      className={cn(
        "rounded-sm font-normal whitespace-normal text-left h-auto py-1",
        AUDIT_TONE_CLASS[tone],
      )}
      title={action}
    >
      {humanizeAuditAction(action)}
    </Badge>
  );
}

function AuditChangeCell({
  previousValue,
  newValue,
}: {
  previousValue: unknown;
  newValue: unknown;
}) {
  const prev = formatAuditValue(previousValue);
  const next = formatAuditValue(newValue);

  if (prev === "—" && next === "—") {
    return <span className="text-muted-foreground">—</span>;
  }

  return (
    <div className="min-w-0 max-w-[22rem] space-y-1.5">
      {prev !== "—" ? (
        <div className="min-w-0">
          <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Before
          </div>
          <p
            className="mt-0.5 line-clamp-2 break-words text-sm text-muted-foreground [overflow-wrap:anywhere]"
            title={prev}
          >
            {prev}
          </p>
        </div>
      ) : null}
      {next !== "—" ? (
        <div className="min-w-0">
          <div className="text-[10px] font-medium uppercase tracking-wide text-primary">
            After
          </div>
          <p
            className="mt-0.5 line-clamp-2 break-words text-sm text-foreground [overflow-wrap:anywhere]"
            title={next}
          >
            {next}
          </p>
        </div>
      ) : null}
    </div>
  );
}

function UserCell({ name }: { name: string }) {
  const label = name?.trim() || "Unknown";
  const initial = label.charAt(0).toUpperCase();
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-muted/60 text-xs font-medium text-foreground"
        aria-hidden
      >
        {initial}
      </span>
      <span className="min-w-0 truncate font-medium text-foreground">
        {label}
      </span>
    </div>
  );
}

export function ActivityPage() {
  const { user } = useAuth();
  const dispatch = useAppDispatch();
  const activityState = useAppSelector((s) => s.activityLog.activity);
  const auditState = useAppSelector((s) => s.activityLog.audit);
  const investors = useAppSelector((s) => s.investors.items);
  const [tab, setTab] = useState("investor");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [activityPage, setActivityPage] = useState(1);

  const [auditSearch, setAuditSearch] = useState("");
  const [auditUser, setAuditUser] = useState("all");
  const [auditEntity, setAuditEntity] = useState("all");
  const [auditKind, setAuditKind] = useState<"all" | AuditTone>("all");
  const [auditPage, setAuditPage] = useState(1);

  useEffect(() => {
    void dispatch(ensureInvestors())
      .unwrap()
      .catch((err: unknown) => {
        if (isThunkConditionError(err)) return;
      });
  }, [dispatch]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void dispatch(
        ensureActivity({
          q: search.trim() || undefined,
          category: category === "all" ? undefined : category,
          sort: "-occurredAt",
          limit: 50,
        }),
      )
        .unwrap()
        .catch((err: unknown) => {
          if (isThunkConditionError(err)) return;
          toast.error(typeof err === "string" ? err : "Unable to load activity.");
        });
    }, 250);
    return () => window.clearTimeout(t);
  }, [dispatch, activityState.invalidated, search, category]);

  useEffect(() => {
    if (tab !== "audit" || user?.role !== "super_admin") return;
    void dispatch(ensureAudit())
      .unwrap()
      .catch((err: unknown) => {
        if (isThunkConditionError(err)) return;
        toast.error(typeof err === "string" ? err : "Unable to load audit log.");
      });
  }, [dispatch, tab, user?.role, auditState.invalidated]);

  const activityRows = useMemo(() => {
    const acts = activityState.items;
    if (user?.role === "agent") {
      const scoped = new Set(user.assignedInvestorIds.map(String));
      return acts.filter((a) => scoped.has(String(a.investorId)));
    }
    return acts;
  }, [activityState.items, user]);

  const auditUsers = useMemo(() => {
    const names = new Set<string>();
    for (const row of auditState.items) {
      const n = row.userName?.trim();
      if (n) names.add(n);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [auditState.items]);

  const auditEntities = useMemo(() => {
    const types = new Set<string>();
    for (const row of auditState.items) {
      if (row.entityType) types.add(row.entityType);
    }
    return Array.from(types).sort((a, b) =>
      entityLabel(a).localeCompare(entityLabel(b)),
    );
  }, [auditState.items]);

  const filteredAuditRows = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditState.items.filter((row) => {
      if (auditUser !== "all" && row.userName !== auditUser) return false;
      if (auditEntity !== "all" && row.entityType !== auditEntity) return false;
      if (auditKind !== "all" && auditActionTone(row.action) !== auditKind) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        row.userName,
        row.action,
        humanizeAuditAction(row.action),
        row.entityType,
        entityLabel(row.entityType),
        row.entityId,
        formatAuditValue(row.previousValue),
        formatAuditValue(row.newValue),
        row.ip ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [auditState.items, auditSearch, auditUser, auditEntity, auditKind]);

  const investorName = (row: ActivityEvent) =>
    investors.find((i) => String(i.id) === String(row.investorId))?.name ??
    (row.investorId || "—");

  const activityLoading =
    (activityState.status === "loading" || activityState.status === "idle") &&
    activityState.items.length === 0;

  if (activityLoading) return <LoadingBlock variant="table" />;

  if (activityState.status === "failed" && activityState.items.length === 0) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Activity Log"
          description="Investor behaviour vs internal admin audit trail."
        />
        <div className="rounded-md border border-error/40 bg-error/10 px-4 py-6 text-sm text-error">
          {activityState.error ?? "Unable to load activity."}
          <div className="mt-3">
            <Button
              variant="outline"
              onClick={() =>
                void dispatch(
                  ensureActivity({
                    force: true,
                    q: search.trim() || undefined,
                    category: category === "all" ? undefined : category,
                    sort: "-occurredAt",
                    limit: 50,
                  }),
                )
              }
            >
              Retry
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Activity Log"
        description="Investor behaviour vs internal admin audit trail."
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="investor">Investor activity</TabsTrigger>
          <TabsTrigger value="audit" disabled={user?.role !== "super_admin"}>
            Admin audit
          </TabsTrigger>
        </TabsList>
        <TabsContent value="investor" className="mt-4 space-y-4">
          <FilterBar
            search={search}
            onSearchChange={(v) => {
              setSearch(v);
              setActivityPage(1);
            }}
          >
            <Select
              value={category}
              onValueChange={(v) => {
                setCategory(v);
                setActivityPage(1);
              }}
            >
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                <SelectItem value="screen">Screen</SelectItem>
                <SelectItem value="property">Property</SelectItem>
                <SelectItem value="calculator">Calculator</SelectItem>
                <SelectItem value="document">Document</SelectItem>
              </SelectContent>
            </Select>
          </FilterBar>
          <DataTable
            columns={[
              {
                key: "investor",
                header: "Investor",
                sortValue: (r) => investorName(r),
                cell: (r) => investorName(r),
              },
              { key: "title", header: "Event", cell: (r) => r.title },
              {
                key: "detail",
                header: "Detail",
                cell: (r) => r.detail || "—",
              },
              {
                key: "type",
                header: "Type",
                cell: (r) => <StatusBadge value={r.type} />,
              },
              {
                key: "time",
                header: "When",
                sortValue: (r) =>
                  r.timestamp ? Date.parse(r.timestamp) : null,
                cell: (r) => formatDateTime(r.timestamp),
              },
            ]}
            rows={activityRows}
            rowKey={(r) => r.id}
            page={activityPage}
            pageSize={ACTIVITY_PAGE_SIZE}
            onPageChange={setActivityPage}
            emptyTitle="No investor activity"
            emptyDescription="Activity events from the API will appear here."
            defaultSortKey="time"
            defaultSortDir="desc"
          />
        </TabsContent>
        <TabsContent value="audit" className="mt-4 space-y-4">
          {user?.role !== "super_admin" ? (
            <p className="text-sm text-muted-foreground">
              Audit log is Super Admin only.
            </p>
          ) : auditState.status === "loading" &&
            auditState.items.length === 0 ? (
            <LoadingBlock variant="table" />
          ) : auditState.status === "failed" &&
            auditState.items.length === 0 ? (
            <div className="rounded-md border border-error/40 bg-error/10 px-4 py-6 text-sm text-error">
              {auditState.error ?? "Unable to load audit log."}
              <div className="mt-3">
                <Button
                  variant="outline"
                  onClick={() => void dispatch(ensureAudit({ force: true }))}
                >
                  Retry
                </Button>
              </div>
            </div>
          ) : (
            <>
              <FilterBar
                search={auditSearch}
                onSearchChange={(v) => {
                  setAuditSearch(v);
                  setAuditPage(1);
                }}
                searchPlaceholder="Search user, action, email, IP…"
              >
                <Select
                  value={auditUser}
                  onValueChange={(v) => {
                    setAuditUser(v);
                    setAuditPage(1);
                  }}
                >
                  <SelectTrigger className="min-w-[10rem]">
                    <SelectValue placeholder="User" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All users</SelectItem>
                    {auditUsers.map((name) => (
                      <SelectItem key={name} value={name}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={auditEntity}
                  onValueChange={(v) => {
                    setAuditEntity(v);
                    setAuditPage(1);
                  }}
                >
                  <SelectTrigger className="min-w-[10rem]">
                    <SelectValue placeholder="Target" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All targets</SelectItem>
                    {auditEntities.map((type) => (
                      <SelectItem key={type} value={type}>
                        {entityLabel(type)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={auditKind}
                  onValueChange={(v) => {
                    setAuditKind(v as "all" | AuditTone);
                    setAuditPage(1);
                  }}
                >
                  <SelectTrigger className="min-w-[10rem]">
                    <SelectValue placeholder="Change type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All changes</SelectItem>
                    <SelectItem value="added">Added / invited</SelectItem>
                    <SelectItem value="changed">Updated</SelectItem>
                    <SelectItem value="removed">Removed / archived</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </FilterBar>

              <DataTable<AuditRecord>
                columns={[
                  {
                    key: "user",
                    header: "Who",
                    className: "min-w-[10rem]",
                    sortValue: (r) => r.userName,
                    cell: (r) => <UserCell name={r.userName} />,
                  },
                  {
                    key: "did",
                    header: "What they did",
                    className: "min-w-[11rem]",
                    sortValue: (r) => r.action,
                    cell: (r) => <AuditActionBadge action={r.action} />,
                  },
                  {
                    key: "entity",
                    header: "On",
                    className: "min-w-[9rem]",
                    sortValue: (r) => r.entityType,
                    cell: (r) => (
                      <div className="min-w-0 space-y-1">
                        <Badge
                          variant="outline"
                          className="rounded-sm border-border bg-muted/50 font-normal text-foreground"
                        >
                          {entityLabel(r.entityType)}
                        </Badge>
                        <div className="text-xs text-muted-foreground">
                          ID {r.entityId || "—"}
                        </div>
                      </div>
                    ),
                  },
                  {
                    key: "change",
                    header: "Change",
                    className: "min-w-[14rem]",
                    sortValue: (r) =>
                      `${r.previousValue ?? ""}→${r.newValue ?? ""}`,
                    cell: (r) => (
                      <AuditChangeCell
                        previousValue={r.previousValue}
                        newValue={r.newValue}
                      />
                    ),
                  },
                  {
                    key: "time",
                    header: "When",
                    className: "whitespace-nowrap",
                    sortValue: (r) =>
                      r.timestamp ? Date.parse(r.timestamp) : null,
                    cell: (r) => (
                      <span className="text-sm text-muted-foreground">
                        {formatDateTime(r.timestamp)}
                      </span>
                    ),
                  },
                  {
                    key: "ip",
                    header: "IP",
                    cell: (r) => (
                      <span className="font-mono text-xs text-muted-foreground">
                        {r.ip ?? "—"}
                      </span>
                    ),
                    mobileHidden: true,
                  },
                ]}
                rows={filteredAuditRows}
                rowKey={(r) => r.id}
                page={auditPage}
                pageSize={AUDIT_PAGE_SIZE}
                onPageChange={setAuditPage}
                emptyTitle="No matching audit records"
                emptyDescription="Try clearing search or filters to see more admin actions."
                defaultSortKey="time"
                defaultSortDir="desc"
              />
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
