/**
 * Dashboard data contract.
 *
 * Available now (wired on this page):
 * - Total investors and active properties — GET /admin/dashboard/stats
 * - Investor sign-ups and last active — GET /admin/investors
 * - Intent signals — GET /admin/qiko/signals (GET /admin/signals is empty)
 * - Enquiries, status, assigned agent — GET /admin/enquiries
 * - Agent names — GET /admin/agents, with GET /admin/users as a fallback
 * - Portfolio purchase value and assignment dates — GET /admin/ownership
 * - Available properties — GET /admin/properties (status = available)
 * - Property views, unique viewers, and platform activity — GET /admin/qiko/activity
 *   (category property_visit, plus PropertyDetail / ProjectDetail labels)
 * - Documents in the activity feed — GET /admin/documents
 *
 * Requires API (data exists, but not as a dashboard aggregate):
 * - GET /admin/dashboard/analytics?from&to&granularity
 *   Activity is paged at 100 rows (about 7,500 events). This client loads two
 *   pages at a time and stops at 1,000 rows. A summary
 *   endpoint should return bucketed sign-ups, active investors, signals,
 *   enquiries, property views, and totals so long ranges stay exact.
 * - Enquiry status history. The chart groups each enquiry by its current status,
 *   not by the date the status changed.
 * - lastActiveAt is a single latest timestamp, not a historical series. Active
 *   investor trends use Qiko activity events.
 *
 * Requires tracking:
 * - Settled investment transactions. GET /admin/payments returned no schedules.
 *   Portfolio figures are assigned purchase values, never invented cash movements.
 * - Property records have no view counter. Views only exist when the investor app
 *   keeps writing Qiko activity.
 */

import { ApiError } from "@/lib/apiClient";
import {
  listActivity,
  listAgents,
  listDocuments,
  listEnquiries,
  listInvestors,
  listOwnership,
  listPayments,
  listProperties,
  listSignals,
  listUsers,
} from "@/services/api";
import { fetchDashboardStats } from "@/services/dashboardApi";
import { fetchQikoActivity, fetchQikoSignals } from "@/services/qikoApi";
import { USE_MOCK_DATA } from "@/services/mockFlags";
import type {
  ActivityEvent,
  DashboardStats,
  DocumentAsset,
  Enquiry,
  IntentSignal,
  InternalUser,
  Investor,
  PortfolioOwnership,
  PropertyUnit,
} from "@/models";

const PAGE_SIZE = 100;
/** Two pages at a time. A wider burst was timing out the API proxy. */
const ACTIVITY_BATCH = 2;
const MAX_PAGES = 10;

export type DashboardSources = {
  stats: DashboardStats;
  investors: Investor[];
  enquiries: Enquiry[];
  signals: IntentSignal[];
  properties: PropertyUnit[];
  holdings: PortfolioOwnership[];
  agents: InternalUser[];
  users: InternalUser[];
  documents: DocumentAsset[];
  paymentSchedules: number;
  warnings: string[];
};

export type ActivityCoverage = {
  events: ActivityEvent[];
  totalKnown: number;
  fetchedAll: boolean;
  oldestMs: number | null;
};

/**
 * First paint: stats snapshot plus the lists the charts need.
 * GET /admin/dashboard/stats supplies total investors and active properties.
 */
export async function loadDashboardCore(): Promise<DashboardSources> {
  const warnings: string[] = [];
  const [stats, investors, enquiries, signals, properties, holdings] = await Promise.all([
    once("Dashboard stats", loadStats, warnings),
    once("Investors", listInvestors, warnings),
    once("Enquiries", listEnquiries, warnings),
    once("Intent signals", loadSignals, warnings),
    once("Properties", listProperties, warnings),
    once("Portfolio holdings", listOwnership, warnings),
  ]);

  if (!investors && !stats) {
    throw new ApiError(warnings[0] || "Unable to load dashboard.", 500);
  }

  const investorRows = investors ?? [];
  const enquiryRows = enquiries ?? [];
  const propertyRows = properties ?? [];

  return {
    stats: stats ?? statsFromLists(investorRows, propertyRows, enquiryRows),
    investors: investorRows,
    enquiries: enquiryRows,
    signals: signals ?? [],
    properties: propertyRows,
    holdings: holdings ?? [],
    agents: [],
    users: [],
    documents: [],
    paymentSchedules: 0,
    warnings,
  };
}

/** Names, documents, and payment schedules. Not required before the first charts. */
export async function loadDashboardExtras(): Promise<
  Pick<DashboardSources, "agents" | "users" | "documents" | "paymentSchedules" | "warnings">
> {
  const warnings: string[] = [];
  const [agents, users, documents, payments] = await Promise.all([
    once("Agents", listAgents, warnings),
    once("Users", listUsers, warnings),
    once("Documents", listDocuments, warnings),
    once("Payments", listPayments, warnings),
  ]);
  return {
    agents: agents ?? [],
    users: users ?? [],
    documents: documents ?? [],
    paymentSchedules: payments?.length ?? 0,
    warnings,
  };
}

/**
 * Loads activity back to `sinceMs`.
 * Publishes after every pair of pages so charts can render before the full window is in.
 */
