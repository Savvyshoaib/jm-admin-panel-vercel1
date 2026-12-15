import { ApiError, apiRequest, unwrapData } from "@/lib/apiClient";
import { endpoints } from "@/services/endpoints";

export type UploadCategory =
  | "content_document"
  | "content_image"
  | "content_video"
  | "development_image"
  | "property_image"
  | "property_unit_image"
  | "investor_document"
  | "admin_document";

const MIB = 1024 * 1024;

const DOC_EXTS = new Set([".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".txt", ".csv"]);
const DOC_MIMES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "text/csv",
  "application/csv",
]);
const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);
const IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const VIDEO_EXTS = new Set([".mp4", ".webm", ".mov", ".avi"]);
const VIDEO_MIMES = new Set(["video/mp4", "video/webm", "video/quicktime", "video/x-msvideo"]);

type UploadPolicy = { extensions: Set<string>; mimes: Set<string>; maxBytes: number; label: string };

const POLICIES: Record<UploadCategory, UploadPolicy> = {
  content_document: { extensions: DOC_EXTS, mimes: DOC_MIMES, maxBytes: 100 * MIB, label: "100 MB" },
  content_image: { extensions: IMAGE_EXTS, mimes: IMAGE_MIMES, maxBytes: 5 * MIB, label: "5 MB" },
  content_video: { extensions: VIDEO_EXTS, mimes: VIDEO_MIMES, maxBytes: 2 * 1024 * MIB, label: "2 GB" },
  development_image: { extensions: IMAGE_EXTS, mimes: IMAGE_MIMES, maxBytes: 5 * MIB, label: "5 MB" },
  property_image: { extensions: IMAGE_EXTS, mimes: IMAGE_MIMES, maxBytes: 5 * MIB, label: "5 MB" },
  property_unit_image: { extensions: IMAGE_EXTS, mimes: IMAGE_MIMES, maxBytes: 5 * MIB, label: "5 MB" },
  investor_document: { extensions: DOC_EXTS, mimes: DOC_MIMES, maxBytes: 100 * MIB, label: "100 MB" },
  admin_document: { extensions: DOC_EXTS, mimes: DOC_MIMES, maxBytes: 100 * MIB, label: "100 MB" },
};

const EXT_MIME: Record<string, Set<string>> = {
  ".pdf": new Set(["application/pdf"]),
  ".doc": new Set(["application/msword"]),
  ".docx": new Set(["application/vnd.openxmlformats-officedocument.wordprocessingml.document"]),
  ".xls": new Set(["application/vnd.ms-excel"]),
  ".xlsx": new Set(["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]),
  ".ppt": new Set(["application/vnd.ms-powerpoint"]),
  ".pptx": new Set(["application/vnd.openxmlformats-officedocument.presentationml.presentation"]),
  ".txt": new Set(["text/plain"]),
  ".csv": new Set(["text/csv", "application/csv"]),
  ".png": new Set(["image/png"]),
  ".jpg": new Set(["image/jpeg"]),
  ".jpeg": new Set(["image/jpeg"]),
  ".webp": new Set(["image/webp"]),
  ".gif": new Set(["image/gif"]),
  ".mp4": new Set(["video/mp4"]),
  ".webm": new Set(["video/webm"]),
  ".mov": new Set(["video/quicktime"]),
  ".avi": new Set(["video/x-msvideo"]),
};

function fileExtension(name: string): string {
  return (name.match(/\.[^./\\]+$/)?.[0] ?? "").toLowerCase();
}

export function validateUpload(file: File, category: UploadCategory): string {
  const policy = POLICIES[category];
  if (!policy) throw new ApiError("Unsupported upload category.", 0);
  if (!file || file.size <= 0) {
    throw new ApiError(`${file?.name || "File"} is empty and cannot be uploaded.`, 0);
  }
  if (file.size > policy.maxBytes) {
    throw new ApiError(`${file.name} must be ${policy.label} or smaller.`, 0);
  }
  const ext = fileExtension(file.name);
  if (!ext || !policy.extensions.has(ext)) {
    throw new ApiError(`${file.name}: file type is not allowed.`, 0);
  }
  const explicit = (file.type || "").toLowerCase();
  const allowed = EXT_MIME[ext];
  if (explicit) {
    if (!policy.mimes.has(explicit) || !(allowed && allowed.has(explicit))) {
      throw new ApiError(`${file.name}: file type is not allowed.`, 0);
    }
    return explicit;
  }
  const inferred = [...(allowed ?? [])].find((m) => policy.mimes.has(m)) ?? "";
  if (!inferred) {
    throw new ApiError(`${file.name}: file type is not allowed.`, 0);
  }
  return inferred;
}

type PresignResponse = {
  key: string;
  url: string;
  fields: Record<string, string>;
  expiresAt: number;
};

async function presign(
  file: File,
  category: UploadCategory,
  contentType: string,
): Promise<PresignResponse> {
  const raw = await apiRequest<unknown>(endpoints.uploads.presign, {
    method: "POST",
    body: { category, filename: file.name, contentType, size: file.size },
  });
  return unwrapData<PresignResponse>(raw);
}

function postToS3(
  presigned: PresignResponse,
  file: File,
  onProgress?: (pct: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", presigned.url, true);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0 && onProgress) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve();
      } else {
        reject(new ApiError(`Upload to storage failed (${xhr.status}).`, xhr.status));
      }
    };
    xhr.onerror = () => reject(new ApiError("Upload to storage failed. Check your connection.", 0));
    xhr.onabort = () => reject(new ApiError("Upload was cancelled.", 0));
    const form = new FormData();
    // Fields must precede the file: S3 ignores everything after `file`.
    for (const [name, value] of Object.entries(presigned.fields ?? {})) {
      form.append(name, value);
    }
    form.append("file", file);
    xhr.send(form);
  });
}

