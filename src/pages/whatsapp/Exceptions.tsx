import { Link } from "wouter";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/admin/PageHeader";
import { EmptyState } from "@/components/admin/EmptyState";
import { Button } from "@/components/ui/button";
import { DemoDataBadge } from "@/components/whatsapp/DemoDataBadge";
import { InteraktPill } from "@/components/whatsapp/InteraktPill";
import {
  INTERAKT_CONNECTED,
  WORKER_NAME,
  getLeadById,
  workerExceptions,
} from "@/data/whatsappWorkerMock";
import { cn } from "@/lib/utils";

const kindLabel: Record<(typeof workerExceptions)[number]["kind"], string> = {
  owner_missing: "Owner missing",
  owner_ambiguous: "Owner ambiguous",
  owner_on_leave: "Owner on leave",
  invalid_link: "Invalid link",
  handoff_pending: "Handoff pending",
  handoff_failed: "Handoff failed",
  transfer_pending: "Transfer pending",
  transfer_failed: "Transfer failed",
  booking_awaiting: "Awaiting booking",
  opt_out: "Opt-out",
};

export function WhatsAppExceptionsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Routing & booking exceptions"
        description="Owner, booking-link, and handoff exception queue. Correction only when authorised — not a full CRM workflow."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DemoDataBadge />
            <span className="text-sm text-muted-foreground">{WORKER_NAME}</span>
            <InteraktPill connected={INTERAKT_CONNECTED} />
          </div>
        }
      />

      {workerExceptions.length === 0 ? (
        <EmptyState
          title="No open exceptions"
          description="Owner routing and booking issues will appear here."
        />
      ) : (
        <ul className="space-y-3">
          {workerExceptions.map((ex) => {
            const lead = getLeadById(ex.leadId);
            return (
              <li
                key={ex.id}
                className={cn(
                  "glass-panel flex flex-col gap-3 rounded-2xl p-4 ring-1 ring-white/8 sm:flex-row sm:items-start sm:justify-between",
                  !ex.authorisedCorrection && "opacity-90",
                )}
              >
                <div className="flex min-w-0 gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-destructive/15 text-destructive">
                    <AlertTriangle className="size-4" />
                  </span>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{ex.leadName}</p>
                      <span className="rounded-lg bg-white/5 px-2 py-0.5 text-[11px] ring-1 ring-white/10">
                        {kindLabel[ex.kind]}
                      </span>
                      {ex.authorisedCorrection ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-primary/10 px-2 py-0.5 text-[11px] text-primary ring-1 ring-primary/20">
                          <ShieldCheck className="size-3" />
                          Correction authorised
                        </span>
                      ) : (
                        <span className="rounded-lg bg-muted px-2 py-0.5 text-[11px] text-muted-foreground ring-1 ring-border">
                          No resume / correction
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">{ex.detail}</p>
                    <p className="text-xs text-muted-foreground">
                      Evidence: {ex.evidence}
                      {lead?.bookingState && lead.bookingState !== "none"
                        ? ` · Booking: ${lead.bookingState.replace(/_/g, " ")}`
                        : ""}
                      {lead?.handoffState && lead.handoffState !== "none"
                        ? ` · Handoff: ${lead.handoffState}`
                        : ""}
                    </p>
                  </div>
                </div>
                <Button size="sm" className="rounded-xl shrink-0" asChild>
                  <Link href={`/whatsapp/leads/${ex.leadId}`}>
                    {ex.authorisedCorrection
                      ? "Open correction route"
                      : "View lead"}
                  </Link>
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
