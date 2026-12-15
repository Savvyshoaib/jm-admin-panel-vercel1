import { useState } from "react";
import { Link } from "wouter";
import { toast } from "sonner";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ExecutionLogPanel,
  RulesGuardrailsPanel,
} from "@/components/whatsapp/WorkerApproval";
import { useAuth } from "@/contexts/AuthContext";
import { JOE_SCENARIOS } from "@/lib/whatsappIntelligence";
import { buildConfigExport } from "@/lib/whatsappGovernance";
import { leadChatHref, formatUkDateTime } from "@/lib/whatsappOps";
import {
  KNOWLEDGE_CONFLICT,
  KNOWLEDGE_PRECEDENCE,
  RULE_LOCATIONS,
  WORKER_COMPONENTS,
  setWorkerNoteStatus,
  useWorkerNotes,
} from "@/lib/whatsappWorkerConfig";
import { cn } from "@/lib/utils";
import { fetchKnowledgeDocuments } from "@/services/whatsappApi";

function readTab(): "map" | "rules" | "log" {
  try {
    const tab = new URLSearchParams(window.location.search).get("tab");
    if (tab === "rules" || tab === "log") return tab;
  } catch {
    /* ignore */
  }
  return "map";
}

export function WhatsAppWorkerPage() {
  const { can } = useAuth();
  const canEdit = can("edit", "whatsapp_worker");
  const notes = useWorkerNotes();
  const openNotes = notes.filter((note) => note.status === "open");
  const [tab, setTab] = useState(readTab);
  const [exporting, setExporting] = useState(false);

  const downloadExport = async () => {
    setExporting(true);
    let documents: { id: string; title: string; status: string }[] = [];
    let knowledgeError: string | null = null;
    try {
      const result = await fetchKnowledgeDocuments();
      documents = result.items.map((doc) => ({
        id: doc.id,
        title: doc.title,
        status: doc.status,
      }));
    } catch (err) {
      knowledgeError =
        err instanceof Error ? err.message : "Could not read the knowledge list.";
    }
    const payload = buildConfigExport({ documents, knowledgeError });
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `joe-admin-config-v${payload.adminEffective.guidanceVersion}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setExporting(false);
    toast.success(
      "Export downloaded. Razvan still adds the worker's effective versions.",
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Worker"
        description="Rules for approval, an export Razvan can compare with tickets, and an execution log of observable decisions."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              className="rounded-xl"
              disabled={exporting}
              onClick={() => void downloadExport()}
            >
              {exporting ? "Exporting…" : "Download config export"}
            </Button>
            <Button variant="outline" size="sm" className="rounded-xl" asChild>
              <Link href="/whatsapp/knowledge">Knowledge base</Link>
            </Button>
          </div>
        }
      />

      <Tabs
        value={tab}
        onValueChange={(value) => {
          const next = value === "rules" || value === "log" ? value : "map";
          setTab(next);
          const url = next === "map" ? "/whatsapp/worker" : `/whatsapp/worker?tab=${next}`;
          window.history.replaceState(null, "", url);
        }}
      >
        <TabsList>
          <TabsTrigger value="map">Map</TabsTrigger>
          <TabsTrigger value="rules">Rules & Guardrails</TabsTrigger>
          <TabsTrigger value="log">Execution log</TabsTrigger>
        </TabsList>

        <TabsContent value="map" className="space-y-6">

      <section className="grid gap-3 lg:grid-cols-2" aria-label="Where rules are maintained">
        {RULE_LOCATIONS.map((rule) => (
          <article
            key={rule.id}
            className="glass-panel space-y-2 rounded-2xl p-4 ring-1 ring-white/8"
          >
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif text-lg font-medium">{rule.label}</h2>
              <span
                className={cn(
                  "rounded-lg px-2 py-0.5 text-[11px] ring-1",
                  rule.editableHere
                    ? "bg-primary/10 text-primary ring-primary/20"
                    : "bg-white/5 text-muted-foreground ring-white/10",
                )}
              >
                {rule.editableHere ? "Editable here" : "Fixed"}
              </span>
            </div>
            <p className="text-xs font-medium text-foreground">{rule.where}</p>
            <p className="text-sm text-muted-foreground">{rule.detail}</p>
          </article>
        ))}
      </section>

      <section className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
        <div>
          <p className="label-eyebrow">Conversation flows</p>
          <p className="mt-1 text-sm text-muted-foreground">
            These limits stay fixed. Record an outcome note when a conversation
            shows one of them should change.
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

      <section className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
        <div>
          <p className="label-eyebrow">Knowledge order</p>
          <p className="mt-1 text-sm text-muted-foreground">{KNOWLEDGE_CONFLICT}</p>
        </div>
        <ol className="space-y-2">
          {KNOWLEDGE_PRECEDENCE.map((row) => (
            <li key={row.rank} className="flex gap-3 text-sm">
              <span className="font-serif text-lg tabular-nums text-muted-foreground">
                {row.rank}
              </span>
              <span>
                <span className="font-medium">{row.source}.</span>{" "}
                <span className="text-muted-foreground">{row.use}</span>
              </span>
            </li>
          ))}
        </ol>
        <Button variant="outline" size="sm" className="rounded-xl" asChild>
          <Link href="/whatsapp/knowledge">Add company, brochure, and property notes</Link>
        </Button>
      </section>

      <section className="glass-panel overflow-hidden rounded-2xl ring-1 ring-white/8">
        <div className="border-b border-white/8 px-5 py-4">
          <h2 className="font-serif text-lg font-medium">Qiko components</h2>
          <p className="text-sm text-muted-foreground">
            What this admin reuses, what is not production-ready, and the
            integration state. Dates are omitted where this product has none.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr className="border-b border-white/8">
                <th className="px-4 py-2 font-medium">Component</th>
                <th className="px-4 py-2 font-medium">Reused from</th>
                <th className="px-4 py-2 font-medium">Readiness</th>
                <th className="px-4 py-2 font-medium">Front-end integration</th>
              </tr>
            </thead>
            <tbody>
              {WORKER_COMPONENTS.map((row) => (
                <tr key={row.name} className="border-b border-white/8 last:border-0">
                  <th scope="row" className="px-4 py-3 text-left font-medium">
                    {row.name}
                  </th>
                  <td className="px-4 py-3 text-muted-foreground">{row.reused}</td>
                  <td className="px-4 py-3">{row.readiness}</td>
                  <td className="px-4 py-3 text-muted-foreground">{row.integration}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
        <div>
          <p className="label-eyebrow">Outcome notes</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {openNotes.length} open. Notes are recorded from a lead until Pulse
            is connected. Marking one applied means a person handled it. It does
            not update Joe.
          </p>
        </div>
        {notes.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No notes yet. On a lead, write the change you want under the
            conversation insight.
          </p>
        ) : (
          <ul className="space-y-2">
            {notes.map((note) => (
              <li
                key={note.id}
                className="rounded-xl bg-white/[0.03] px-3 py-3 ring-1 ring-white/8"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link
                    href={leadChatHref(note.leadId)}
                    className="text-sm font-medium hover:text-primary"
                  >
                    {note.leadName}
                  </Link>
                  <span className="text-[11px] text-muted-foreground">
                    {note.status === "applied" ? "Applied" : "Open"} ·{" "}
                    {formatUkDateTime(note.at)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{note.scenario}</p>
                <p className="mt-2 text-sm">{note.change}</p>
                <p className="mt-1 text-xs text-muted-foreground">{note.observation}</p>
                {canEdit && note.status === "open" ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2 rounded-xl"
                    onClick={() => setWorkerNoteStatus(note.id, "applied")}
                  >
                    Mark applied
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
        </TabsContent>

        <TabsContent value="rules" className="space-y-6">
          <RulesGuardrailsPanel />
        </TabsContent>
        <TabsContent value="log" className="space-y-6">
          <ExecutionLogPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
