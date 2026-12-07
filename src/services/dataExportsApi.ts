import { apiFormRequest, apiRequest, unwrapData } from "@/lib/apiClient";
import { endpoints } from "@/services/endpoints";
import {
  asRecord,
  asRecordArray,
  type ApiEnvelope,
} from "@/services/mappers";

export type DataExportBatch = {
  id: string;
  fileName: string;
  importedCount: number;
  skippedCount: number;
  failedCount: number;
  createdAt: string | null;
  status: string;
};

export type DataExportRow = {
  id: string;
  investorId: string | null;
  name: string;
  email: string;
  phone: string;
  country: string;
  nationality: string;
  residency: string;
  accountStatus: string;
  invitationStatus: string;
  investorType: string;
  outcome: string;
  message: string;
  createdAt: string | null;
};

export type DataExportDetail = DataExportBatch & {
  rows: DataExportRow[];
};

function envelopeMessage(raw: ApiEnvelope<unknown>, fallback: string): string {
  return raw.message || fallback;
}

function str(value: unknown, fallback = ""): string {
  if (value == null) return fallback;
  return String(value);
}

function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function listRecords(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data)) return asRecordArray(data);
  const rec = asRecord(data);
  if (Array.isArray(rec.items)) return asRecordArray(rec.items);
  if (Array.isArray(rec.data)) return asRecordArray(rec.data);
  if (Array.isArray(rec.exports)) return asRecordArray(rec.exports);
  if (Array.isArray(rec.batches)) return asRecordArray(rec.batches);
  return [];
}

function rowRecords(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data)) return asRecordArray(data);
  const rec = asRecord(data);
  const candidates = [
    rec.rows,
    rec.items,
    rec.investors,
    rec.results,
    rec.imported,
    rec.records,
    rec.entries,
    rec.data,
  ];
  for (const candidate of candidates) {
    if (Array.isArray(candidate) && candidate.length > 0) {
      // Nested list payloads (e.g. { data: { items: [...] } })
      if (
        candidate.length === 1 &&
        typeof candidate[0] === "object" &&
        candidate[0] !== null &&
        !("email" in (candidate[0] as object)) &&
        !("name" in (candidate[0] as object))
      ) {
        const nested = rowRecords(candidate[0]);
        if (nested.length > 0) return nested;
      }
      return asRecordArray(candidate);
    }
  }
  // Some APIs nest under data / export / details
  for (const nestKey of ["data", "export", "details", "payload"] as const) {
    const nested = rec[nestKey];
    if (nested && typeof nested === "object") {
      const found = rowRecords(nested);
      if (found.length > 0) return found;
    }
  }
  return [];
}

function mapBatch(raw: Record<string, unknown>): DataExportBatch {
  return {
    id: str(raw.id),
    fileName: str(
      raw.fileName ?? raw.file_name ?? raw.originalName ?? raw.original_name,
      "Upload",
    ),
    importedCount: num(
      raw.importedCount ?? raw.imported_count ?? raw.createdCount,
      0,
    ),
    skippedCount: num(raw.skippedCount ?? raw.skipped_count, 0),
    failedCount: num(raw.failedCount ?? raw.failed_count, 0),
    createdAt:
      raw.updatedAt == null &&
      raw.updated_at == null &&
      raw.createdAt == null &&
      raw.created_at == null
        ? null
        : str(
            raw.updatedAt ??
              raw.updated_at ??
              raw.createdAt ??
              raw.created_at,
          ),
    status: str(raw.status, "completed"),
  };
}

function mapRow(raw: Record<string, unknown>, index: number): DataExportRow {
  const investor =
    typeof raw.investor === "object" && raw.investor !== null
      ? asRecord(raw.investor)
      : null;
  const outcome = str(
    raw.outcome ?? raw.status ?? raw.result,
    "imported",
  ).toLowerCase();
  const invitation = str(
    raw.invitationStatus ??
      raw.invitation_status ??
      investor?.invitationStatus ??
      investor?.invitation_status,
    "pending",
  ).toLowerCase();
  const account = str(
    raw.accountStatus ??
      raw.account_status ??
      investor?.accountStatus ??
      investor?.account_status,
    invitation === "accepted" || invitation === "active" ? "active" : "pending",
  ).toLowerCase();

  return {
    id: str(raw.id ?? investor?.id, `row-${index}`),
    investorId:
      raw.investorId == null &&
      raw.investor_id == null &&
      investor?.id == null
        ? null
        : str(raw.investorId ?? raw.investor_id ?? investor?.id),
    name: str(
      raw.name ?? raw.investorName ?? raw.investor_name ?? investor?.name,
    ),
    email: str(raw.email ?? investor?.email),
    phone: str(raw.phone ?? investor?.phone),
    country: str(
      raw.country ?? investor?.country,
      "United Kingdom",
    ),
    nationality: str(raw.nationality ?? investor?.nationality, "British"),
    residency: str(
      raw.residency ??
        raw.residencyStatus ??
        raw.residency_status ??
        investor?.residencyStatus ??
        investor?.residency_status,
    ),
    accountStatus: account || "pending",
    invitationStatus: invitation || "pending",
    investorType: str(
      raw.investorType ??
        raw.investor_type ??
        investor?.investorType ??
        investor?.investor_type,
      "new",
    ).toLowerCase(),
    outcome,
    message: str(raw.message ?? raw.reason ?? raw.error),
    createdAt:
      raw.createdAt == null &&
      raw.created_at == null &&
      investor?.createdAt == null
        ? null
        : str(raw.createdAt ?? raw.created_at ?? investor?.createdAt),
  };
}

