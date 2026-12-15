import {
  addDays,
  addMonths,
  addWeeks,
  differenceInCalendarDays,
  endOfDay,
  format,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import type {
  ActivityEvent,
  Enquiry,
  EnquiryStatus,
  IntentSignal,
  InternalUser,
  Investor,
  PortfolioOwnership,
  PropertyUnit,
} from "@/models";
import type { ActivityCoverage, DashboardSources } from "@/services/dashboardOverviewApi";

export type RangePreset = "7d" | "30d" | "90d" | "custom";
export type Granularity = "day" | "week" | "month";

export type DashboardRange = {
  preset: RangePreset;
  from: Date;
  to: Date;
  label: string;
};

export type DeltaTone = "up" | "down" | "flat";

export type Delta = {
  text: string;
  tone: DeltaTone;
};

export type TrendPoint = {
  label: string;
  value: number;
};

export type EnquiryPoint = {
  label: string;
  New: number;
  "In progress": number;
  Closed: number;
};

export type KpiModel = {
  id: string;
  label: string;
  display: string;
  href: string;
  delta: Delta | null;
  note: string | null;
  loading: boolean;
};

export type PropertyRank = {
  id: string;
  name: string;
  href: string | null;
  image: string;
  views: number;
  viewers: number;
  enquiries: number;
};

export type InvestorRank = {
  id: string;
  name: string;
  href: string;
  holdings: number;
  invested: number;
  activity: number;
  lastActive: string | null;
};

export type AgentRank = {
  id: string;
  name: string;
  received: number;
  resolved: number;
  pending: number;
};

export type FeedItem = {
  id: string;
  kind: string;
  title: string;
  meta: string;
  at: string;
  href: string | null;
};

export type DashboardModel = {
  rangeLabel: string;
  kpis: KpiModel[];
  signups: TrendPoint[];
  signupTotal: number;
  signupDelta: Delta | null;
  activity: TrendPoint[];
  activeTotal: number;
  registeredTotal: number;
  activityDelta: Delta | null;
  activityNote: string | null;
  signals: TrendPoint[];
  signalTotal: number;
  signalDelta: Delta | null;
  signalCaption: string | null;
  enquiries: EnquiryPoint[];
  enquiryTotal: number;
  enquiryDelta: Delta | null;
  enquiryCaption: string | null;
  properties: PropertyRank[];
  propertyNote: string | null;
  holdings: TrendPoint[];
  holdingsPeriod: number;
  holdingsBook: number;
  holdingsDelta: Delta | null;
  paymentsRecorded: boolean;
  investors: InvestorRank[];
  investorMode: "capital" | "engagement";
  agents: AgentRank[];
  feed: FeedItem[];
};

const CLOSED: EnquiryStatus[] = ["closed", "converted", "not_interested"];

export function rangeForPreset(preset: Exclude<RangePreset, "custom">, now = new Date()): DashboardRange {
  const days = preset === "7d" ? 6 : preset === "30d" ? 29 : 89;
  const to = endOfDay(now);
  const from = startOfDay(addDays(to, -days));
  return {
    preset,
    from,
    to,
    label: preset === "7d" ? "Last 7 days" : preset === "30d" ? "Last 30 days" : "Last 90 days",
  };
}

export function rangeFromCustom(fromValue: string, toValue: string, now = new Date()): DashboardRange {
  const fallback = rangeForPreset("30d", now);
  const from = parseDay(fromValue, false) ?? fallback.from;
  let to = parseDay(toValue, true) ?? fallback.to;
  const today = endOfDay(now);
  if (to.getTime() > today.getTime()) to = today;
  const start = from.getTime() <= to.getTime() ? from : startOfDay(to);
  const end = from.getTime() <= to.getTime() ? to : endOfDay(from);
  return { preset: "custom", from: start, to: end, label: "Custom range" };
}

export function defaultGranularity(range: DashboardRange): Granularity {
  const days = differenceInCalendarDays(range.to, range.from) + 1;
  if (days <= 31) return "day";
  if (days <= 120) return "week";
  return "month";
}

export function buildDashboardModel(input: {
  sources: DashboardSources;
  activity: ActivityCoverage | null;
  range: DashboardRange;
  granularity: Granularity;
}): DashboardModel {
  const { sources, activity, range, granularity } = input;
  const previous = previousWindow(range);
  const activityReady = activity != null;
  const currentCovered = activity != null && covers(activity, range.from.getTime());
  const previousCovered = activity != null && covers(activity, previous.from.getTime());

  const signedUp = sources.investors.filter(isRegistered);
  const signupsNow = signedUp.filter((i) => inRange(i.createdAt, range));
  const signupsPrev = signedUp.filter((i) => inRange(i.createdAt, previous));

  const signalsNow = sources.signals.filter((s) => inRange(s.generatedAt, range));
  const signalsPrev = sources.signals.filter((s) => inRange(s.generatedAt, previous));

  const enquiriesNow = sources.enquiries.filter((e) => inRange(e.submittedAt, range));
  const enquiriesPrev = sources.enquiries.filter((e) => inRange(e.submittedAt, previous));

  const holdingsNow = sources.holdings.filter((h) => inRange(h.createdAt, range));
  const holdingsPrev = sources.holdings.filter((h) => inRange(h.createdAt, previous));
  const bookValue = sum(sources.holdings, (h) => h.purchaseValue);
  const periodValue = sum(holdingsNow, (h) => h.purchaseValue);

  const eventsNow = activityReady ? activity.events.filter((e) => inRange(e.timestamp, range)) : [];
  const eventsPrev = activityReady ? activity.events.filter((e) => inRange(e.timestamp, previous)) : [];
  const viewsNow = eventsNow.filter(isPropertyView);
  const activeNow = uniqueInvestors(eventsNow);
  const activePrev = uniqueInvestors(eventsPrev);

  const activityNote = activityNoteFor(activity, currentCovered);

  const kpis: KpiModel[] = [
    {
      id: "investors",
      label: "Total investors",
      display: formatNumber(sources.stats.totalInvestors || sources.investors.length),
      href: "/investors",
      delta: formatDelta(signupsNow.length, signupsPrev.length),
      note: signupsNow.length === 1 ? "1 new sign-up" : `${formatNumber(signupsNow.length)} new sign-ups`,
      loading: false,
    },
    {
      id: "active",
      label: "Active investors",
      display: activityReady ? formatNumber(activeNow) : "",
      href: "/investors",
      delta: activityReady && currentCovered && previousCovered ? formatDelta(activeNow, activePrev) : null,
      note: activityReady && !currentCovered ? "Partial history" : null,
      loading: !activityReady,
    },
    {
      id: "signals",
      label: "Intent signals",
      display: formatNumber(signalsNow.length),
      href: "/signals",
      delta: formatDelta(signalsNow.length, signalsPrev.length),
      note: null,
      loading: false,
    },
    {
      id: "enquiries",
      label: "Enquiries",
      display: formatNumber(enquiriesNow.length),
      href: "/enquiries",
      delta: formatDelta(enquiriesNow.length, enquiriesPrev.length),
      note: null,
      loading: false,
    },
    {
      id: "portfolio",
      label: "Portfolio value",
      display: formatMoney(bookValue),
      href: "/investors",
      delta: formatDelta(periodValue, sum(holdingsPrev, (h) => h.purchaseValue)),
      note: periodValue > 0 ? `${formatCompactMoney(periodValue)} assigned` : "Assigned purchase value",
      loading: false,
    },
    {
      id: "views",
      label: "Property views",
      display: activityReady ? formatNumber(viewsNow.length) : "",
      href: "/properties",
      delta:
        activityReady && currentCovered && previousCovered
          ? formatDelta(viewsNow.length, eventsPrev.filter(isPropertyView).length)
          : null,
      note: !activityReady ? null : currentCovered ? null : "Partial history",
      loading: !activityReady,
    },
    {
      id: "activity",
      label: "Platform activity",
      display: activityReady ? formatNumber(eventsNow.length) : "",
      href: "/activity",
      delta:
        activityReady && currentCovered && previousCovered
          ? formatDelta(eventsNow.length, eventsPrev.length)
          : null,
      note: !activityReady ? null : currentCovered ? null : "Partial history",
      loading: !activityReady,
    },
    {
      id: "available",
      label: "Active properties",
      display: formatNumber(sources.stats.activeProperties),
      href: "/properties",
      delta: null,
      note: null,
      loading: false,
    },
  ];

  const buckets = buildBuckets(range, granularity);
  const names = investorNameMap(sources.investors);
  const agentNames = directoryNames(sources.agents, sources.users);

  return {
    rangeLabel: range.label,
    kpis,
    signups: countBuckets(signupsNow.map((i) => Date.parse(i.createdAt)), buckets),
    signupTotal: signupsNow.length,
    signupDelta: formatDelta(signupsNow.length, signupsPrev.length),
    activity: uniqueBuckets(eventsNow, buckets),
    activeTotal: activeNow,
    registeredTotal: sources.stats.totalInvestors || sources.investors.length,
    activityDelta:
      activityReady && currentCovered && previousCovered ? formatDelta(activeNow, activePrev) : null,
    activityNote,
    signals: countBuckets(signalsNow.map((s) => Date.parse(s.generatedAt)), buckets),
    signalTotal: signalsNow.length,
    signalDelta: formatDelta(signalsNow.length, signalsPrev.length),
    signalCaption: categoryCaption(signalsNow),
    enquiries: enquiryBuckets(enquiriesNow, buckets),
    enquiryTotal: enquiriesNow.length,
    enquiryDelta: formatDelta(enquiriesNow.length, enquiriesPrev.length),
    enquiryCaption: enquiryCaption(enquiriesNow),
    properties: rankProperties(sources.properties, viewsNow, enquiriesNow),
    propertyNote: activityReady
      ? currentCovered
        ? null
        : "View counts use the latest activity that could be loaded."
      : null,
    holdings: valueBuckets(holdingsNow, buckets),
    holdingsPeriod: periodValue,
    holdingsBook: bookValue,
    holdingsDelta: formatDelta(periodValue, sum(holdingsPrev, (h) => h.purchaseValue)),
    paymentsRecorded: sources.paymentSchedules > 0,
    investors: rankInvestors(sources, eventsNow),
    investorMode: sources.holdings.some((h) => h.purchaseValue > 0) ? "capital" : "engagement",
    agents: rankAgents(enquiriesNow, agentNames),
    feed: buildFeed(sources, names, range),
  };
}

export function activitySinceMs(range: DashboardRange): number {
  return previousWindow(range).from.getTime();
}

function previousWindow(range: DashboardRange): { from: Date; to: Date } {
  const span = range.to.getTime() - range.from.getTime();
  const to = new Date(range.from.getTime() - 1);
  const from = new Date(to.getTime() - span);
  return { from, to };
}

function covers(activity: ActivityCoverage, fromMs: number): boolean {
  if (activity.fetchedAll) return true;
  if (activity.oldestMs == null) return true;
  return activity.oldestMs <= fromMs;
}

function activityNoteFor(activity: ActivityCoverage | null, currentCovered: boolean): string | null {
  if (!activity || currentCovered) return null;
  const loaded = formatNumber(activity.events.length);
  const known = formatNumber(activity.totalKnown);
  return `Activity figures use the latest ${loaded} of ${known} recorded events. A shorter range is complete.`;
}

function isRegistered(investor: Investor): boolean {
  return investor.signUpStatus === "signed_up" || investor.signUpStatus === "first_login";
}

function inRange(value: string | null | undefined, window: { from: Date; to: Date }): boolean {
  if (!value) return false;
  const t = Date.parse(value);
  return Number.isFinite(t) && t >= window.from.getTime() && t <= window.to.getTime();
}

function isPropertyView(event: ActivityEvent): boolean {
  const category = event.type.toLowerCase();
  const label = event.title.toLowerCase();
  return category === "property_visit" || label === "propertydetail" || label === "projectdetail";
}

function uniqueInvestors(events: ActivityEvent[]): number {
  const ids = new Set<string>();
  for (const event of events) {
    if (event.investorId) ids.add(event.investorId);
  }
  return ids.size;
}

type Bucket = { label: string; start: number; end: number };

function buildBuckets(range: DashboardRange, granularity: Granularity): Bucket[] {
  const buckets: Bucket[] = [];
  let cursor = align(range.from, granularity);
  while (cursor.getTime() <= range.to.getTime()) {
    const next = step(cursor, granularity);
    const start = Math.max(cursor.getTime(), range.from.getTime());
    const end = Math.min(next.getTime() - 1, range.to.getTime());
    buckets.push({
      label: bucketLabel(cursor, granularity),
      start,
      end,
    });
    cursor = next;
  }
  return buckets.length > 0 ? buckets : [{ label: bucketLabel(range.from, granularity), start: range.from.getTime(), end: range.to.getTime() }];
}

function align(date: Date, granularity: Granularity): Date {
  if (granularity === "week") return startOfWeek(date, { weekStartsOn: 1 });
  if (granularity === "month") return startOfMonth(date);
  return startOfDay(date);
}

function step(date: Date, granularity: Granularity): Date {
  if (granularity === "week") return addWeeks(date, 1);
  if (granularity === "month") return addMonths(date, 1);
  return addDays(date, 1);
}

function bucketLabel(date: Date, granularity: Granularity): string {
  if (granularity === "month") return format(date, "MMM yyyy");
  return format(date, "d MMM");
}

function countBuckets(times: number[], buckets: Bucket[]): TrendPoint[] {
  const counts = buckets.map(() => 0);
  for (const time of times) {
    const index = buckets.findIndex((bucket) => time >= bucket.start && time <= bucket.end);
    if (index >= 0) counts[index] += 1;
  }
  return buckets.map((bucket, index) => ({ label: bucket.label, value: counts[index] }));
}

function uniqueBuckets(events: ActivityEvent[], buckets: Bucket[]): TrendPoint[] {
  const sets = buckets.map(() => new Set<string>());
  for (const event of events) {
    const time = Date.parse(event.timestamp);
    if (!Number.isFinite(time) || !event.investorId) continue;
    const index = buckets.findIndex((bucket) => time >= bucket.start && time <= bucket.end);
    if (index >= 0) sets[index].add(event.investorId);
  }
  return buckets.map((bucket, index) => ({ label: bucket.label, value: sets[index].size }));
}

function enquiryBuckets(enquiries: Enquiry[], buckets: Bucket[]): EnquiryPoint[] {
  const rows = buckets.map((bucket) => ({
    label: bucket.label,
    New: 0,
    "In progress": 0,
    Closed: 0,
  }));
  for (const enquiry of enquiries) {
    const time = Date.parse(enquiry.submittedAt);
    if (!Number.isFinite(time)) continue;
    const index = buckets.findIndex((bucket) => time >= bucket.start && time <= bucket.end);
    if (index < 0) continue;
    rows[index][enquiryGroup(enquiry.status)] += 1;
  }
  return rows;
}

function valueBuckets(holdings: PortfolioOwnership[], buckets: Bucket[]): TrendPoint[] {
  const totals = buckets.map(() => 0);
  for (const holding of holdings) {
    const time = Date.parse(holding.createdAt ?? "");
    if (!Number.isFinite(time)) continue;
    const index = buckets.findIndex((bucket) => time >= bucket.start && time <= bucket.end);
    if (index >= 0) totals[index] += holding.purchaseValue;
  }
  return buckets.map((bucket, index) => ({ label: bucket.label, value: totals[index] }));
}

function enquiryGroup(status: EnquiryStatus): "New" | "In progress" | "Closed" {
  if (status === "new") return "New";
  if (CLOSED.includes(status)) return "Closed";
  return "In progress";
}

function categoryCaption(signals: IntentSignal[]): string | null {
  if (signals.length === 0) return null;
  const counts = new Map<string, number>();
  for (const signal of signals) {
    const key = (signal.category || signal.signalType || "Uncategorised").replace(/[_-]+/g, " ");
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  return top.map(([name, count]) => `${title(name)} ${count}`).join(" · ");
}

function enquiryCaption(enquiries: Enquiry[]): string | null {
  if (enquiries.length === 0) return null;
  if (enquiries.every((enquiry) => enquiry.status === "new")) {
    return "Every enquiry in this period is still New.";
  }
  return null;
}

function rankProperties(
  properties: PropertyUnit[],
  views: ActivityEvent[],
  enquiries: Enquiry[],
): PropertyRank[] {
  const byName = new Map(properties.map((property) => [property.name.trim().toLowerCase(), property]));
  const byId = new Map(properties.map((property) => [property.id, property]));
  const rows = new Map<string, PropertyRank & { viewerIds: Set<string> }>();

  const ensure = (key: string, name: string, property: PropertyUnit | undefined) => {
    const existing = rows.get(key);
    if (existing) return existing;
    const created: PropertyRank & { viewerIds: Set<string> } = {
      id: key,
      name: property?.name || name || "Untitled property",
      href: property ? `/properties/${property.id}` : null,
      image: property?.image || "",
      views: 0,
      viewers: 0,
      enquiries: 0,
      viewerIds: new Set<string>(),
    };
    rows.set(key, created);
    return created;
  };

  for (const event of views) {
    const property = event.propertyName
      ? byName.get(event.propertyName.trim().toLowerCase())
      : event.propertyId
        ? byId.get(event.propertyId)
        : undefined;
    const key = property?.id || event.propertyName || event.propertyId || "unknown";
    const row = ensure(key, event.propertyName || "Property", property);
    row.views += 1;
    if (event.investorId) row.viewerIds.add(event.investorId);
  }

  for (const enquiry of enquiries) {
    if (!enquiry.propertyId) continue;
    const property = byId.get(enquiry.propertyId);
    const row = ensure(enquiry.propertyId, property?.name || "Property", property);
    row.enquiries += 1;
  }

  return [...rows.values()]
    .map(({ viewerIds, ...row }) => ({ ...row, viewers: viewerIds.size }))
    .filter((row) => row.views > 0 || row.enquiries > 0)
    .sort((a, b) => b.views - a.views || b.enquiries - a.enquiries)
    .slice(0, 5);
}

function rankInvestors(sources: DashboardSources, events: ActivityEvent[]): InvestorRank[] {
  const names = investorNameMap(sources.investors);
  const lastActive = new Map(sources.investors.map((investor) => [investor.id, investor.lastActiveAt]));
  const activity = new Map<string, number>();
  for (const event of events) {
    if (!event.investorId) continue;
    activity.set(event.investorId, (activity.get(event.investorId) ?? 0) + 1);
  }

  const capital = new Map<string, { holdings: number; invested: number }>();
  for (const holding of sources.holdings) {
    const current = capital.get(holding.investorId) ?? { holdings: 0, invested: 0 };
    current.holdings += 1;
    current.invested += holding.purchaseValue;
    capital.set(holding.investorId, current);
  }

  if ([...capital.values()].some((row) => row.invested > 0)) {
    return [...capital.entries()]
      .map(([id, row]) => ({
        id,
        name: names.get(id) || "Investor",
        href: `/investors/${id}`,
        holdings: row.holdings,
        invested: row.invested,
        activity: activity.get(id) ?? 0,
        lastActive: lastActive.get(id) ?? null,
      }))
      .sort((a, b) => b.invested - a.invested)
      .slice(0, 6);
  }

  return [...activity.entries()]
    .map(([id, count]) => ({
      id,
      name: names.get(id) || "Investor",
      href: `/investors/${id}`,
      holdings: capital.get(id)?.holdings ?? 0,
      invested: capital.get(id)?.invested ?? 0,
      activity: count,
      lastActive: lastActive.get(id) ?? null,
    }))
    .sort((a, b) => b.activity - a.activity)
    .slice(0, 6);
}

function rankAgents(enquiries: Enquiry[], names: Map<string, string>): AgentRank[] {
  const rows = new Map<string, AgentRank>();
  for (const enquiry of enquiries) {
    const id = enquiry.assignedAgentId || "unassigned";
    const current = rows.get(id) ?? {
      id,
      name: id === "unassigned" ? "Unassigned" : names.get(id) || "Unlisted agent",
      received: 0,
      resolved: 0,
      pending: 0,
    };
    current.received += 1;
    if (CLOSED.includes(enquiry.status)) current.resolved += 1;
    else current.pending += 1;
    rows.set(id, current);
  }
  return [...rows.values()].sort((a, b) => b.received - a.received).slice(0, 6);
}

function buildFeed(
  sources: DashboardSources,
  names: Map<string, string>,
  range: DashboardRange,
): FeedItem[] {
  const items: FeedItem[] = [];

  for (const investor of sources.investors) {
    if (!isRegistered(investor) || !inRange(investor.createdAt, range)) continue;
    items.push({
      id: `investor-${investor.id}`,
      kind: "Registration",
      title: investor.name || "New investor",
      meta: "New investor registration",
      at: investor.createdAt,
      href: `/investors/${investor.id}`,
    });
  }

  for (const signal of sources.signals) {
    if (!inRange(signal.generatedAt, range)) continue;
    const investor = names.get(signal.investorId);
    items.push({
      id: `signal-${signal.id}`,
      kind: "Intent signal",
      title: signal.signalType || "Intent signal",
      meta: investor || "Investor",
      at: signal.generatedAt,
      href: "/signals",
    });
  }

  for (const enquiry of sources.enquiries) {
    if (!inRange(enquiry.submittedAt, range)) continue;
    const property = sources.properties.find((item) => item.id === enquiry.propertyId);
    items.push({
      id: `enquiry-${enquiry.id}`,
      kind: "Enquiry",
      title: enquiry.investorName || "Enquiry",
      meta: property?.name || title(enquiry.type || "Property enquiry"),
      at: enquiry.submittedAt,
      href: "/enquiries",
    });
  }

  for (const holding of sources.holdings) {
    if (!inRange(holding.createdAt, range)) continue;
    items.push({
      id: `holding-${holding.id}`,
      kind: "Holding",
      title: holding.propertyName || "Portfolio assignment",
      meta: names.get(holding.investorId) || "Investor",
      at: holding.createdAt || "",
      href: `/investors/${holding.investorId}`,
    });
  }

  for (const document of sources.documents) {
    if (!inRange(document.uploadedAt, range)) continue;
    items.push({
      id: `document-${document.id}`,
      kind: "Document",
      title: document.name || "Document",
      meta: document.investorId ? names.get(document.investorId) || "Investor document" : "Uploaded document",
      at: document.uploadedAt,
      href: document.investorId ? `/investors/${document.investorId}` : null,
    });
  }

  const ranked = items.filter((item) => item.at).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const picked: FeedItem[] = [];
  const seen = new Set<string>();
  for (const kind of ["Registration", "Enquiry", "Holding", "Document", "Intent signal"]) {
    const match = ranked.find((item) => item.kind === kind);
    if (!match) continue;
    picked.push(match);
    seen.add(match.id);
  }
  for (const item of ranked) {
    if (picked.length >= 8) break;
    if (seen.has(item.id)) continue;
    picked.push(item);
    seen.add(item.id);
  }
  return picked.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

function investorNameMap(investors: Investor[]): Map<string, string> {
  return new Map(investors.map((investor) => [investor.id, investor.name]));
}

function directoryNames(agents: InternalUser[], users: InternalUser[]): Map<string, string> {
  const names = new Map<string, string>();
  for (const user of [...users, ...agents]) {
    if (user.id && user.name) names.set(user.id, user.name);
  }
  return names;
}

function formatDelta(current: number, previous: number): Delta {
  if (previous === 0 && current === 0) return { text: "0%", tone: "flat" };
  if (previous === 0) return { text: "New", tone: "up" };
  const pct = ((current - previous) / previous) * 100;
  const rounded = Math.abs(pct) >= 10 ? Math.round(pct) : Math.round(pct * 10) / 10;
  if (Math.abs(rounded) < 0.05) return { text: "0%", tone: "flat" };
  return {
    text: `${rounded > 0 ? "+" : ""}${rounded}%`,
    tone: rounded > 0 ? "up" : "down",
  };
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-GB").format(value);
}

function formatMoney(value: number): string {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    notation: Math.abs(value) >= 1_000_000 ? "compact" : "standard",
    maximumFractionDigits: Math.abs(value) >= 1_000_000 ? 1 : 0,
  }).format(value);
}

function formatCompactMoney(value: number): string {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    notation: Math.abs(value) >= 1_000 ? "compact" : "standard",
    maximumFractionDigits: 1,
  }).format(value);
}

function sum<T>(items: T[], read: (item: T) => number): number {
  return items.reduce((total, item) => total + (Number(read(item)) || 0), 0);
}

function title(value: string): string {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function parseDay(value: string, end: boolean): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = end
    ? new Date(year, month - 1, day, 23, 59, 59, 999)
    : new Date(year, month - 1, day, 0, 0, 0, 0);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDashboardMoney(value: number): string {
  return formatMoney(value);
}
