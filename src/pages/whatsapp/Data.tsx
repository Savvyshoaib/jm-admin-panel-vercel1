import { useRef, useState } from "react";
import { Link } from "wouter";
import { FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/admin/PageHeader";
import { InteraktPill } from "@/components/whatsapp/InteraktPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ApiError } from "@/lib/apiClient";
import {
  INTAKE_CADENCE,
  useIntakePolicy,
  type IntakeCadence,
} from "@/lib/whatsappCampaigns";
import {
  importWhatsAppLeads,
  type WhatsAppLeadImportResult,
} from "@/services/whatsappApi";

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError
    ? err.message
    : err instanceof Error
      ? err.message
      : fallback;
}

export function WhatsAppDataPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [consentSource, setConsentSource] = useState("Lead sheet");
  const [busyAction, setBusyAction] = useState<null | "preview" | "apply">(
    null,
  );
  const busy = busyAction != null;
  const [preview, setPreview] = useState<WhatsAppLeadImportResult | null>(null);
  const [policy, setPolicy] = useIntakePolicy();
  const cadence =
    INTAKE_CADENCE.find((row) => row.id === policy.cadence) ?? INTAKE_CADENCE[0]!;

  const runImport = async (dryRun: boolean) => {
    if (!file) {
      toast.error("Choose a .csv or .xlsx lead sheet first.");
      return;
    }
    setBusyAction(dryRun ? "preview" : "apply");
    try {
      const result = await importWhatsAppLeads(file, {
        dryRun,
        consentSource: consentSource.trim() || undefined,
      });
      setPreview(result);
      toast.success(result.message);
    } catch (err) {
      toast.error(
        errorMessage(
          err,
          dryRun ? "Unable to preview import." : "Unable to apply import.",
        ),
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Data"
        description="Upload a lead sheet on the agreed cadence. Preview first so the same person is not entered twice."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <InteraktPill />
          </div>
        }
      />

      <section className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
        <div>
          <p className="label-eyebrow">Lead sheet import</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Preview the sheet first, then confirm to apply. Preview never writes
            leads.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="wa-import-file">CSV / XLSX file</Label>
            <Input
              id="wa-import-file"
              ref={fileRef}
              type="file"
              accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="rounded-xl"
              disabled={busy}
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setPreview(null);
              }}
            />
            {file ? (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <FileSpreadsheet className="size-3.5" />
                {file.name}
              </p>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="wa-consent-source">Consent source (optional)</Label>
            <Input
              id="wa-consent-source"
              className="rounded-xl"
              value={consentSource}
              onChange={(e) => setConsentSource(e.target.value)}
              placeholder="Lead sheet"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            className="rounded-xl"
            disabled={busy || !file}
            onClick={() => void runImport(true)}
          >
            {busyAction === "preview" ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Upload className="size-3.5" />
            )}
            {busyAction === "preview" ? "Previewing…" : "Preview import"}
          </Button>
          <Button
            variant="outline"
            className="rounded-xl"
            disabled={busy || !file || !preview}
            onClick={() => void runImport(false)}
          >
            {busyAction === "apply" ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : null}
            {busyAction === "apply" ? "Applying…" : "Confirm apply"}
          </Button>
          <Button
            variant="ghost"
            className="rounded-xl"
            disabled={busy}
            onClick={() => {
              setFile(null);
              setPreview(null);
              if (fileRef.current) fileRef.current.value = "";
            }}
          >
            Clear
          </Button>
        </div>
      </section>

      <section className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
        <div>
          <p className="label-eyebrow">Who uploads, and how often</p>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            {cadence.detail} The owner is the person who runs the file. Holding
            a batch until the next run is what delays the first WhatsApp message.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="wa-intake-cadence">Batch frequency</Label>
            <Select
              value={policy.cadence}
              onValueChange={(value) =>
                setPolicy({ ...policy, cadence: value as IntakeCadence })
              }
            >
              <SelectTrigger id="wa-intake-cadence" className="rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {INTAKE_CADENCE.map((row) => (
                  <SelectItem key={row.id} value={row.id}>
                    {row.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="wa-intake-owner">Upload owner</Label>
            <Input
              id="wa-intake-owner"
              className="rounded-xl"
              value={policy.owner}
              placeholder="Name of the person who runs the sheet"
              onChange={(event) =>
                setPolicy({ ...policy, owner: event.target.value })
              }
            />
          </div>
        </div>
        <div className="space-y-2 text-sm text-muted-foreground">
          <p>
            Meta lead ads and the webinar registration form do not create leads
            in this admin. Someone still exports a file and uploads it here, which
            is a second entry of the same person.
          </p>
          <p>
            Connecting Meta or the registration source would create the lead once,
            with the campaign already on it. Until that intake exists, preview
            then apply is how a duplicate row is caught. Campaign tags are on{" "}
            <Link href="/whatsapp/campaigns" className="text-primary hover:underline">
              Campaigns
            </Link>
            .
          </p>
        </div>
      </section>

      {preview ? (
        <section className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="label-eyebrow">
                {preview.dryRun ? "Dry-run preview" : "Import applied"}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {preview.message}
              </p>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Created" value={preview.created} />
            <Stat label="Updated" value={preview.updated} />
            <Stat label="Skipped" value={preview.skipped} />
          </div>
          {preview.errors.length > 0 ? (
            <div className="space-y-2">
              <p className="text-sm font-medium text-destructive">Issues</p>
              <ul className="space-y-1 text-sm text-muted-foreground">
                {preview.errors.slice(0, 12).map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {preview.rows.length > 0 ? (
            <div className="overflow-x-auto rounded-xl ring-1 ring-white/8">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead className="border-b border-white/8 bg-white/3 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">Row</th>
                    <th className="px-3 py-2 font-medium">Name</th>
                    <th className="px-3 py-2 font-medium">Phone</th>
                    <th className="px-3 py-2 font-medium">Email</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.slice(0, 25).map((row, index) => (
                    <tr
                      key={`${String(row.id ?? row.phone ?? index)}-${index}`}
                      className="border-b border-white/6 last:border-0"
                    >
                      <td className="px-3 py-2 text-muted-foreground">
                        {index + 1}
                      </td>
                      <td className="px-3 py-2">
                        {String(row.name ?? row.fullName ?? "-")}
                      </td>
                      <td className="px-3 py-2">
                        {String(row.phone ?? row.phoneNumber ?? "-")}
                      </td>
                      <td className="px-3 py-2">
                        {String(row.email ?? "-")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              No row preview returned by the import API.
            </p>
          )}
        </section>
      ) : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-white/4 px-3 py-3 ring-1 ring-white/8">
      <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 font-serif text-2xl tabular-nums">{value}</p>
    </div>
  );
}