export async function uploadDirect(
  file: File,
  category: UploadCategory,
  onProgress?: (pct: number) => void,
): Promise<{ key: string }> {
  const contentType = validateUpload(file, category);
  const signed = await presign(file, category, contentType);
  if (!signed?.key || !signed?.url) {
    throw new ApiError("Upload could not be started.", 0);
  }
  await postToS3(signed, file, onProgress);
  return { key: signed.key };
}

const listeners = new Set<() => void>();
let currentPct: number | null = null;
function notify() {
  for (const fn of listeners) fn();
}
export function subscribeUploadProgress(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function getUploadProgress() {
  return currentPct;
}

const CONCURRENCY = 3;

export type UploadEntry = { file: File; category: UploadCategory };

export async function uploadDirectEntries(
  entries: UploadEntry[],
  onProgress?: (index: number, pct: number) => void,
): Promise<{ key: string }[]> {
  const results: { key: string }[] = new Array(entries.length);
  const pcts = new Array(entries.length).fill(0);
  const emit = () => {
    if (!entries.length) return;
    currentPct = Math.min(100, Math.round(pcts.reduce((a, b) => a + b, 0) / entries.length));
    notify();
  };
  let next = 0;
  let failed = false;
  let hasError = false;
  let firstError: unknown;
  async function worker() {
    while (!failed) {
      const index = next++;
      if (index >= entries.length) return;
      const { file, category } = entries[index];
      try {
        results[index] = await uploadDirect(file, category, (pct) => {
          pcts[index] = pct;
          emit();
          onProgress?.(index, pct);
        });
      } catch (err) {
        if (!failed) {
          failed = true;
          hasError = true;
          firstError = err;
        }
        return;
      }
    }
  }
  const workers = Array.from(
    { length: Math.min(CONCURRENCY, entries.length) },
    () => worker(),
  );
  currentPct = entries.length ? 0 : null;
  notify();
  try {
    await Promise.all(workers);
    if (hasError) throw firstError;
  } finally {
    currentPct = null;
    notify();
  }
  return results;
}

export async function uploadDirectMany(
  files: File[],
  category: UploadCategory,
  onProgress?: (index: number, pct: number) => void,
): Promise<{ key: string }[]> {
  return uploadDirectEntries(files.map((file) => ({ file, category })), onProgress);
}
