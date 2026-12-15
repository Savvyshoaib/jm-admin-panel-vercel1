import { useState } from "react";
import { Link } from "wouter";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { JOE_SCENARIOS } from "@/lib/whatsappIntelligence";
import {
  APPROVAL,
  GUARDRAILS,
  diagnoseObservations,
  useExecutionLog,
} from "@/lib/whatsappGovernance";
import { leadChatHref, formatUkDateTime } from "@/lib/whatsappOps";
import {
  DEFAULT_REVIEW_GUIDANCE,
  readReviewGuidance,
  readGuidanceVersion,
  useGuidanceHistory,
  useReviewGuidance,
  type ReviewGuidance,
} from "@/lib/whatsappWorkerConfig";

const GUIDANCE_FIELDS: { key: keyof ReviewGuidance; label: string; hint: string }[] =
  [
    {
      key: "opener",
      label: "Opening line",
      hint: "Use {name} for the lead's first name. The stored line keeps that token.",
    },
    { key: "budgetAsk", label: "Budget question", hint: "Asked when budget is missing." },
    { key: "marketAsk", label: "Market question", hint: "Asked when market is missing." },
    {
      key: "timelineAsk",
      label: "Timeline question",
      hint: "Asked when timeline is missing.",
    },
    {
      key: "fundingAsk",
      label: "Funding question",
      hint: "Asked when funding is missing.",
    },
    {
      key: "meetingOffer",
      label: "Meeting offer",
      hint: "Used once budget, market, timeline, and funding are on the lead.",
    },
    {
      key: "tone",
      label: "Tone",
      hint: "Shown to the reviewer. It is not sent as its own message.",
    },
  ];

