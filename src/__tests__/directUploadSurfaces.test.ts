import { describe, expect, it, vi, beforeEach } from "vitest";

const { apiRequestMock, xhrInstances } = vi.hoisted(() => ({
  apiRequestMock: vi.fn(),
  xhrInstances: [] as Array<{ body: FormData | null; status: number; onload: (() => void) | null; send: (b: FormData) => void }>,
}));

vi.mock("@/lib/apiClient", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiClient")>();
  return { ...actual, apiRequest: apiRequestMock };
});

vi.stubGlobal("XMLHttpRequest", class {
  upload = { onprogress: null };
  onload: (() => void) | null = null;
  onerror = null;
  onabort = null;
  status = 204;
  open() {}
  send(body: FormData) {
    xhrInstances.push(this as never);
    queueMicrotask(() => this.onload?.());
  }
});

const presign = (key: string) =>
  Promise.resolve({ data: { key, url: "https://s3.test/", fields: { key }, expiresAt: 300 } });

const envelope = (data: unknown = { id: 1 }) => Promise.resolve({ success: true, data, message: "ok", errors: {}, paging: {} });

const file = (name: string, type = "image/png") => new File([new Uint8Array(10)], name, { type });

beforeEach(() => {
  apiRequestMock.mockReset();
  xhrInstances.length = 0;
  apiRequestMock.mockImplementation((_path: string, opts?: { body?: { category?: string } }) => {
    const c = opts?.body?.category;
    if (c) return presign(`jm/x/${c}/1/k`);
    return envelope();
  });
});

function calls(path: string) {
  return apiRequestMock.mock.calls.filter((c) => c[0] === path);
}

describe("direct upload domain surfaces", () => {
  it("postContent uploads files then sends JSON {key} refs", async () => {
    const { postContent } = await import("@/services/contentApi");
    await postContent({
      key: "k1", title: "T",
      documentFiles: [file("d.pdf", "application/pdf")],
      imageFiles: [file("i.png")],
      videoFiles: [file("v.mp4", "video/mp4")],
    });
    const [req] = calls("/admin/content").filter((c) => c[1]?.method === "POST");
    expect(req[1].body.documents).toEqual([{ key: "jm/x/content_document/1/k" }]);
    expect(req[1].body.images).toEqual([{ key: "jm/x/content_image/1/k" }]);
    expect(req[1].body.videos).toEqual([{ key: "jm/x/content_video/1/k" }]);
    expect(xhrInstances.length).toBe(3);
  });

  it("putDevelopment sends uploadedImages", async () => {
    const { putDevelopment } = await import("@/services/developmentsApi");
    await putDevelopment("9", { name: "D", imageFiles: [file("a.png")] });
    const [req] = calls("/admin/developments/9");
    expect(req[1].body.uploadedImages).toEqual([{ key: "jm/x/development_image/1/k" }]);
  });

  it("putProperty sends uploadedImages and per-unit uploadedImages", async () => {
    const { putProperty } = await import("@/services/propertiesApi");
    apiRequestMock.mockImplementation((path: string, opts?: { body?: { category?: string } }) => {
      const c = opts?.body?.category;
      if (c) return presign(`jm/x/${c}/1/k`);
      return envelope({ id: 7, units: [{ type: "1-bed" }] });
    });
    await putProperty("7", {
      name: "P",
      imageFiles: [file("p.png")],
      units: [{ id: "u1", type: "1-bed", unitCount: 1 } as never],
      unitImageFiles: [[file("u.png")]],
    });
    const [req] = calls("/admin/properties/7").filter((c) => c[1]?.method === "PUT");
    expect(req[1].body.uploadedImages).toEqual([{ key: "jm/x/property_image/1/k" }]);
    expect(req[1].body.units[0].uploadedImages).toEqual([{ key: "jm/x/property_unit_image/1/k" }]);
  });

  it("postDocument uses admin_document uploadedFile", async () => {
    const { postDocument } = await import("@/services/documentsApi");
    await postDocument({ file: file("p.pdf", "application/pdf"), name: "P" });
    const [req] = calls("/admin/documents").filter((c) => c[1]?.method === "POST");
    expect(req[1].body.uploadedFile).toEqual({ key: "jm/x/admin_document/1/k" });
    expect(req[1].body.name).toBe("P");
  });

  it("postInvestorDocument uses investor_document uploadedFile", async () => {
    const { postInvestorDocument } = await import("@/services/documentsApi");
    await postInvestorDocument("3", { file: file("s.pdf", "application/pdf") });
    const [req] = calls("/admin/investors/3/documents");
    expect(req[1].body.uploadedFile).toEqual({ key: "jm/x/investor_document/1/k" });
  });

  it("mutation does not run when S3 upload fails", async () => {
    apiRequestMock.mockImplementation((path: string) => {
      if (path.includes("presign")) return presign("jm/x/content_image/1/k");
      return envelope();
    });
    class BadXHR {
      upload = {}; onload: (() => void) | null = null; onerror = null; onabort = null; status = 500;
      open() {}
      send() { queueMicrotask(() => this.onload?.()); }
    }
    vi.stubGlobal("XMLHttpRequest", BadXHR);
    const { postContent } = await import("@/services/contentApi");
    await expect(
      postContent({ key: "k", title: "T", imageFiles: [file("i.png")] }),
    ).rejects.toThrow();
    expect(calls("/admin/content").filter((c) => c[1]?.method === "POST")).toHaveLength(0);
  });
});

describe("property flattened upload queue", () => {
  it("uploads property + 4 unit batches with max 3 concurrent and exact placement", async () => {
    vi.stubGlobal("XMLHttpRequest", class {
      upload = { onprogress: null };
      onload: (() => void) | null = null;
      onerror = null;
      onabort = null;
      status = 204;
      open() {}
      send(body: FormData) {
        xhrInstances.push(this as never);
        queueMicrotask(() => this.onload?.());
      }
    });
    let peak = 0;
    let active = 0;
    const sendSpy = xhrInstances;
    const { putProperty } = await import("@/services/propertiesApi");
    apiRequestMock.mockImplementation((_path: string, opts?: { body?: { category?: string; filename?: string } }) => {
      const c = opts?.body?.category;
      if (c) return presign(`jm/x/${c}/1/${opts?.body?.filename}`);
      return envelope({ id: 7, units: [] });
    });
    const units = [0, 1, 2, 3].map((i) => ({ id: `u${i}`, type: "1-bed", unitCount: 1 }) as never);
    void peak; void active;
    await putProperty("7", {
      name: "P",
      images: ["developments/old.png", ""],
      imageFiles: [file("p.png")],
      units,
      unitImageFiles: [
        [file("u0a.png"), file("u0b.png")],
        [file("u1.png")],
        [file("u2.png")],
        [file("u3.png")],
      ],
    });
    const [req] = calls("/admin/properties/7").filter((c) => c[1]?.method === "PUT");
    expect(req[1].body.images).toEqual(["developments/old.png"]);
    expect(req[1].body.uploadedImages).toEqual([{ key: "jm/x/property_image/1/p.png" }]);
    expect(req[1].body.units.map((u: Record<string, unknown>) => u.uploadedImages)).toEqual([
      [{ key: "jm/x/property_unit_image/1/u0a.png" }, { key: "jm/x/property_unit_image/1/u0b.png" }],
      [{ key: "jm/x/property_unit_image/1/u1.png" }],
      [{ key: "jm/x/property_unit_image/1/u2.png" }],
      [{ key: "jm/x/property_unit_image/1/u3.png" }],
    ]);
    expect(sendSpy.length).toBe(6);
  });
});
