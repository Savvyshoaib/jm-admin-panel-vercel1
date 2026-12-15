import { apiRequest, unwrapData } from "@/lib/apiClient";
import { endpoints } from "@/services/endpoints";
import { uploadDirect } from "@/services/uploadsApi";
import {
  asRecord,
  asRecordArray,
  mapDocument,
  type ApiEnvelope,
} from "@/services/mappers";
import type { DocumentAsset, Folder } from "@/models";

function envelopeMessage(raw: ApiEnvelope<unknown>, fallback: string): string {
  return raw.message || fallback;
}

function str(value: unknown, fallback = ""): string {
  if (value == null) return fallback;
  return String(value);
}

function bool(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  if (value === "true" || value === 1 || value === "1") return true;
  if (value === "false" || value === 0 || value === "0") return false;
  return fallback;
}

export function mapFolder(raw: Record<string, unknown>): Folder {
  return {
    id: str(raw.id),
    name: str(raw.name),
    parentId: raw.parentId == null || raw.parentId === "" ? null : str(raw.parentId),
    category: str(raw.category, "General"),
    investorId:
      raw.investorId == null || raw.investorId === "" ? null : str(raw.investorId),
    isTemplate: bool(raw.isTemplate ?? raw.is_template),
  };
}

export async function fetchFolders(investorId?: string | null): Promise<{
  items: Folder[];
  message: string;
}> {
  const raw = await apiRequest<ApiEnvelope<unknown>>(endpoints.documents.folders, {
    query: investorId ? { investorId } : undefined,
  });
  const data = unwrapData(raw);
  const rows = Array.isArray(data)
    ? asRecordArray(data)
    : asRecordArray(asRecord(data).items ?? asRecord(data).folders);
  return {
    items: rows.map(mapFolder).filter((f) => f.id),
    message: envelopeMessage(raw, "Success."),
  };
}

export async function fetchInvestorDocuments(
  investorId: string,
): Promise<{ items: DocumentAsset[]; message: string }> {
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    endpoints.investors.documents(investorId),
  );
  return {
    items: asRecordArray(unwrapData(raw)).map(mapDocument),
    message: envelopeMessage(raw, "Success."),
  };
}

export async function fetchDocuments(filters?: {
  investorId?: string;
  folderId?: string | null;
  propertyId?: string | null;
  developmentId?: string | null;
}): Promise<{ items: DocumentAsset[]; message: string }> {
  if (
    filters?.investorId &&
    !filters.folderId &&
    !filters.propertyId &&
    !filters.developmentId
  ) {
    return fetchInvestorDocuments(filters.investorId);
  }
  const raw = await apiRequest<ApiEnvelope<unknown>>(endpoints.documents.list, {
    query: {
      investorId: filters?.investorId,
      folderId: filters?.folderId ?? undefined,
      propertyId: filters?.propertyId ?? undefined,
      developmentId: filters?.developmentId ?? undefined,
    },
  });
  return {
    items: asRecordArray(unwrapData(raw)).map(mapDocument),
    message: envelopeMessage(raw, "Success."),
  };
}

function documentFields(
  input: {
    name?: string;
    visibility?: DocumentAsset["visibility"];
    category?: string;
    folderId?: string | null;
    propertyId?: string | null;
    developmentId?: string | null;
    investorId?: string | null;
  },
  fileNameFallback = "",
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    name: (input.name?.trim() || fileNameFallback).trim() || "Document",
    visibility: input.visibility ?? "both",
    category: (input.category ?? "others").trim() || "others",
  };
  if (input.folderId) body.folderId = input.folderId;
  if (input.propertyId) body.propertyId = input.propertyId;
  if (input.developmentId) body.developmentId = input.developmentId;
  if (input.investorId) body.investorId = input.investorId;
  return body;
}

export async function postInvestorDocument(
  investorId: string,
  input: {
    file: File;
    name?: string;
    visibility?: DocumentAsset["visibility"];
    category?: string;
    folderId?: string | null;
    propertyId?: string | null;
  },
): Promise<{ document: DocumentAsset; message: string }> {
  const uploaded = await uploadDirect(input.file, "investor_document");
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    endpoints.investors.documents(investorId),
    {
      method: "POST",
      body: { ...documentFields(input, input.file.name), uploadedFile: { key: uploaded.key } },
    },
  );
  return {
    document: mapDocument(asRecord(unwrapData(raw))),
    message: envelopeMessage(raw, "Uploaded."),
  };
}

export async function deleteInvestorDocument(
  investorId: string,
  documentId: string,
): Promise<{ message: string }> {
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    endpoints.investors.document(investorId, documentId),
    { method: "DELETE" },
  );
  return { message: envelopeMessage(raw, "Deleted.") };
}

export async function deleteDocument(
  documentId: string,
): Promise<{ message: string }> {
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    endpoints.documents.one(documentId),
    { method: "DELETE" },
  );
  return { message: envelopeMessage(raw, "Deleted.") };
}

export async function postDocument(input: {
  file: File;
  name?: string;
  visibility?: DocumentAsset["visibility"];
  category?: string;
  folderId?: string | null;
  investorId?: string | null;
  propertyId?: string | null;
  developmentId?: string | null;
}): Promise<{ document: DocumentAsset; message: string }> {
  const uploaded = await uploadDirect(input.file, "admin_document");
  const raw = await apiRequest<ApiEnvelope<unknown>>(endpoints.documents.create, {
    method: "POST",
    body: { ...documentFields(input, input.file.name), uploadedFile: { key: uploaded.key } },
  });
  return {
    document: mapDocument(asRecord(unwrapData(raw))),
    message: envelopeMessage(raw, "Uploaded."),
  };
}

export async function putDocument(
  documentId: string,
  input: {
    name?: string;
    visibility?: DocumentAsset["visibility"];
    category?: string;
    file?: File;
  },
): Promise<{ document: DocumentAsset; message: string }> {
  const body: Record<string, unknown> = {};
  if (input.file) {
    const uploaded = await uploadDirect(input.file, "admin_document");
    body.uploadedFile = { key: uploaded.key };
  }
  if (input.name) body.name = input.name.trim();
  if (input.category) body.category = input.category.trim();
  if (input.visibility) body.visibility = input.visibility;
  const raw = await apiRequest<ApiEnvelope<unknown>>(
    endpoints.documents.one(documentId),
    { method: "PUT", body },
  );
  return {
    document: mapDocument(asRecord(unwrapData(raw))),
    message: envelopeMessage(raw, "Updated."),
  };
}