export async function loadActivityCoverage(
  sinceMs: number,
  onProgress?: (coverage: ActivityCoverage) => void,
): Promise<ActivityCoverage> {
  if (USE_MOCK_DATA) {
    const events = await listActivity({ sort: "-occurredAt", limit: PAGE_SIZE * MAX_PAGES });
    const coverage = coverageFrom(events, events.length, true);
    onProgress?.(coverage);
    return coverage;
  }

  const events: ActivityEvent[] = [];
  let totalKnown = 0;
  let fetchedAll = false;

  for (let page = 0; page < MAX_PAGES; page += ACTIVITY_BATCH) {
    const offsets = Array.from({ length: ACTIVITY_BATCH }, (_, index) => (page + index) * PAGE_SIZE).filter(
      (offset) => offset / PAGE_SIZE < MAX_PAGES,
    );
    const results = await Promise.all(
      offsets.map(async (offset) => {
        try {
          return await fetchActivityPage(offset);
        } catch {
          return null;
        }
      }),
    );

    let failed = false;
    for (const batch of results) {
      if (!batch) {
        failed = true;
        continue;
      }
      totalKnown = batch.total || totalKnown;
      events.push(...batch.items);
      if (batch.items.length < PAGE_SIZE) fetchedAll = true;
    }

    if (events.length === 0) {
      throw new ApiError("Unable to load activity.", 500);
    }

    if (totalKnown > 0 && events.length >= totalKnown) fetchedAll = true;
    const coverage = coverageFrom(events, totalKnown || events.length, fetchedAll);
    onProgress?.(coverage);

    if (fetchedAll || failed) break;
    if (coverage.oldestMs != null && coverage.oldestMs <= sinceMs) break;
  }

  return coverageFrom(events, totalKnown || events.length, fetchedAll);
}

async function once<T>(label: string, run: () => Promise<T>, warnings: string[]): Promise<T | null> {
  try {
    return await run();
  } catch (error) {
    const message = error instanceof ApiError ? error.message : "Request failed.";
    warnings.push(`${label} could not be loaded (${message}).`);
    return null;
  }
}

function statsFromLists(
  investors: Investor[],
  properties: PropertyUnit[],
  enquiries: Enquiry[],
): DashboardStats {
  const open = enquiries.filter((enquiry) =>
    ["new", "assigned", "contacted", "in_progress", "open"].includes(enquiry.status),
  ).length;
  return {
    totalInvestors: investors.length,
    invitedUsers: investors.filter((investor) => investor.signUpStatus === "invited").length,
    signedUpUsers: investors.filter(
      (investor) => investor.signUpStatus === "signed_up" || investor.signUpStatus === "first_login",
    ).length,
    pendingInvitations: 0,
    activeProperties: properties.filter((property) => property.status !== "archived").length,
    activeDevelopments: 0,
    openEnquiries: open,
    highIntentInvestors: investors.filter(
      (investor) => investor.intentLevel === "high" || investor.intentLevel === "urgent",
    ).length,
    upcomingPayments: 0,
    recentDocuments: [],
    highPrioritySignals: [],
    recentActivity: [],
    newEnquiries: [],
    recentInvites: [],
    recentPriceUpdates: [],
    recentProperties: [],
  };
}

async function loadStats(): Promise<DashboardStats> {
  const { stats } = await fetchDashboardStats();
  return stats;
}

async function fetchActivityPage(offset: number): Promise<{ items: ActivityEvent[]; total: number }> {
  return fetchQikoActivity({ sort: "-occurredAt", limit: PAGE_SIZE, offset });
}

async function loadSignals(): Promise<IntentSignal[]> {
  if (USE_MOCK_DATA) return listSignals();
  const items: IntentSignal[] = [];
  let total = Number.POSITIVE_INFINITY;
  let offset = 0;
  while (offset < total && offset < 500) {
    const page = await fetchQikoSignals({ limit: 100, offset });
    total = page.total;
    items.push(...page.items);
    if (page.items.length === 0) break;
    offset += page.items.length;
    if (items.length >= total) break;
  }
  const seen = new Set<string>();
  return items.filter((signal) => {
    if (!signal.id || seen.has(signal.id)) return false;
    seen.add(signal.id);
    return true;
  });
}

function coverageFrom(events: ActivityEvent[], totalKnown: number, fetchedAll: boolean): ActivityCoverage {
  return {
    events: dedupe(events),
    totalKnown,
    fetchedAll,
    oldestMs: oldestTimestamp(events),
  };
}

function dedupe(events: ActivityEvent[]): ActivityEvent[] {
  const seen = new Set<string>();
  const unique: ActivityEvent[] = [];
  for (const event of events) {
    if (!event.id || seen.has(event.id)) continue;
    seen.add(event.id);
    unique.push(event);
  }
  return unique;
}

function oldestTimestamp(events: ActivityEvent[]): number | null {
  let oldest: number | null = null;
  for (const event of events) {
    const time = Date.parse(event.timestamp);
    if (!Number.isFinite(time)) continue;
    if (oldest == null || time < oldest) oldest = time;
  }
  return oldest;
}
