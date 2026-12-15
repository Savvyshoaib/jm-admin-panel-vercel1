import { Bot, BookOpen, HandHelping, ListChecks, ShieldCheck, Sparkles } from "lucide-react";
import type { Conversation } from "@/lib/inboxModel";
import { GUARDRAILS, type ExecutionObservation } from "@/lib/whatsappGovernance";
import { JOE_SCENARIOS, type ConversationInsight } from "@/lib/whatsappIntelligence";
import { formatUkDateTime } from "@/lib/whatsappOps";
import { cn } from "@/lib/utils";

function Card({
  title,
  icon: Icon,
  children,
  className,
}: {
  title: string;
  icon: typeof Bot;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-xl bg-white/[0.03] p-3.5 ring-1 ring-white/8", className)}>
      <h3 className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        <Icon className="size-3.5" aria-hidden /> {title}
      </h3>
      {children}
    </section>
  );
}

export function JoeInsightTab({
  conversation,
  insight,
  observations,
}: {
  conversation: Conversation;
  insight: ConversationInsight | null;
  observations: ExecutionObservation[];
}) {
  const scenario = insight ? JOE_SCENARIOS.find((s) => s.id === insight.scenario) : null;
  const log = [...observations].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 12);

  return (
    <div className="jm-scroll min-h-0 flex-1 overflow-y-auto px-4 py-4">
      <div className="mx-auto grid w-full max-w-3xl gap-3 lg:grid-cols-2">
        <Card title="What Joe sees" icon={Sparkles} className="lg:col-span-2">
          {insight ? (
            <div className="space-y-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary ring-1 ring-primary/25">
                  {insight.scenario.replace(/_/g, " ")}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ring-1",
                    insight.keepAutomation
                      ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/25"
                      : "bg-destructive/10 text-destructive ring-destructive/25",
                  )}
                >
                  {insight.keepAutomation ? <Bot className="size-3" aria-hidden /> : <HandHelping className="size-3" aria-hidden />}
                  {insight.keepAutomation ? "Joe keeps this" : "A person must act"}
                </span>
              </div>
              <p className="font-medium">{insight.title}</p>
              <p className="text-xs leading-relaxed text-muted-foreground">{insight.why}</p>
              {scenario ? (
                <p className="text-xs text-muted-foreground">
                  <span className="text-foreground/80">Handles:</span> {scenario.handles}{" "}
                  <span className="text-foreground/80">· Limit:</span> {scenario.limit}
                </p>
              ) : null}
              {insight.ownerTask ? (
                <p className="rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-100 ring-1 ring-amber-500/25">
                  <span className="font-medium">Owner task:</span> {insight.ownerTask}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">Joe's reasoning appears once the thread loads.</p>
          )}
        </Card>

        <Card title="Knowledge used" icon={BookOpen}>
          {insight && insight.knowledgeRefs.length ? (
            <ul className="space-y-1 text-xs">
              {insight.knowledgeRefs.map((ref) => (
                <li key={ref} className="rounded-md bg-white/[0.04] px-2 py-1 ring-1 ring-white/8">
                  {ref}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">
              No approved knowledge was needed for the last message. Joe never invents property facts.
            </p>
          )}
          {insight?.limitation ? (
            <p className="mt-2 text-[11px] text-muted-foreground">{insight.limitation}</p>
          ) : null}
        </Card>

        <Card title="Suggested reply" icon={Bot}>
          {insight?.reply ? (
            <>
              <p className="text-[11px] font-medium text-primary">{insight.replyLabel}</p>
              <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed">{insight.reply}</p>
              <p className="mt-2 text-[10px] text-muted-foreground">Tone: {insight.tone}</p>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">No draft for this turn.</p>
          )}
        </Card>

        <Card title="Rules in force" icon={ShieldCheck} className="lg:col-span-2">
          <ul className="grid gap-x-6 gap-y-1 text-[11px] text-muted-foreground lg:grid-cols-2">
            {GUARDRAILS.slice(0, 6).map((rule) => (
              <li key={rule.id} className="flex gap-2">
                <span className="w-32 shrink-0 truncate font-mono text-[10px] text-foreground/70" title={rule.id}>{rule.id}</span>
                <span>{rule.rule}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Execution log" icon={ListChecks}>
          {log.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No observations recorded for {conversation.lead.name.split(" ")[0]} yet.
            </p>
          ) : (
            <ol className="space-y-2">
              {log.map((row) => (
                <li key={row.id} className="rounded-lg bg-white/[0.03] px-2.5 py-2 text-xs ring-1 ring-white/8">
                  <p className="flex items-center justify-between gap-2">
                    <span className="font-medium">{row.decision}</span>
                    <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">{formatUkDateTime(row.at)}</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    intent {row.intent.replace(/_/g, " ")} · {row.state}
                    {row.handoffReason ? ` · handoff: ${row.handoffReason}` : ""}
                  </p>
                  {row.ruleIds.length ? (
                    <p className="mt-0.5 text-[10px] text-muted-foreground">rules {row.ruleIds.join(", ")}</p>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </div>
  );
}