export function RulesGuardrailsPanel() {
  const { can, user } = useAuth();
  const canEdit = can("edit", "whatsapp_worker");
  const [saved, writeGuidance] = useReviewGuidance();
  const [draft, setDraft] = useState<ReviewGuidance>(saved);
  const history = useGuidanceHistory();
  const version = readGuidanceVersion();

  const saveGuidance = () => {
    const actor = user?.name?.trim() || user?.role || "Operator";
    const result = writeGuidance(draft, actor);
    setDraft(readReviewGuidance());
    toast.success(
      result.changed
        ? `Saved as guidance v${result.version}. Joe's automatic replies are unchanged.`
        : "No change from the saved guidance.",
    );
  };

  return (
    <div className="space-y-6">
      <section className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
        <p className="label-eyebrow">For approval</p>
        <h2 className="font-serif text-lg font-medium">{APPROVAL.status}</h2>
        <dl className="grid gap-3 text-sm md:grid-cols-2">
          <div>
            <dt className="text-xs text-muted-foreground">Placement</dt>
            <dd>{APPROVAL.placement}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Who can view</dt>
            <dd>{APPROVAL.view}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Who can edit</dt>
            <dd>{APPROVAL.edit}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Change history</dt>
            <dd>{APPROVAL.history}</dd>
          </div>
        </dl>
      </section>

      <section className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
        <div>
          <p className="label-eyebrow">Guardrails</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Fixed in this admin at {GUARDRAILS[0]?.version}. Editing the worker's
            copy of these rules is waiting on Razvan's export.
          </p>
        </div>
        <ul className="space-y-2">
          {GUARDRAILS.map((rule) => (
            <li
              key={rule.id}
              className="rounded-xl bg-white/[0.03] px-3 py-2 ring-1 ring-white/8"
            >
              <p className="text-xs text-muted-foreground">{rule.id}</p>
              <p className="text-sm">{rule.rule}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
        <div>
          <p className="label-eyebrow">Workflow scenarios</p>
          <p className="mt-1 text-sm text-muted-foreground">
            These are the review flows. Each id is what an execution observation
            records. They are not the worker's private reasoning.
          </p>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {JOE_SCENARIOS.map((scenario) => (
            <li
              key={scenario.id}
              className="rounded-xl bg-white/[0.03] px-3 py-2 ring-1 ring-white/8"
            >
              <p className="text-xs text-muted-foreground">scenario:{scenario.id}</p>
              <p className="text-sm font-medium">{scenario.handles}</p>
              <p className="mt-1 text-xs text-muted-foreground">{scenario.limit}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
        <div>
          <p className="label-eyebrow">Review guidance · v{version}</p>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Agents and super admins can save this without a backend change. It
            shapes the reply a person reviews before sending. Joe's own messages
            still come from the worker.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {GUIDANCE_FIELDS.map((field) => (
            <div key={field.key} className="space-y-2">
              <Label htmlFor={`wa-guidance-${field.key}`}>{field.label}</Label>
              <Textarea
                id={`wa-guidance-${field.key}`}
                className="min-h-20 rounded-xl"
                value={draft[field.key]}
                disabled={!canEdit}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    [field.key]: event.target.value,
                  }))
                }
              />
              <p className="text-[11px] text-muted-foreground">{field.hint}</p>
            </div>
          ))}
        </div>
        {canEdit ? (
          <div className="flex flex-wrap gap-2">
            <Button className="rounded-xl" onClick={saveGuidance}>
              Save review guidance
            </Button>
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => setDraft({ ...DEFAULT_REVIEW_GUIDANCE })}
            >
              Reset draft
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Viewers can read this. An agent or super admin can save a change.
          </p>
        )}
        <div className="space-y-2 border-t border-white/8 pt-3">
          <h3 className="text-sm font-medium">Change history</h3>
          {history.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No saved edits yet. Version 1 is the default guidance.
            </p>
          ) : (
            <ul className="space-y-2">
              {history.map((revision) => (
                <li
                  key={`${revision.version}-${revision.at}`}
                  className="rounded-xl bg-white/[0.03] px-3 py-2 text-xs ring-1 ring-white/8"
                >
                  <p className="font-medium">
                    v{revision.version} · {revision.actor} · {formatUkDateTime(revision.at)}
                  </p>
                  <ul className="mt-1 space-y-1 text-muted-foreground">
                    {revision.fields.map((field) => (
                      <li key={field.field}>
                        {field.field}: {field.before} → {field.after}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

const FINDING_LABEL: Record<string, string> = {
  retrieval: "Retrieval",
  conflict: "Conflicting notes",
  handoff: "Handoff",
  version_drift: "Version drift",
  missing_rule: "Missing rule",
  api_unobserved: "API not observed",
};

export function ExecutionLogPanel() {
  const rows = useExecutionLog();
  const findings = diagnoseObservations(rows);

  return (
    <div className="space-y-6">
      <section className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
        <div>
          <p className="label-eyebrow">Before regression testing</p>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            These findings come from observations in this admin and from the
            configuration export. They are decision events: intent, rule ids,
            knowledge titles, and the reply that was offered for review. They
            are not the model's private reasoning, and they do not include the
            customer's message, phone, or email.
          </p>
        </div>
        <ul className="space-y-2">
          {findings.map((finding, index) => (
            <li
              key={`${finding.kind}-${finding.leadId ?? "none"}-${index}`}
              className="rounded-xl bg-white/[0.03] px-3 py-2 ring-1 ring-white/8"
            >
              <p className="text-xs text-muted-foreground">
                {FINDING_LABEL[finding.kind] ?? finding.kind}
                {finding.at ? ` · ${formatUkDateTime(finding.at)}` : ""}
              </p>
              <p className="text-sm">{finding.detail}</p>
              {finding.leadId ? (
                <Link
                  href={leadChatHref(finding.leadId)}
                  className="text-xs text-primary hover:underline"
                >
                  Open lead {finding.leadId}
                  {finding.messageId ? ` · message ${finding.messageId}` : ""}
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="glass-panel overflow-hidden rounded-2xl ring-1 ring-white/8">
        <div className="border-b border-white/8 px-5 py-4">
          <h2 className="font-serif text-lg font-medium">Execution log</h2>
          <p className="text-sm text-muted-foreground">
            {rows.length === 0
              ? "A row appears when a lead's review insight is calculated. The worker does not send this trace."
              : `${rows.length} observations. API calls stay empty until the worker returns them.`}
          </p>
        </div>
        {rows.length === 0 ? null : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-sm">
              <thead className="text-[11px] uppercase tracking-wider text-muted-foreground">
                <tr className="border-b border-white/8">
                  <th className="px-4 py-2 font-medium">When</th>
                  <th className="px-4 py-2 font-medium">Lead / message</th>
                  <th className="px-4 py-2 font-medium">Intent</th>
                  <th className="px-4 py-2 font-medium">State</th>
                  <th className="px-4 py-2 font-medium">Rules</th>
                  <th className="px-4 py-2 font-medium">Knowledge</th>
                  <th className="px-4 py-2 font-medium">Handoff</th>
                  <th className="px-4 py-2 font-medium">Response offered</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-white/8 align-top last:border-0">
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {formatUkDateTime(row.at)}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <Link href={leadChatHref(row.leadId)} className="hover:text-primary">
                        {row.leadId}
                      </Link>
                      <p className="text-muted-foreground">
                        {row.messageId ?? "No inbound message"}
                        {row.messageAt ? ` · ${formatUkDateTime(row.messageAt)}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">{row.intent}</td>
                    <td className="px-4 py-3 text-xs">{row.state}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {row.ruleIds.join(", ")}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {row.knowledgeRefs.length ? row.knowledgeRefs.join(", ") : "None"}
                    </td>
                    <td className="px-4 py-3 text-xs">{row.handoffReason ?? "No"}</td>
                    <td className="px-4 py-3 text-xs">{row.response ?? "No reply offered"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
