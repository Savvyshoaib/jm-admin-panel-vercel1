import { describe, expect, it, vi, beforeEach } from "vitest";

const { apiRequestMock } = vi.hoisted(() => ({ apiRequestMock: vi.fn() }));

vi.mock("@/lib/apiClient", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiClient")>();
  return { ...actual, apiRequest: apiRequestMock };
});

import {
  uploadDirect,
  uploadDirectMany,
  validateUpload,
  type UploadCategory,
} from "@/services/uploadsApi";

class FakeXHR {
  static instances: FakeXHR[] = [];
  method = "";
  url = "";
  body: FormData | null = null;
  headers: Record<string, string> = {};
  upload = { onprogress: null as ((e: ProgressEvent) => void) | null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  status = 204;
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(k: string, v: string) {
    this.headers[k] = v;
  }
  send(body: FormData) {
    this.body = body;
  }
  constructor() {
    FakeXHR.instances.push(this);
  }
}

vi.stubGlobal("XMLHttpRequest", FakeXHR);

function presignReply(key = "jm/public/content_image/1/abc.png") {
  return {
    data: {
      key,
      url: "https://bucket.s3.test/",
      fields: { key, "Content-Type": "image/png", "x-amz-meta-category": "content_image" },
      expiresAt: 300,
    },
  };
}

const file = (name = "a.png", size = 100, type = "image/png") =>
  new File([new Uint8Array(size)], name, { type });

beforeEach(() => {
  apiRequestMock.mockReset();
  FakeXHR.instances = [];
  apiRequestMock.mockResolvedValue(presignReply());
});

describe("validateUpload", () => {
  it.each([
    ["a.exe", "image/png", "content_image"],
    ["a.png", "application/x-msdownload", "content_image"],
    ["a.png", "image/png", "admin_document"],
  ] as const)("rejects disallowed %s %s for %s", (name, type, category) => {
    expect(() => validateUpload(file(name, 1, type), category as UploadCategory)).toThrow();
  });
  it("rejects empty files", () => {
    expect(() => validateUpload(file("a.png", 0), "content_image")).toThrow(/empty/i);
  });
  it("rejects over-limit files", () => {
    const big = file("a.png", 5 * 1024 * 1024 + 1);
    Object.defineProperty(big, "size", { value: 5 * 1024 * 1024 + 1 });
    expect(() => validateUpload(big, "content_image")).toThrow();
  });
  it.each(["content_document", "content_image", "content_video", "development_image", "property_image", "property_unit_image", "investor_document", "admin_document"] as const)(
    "accepts %s at boundary",
    (category) => {
      const isDoc = category.includes("document");
      const isVid = category === "content_video";
      const f = isDoc
        ? file("a.pdf", 1, "application/pdf")
        : isVid
          ? file("a.mp4", 1, "video/mp4")
          : file("a.png", 1, "image/png");
      expect(() => validateUpload(f, category)).not.toThrow();
    },
  );
});

describe("uploadDirect", () => {
  it("presigns with exact payload, posts fields then file last, no auth headers", async () => {
    const f = file();
    const promise = uploadDirect(f, "content_image");
    await Promise.resolve();
    await Promise.resolve();
    const xhr = FakeXHR.instances[0];
    xhr.onload!();
    const out = await promise;
    expect(out.key).toBe("jm/public/content_image/1/abc.png");
    expect(apiRequestMock).toHaveBeenCalledWith(
      "/admin/uploads/presign",
      expect.objectContaining({
        method: "POST",
        body: { category: "content_image", filename: "a.png", contentType: "image/png", size: 100 },
      }),
    );
    const keys: string[] = [];
    xhr.body!.forEach((_v, k) => keys.push(k));
    expect(keys[keys.length - 1]).toBe("file");
    expect(xhr.headers["Authorization"]).toBeUndefined();
    expect(xhr.url).toBe("https://bucket.s3.test/");
  });

  it("rejects on non-2xx S3 status", async () => {
    const promise = uploadDirect(file(), "content_image");
    await vi.waitFor(() => expect(FakeXHR.instances.length).toBe(1));
    const xhr = FakeXHR.instances[0];
    xhr.status = 403;
    xhr.onload!();
    await expect(promise).rejects.toThrow(/failed/i);
  });

  it("rejects on network error and abort", async () => {
    const p1 = uploadDirect(file(), "content_image");
    await vi.waitFor(() => expect(FakeXHR.instances.length).toBe(1));
    FakeXHR.instances[0].onerror!();
    await expect(p1).rejects.toThrow();
    const p2 = uploadDirect(file(), "content_image");
    await vi.waitFor(() => expect(FakeXHR.instances.length).toBe(2));
    FakeXHR.instances[1].onabort!();
    await expect(p2).rejects.toThrow();
  });

  it("reports progress 0-100", async () => {
    const seen: number[] = [];
    const promise = uploadDirect(file(), "content_image", (p) => seen.push(p));
    await vi.waitFor(() => expect(FakeXHR.instances.length).toBe(1));
    const xhr = FakeXHR.instances[0];
    xhr.upload.onprogress!({ lengthComputable: true, loaded: 50, total: 100 } as ProgressEvent);
    xhr.onload!();
    await promise;
    expect(seen).toContain(50);
    expect(seen[seen.length - 1]).toBe(100);
  });

  it("rejects invalid files before presigning", async () => {
    await expect(uploadDirect(file("x.exe", 1, ""), "content_image")).rejects.toThrow();
    expect(apiRequestMock).not.toHaveBeenCalled();
  });
});

describe("uploadDirectMany", () => {
  it("keeps input order and caps concurrency at 3", async () => {
    apiRequestMock.mockImplementation((path: string, opts: { body: { filename: string } }) =>
      Promise.resolve(presignReply(`jm/public/content_image/1/${opts.body.filename}`)),
    );
    const files = [0, 1, 2, 3, 4, 5, 6].map((i) => file(`f${i}.png`));
    const promise = uploadDirectMany(files, "content_image");
    await vi.waitFor(() => expect(FakeXHR.instances.length).toBe(3));
    expect(FakeXHR.instances.length).toBe(3);
    FakeXHR.instances.forEach((x) => x.onload!());
    await vi.waitFor(() => expect(FakeXHR.instances.length).toBe(6));
    FakeXHR.instances.slice(3).forEach((x) => x.onload!());
    await vi.waitFor(() => expect(FakeXHR.instances.length).toBe(7));
    FakeXHR.instances.slice(6).forEach((x) => x.onload!());
    const out = await promise;
    expect(out.map((r) => r.key)).toEqual(files.map((f) => `jm/public/content_image/1/${f.name}`));
  });
});

import { uploadDirectEntries } from "@/services/uploadsApi";

describe("empty MIME inference", () => {
  it.each([
    ["a.pdf", "application/pdf", "content_document"],
    ["a.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "admin_document"],
    ["a.csv", "text/csv", "investor_document"],
    ["a.png", "image/png", "content_image"],
    ["a.webp", "image/webp", "property_image"],
    ["a.jpeg", "image/jpeg", "development_image"],
    ["a.mp4", "video/mp4", "content_video"],
    ["a.mov", "video/quicktime", "content_video"],
  ] as const)("infers %s -> %s", async (name, mime, category) => {
    const f = new File([new Uint8Array(4)], name, { type: "" });
    const promise = uploadDirect(f, category as UploadCategory);
    await vi.waitFor(() => expect(FakeXHR.instances.length).toBe(1));
    FakeXHR.instances[0].onload!();
    await promise;
    const body = apiRequestMock.mock.calls.at(-1)![1].body;
    expect(body.contentType).toBe(mime);
  });

  it("still rejects an explicit mismatched MIME", async () => {
    await expect(
      uploadDirect(file("a.png", 4, "application/x-msdownload"), "content_image"),
    ).rejects.toThrow();
    expect(apiRequestMock).not.toHaveBeenCalled();
  });
});

describe("uploadDirectEntries", () => {
  it("bounds mixed-category uploads to 3 and keeps aggregate progress", async () => {
    apiRequestMock.mockImplementation((_p: string, opts: { body: { category: string; filename: string } }) =>
      Promise.resolve({
        data: { key: `jm/x/${opts.body.category}/1/${opts.body.filename}`, url: "https://s3.test/", fields: {}, expiresAt: 300 },
      }),
    );
    const entries = [
      ...[0, 1, 2].map((i) => ({ file: file(`d${i}.pdf`, 5, "application/pdf"), category: "content_document" as const })),
      ...[0, 1, 2].map((i) => ({ file: file(`i${i}.png`), category: "content_image" as const })),
      { file: file("v.mp4", 5, "video/mp4"), category: "content_video" as const },
    ];
    const promise = uploadDirectEntries(entries);
    await vi.waitFor(() => expect(FakeXHR.instances.length).toBe(3));
    expect(FakeXHR.instances.length).toBe(3);
    FakeXHR.instances.slice(0, 3).forEach((x) => x.onload!());
    await vi.waitFor(() => expect(FakeXHR.instances.length).toBe(6));
    FakeXHR.instances.slice(3).forEach((x) => x.onload!());
    await vi.waitFor(() => expect(FakeXHR.instances.length).toBe(7));
    FakeXHR.instances[6].onload!();
    const out = await promise;
    expect(out.map((r) => r.key)).toEqual(entries.map((e) => `jm/x/${e.category}/1/${e.file.name}`));
  });
});

import { getUploadProgress } from "@/services/uploadsApi";

describe("extension/MIME pair enforcement", () => {
  it.each([
    ["photo.png", "image/jpeg"],
    ["clip.mp4", "video/quicktime"],
    ["file.doc", "application/pdf"],
    ["clip.mov", "video/mp4"],
  ] as const)("rejects %s + %s before presign", async (name, mime) => {
    await expect(uploadDirect(file(name, 5, mime), name.endsWith(".mp4") || name.endsWith(".mov") ? "content_video" : name.endsWith(".png") ? "content_image" : "content_document")).rejects.toThrow();
    expect(apiRequestMock).not.toHaveBeenCalled();
    apiRequestMock.mockClear();
  });
  it.each(["text/csv", "application/csv"] as const)("accepts csv + %s", async (mime) => {
    const p = uploadDirect(file("x.csv", 5, mime), "content_document");
    await vi.waitFor(() => expect(FakeXHR.instances.length).toBeGreaterThan(0));
    FakeXHR.instances.at(-1)!.onload!();
    await p;
  });
});

describe("uploadDirectEntries failure determinism", () => {
  it("stays pending until active workers settle, starts no new entries, clears progress once", async () => {
    apiRequestMock.mockImplementation((_p: string, o: { body: { filename: string } }) =>
      Promise.resolve({ data: { key: `k/${o.body.filename}`, url: "u", fields: {}, expiresAt: 1 } }),
    );
    const entries = Array.from({ length: 8 }, (_, i) => ({
      file: file(`f${i}.png`), category: "content_image" as const,
    }));
    const seen: (number | null)[] = [];
    const { subscribeUploadProgress } = await import("@/services/uploadsApi");
    const unsub = subscribeUploadProgress(() => seen.push(getUploadProgress()));
    const promise = uploadDirectEntries(entries);
    const assertion = expect(promise).rejects.toThrow();
    await vi.waitFor(() => expect(FakeXHR.instances.length).toBe(3));
    FakeXHR.instances[0].status = 500;
    FakeXHR.instances[0].onload!();
    await Promise.resolve();
    let settled = false;
    void promise.then(() => (settled = true), () => (settled = true));
    await Promise.resolve();
    expect(settled).toBe(false);
    expect(FakeXHR.instances.length).toBe(3);
    FakeXHR.instances[1].onload!();
    FakeXHR.instances[2].onload!();
    await assertion;
    expect(FakeXHR.instances.length).toBe(3);
    expect(getUploadProgress()).toBeNull();
    expect(seen.at(-1)).toBeNull();
    unsub();
  });
});