/** Prefer newest row when the same email appears across batches. */
export function dedupeExportRows(rows: DataExportRow[]): DataExportRow[] {
  const byKey = new Map<string, DataExportRow>();
  for (const row of rows) {
    const key = (row.email || row.investorId || row.id).trim().toLowerCase();
    if (!key) continue;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, row);
      continue;
    }
    const prevTs = prev.createdAt ? Date.parse(prev.createdAt) : 0;
    const nextTs = row.createdAt ? Date.parse(row.createdAt) : 0;
    if (nextTs >= prevTs) byKey.set(key, row);
  }
  return [...byKey.values()];
}

/** Load every batch detail and flatten all API rows. */
export async function fetchAllDataExportRows(query?: {
  limit?: number;
  offset?: number;
}): Promise<{
  batches: DataExportBatch[];
  rows: DataExportRow[];
  message: string;
}> {
  const raw = await apiRequest<ApiEnvelope<unknown>>(endpoints.dataExports.list, {
    query: {
      limit: query?.limit ?? 100,
      offset: query?.offset ?? 0,
    },
  });
  const data = unwrapData(raw);
  const message = envelopeMessage(raw, "Success.");
  const listRaw = listRecords(data);
  const batches = listRaw.map(mapBatch).filter((b) => b.id);

  if (batches.length === 0) {
    // List itself may be a flat investor/row array
    const directRows = rowRecords(data).map(mapRow);
    return { batches: [], rows: dedupeExportRows(directRows), message };
  }

  // Prefer rows already nested on list items when present
  const embeddedRows: DataExportRow[] = [];
  for (const item of listRaw) {
    const nested = rowRecords(item);
    if (nested.length > 0) {
      embeddedRows.push(...nested.map(mapRow));
    }
  }
  if (embeddedRows.length > 0) {
    return {
      batches,
      rows: dedupeExportRows(embeddedRows),
      message,
    };
  }

  const details = await Promise.all(
    batches.map(async (batch) => {
      try {
        const { export: detail } = await fetchDataExport(batch.id);
        return detail;
      } catch {
        return null;
      }
    }),
  );

  const allRows: DataExportRow[] = [];
  for (const detail of details) {
    if (!detail) continue;
    allRows.push(...detail.rows);
  }

  return {
    batches,
    rows: dedupeExportRows(allRows),
    message,
  };
}

export async function fetchDataExports(query?: {
  limit?: number;
  offset?: number;
}): Promise<{ items: DataExportBatch[]; message: string }> {
  const raw = await apiRequest<ApiEnvelope<unknown>>(endpoints.dataExports.list, {
    query: {
      limit: query?.limit ?? 50,
      offset: query?.offset ?? 0,
    },
  });
  const data = unwrapData(raw);
  return {
    items: listRecords(data).map(mapBatch).filter((b) => b.id),
    message: envelopeMessage(raw, "Success."),
  };
}

export async function fetchDataExport(
  id: string,
): Promise<{ export: DataExportDetail | null; message: string }> {
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    endpoints.dataExports.one(id),
  );
  const data = unwrapData(raw);
  if (!data) return { export: null, message: envelopeMessage(raw, "Success.") };
  const rec = asRecord(data);
  const batch = mapBatch(rec);
  return {
    export: {
      ...batch,
      rows: rowRecords(data).map(mapRow),
    },
    message: envelopeMessage(raw, "Success."),
  };
}

export async function importDataExport(
  file: File,
): Promise<{ export: DataExportDetail; message: string }> {
  const formData = new FormData();
  formData.append("file", file);
  const raw = await apiFormRequest<ApiEnvelope<unknown>>(
    endpoints.dataExports.import,
    { method: "POST", formData },
  );
  const data = unwrapData(raw);
  const rec = asRecord(data);
  const batch = mapBatch({
    ...rec,
    fileName: rec.fileName ?? rec.file_name ?? file.name,
  });
  const rows = rowRecords(data).map(mapRow);
  return {
    export: {
      ...batch,
      id: batch.id || str(rec.id),
      rows,
    },
    message: envelopeMessage(raw, "Import completed."),
  };
}
