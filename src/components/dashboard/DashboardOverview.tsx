import type { ReactNode } from "react";
import { Link } from "wouter";
import { format } from "date-fns";
import {
  Activity,
  Building2,
  Eye,
  Landmark,
  MessageSquare,
  Radar,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { dashboardBrand, dashboardBrandStyle } from "@/lib/dashboardBrand";
import {
  formatDashboardMoney,
  type AgentRank,
  type DashboardModel,
  type DashboardRange,
  type Delta,
  type EnquiryPoint,
  type Granularity,
  type KpiModel,
  type RangePreset,
  type TrendPoint,
} from "@/lib/dashboardAnalytics";
import { formatDate, formatDateTime } from "@/lib/format";
import { resolveMediaUrl } from "@/lib/apiClient";
import { cn } from "@/lib/utils";

const PRESETS: { id: RangePreset; label: string }[] = [
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "90d", label: "90 days" },
  { id: "custom", label: "Custom" },
];

const GROUPS: { id: Granularity; label: string }[] = [
  { id: "day", label: "Daily" },
  { id: "week", label: "Weekly" },
  { id: "month", label: "Monthly" },
];

const KPI_ICONS: Record<string, LucideIcon> = {
  investors: Users,
  active: UserRound,
  signals: Radar,
  enquiries: MessageSquare,
  portfolio: Landmark,
  views: Eye,
  activity: Activity,
  available: Building2,
};

type DashboardOverviewProps = {
  userName: string;
  model: DashboardModel;
  range: DashboardRange;
  granularity: Granularity;
  customFrom: string;
  customTo: string;
  warnings: string[];
  activityLoading: boolean;
  activityError: string | null;
  onPreset: (preset: RangePreset) => void;
  onCustomFrom: (value: string) => void;
  onCustomTo: (value: string) => void;
  onGranularity: (value: Granularity) => void;
};

