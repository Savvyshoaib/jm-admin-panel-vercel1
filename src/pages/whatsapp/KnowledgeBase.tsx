import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FileUp, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { EmptyState } from "@/components/admin/EmptyState";
import { AgentsPageSkeleton } from "@/components/whatsapp/AgentsPageSkeleton";
import { PageHeader } from "@/components/admin/PageHeader";
import { InteraktPill } from "@/components/whatsapp/InteraktPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { KnowledgeDocument } from "@/data/whatsappWorkerMock";
import { JOE_SCENARIOS } from "@/lib/whatsappIntelligence";
import {
  KNOWLEDGE_CONFLICT,
  KNOWLEDGE_PRECEDENCE,
  knowledgePackCoverage,
} from "@/lib/whatsappWorkerConfig";
import { ApiError } from "@/lib/apiClient";
import { formatDateTime } from "@/lib/format";
import {
  deleteKnowledgeDocument,
  fetchKnowledgeDocuments,
  normalizeKnowledgeDocId,
  putKnowledgeDocument,
  syncKnowledgeDevelopments,
  uploadKnowledgeDocumentFile,
} from "@/services/whatsappApi";

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError
    ? err.message
    : err instanceof Error
      ? err.message
      : fallback;
}

export function WhatsAppKnowledgeBasePage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [docs, setDocs] = useState<KnowledgeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<
    null | "refresh" | "sync" | "save" | "upload" | "delete"
  >(null);
  const busy = busyAction != null;
  const [docId, setDocId] = useState("");
  const [text, setText] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<KnowledgeDocument | null>(
    null,
  );
  const deleting = busyAction === "delete";
  const normalizedDocId = normalizeKnowledgeDocId(docId);
  const coverage = useMemo(() => knowledgePackCoverage(docs), [docs]);

  const load = useCallback(async (opts?: { quiet?: boolean }) => {
    if (!opts?.quiet) {
      setLoading(true);
      setError(null);
    }
    try {
      const result = await fetchKnowledgeDocuments();
      setDocs(result.items);
      setError(null);
    } catch (err) {
      const message = errorMessage(err, "Unable to load knowledge documents.");
      if (!opts?.quiet) setError(message);
      toast.error(message);
    } finally {
      if (!opts?.quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const saveTextDoc = async () => {
    const id = normalizeKnowledgeDocId(docId);
    if (!id || !text.trim()) {
      toast.error(
        "Document id and text are required. Use a lowercase slug (e.g. test-doc).",
      );
      return;
    }
    if (id !== docId.trim()) setDocId(id);
    setBusyAction("save");
    try {
      const result = await putKnowledgeDocument({ docId: id, text: text.trim() });
      toast.success(
        typeof result.message === "string" && result.message.trim()
          ? result.message
          : "Document saved.",
      );
      setDocId("");
      setText("");
      await load({ quiet: true });
    } catch (err) {
      toast.error(errorMessage(err, "Unable to save document."));
    } finally {
      setBusyAction(null);
    }
  };

  const uploadFile = async (file: File | null) => {
    if (!file) return;
    const id =
      normalizeKnowledgeDocId(docId) ||
      normalizeKnowledgeDocId(file.name.replace(/\.[^.]+$/, ""));
    if (!id) {
      toast.error(
        "Provide a document id (lowercase slug, e.g. qualification-script).",
      );
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    if (id !== docId.trim()) setDocId(id);
    // Keep File reference before any input reset / re-render.
    const fileToSend = file;
    setBusyAction("upload");
    try {
      const result = await uploadKnowledgeDocumentFile({
        docId: id,
        file: fileToSend,
      });
      toast.success(
        typeof result.message === "string" && result.message.trim()
          ? result.message
          : "Document uploaded.",
      );
      setDocId("");
      if (fileRef.current) fileRef.current.value = "";
      // Quiet refresh — full skeleton remount can cancel in-flight proxy uploads.
      await load({ quiet: true });
    } catch (err) {
      toast.error(errorMessage(err, "Unable to upload document."));
      if (fileRef.current) fileRef.current.value = "";
    } finally {
      setBusyAction(null);
    }
  };

  const removeDoc = async () => {
    if (!deleteTarget) return;
    setBusyAction("delete");
    try {
      const result = await deleteKnowledgeDocument(deleteTarget.id);
      toast.success(
        typeof result.message === "string" && result.message.trim()
          ? result.message
          : "Document deleted.",
      );
      setDeleteTarget(null);
      await load({ quiet: true });
    } catch (err) {
      toast.error(errorMessage(err, "Unable to delete document."));
    } finally {
      setBusyAction(null);
    }
  };

  const syncDevelopments = async () => {
    setBusyAction("sync");
    try {
      const result = await syncKnowledgeDevelopments();
      toast.success(result.message);
      await load();
    } catch (err) {
      toast.error(errorMessage(err, "Unable to sync developments."));
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Knowledge base"
        description="Approved brochures, property data, and company information Joe may quote. A matching approved note wins. Two matches are a conflict, not a guess."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <InteraktPill />
            <Button
              variant="outline"
              size="sm"
              className="rounded-xl"
              disabled={busy || loading}
              onClick={() => void load()}
            >
              {loading ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <RefreshCw className="size-3.5" />
              )}
              Refresh
            </Button>
            <Button
              size="sm"
              className="rounded-xl"
              disabled={busy}
              onClick={() => void syncDevelopments()}
            >
              {busyAction === "sync" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : null}
              {busyAction === "sync" ? "Syncing…" : "Sync developments"}
            </Button>
          </div>
        }
      />

      <section className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
        <div>
          <p className="label-eyebrow">What Joe handles</p>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Interakt is the WhatsApp channel. Joe is the conversation on top of
            it: open questions, verified Joseph Mews notes, a purchase kept
            separate from a rental enquiry, the named webinar on a registration,
            and a cancellation recorded as a request for the owner. Joe does not
            finish a cancellation, invent a property fact, or hand the chat to a
            person only because the question was not budget, market, timeline, or
            funding.
          </p>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {JOE_SCENARIOS.map((scenario) => (
            <li
              key={scenario.id}
              className="rounded-xl bg-white/[0.03] px-3 py-2 ring-1 ring-white/8"
            >
              <p className="text-sm font-medium">{scenario.handles}</p>
              <p className="mt-1 text-xs text-muted-foreground">{scenario.limit}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
        <div>
          <p className="label-eyebrow">Source order</p>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            {KNOWLEDGE_CONFLICT}
          </p>
        </div>
        <ol className="grid gap-2 md:grid-cols-2">
          {KNOWLEDGE_PRECEDENCE.map((row) => (
            <li
              key={row.rank}
              className="rounded-xl bg-white/[0.03] px-3 py-2 ring-1 ring-white/8"
            >
              <p className="text-sm font-medium">
                {row.rank}. {row.source}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{row.use}</p>
            </li>
          ))}
        </ol>
        <ul className="grid gap-2 md:grid-cols-3">
          {coverage.map(({ pack, count }) => (
            <li
              key={pack.id}
              className="rounded-xl bg-white/[0.03] px-3 py-3 ring-1 ring-white/8"
            >
              <p className="text-sm font-medium">{pack.label}</p>
              <p className="mt-1 text-xs text-muted-foreground">{pack.hint}</p>
              <p className="mt-2 text-xs">
                {count > 0
                  ? `${count} approved`
                  : "None approved yet"}
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-2 rounded-xl"
                disabled={busy}
                onClick={() => {
                  setDocId(pack.id);
                  document.getElementById("kb-text")?.focus();
                }}
              >
                Use {pack.id}
              </Button>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">
          Paste the approved text, then save. An empty template is not stored,
          so Joe is not given a placeholder to quote. Property records can also
          arrive from Sync developments.
        </p>
      </section>

      <section className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
        <div>
          <p className="label-eyebrow">Add document</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Put plain text or upload a file (PDF/DOCX/PPTX/XLSX/CSV/JSON/HTML/TXT/MD,
            up to 25 MB). PDF must contain selectable text — scanned image-only PDFs
            are rejected.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="kb-doc-id">Document id</Label>
            <Input
              id="kb-doc-id"
              className="rounded-xl"
              placeholder="qualification-script"
              value={docId}
              onChange={(e) => setDocId(e.target.value)}
              onBlur={() => {
                const normalized = normalizeKnowledgeDocId(docId);
                if (normalized && normalized !== docId) setDocId(normalized);
              }}
              disabled={busy}
            />
            <p className="text-[11px] text-muted-foreground">
              Lowercase slug only (a–z, 0–9, hyphen). Spaces become hyphens
              {docId.trim() && normalizedDocId && normalizedDocId !== docId.trim()
                ? ` → ${normalizedDocId}`
                : ""}
              .
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="kb-file">Upload file</Label>
            <Input
              id="kb-file"
              ref={fileRef}
              type="file"
              accept=".pdf,.docx,.pptx,.xlsx,.csv,.json,.jsonl,.html,.htm,.txt,.md,application/pdf,text/plain,text/markdown,text/csv,application/json"
              className="rounded-xl"
              disabled={busy}
              onChange={(e) => {
                const next = e.target.files?.[0] ?? null;
                void uploadFile(next);
              }}
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="kb-text">Or paste text</Label>
          <Textarea
            id="kb-text"
            className="min-h-28 rounded-xl"
            placeholder="Ask about investment experience, target areas, funding and timeline, one at a time."
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            className="rounded-xl"
            disabled={busy}
            onClick={() => void saveTextDoc()}
          >
            {busyAction === "save" ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : null}
            {busyAction === "save" ? "Saving…" : "Save text document"}
          </Button>
          <Button
            variant="outline"
            className="rounded-xl"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >
            {busyAction === "upload" ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <FileUp className="size-3.5" />
            )}
            {busyAction === "upload" ? "Uploading…" : "Choose file"}
          </Button>
        </div>
      </section>

      {loading ? (
        <AgentsPageSkeleton variant="knowledge" />
      ) : error ? (
        <EmptyState
          title="Could not load knowledge"
          description={error}
          action={
            <Button className="rounded-xl" onClick={() => void load()}>
              Retry
            </Button>
          }
        />
      ) : docs.length === 0 ? (
        <EmptyState
          title="No knowledge documents"
          description="Upload a file or save a text document to get started."
        />
      ) : (
        <section className="glass-panel overflow-hidden rounded-2xl ring-1 ring-white/8">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-white/8 bg-white/3 text-[11px] uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Document</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Updated</th>
                  <th className="px-4 py-3 font-medium">Size</th>
                  <th className="px-4 py-3 font-medium" />
                </tr>
              </thead>
              <tbody>
                {docs.map((doc) => (
                  <tr
                    key={doc.id}
                    className="border-b border-white/6 last:border-0"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium">{doc.title}</p>
                      <p className="text-xs text-muted-foreground">{doc.id}</p>
                      {doc.failureReason ? (
                        <p className="mt-1 text-xs text-destructive">
                          {doc.failureReason}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 capitalize">{doc.status}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {doc.uploadedAt?.trim()
                        ? formatDateTime(doc.uploadedAt)
                        : "-"}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {doc.sizeLabel}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="rounded-xl text-destructive"
                        disabled={busy}
                        onClick={() => setDeleteTarget(doc)}
                      >
                        <Trash2 className="size-3.5" />
                        Delete
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <ConfirmDialog
        open={deleteTarget != null}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
        title="Delete knowledge document?"
        description={
          deleteTarget
            ? `“${deleteTarget.title || deleteTarget.id}” will be permanently removed from Joe’s knowledge base.`
            : "This document will be permanently removed from Joe’s knowledge base."
        }
        confirmLabel={deleting ? "Deleting…" : "Delete"}
        destructive
        loading={deleting}
        onConfirm={() => void removeDoc()}
      />
    </div>
  );
}
