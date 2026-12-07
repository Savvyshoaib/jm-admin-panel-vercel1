import { useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  FileText,
  Loader2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/admin/PageHeader";
import { EmptyState } from "@/components/admin/EmptyState";
import { Button } from "@/components/ui/button";
import { DemoDataBadge } from "@/components/whatsapp/DemoDataBadge";
import { InteraktPill } from "@/components/whatsapp/InteraktPill";
import {
  INTERAKT_CONNECTED,
  WORKER_NAME,
  cmsPropertySources,
  knowledgeDocuments,
  type KnowledgeDocument,
} from "@/data/whatsappWorkerMock";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

function statusIcon(status: KnowledgeDocument["status"]) {
  switch (status) {
    case "approved":
      return <CheckCircle2 className="size-3.5 text-emerald-600 dark:text-emerald-400" />;
    case "failed":
      return <AlertCircle className="size-3.5 text-destructive" />;
    case "processing":
    case "uploading":
      return <Loader2 className="size-3.5 animate-spin text-primary" />;
  }
}

export function WhatsAppKnowledgeBasePage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [docs, setDocs] = useState<KnowledgeDocument[]>(knowledgeDocuments);
  const approved = docs.filter((d) => d.status === "approved");

  const onUpload = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    const id = `kb-${Date.now()}`;
    const uploading: KnowledgeDocument = {
      id,
      title: file.name,
      source: "upload",
      status: "uploading",
      uploadedAt: new Date().toISOString(),
      uploadedBy: "You",
      sizeLabel: `${Math.max(1, Math.round(file.size / 1024))} KB`,
      failureReason: null,
      progress: 15,
    };
    setDocs((prev) => [uploading, ...prev]);
    toast.message("Upload started — validation runs before approval.");

    window.setTimeout(() => {
      setDocs((prev) =>
        prev.map((d) =>
          d.id === id ? { ...d, status: "processing", progress: 70 } : d,
        ),
      );
    }, 700);

    window.setTimeout(() => {
      const fail = /\.(docx|doc)$/i.test(file.name);
      setDocs((prev) =>
        prev.map((d) =>
          d.id === id
            ? fail
              ? {
                  ...d,
                  status: "failed",
                  progress: null,
                  failureReason:
                    "Unsupported format — convert to PDF or Markdown",
                }
              : {
                  ...d,
                  status: "approved",
                  progress: null,
                  failureReason: null,
                }
            : d,
        ),
      );
      toast[fail ? "error" : "success"](
        fail ? "Validation failed" : "Document approved for Joe",
      );
    }, 1600);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Knowledge base"
        description="Approved documents Joe can use. CMS property sources are read-only with sync freshness — no live inventory claims."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DemoDataBadge />
            <span className="text-sm text-muted-foreground">{WORKER_NAME}</span>
            <InteraktPill connected={INTERAKT_CONNECTED} />
            <Button
              size="sm"
              className="rounded-xl"
              onClick={() => inputRef.current?.click()}
            >
              <Upload className="size-3.5" />
              Upload document
            </Button>
            <input
              ref={inputRef}
              type="file"
              className="hidden"
              accept=".pdf,.md,.txt,.docx"
              onChange={(e) => {
                onUpload(e.target.files);
                e.target.value = "";
              }}
            />
          </div>
        }
      />

      <section className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
        <div className="flex items-start gap-3">
          <BookOpen className="mt-0.5 size-4 text-primary" />
          <div>
            <p className="label-eyebrow">Permissions</p>
            <p className="text-sm text-muted-foreground">
              Upload and approve: ops leads. View approved docs: all WhatsApp
              workers. CMS sources are read-only for everyone — sync freshness
              only; never claim live availability from this panel.
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="font-serif text-lg font-medium">
            Uploaded knowledge documents
          </h2>
          <p className="text-sm text-muted-foreground">
            Document sources (upload/approve) — distinct from property CMS
            mirrors. {approved.length} approved.
          </p>
        </div>
        {docs.length === 0 ? (
          <EmptyState
            title="No knowledge documents"
            description="Upload an approved FAQ or briefing so Joe has grounded answers."
            action={
              <Button className="rounded-xl" onClick={() => inputRef.current?.click()}>
                Upload document
              </Button>
            }
          />
        ) : (
          <ul className="space-y-3">
            {docs.map((doc) => (
              <li
                key={doc.id}
                className="glass-panel flex flex-col gap-3 rounded-2xl p-4 ring-1 ring-white/8 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
                    <FileText className="size-4" />
                  </span>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{doc.title}</p>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2 py-0.5 text-[11px] capitalize ring-1 ring-white/10">
                        {statusIcon(doc.status)}
                        {doc.status}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {doc.uploadedBy} · {formatDateTime(doc.uploadedAt)} ·{" "}
                      {doc.sizeLabel} · {doc.source}
                    </p>
                    {doc.failureReason ? (
                      <p className="text-xs text-destructive">{doc.failureReason}</p>
                    ) : null}
                    {doc.progress != null ? (
                      <div className="mt-1 h-1.5 w-40 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-primary transition-[width]"
                          style={{ width: `${doc.progress}%` }}
                        />
                      </div>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="font-serif text-lg font-medium">
            Property CMS sources
          </h2>
          <p className="text-sm text-muted-foreground">
            Property sources (read-only CMS) — show stale / unavailable /
            unknown without inventing freshness. Never claim live stock.
          </p>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {cmsPropertySources.map((src) => (
            <li
              key={src.id}
              className={cn(
                "glass-panel space-y-2 rounded-2xl p-4 ring-1 ring-white/8",
                src.freshness === "unavailable" && "ring-destructive/25",
                src.freshness === "stale" && "ring-amber-500/25",
                src.freshness === "unknown" && "ring-border",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium">{src.label}</p>
                <span
                  className={cn(
                    "rounded-lg px-2 py-0.5 text-[11px] capitalize ring-1",
                    src.freshness === "fresh" &&
                      "bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-300",
                    src.freshness === "stale" &&
                      "bg-amber-500/10 text-amber-800 ring-amber-500/25 dark:text-amber-200",
                    src.freshness === "unavailable" &&
                      "bg-destructive/10 text-destructive ring-destructive/25",
                    src.freshness === "unknown" &&
                      "bg-muted text-muted-foreground ring-border",
                  )}
                >
                  {src.freshness}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Last sync:{" "}
                {src.lastSyncAt
                  ? formatDateTime(src.lastSyncAt)
                  : src.freshness === "unknown"
                    ? "Unknown (not reported)"
                    : "Never"}
              </p>
              <p className="text-sm text-muted-foreground">{src.note}</p>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Property CMS · Read-only
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