export function DashboardOverview({
  userName,
  model,
  range,
  granularity,
  customFrom,
  customTo,
  warnings,
  activityLoading,
  activityError,
  onPreset,
  onCustomFrom,
  onCustomTo,
  onGranularity,
}: DashboardOverviewProps) {
  const firstName = userName.trim().split(/\s+/)[0];
  const today = format(new Date(), "EEEE d MMMM yyyy");

  return (
    <div className="w-full" style={dashboardBrandStyle}>
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="label-eyebrow">{today}</p>
          <h1 className="mt-2 font-serif text-2xl tracking-tight sm:text-3xl">
            {firstName ? `Welcome back, ${firstName}` : "Welcome back"}
          </h1>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">
            Investor growth, property demand, enquiries, and capital on the platform.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:items-end">
          <div
            className="flex flex-wrap gap-1 rounded-md border p-1"
            style={{ borderColor: "var(--jm-border)" }}
            role="group"
            aria-label="Date range"
          >
            {PRESETS.map((preset) => {
              const active = range.preset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onPreset(preset.id)}
                  className={cn(
                    "h-8 rounded-sm px-3 text-xs transition-colors",
                    active
                      ? "text-[var(--jm-secondary)]"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                  style={
                    active
                      ? {
                          background: "rgba(199, 164, 117, 0.18)",
                          color: dashboardBrand.secondary,
                        }
                      : undefined
                  }
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          {range.preset === "custom" && (
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
              <DatePicker
                value={customFrom}
                onChange={onCustomFrom}
                placeholder="From"
                className="sm:w-40"
              />
              <DatePicker
                value={customTo}
                onChange={onCustomTo}
                placeholder="To"
                className="sm:w-40"
              />
            </div>
          )}
        </div>
      </div>

      {warnings.length > 0 && (
        <p className="mb-4 text-xs text-muted-foreground" role="status">
          {warnings.join(" ")}
        </p>
      )}

      <section aria-label="Key metrics">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {model.kpis.map((kpi) => (
            <KpiCard key={kpi.id} kpi={kpi} />
          ))}
        </div>
      </section>

      <section className="mt-8" aria-label="Investor growth">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="label-eyebrow">Investor growth</h2>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Chart grouping">
            {GROUPS.map((group) => {
              const active = granularity === group.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onGranularity(group.id)}
                  className="h-7 rounded-sm px-2.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
                  style={
                    active
                      ? {
                          background: "rgba(199, 164, 117, 0.18)",
                          color: dashboardBrand.secondary,
                        }
                      : undefined
                  }
                >
                  {group.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="grid gap-3 xl:grid-cols-2">
          <ChartCard
            title="Investor sign-ups"
            meta={`${model.signupTotal} new`}
            delta={model.signupDelta}
            summary={`${model.signupTotal} new ${model.signupTotal === 1 ? "investor" : "investors"} in ${model.rangeLabel}`}
          >
            <CountChart data={model.signups} empty="No sign-ups in this period." />
          </ChartCard>
          <ChartCard
            title="Investor activity"
            meta={
              activityError
                ? "Activity unavailable"
                : activityLoading
                  ? "Loading activity"
                  : `${model.activeTotal} active · ${model.registeredTotal} registered`
            }
            delta={activityLoading ? null : model.activityDelta}
            summary={`${model.activeTotal} unique active investors. ${model.registeredTotal} registered investors on the platform.`}
          >
            {activityLoading ? (
              <ChartSkeleton />
            ) : activityError ? (
              <ChartMessage>{activityError}</ChartMessage>
            ) : (
              <CountChart data={model.activity} empty="No investor activity in this period." series="line" />
            )}
          </ChartCard>
        </div>
        {model.activityNote && (
          <p className="mt-2 text-xs text-muted-foreground">{model.activityNote}</p>
        )}
      </section>

      <section className="mt-8" aria-label="Intent and enquiries">
        <h2 className="label-eyebrow mb-3">Intent and enquiries</h2>
        <div className="grid gap-3 xl:grid-cols-2">
          <ChartCard
            title="Intent signals"
            meta={`${model.signalTotal} signals`}
            delta={model.signalDelta}
            caption={model.signalCaption}
            summary={`${model.signalTotal} intent signals in ${model.rangeLabel}`}
          >
            <CountChart data={model.signals} empty="No intent signals in this period." />
          </ChartCard>
          <ChartCard
            title="Enquiries received"
            meta={`${model.enquiryTotal} enquiries`}
            delta={model.enquiryDelta}
            caption={model.enquiryCaption}
            summary={`${model.enquiryTotal} enquiries in ${model.rangeLabel}`}
          >
            <EnquiryChart data={model.enquiries} />
          </ChartCard>
        </div>
      </section>

      <section className="mt-8" aria-label="Property and capital">
        <h2 className="label-eyebrow mb-3">Property and capital</h2>
        <div className="grid gap-3 xl:grid-cols-2">
          <Panel title="Most viewed properties" href="/properties" linkLabel="Properties">
            {activityLoading ? (
              <ChartSkeleton />
            ) : activityError ? (
              <ChartMessage>{activityError}</ChartMessage>
            ) : model.properties.length === 0 ? (
              <ChartMessage>No property views or enquiries in this period.</ChartMessage>
            ) : (
              <PropertyList rows={model.properties} note={model.propertyNote} />
            )}
          </Panel>
          <ChartCard
            title="Holdings assigned"
            meta={`${formatDashboardMoney(model.holdingsPeriod)} this period`}
            delta={model.holdingsDelta}
            caption={
              model.paymentsRecorded
                ? `Book value ${formatDashboardMoney(model.holdingsBook)}.`
                : `Book value ${formatDashboardMoney(model.holdingsBook)}. These are assigned purchase values. Settled payment schedules are not on record yet.`
            }
            summary={`${formatDashboardMoney(model.holdingsPeriod)} of portfolio value assigned in ${model.rangeLabel}`}
          >
            <CountChart
              data={model.holdings}
              empty="No holdings were assigned in this period."
              kind="money"
            />
          </ChartCard>
        </div>
      </section>

      <section className="mt-8" aria-label="Investors and agents">
        <h2 className="label-eyebrow mb-3">Investors and agents</h2>
        <div className="grid gap-3 xl:grid-cols-2">
          <Panel
            title={model.investorMode === "capital" ? "Top investors" : "Most engaged investors"}
            href="/investors"
            linkLabel="Investors"
          >
            {model.investors.length === 0 ? (
              <ChartMessage>
                {model.investorMode === "capital"
                  ? "No portfolio holdings are recorded yet."
                  : "No investor activity in this period. Portfolio values are not on file."}
              </ChartMessage>
            ) : (
              <InvestorTable rows={model.investors} mode={model.investorMode} />
            )}
            {model.investorMode === "capital" && (
              <p className="px-4 pb-3 text-xs text-muted-foreground">
                Ranked by recorded purchase value across the full book.
              </p>
            )}
          </Panel>
          <Panel title="Agents by enquiry" href="/enquiries" linkLabel="Enquiries">
            {model.agents.length === 0 ? (
              <ChartMessage>No enquiries were assigned in this period.</ChartMessage>
            ) : (
              <AgentTable rows={model.agents} />
            )}
          </Panel>
        </div>
      </section>

      <section className="mt-8" aria-label="Recent activity">
        <h2 className="label-eyebrow mb-3">Recent activity</h2>
        <Panel title="Latest events" href="/activity" linkLabel="Activity log">
          {model.feed.length === 0 ? (
            <ChartMessage>
              No registrations, signals, enquiries, holdings, or documents in this period.
            </ChartMessage>
          ) : (
            <ul className="divide-y divide-border">
              {model.feed.map((item) => {
                const body = (
                  <div className="flex min-w-0 items-start justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="label-eyebrow">{item.kind}</p>
                      <p className="mt-1 truncate text-sm">{item.title}</p>
                      <p className="truncate text-xs text-muted-foreground">{item.meta}</p>
                    </div>
                    <time className="shrink-0 text-xs text-muted-foreground" dateTime={item.at}>
                      {formatDateTime(item.at)}
                    </time>
                  </div>
                );
                return (
                  <li key={item.id}>
                    {item.href ? (
                      <Link href={item.href} className="block transition-colors hover:bg-foreground/[0.03]">
                        {body}
                      </Link>
                    ) : (
                      body
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </section>
    </div>
  );
}

function KpiCard({ kpi }: { kpi: KpiModel }) {
  const Icon = KPI_ICONS[kpi.id] ?? Activity;
  return (
    <Link
      href={kpi.href}
      className="flex h-full min-h-[8.5rem] flex-col rounded-md border p-4 transition-colors hover:border-[var(--jm-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--jm-primary)]"
      style={{ background: "var(--jm-card)", borderColor: "var(--jm-border)" }}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="label-eyebrow">{kpi.label}</p>
        <Icon className="size-4 shrink-0" style={{ color: "var(--jm-primary)" }} aria-hidden />
      </div>
      {kpi.loading ? (
        <span className="mt-3 block h-9 w-20 animate-pulse rounded-sm bg-foreground/10" />
      ) : (
        <p className="mt-3 font-serif text-3xl tabular-nums leading-none">{kpi.display || "—"}</p>
      )}
      <p className="mt-auto pt-3 text-xs text-muted-foreground">
        <KpiContext kpi={kpi} />
      </p>
    </Link>
  );
}

function KpiContext({ kpi }: { kpi: KpiModel }) {
  if (kpi.loading) return <span className="sr-only">Loading</span>;
  if (!kpi.note && !kpi.delta) return <span className="sr-only">No comparison for this period</span>;
  return (
    <>
      {kpi.note}
      {kpi.note && kpi.delta ? " · " : null}
      {kpi.delta && (
        <>
          <span style={{ color: deltaColor(kpi.delta) }}>{kpi.delta.text}</span>
          <span> vs prior period</span>
        </>
      )}
    </>
  );
}

function ChartCard({
  title,
  meta,
  delta,
  caption,
  summary,
  children,
}: {
  title: string;
  meta: string;
  delta?: Delta | null;
  caption?: string | null;
  summary: string;
  children: ReactNode;
}) {
  return (
    <section
      className="flex h-full min-w-0 flex-col rounded-md border"
      style={{ background: "var(--jm-card)", borderColor: "var(--jm-border)" }}
    >
      <div className="flex items-start justify-between gap-3 border-b px-4 py-3" style={{ borderColor: "var(--jm-border)" }}>
        <div className="min-w-0">
          <h3 className="text-sm font-medium">{title}</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {meta}
            {delta ? (
              <>
                {" · "}
                <span style={{ color: deltaColor(delta) }}>{delta.text}</span>
                {" vs prior period"}
              </>
            ) : null}
          </p>
        </div>
      </div>
      <div className="px-2 py-3">
        <p className="sr-only">{summary}</p>
        {children}
      </div>
      {caption ? <p className="px-4 pb-4 text-xs text-muted-foreground">{caption}</p> : null}
    </section>
  );
}

function Panel({
  title,
  href,
  linkLabel,
  children,
}: {
  title: string;
  href: string;
  linkLabel: string;
  children: ReactNode;
}) {
  return (
    <section
      className="flex h-full min-w-0 flex-col overflow-hidden rounded-md border"
      style={{ background: "var(--jm-card)", borderColor: "var(--jm-border)" }}
    >
      <div
        className="flex items-center justify-between gap-3 border-b px-4 py-3"
        style={{ borderColor: "var(--jm-border)" }}
      >
        <h3 className="text-sm font-medium">{title}</h3>
        <Link href={href} className="text-xs hover:underline" style={{ color: "var(--jm-primary)" }}>
          {linkLabel}
        </Link>
      </div>
      <div className="min-h-[240px] flex-1">{children}</div>
    </section>
  );
}

function CountChart({
  data,
  empty,
  series = "bar",
  kind = "count",
}: {
  data: TrendPoint[];
  empty: string;
  series?: "bar" | "line";
  kind?: "count" | "money";
}) {
  if (data.every((point) => point.value === 0)) return <ChartMessage>{empty}</ChartMessage>;
  const interval = data.length > 8 ? Math.ceil(data.length / 6) - 1 : 0;
  const axis = {
    tick: { fill: dashboardBrand.muted, fontSize: 11 },
    axisLine: false,
    tickLine: false,
  };
  const grid = <CartesianGrid vertical={false} stroke={dashboardBrand.grid} />;
  const tooltip = (
    <Tooltip
      cursor={{ fill: "rgba(242, 236, 228, 0.04)" }}
      content={<ChartTooltip kind={kind} />}
    />
  );

  return (
    <ResponsiveContainer width="100%" height={220}>
      {series === "line" ? (
        <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          {grid}
          <XAxis dataKey="label" interval={interval} {...axis} />
          <YAxis width={kind === "money" ? 56 : 32} allowDecimals={false} {...axis} tickFormatter={(value) => axisTick(Number(value), kind)} />
          {tooltip}
          <Line
            type="monotone"
            dataKey="value"
            name="Value"
            stroke={dashboardBrand.primary}
            strokeWidth={1.75}
            dot={false}
            activeDot={{ r: 3, fill: dashboardBrand.primary }}
            isAnimationActive={false}
          />
        </LineChart>
      ) : (
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          {grid}
          <XAxis dataKey="label" interval={interval} {...axis} />
          <YAxis width={kind === "money" ? 56 : 32} allowDecimals={false} {...axis} tickFormatter={(value) => axisTick(Number(value), kind)} />
          {tooltip}
          <Bar dataKey="value" name="Value" fill={dashboardBrand.primary} maxBarSize={28} radius={[2, 2, 0, 0]} isAnimationActive={false} />
        </BarChart>
      )}
    </ResponsiveContainer>
  );
}

function EnquiryChart({ data }: { data: EnquiryPoint[] }) {
  const empty = data.every((point) => point.New + point["In progress"] + point.Closed === 0);
  if (empty) return <ChartMessage>No enquiries in this period.</ChartMessage>;
  const interval = data.length > 8 ? Math.ceil(data.length / 6) - 1 : 0;
  const axis = {
    tick: { fill: dashboardBrand.muted, fontSize: 11 },
    axisLine: false,
    tickLine: false,
  };
  const present = {
    New: data.some((point) => point.New > 0),
    "In progress": data.some((point) => point["In progress"] > 0),
    Closed: data.some((point) => point.Closed > 0),
  };

  return (
    <div className="flex h-[220px] flex-col">
      <div className="min-h-0 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={dashboardBrand.grid} />
            <XAxis dataKey="label" interval={interval} {...axis} />
            <YAxis width={32} allowDecimals={false} {...axis} />
            <Tooltip cursor={{ fill: "rgba(242, 236, 228, 0.04)" }} content={<ChartTooltip kind="count" />} />
            {present.New && (
              <Bar dataKey="New" stackId="status" fill={dashboardBrand.primary} maxBarSize={28} isAnimationActive={false} />
            )}
            {present["In progress"] && (
              <Bar dataKey="In progress" stackId="status" fill={dashboardBrand.accent} maxBarSize={28} isAnimationActive={false} />
            )}
            {present.Closed && (
              <Bar dataKey="Closed" stackId="status" fill={dashboardBrand.positive} maxBarSize={28} isAnimationActive={false} />
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 px-2 pt-2 text-[11px] text-muted-foreground">
        {present.New && <LegendSwatch color={dashboardBrand.primary} label="New" />}
        {present["In progress"] && <LegendSwatch color={dashboardBrand.accent} label="In progress" />}
        {present.Closed && <LegendSwatch color={dashboardBrand.positive} label="Closed" />}
      </ul>
    </div>
  );
}

function LegendSwatch({ color, label }: { color: string; label: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <span className="size-2 rounded-sm" style={{ background: color }} aria-hidden />
      {label}
    </li>
  );
}

function ChartTooltip({
  active,
  payload,
  label,
  kind,
}: {
  active?: boolean;
  payload?: { name?: string; value?: number; color?: string; dataKey?: string }[];
  label?: string;
  kind: "count" | "money";
}) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="rounded-sm border px-3 py-2 text-xs"
      style={{
        background: dashboardBrand.background,
        borderColor: dashboardBrand.border,
        color: dashboardBrand.text,
      }}
    >
      <p className="mb-1" style={{ color: dashboardBrand.muted }}>
        {label}
      </p>
      {payload.map((item) => (
        <p key={String(item.dataKey)} className="tabular-nums">
          {item.name === "Value" ? "Total" : item.name}: {formatTooltip(Number(item.value ?? 0), kind)}
        </p>
      ))}
    </div>
  );
}

function PropertyList({
  rows,
  note,
}: {
  rows: DashboardModel["properties"];
  note: string | null;
}) {
  const max = Math.max(...rows.map((row) => row.views || row.enquiries), 1);
  return (
    <div>
      <ul className="divide-y divide-border">
        {rows.map((row) => {
          const width = ((row.views || row.enquiries) / max) * 100;
          const content = (
            <div className="px-4 py-3">
              <div className="flex items-center gap-3">
                <div className="size-10 shrink-0 overflow-hidden rounded-sm bg-foreground/5">
                  {row.image ? (
                    <img
                      src={resolveMediaUrl(row.image)}
                      alt=""
                      className="size-full object-cover"
                    />
                  ) : (
                    <div className="flex size-full items-center justify-center text-muted-foreground">
                      <Building2 className="size-4" aria-hidden />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="truncate text-sm">{row.name}</p>
                    <p className="shrink-0 text-sm tabular-nums">
                      {row.views} <span className="text-xs text-muted-foreground">views</span>
                    </p>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {row.viewers} unique {row.viewers === 1 ? "viewer" : "viewers"} · {row.enquiries}{" "}
                    {row.enquiries === 1 ? "enquiry" : "enquiries"}
                  </p>
                </div>
              </div>
              <div className="mt-2 h-0.5 w-full bg-foreground/10">
                <div className="h-0.5" style={{ width: `${width}%`, background: dashboardBrand.primary }} />
              </div>
            </div>
          );
          return (
            <li key={row.id}>
              {row.href ? (
                <Link href={row.href} className="block transition-colors hover:bg-foreground/[0.03]">
                  {content}
                </Link>
              ) : (
                content
              )}
            </li>
          );
        })}
      </ul>
      {note ? <p className="px-4 py-3 text-xs text-muted-foreground">{note}</p> : null}
    </div>
  );
}

function InvestorTable({
  rows,
  mode,
}: {
  rows: DashboardModel["investors"];
  mode: DashboardModel["investorMode"];
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Investor</TableHead>
          {mode === "capital" ? (
            <>
              <TableHead className="text-right">Holdings</TableHead>
              <TableHead className="text-right">Invested</TableHead>
            </>
          ) : (
            <TableHead className="text-right">Activity</TableHead>
          )}
          <TableHead className="hidden text-right sm:table-cell">Last active</TableHead>
          <TableHead className="text-right">
            <span className="sr-only">Profile</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id}>
            <TableCell className="max-w-[10rem] truncate font-medium">{row.name}</TableCell>
            {mode === "capital" ? (
              <>
                <TableCell className="text-right tabular-nums">{row.holdings}</TableCell>
                <TableCell className="text-right tabular-nums">{formatDashboardMoney(row.invested)}</TableCell>
              </>
            ) : (
              <TableCell className="text-right tabular-nums">{row.activity}</TableCell>
            )}
            <TableCell className="hidden text-right text-muted-foreground sm:table-cell">
              {formatDate(row.lastActive)}
            </TableCell>
            <TableCell className="text-right">
              <Link href={row.href} className="text-xs hover:underline" style={{ color: "var(--jm-primary)" }}>
                View
              </Link>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function AgentTable({ rows }: { rows: AgentRank[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Agent</TableHead>
          <TableHead className="text-right">Received</TableHead>
          <TableHead className="text-right">Resolved</TableHead>
          <TableHead className="text-right">Pending</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id}>
            <TableCell className="max-w-[12rem] truncate font-medium">{row.name}</TableCell>
            <TableCell className="text-right tabular-nums">{row.received}</TableCell>
            <TableCell className="text-right tabular-nums">{row.resolved}</TableCell>
            <TableCell className="text-right tabular-nums">{row.pending}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function ChartMessage({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-[220px] items-center justify-center px-6 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}

function ChartSkeleton() {
  return (
    <div className="flex h-[220px] flex-col justify-end gap-3 px-4 pb-2">
      <div className="h-24 animate-pulse rounded-sm bg-foreground/10" />
      <div className="h-3 w-2/3 animate-pulse rounded-sm bg-foreground/10" />
    </div>
  );
}

function deltaColor(delta: Delta): string {
  if (delta.tone === "up") return dashboardBrand.positive;
  if (delta.tone === "down") return dashboardBrand.accent;
  return dashboardBrand.muted;
}

function axisTick(value: number, kind: "count" | "money"): string {
  if (kind === "money") {
    return new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency: "GBP",
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(value);
  }
  return new Intl.NumberFormat("en-GB", { notation: "compact" }).format(value);
}

function formatTooltip(value: number, kind: "count" | "money"): string {
  if (kind === "money") return formatDashboardMoney(value);
  return new Intl.NumberFormat("en-GB").format(value);
}
