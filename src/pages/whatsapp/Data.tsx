import { useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  FileSpreadsheet,
  RotateCcw,
  Send,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { EmptyState } from "@/components/admin/EmptyState";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DemoDataBadge } from "@/components/whatsapp/DemoDataBadge";
import { InteraktPill } from "@/components/whatsapp/InteraktPill";
import { MetricCard } from "@/components/whatsapp/MetricCard";
import {
  INTERAKT_CONNECTED,
  WORKER_NAME,
  defaultImportMapping,
  importFieldOptions,
  messageTemplates,
  mockParseLeadSheet,
  mockSendOutcomes,
  type ImportWizardResult,
  type SendRecipientOutcome,
  type UploadHistoryItem,
  uploadHistorySeed,
} from "@/data/whatsappWorkerMock";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

type Step = "upload" | "map" | "results" | "confirm";

const steps: { key: Step; label: string }[] = [
  { key: "upload", label: "Upload" },
  { key: "map", label: "Map columns" },
  { key: "results", label: "Import results" },
  { key: "confirm", label: "Confirm send" },
];

export function WhatsAppDataPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [history, setHistory] = useState<UploadHistoryItem[]>(uploadHistorySeed);
  const [step, setStep] = useState<Step>("upload");
  const [dragging, setDragging] = useState(false);
  const [draft, setDraft] = useState<ImportWizardResult | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>(defaultImportMapping);
  const [templateId, setTemplateId] = useState("tpl-intro");
  const [sendState, setSendState] = useState<
    "idle" | "sending" | "partial" | "failed" | "success"
  >("idle");
  const [parseProgress, setParseProgress] = useState<number | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<SendRecipientOutcome[]>([]);
  const [submitLocked, setSubmitLocked] = useState(false);

  const template = messageTemplates.find((t) => t.id === templateId);

  const startWithFile = (files: FileList | null) => {
    const file = files?.[0];
    if (!file || parseProgress != null) return;
    const ok =
      /\.(csv|xlsx|xls)$/i.test(file.name) ||
      file.type.includes("sheet") ||
      file.type.includes("csv");
    if (!ok) {
      setParseError("Unsupported format. Use CSV or Excel (.csv, .xlsx).");
      toast.error("Please upload a CSV or Excel file (.csv, .xlsx).");
      return;
    }
    setParseError(null);
    setParseProgress(12);
    toast.message("Parsing upload… send will not start automatically.");

    window.setTimeout(() => setParseProgress(55), 350);
    window.setTimeout(() => {
      try {
        const parsed = mockParseLeadSheet(file);
        setDraft(parsed);
        setMapping({ ...parsed.mapping });
        setTemplateId(parsed.templateId);
        setSendState("idle");
        setOutcomes([]);
        setSubmitLocked(false);
        setParseProgress(null);
        setStep("map");
        toast.message("File accepted — map columns next. Send is not started.");
      } catch {
        setParseProgress(null);
        setParseError("Parser failed — retry with a valid sheet.");
        toast.error("Upload parse failed.");
      }
    }, 900);
  };

  const commitImportOnly = () => {
    if (!draft) return;
    const item: UploadHistoryItem = {
      id: `up-${Date.now()}`,
      fileName: draft.fileName,
      uploadedAt: new Date().toISOString(),
      uploadedBy: "You",
      rowsTotal: draft.rowsTotal,
      rowsNew: draft.rowsNew,
      rowsDuplicate: draft.rowsDuplicate,
      rowsInvalid: draft.rowsInvalid,
      rowsConflict: draft.rowsConflict,
      rowsEligible: draft.rowsEligible,
      rowsExcluded: draft.rowsExcluded,
      status: draft.status,
    };
    setHistory((prev) => [item, ...prev]);
    toast.success(
      `Import saved: ${item.rowsNew} new rows. Outreach was not sent.`,
    );
  };

  const confirmSend = () => {
    if (!draft || submitLocked || sendState === "sending") return;
    setSubmitLocked(true);
    setSendState("sending");
    window.setTimeout(() => {
      const nextOutcomes = mockSendOutcomes(
        draft.rowsEligible,
        draft.rowsExcluded,
      );
      setOutcomes(nextOutcomes);
      if (draft.status === "Failed") {
        setSendState("failed");
        setSubmitLocked(false);
        toast.error("Send failed — fix invalid rows and retry.");
        return;
      }
      const hasRetryable = nextOutcomes.some((o) => o.retryable);
      if (draft.status === "Partial" || hasRetryable) {
        setSendState("partial");
        toast.message(
          `Partial send: check per-recipient outcomes. Retry only failed rows.`,
        );
      } else {
        setSendState("success");
        toast.success(`Sent to ${draft.rowsEligible} eligible leads (demo).`);
      }
      commitImportOnly();
    }, 900);
  };

  const resetWizard = () => {
    setDraft(null);
    setStep("upload");
    setSendState("idle");
    setMapping({ ...defaultImportMapping });
    setOutcomes([]);
    setSubmitLocked(false);
    setParseProgress(null);
    setParseError(null);
  };

  const columns: Column<UploadHistoryItem>[] = [
    {
      key: "file",
      header: "File",
      sortValue: (row) => row.fileName,
      cell: (row) => (
        <span className="inline-flex items-center gap-2 font-medium">
          <FileSpreadsheet className="size-3.5 text-primary" aria-hidden />
          {row.fileName}
        </span>
      ),
    },
    {
      key: "uploaded",
      header: "Uploaded",
      sortValue: (row) =>
        row.uploadedAt ? Date.parse(row.uploadedAt) : null,
      cell: (row) => formatDateTime(row.uploadedAt),
    },
    {
      key: "by",
      header: "By",
      sortValue: (row) => row.uploadedBy,
      cell: (row) => row.uploadedBy,
    },
    {
      key: "eligible",
      header: "Eligible",
      sortValue: (row) => row.rowsEligible,
      cell: (row) => <span className="tabular-nums">{row.rowsEligible}</span>,
    },
    {
      key: "excluded",
      header: "Excluded",
      sortValue: (row) => row.rowsExcluded,
      cell: (row) => <span className="tabular-nums">{row.rowsExcluded}</span>,
    },
    {
      key: "conflict",
      header: "Conflicts",
      sortValue: (row) => row.rowsConflict,
      cell: (row) => <span className="tabular-nums">{row.rowsConflict}</span>,
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => <StatusBadge value={row.status.toLowerCase()} />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Data"
        description="Upload → map → review results → confirm send. Upload never triggers send."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DemoDataBadge />
            <span className="text-sm text-muted-foreground">{WORKER_NAME}</span>
            <InteraktPill connected={INTERAKT_CONNECTED} />
          </div>
        }
      />

      <ol className="flex flex-wrap gap-2">
        {steps.map((s, i) => {
          const active = step === s.key;
          const idx = steps.findIndex((x) => x.key === step);
          const done = i < idx;
          return (
            <li
              key={s.key}
              className={cn(
                "rounded-xl px-3 py-1.5 text-xs ring-1",
                active && "bg-primary/15 text-primary ring-primary/30",
                done && !active && "bg-white/5 text-foreground ring-white/10",
                !active && !done && "text-muted-foreground ring-white/8",
              )}
            >
              {i + 1}. {s.label}
            </li>
          );
        })}
      </ol>

      {step === "upload" ? (
        <div className="space-y-3">
          <div
            role="button"
            tabIndex={0}
            aria-busy={parseProgress != null}
            aria-describedby="upload-hint"
            onKeyDown={(e) => {
              if (parseProgress != null) return;
              if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
            }}
            onClick={() => {
              if (parseProgress == null) inputRef.current?.click();
            }}
            onDragEnter={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              startWithFile(e.dataTransfer.files);
            }}
            className={cn(
              "glass-panel flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-dashed px-6 py-12 text-center ring-1 ring-white/8 transition-colors",
              dragging && "bg-primary/8 ring-primary/40",
              parseProgress != null && "pointer-events-none opacity-80",
            )}
          >
            <Upload className="size-8 text-primary" aria-hidden />
            <div>
              <p className="font-medium">
                {parseProgress != null
                  ? "Parsing upload…"
                  : "Drop a lead sheet here, or click to browse"}
              </p>
              <p id="upload-hint" className="mt-1 text-sm text-muted-foreground">
                CSV or Excel (.csv, .xlsx) — upload never triggers send
              </p>
            </div>
            {parseProgress != null ? (
              <div className="h-2 w-48 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-primary transition-[width]"
                  style={{ width: `${parseProgress}%` }}
                />
              </div>
            ) : (
              <Button type="button" size="sm" className="rounded-xl pointer-events-none">
                Choose file
              </Button>
            )}
            <input
              ref={inputRef}
              type="file"
              accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              disabled={parseProgress != null}
              onChange={(e) => {
                startWithFile(e.target.files);
                e.target.value = "";
              }}
            />
          </div>
          {parseError ? (
            <p className="text-sm text-destructive" role="alert">
              {parseError}
            </p>
          ) : null}
        </div>
      ) : null}

      {step === "map" && draft ? (
        <section className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
          <div>
            <p className="label-eyebrow">Column mapping</p>
            <h2 className="font-serif text-lg font-medium">{draft.fileName}</h2>
            <p className="text-sm text-muted-foreground">
              Map sheet columns before import. Repeat uploads re-enter this step.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {draft.columnsDetected.map((col) => (
              <div key={col} className="space-y-1.5">
                <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                  Sheet: {col}
                </Label>
                <Select
                  value={mapping[col] ?? "Ignore"}
                  onValueChange={(v) =>
                    setMapping((m) => ({ ...m, [col]: v }))
                  }
                >
                  <SelectTrigger className="rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {importFieldOptions.map((opt) => (
                      <SelectItem key={opt} value={opt}>
                        {opt}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="rounded-xl" onClick={resetWizard}>
              <ArrowLeft className="size-3.5" />
              Cancel upload
            </Button>
            <Button
              className="rounded-xl"
              onClick={() => {
                setDraft((d) => (d ? { ...d, mapping } : d));
                setStep("results");
              }}
            >
              Continue to results
              <ArrowRight className="size-3.5" />
            </Button>
          </div>
        </section>
      ) : null}

      {step === "results" && draft ? (
        <div className="space-y-4">
          <section className="space-y-3" aria-label="Import summary">
            <p className="label-eyebrow">Import results</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
              <MetricCard label="Total" value={draft.rowsTotal} />
              <MetricCard label="New" value={draft.rowsNew} tone="up" />
              <MetricCard label="Duplicates" value={draft.rowsDuplicate} />
              <MetricCard
                label="Invalid"
                value={draft.rowsInvalid}
                tone={draft.rowsInvalid ? "down" : "neutral"}
              />
              <MetricCard
                label="Conflicts"
                value={draft.rowsConflict}
                tone={draft.rowsConflict ? "down" : "neutral"}
              />
              <MetricCard
                label="Eligible"
                value={draft.rowsEligible}
                tone="up"
                hint="Can receive send"
              />
              <MetricCard
                label="Excluded"
                value={draft.rowsExcluded}
                hint="Consent / opt-out / invalid"
              />
            </div>
          </section>

          <section className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
            <div>
              <h2 className="font-serif text-lg font-medium">Row issues</h2>
              <p className="text-sm text-muted-foreground">
                Invalid, duplicate, and conflict reasons — fix before confirm send.
              </p>
            </div>
            {draft.issues.length === 0 ? (
              <p className="text-sm text-muted-foreground">No row issues.</p>
            ) : (
              <ul className="divide-y divide-white/8">
                {draft.issues.map((issue) => (
                  <li
                    key={`${issue.kind}-${issue.row}`}
                    className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-medium">
                        Row {issue.row} · {issue.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {issue.phone} · {issue.reason}
                      </p>
                    </div>
                    <span className="rounded-lg bg-white/5 px-2 py-1 text-[11px] capitalize ring-1 ring-white/10">
                      {issue.kind}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2 pt-2">
              <Button variant="outline" className="rounded-xl" onClick={() => setStep("map")}>
                <ArrowLeft className="size-3.5" />
                Back to mapping
              </Button>
              <Button
                variant="outline"
                className="rounded-xl"
                onClick={() => {
                  commitImportOnly();
                  toast.message("Import saved without send.");
                  resetWizard();
                }}
              >
                Save import only
              </Button>
              <Button
                className="rounded-xl"
                disabled={draft.rowsEligible === 0}
                onClick={() => setStep("confirm")}
              >
                Review send confirmation
                <ArrowRight className="size-3.5" />
              </Button>
            </div>
          </section>
        </div>
      ) : null}

      {step === "confirm" && draft ? (
        <section className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-primary/25">
          <div>
            <p className="label-eyebrow">Send confirmation</p>
            <h2 className="font-serif text-lg font-medium">
              Confirm outreach for eligible rows only
            </h2>
            <p className="text-sm text-muted-foreground">
              {draft.rowsEligible} eligible · {draft.rowsExcluded} excluded ·
              upload did not auto-send.
            </p>
          </div>

          <div className="space-y-2">
            <Label>Approved template</Label>
            <Select value={templateId} onValueChange={setTemplateId}>
              <SelectTrigger className="rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {messageTemplates
                  .filter((t) => t.approved)
                  .map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <div className="rounded-xl bg-white/4 p-3 text-sm ring-1 ring-white/8">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Preview
              </p>
              <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                {template?.preview}
              </p>
            </div>
          </div>

          {sendState === "partial" ? (
            <p className="text-sm text-amber-600 dark:text-amber-400">
              Partial failure — retry only failed recipients below. Exclusions
              are not retryable.
            </p>
          ) : null}
          {sendState === "failed" ? (
            <p className="text-sm text-destructive">
              Send failed. Retry after correcting invalid rows.
            </p>
          ) : null}
          {sendState === "success" ? (
            <p className="text-sm text-emerald-600 dark:text-emerald-400">
              Send completed for eligible audience. Confirm is locked against
              repeat submit.
            </p>
          ) : null}

          {outcomes.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Per-recipient outcomes
              </p>
              <ul className="divide-y divide-white/8 rounded-xl ring-1 ring-white/8">
                {outcomes.map((o) => (
                  <li
                    key={o.id}
                    className="flex flex-col gap-1 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-medium">{o.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {o.phone} · {o.reason}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-white/5 px-2 py-0.5 text-[11px] capitalize ring-1 ring-white/10">
                        {o.outcome}
                      </span>
                      {o.retryable ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 rounded-lg text-xs"
                          onClick={() =>
                            toast.success(`Safe retry queued for ${o.name} (demo).`)
                          }
                        >
                          Retry
                        </Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => setStep("results")}
              disabled={sendState === "sending"}
            >
              <ArrowLeft className="size-3.5" />
              Back
            </Button>
            {(sendState === "failed" || sendState === "partial") && (
              <Button
                variant="outline"
                className="rounded-xl"
                onClick={() => {
                  setSendState("idle");
                  setSubmitLocked(false);
                  toast.message("Ready to retry failed recipients only.");
                }}
              >
                <RotateCcw className="size-3.5" />
                Retry failed
              </Button>
            )}
            <Button
              className="rounded-xl"
              disabled={
                sendState === "sending" ||
                sendState === "success" ||
                submitLocked
              }
              onClick={confirmSend}
            >
              <Send className="size-3.5" />
              {sendState === "sending" ? "Sending…" : "Confirm send"}
            </Button>
            {sendState === "success" || sendState === "partial" ? (
              <Button variant="ghost" className="rounded-xl" onClick={resetWizard}>
                Start another upload
              </Button>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className="space-y-3">
        <div>
          <h2 className="font-serif text-lg font-medium">Upload history</h2>
          <p className="text-sm text-muted-foreground">
            Validation outcomes for recent lead sheet imports (send is separate).
          </p>
        </div>
        {history.length === 0 ? (
          <EmptyState
            title="No uploads yet"
            description="Upload a CSV or Excel lead sheet to see history here."
          />
        ) : (
          <div className="glass-panel overflow-hidden rounded-2xl ring-1 ring-white/8">
            <DataTable
              columns={columns}
              rows={history}
              rowKey={(r) => r.id}
              emptyTitle="No uploads yet"
              defaultSortKey="uploaded"
              defaultSortDir="desc"
            />
          </div>
        )}
      </section>
    </div>
  );
}
