import { useMemo, useState } from "react";
import { Link } from "wouter";
import { toast } from "sonner";
import { PageHeader } from "@/components/admin/PageHeader";
import { RecommendationTemplate } from "@/components/whatsapp/RecommendationTemplate";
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
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import {
  DEMO_BRIEFING,
  DELIVERY_SEQUENCE,
  NEXT_STEPS,
  TEST_CASES,
  TEST_GROUPS,
  briefingText,
  buildRecommendation,
  decodeRecommendation,
  recommendationPath,
  rememberRecommendation,
  useRecommendationLinks,
  useTestResults,
  type NextStep,
  type RecommendationProperty,
  type TestResult,
} from "@/lib/whatsappDelivery";
import { formatUkDateTime } from "@/lib/whatsappOps";
import { cn } from "@/lib/utils";

function readForName(): string {
  try {
    return new URLSearchParams(window.location.search).get("for")?.trim() ?? "";
  } catch {
    return "";
  }
}

function blankProperty(): RecommendationProperty {
  return { name: "", area: "", why: "", checkedFact: "" };
}

async function copyText(value: string, success: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(success);
  } catch {
    toast.error("Could not copy. Select the link and copy it.");
  }
}

export function WhatsAppDeliveryPage() {
  const { can } = useAuth();
  const canEdit = can("edit", "whatsapp_worker");
  const [results, setResult] = useTestResults();
  const links = useRecommendationLinks();
  const [name, setName] = useState(readForName);
  const [preparedBy, setPreparedBy] = useState("");
  const [nextStep, setNextStep] = useState<NextStep>("consultation");
  const [nextDetail, setNextDetail] = useState("");
  const [properties, setProperties] = useState<RecommendationProperty[]>([
    blankProperty(),
  ]);
  const [previewToken, setPreviewToken] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState("");

  const counts = useMemo(() => {
    let pass = 0;
    let gap = 0;
    for (const test of TEST_CASES) {
      if (results[test.id] === "pass") pass += 1;
      else if (results[test.id] === "gap") gap += 1;
    }
    return { pass, gap, open: TEST_CASES.length - pass - gap };
  }, [results]);

  const preview = previewToken ? decodeRecommendation(previewToken) : null;

  const updateProperty = (
    index: number,
    key: keyof RecommendationProperty,
    value: string,
  ) => {
    setProperties((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, [key]: value } : row,
      ),
    );
  };

  const mark = (id: string, result: TestResult) => {
    setResult(id, results[id] === result ? null : result);
  };

  const publish = (remember: boolean) => {
    const built = buildRecommendation({
      name,
      properties,
      nextStep,
      nextDetail,
      preparedBy,
    });
    if (!built.ok) {
      toast.error(built.error);
      return;
    }
    if (remember) {
      rememberRecommendation({
        id: built.page.id,
        name: built.page.name,
        createdAt: new Date().toISOString(),
        token: built.token,
      });
      const url = `${window.location.origin}${recommendationPath(built.token)}`;
      setShareUrl(url);
      void copyText(url, "Link copied. Send it yourself after the call.");
    }
    setPreviewToken(built.token);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Delivery"
        description="Read the limits before a client demonstration, rehearse the outcomes, and build a recommendation link only after the call."
      />

      <section className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="label-eyebrow">Before a demonstration</p>
            <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
              Say these limits, risks, and gaps before the client sees the
              product. The rehearsal ticks below record what a person observed.
              They do not run Joe.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="rounded-xl"
            onClick={() =>
              void copyText(briefingText(), "Briefing copied.")
            }
          >
            Copy briefing
          </Button>
        </div>
        {(
          [
            ["limitation", "Scope limitations"],
            ["risk", "Delivery risks"],
            ["gap", "Functional gaps"],
          ] as const
        ).map(([kind, label]) => (
          <div key={kind} className="space-y-2">
            <h2 className="text-sm font-medium">{label}</h2>
            <ul className="grid gap-2 lg:grid-cols-2">
              {DEMO_BRIEFING.filter((item) => item.kind === kind).map((item) => (
                <li
                  key={item.id}
                  className="rounded-xl bg-white/[0.03] px-3 py-2 ring-1 ring-white/8"
                >
                  <p className="text-sm font-medium">{item.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{item.detail}</p>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
        <div>
          <p className="label-eyebrow">Test plan</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {counts.pass} passed · {counts.gap} gaps · {counts.open} not run.
            Pass means the screen matched the expected line. Gap means it did not.
          </p>
        </div>
        {TEST_GROUPS.map((group) => (
          <div key={group.id} className="space-y-2">
            <h2 className="font-serif text-lg font-medium">{group.label}</h2>
            <ul className="space-y-2">
              {TEST_CASES.filter((test) => test.group === group.id).map((test) => {
                const result = results[test.id];
                return (
                  <li
                    key={test.id}
                    className="rounded-xl bg-white/[0.03] px-3 py-3 ring-1 ring-white/8"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{test.title}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{test.steps}</p>
                        <p className="mt-1 text-xs">{test.expect}</p>
                        <Link
                          href={test.href}
                          className="mt-1 inline-block text-xs text-primary hover:underline"
                        >
                          Open the screen
                        </Link>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant={result === "pass" ? "default" : "outline"}
                          className="rounded-xl"
                          disabled={!canEdit}
                          aria-pressed={result === "pass"}
                          onClick={() => mark(test.id, "pass")}
                        >
                          Pass
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={result === "gap" ? "default" : "outline"}
                          className={cn(
                            "rounded-xl",
                            result === "gap" && "bg-destructive text-destructive-foreground",
                          )}
                          disabled={!canEdit}
                          aria-pressed={result === "gap"}
                          onClick={() => mark(test.id, "gap")}
                        >
                          Gap
                        </Button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        {!canEdit ? (
          <p className="text-sm text-muted-foreground">
            Viewers can read the plan. An agent or super admin records the result.
          </p>
        ) : null}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="font-serif text-lg font-medium">Delivery sequence</h2>
          <p className="text-sm text-muted-foreground">
            Remaining work has no calendar date. Each item waits on the dependency
            named on it.
          </p>
        </div>
        <ol className="space-y-3">
          {DELIVERY_SEQUENCE.map((phase, index) => (
            <li
              key={phase.id}
              className="glass-panel rounded-2xl p-4 ring-1 ring-white/8"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-serif text-lg font-medium">
                  {index + 1}. {phase.label}
                </h3>
                <p className="text-xs text-muted-foreground">{phase.when}</p>
              </div>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-sm">
                {phase.scope.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted-foreground">
                Depends on: {phase.dependsOn}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
        <div>
          <p className="label-eyebrow">Recommendation page</p>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            After the call, type the properties you discussed. The link uses the
            fixed Joseph Mews template. It is not created by Joe, and a figure
            is included only when you type one you have checked. Anyone with the
            link can open the page.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="rec-name">Customer first name</Label>
            <Input
              id="rec-name"
              className="rounded-xl"
              value={name}
              disabled={!canEdit}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="rec-by">Prepared by</Label>
            <Input
              id="rec-by"
              className="rounded-xl"
              value={preparedBy}
              disabled={!canEdit}
              placeholder="Consultant name"
              onChange={(event) => setPreparedBy(event.target.value)}
            />
          </div>
        </div>
        {properties.map((property, index) => (
          <div
            key={index}
            className="grid gap-3 rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/8 md:grid-cols-2"
          >
            <div className="space-y-2">
              <Label htmlFor={`rec-property-${index}`}>Property {index + 1}</Label>
              <Input
                id={`rec-property-${index}`}
                className="rounded-xl"
                value={property.name}
                disabled={!canEdit}
                onChange={(event) => updateProperty(index, "name", event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`rec-area-${index}`}>Area</Label>
              <Input
                id={`rec-area-${index}`}
                className="rounded-xl"
                value={property.area}
                disabled={!canEdit}
                onChange={(event) => updateProperty(index, "area", event.target.value)}
              />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor={`rec-why-${index}`}>Why it came up on the call</Label>
              <Textarea
                id={`rec-why-${index}`}
                className="min-h-20 rounded-xl"
                value={property.why}
                disabled={!canEdit}
                onChange={(event) => updateProperty(index, "why", event.target.value)}
              />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor={`rec-fact-${index}`}>Checked fact</Label>
              <Input
                id={`rec-fact-${index}`}
                className="rounded-xl"
                value={property.checkedFact}
                disabled={!canEdit}
                placeholder="Leave blank unless you checked this figure"
                onChange={(event) =>
                  updateProperty(index, "checkedFact", event.target.value)
                }
              />
            </div>
          </div>
        ))}
        {canEdit && properties.length < 3 ? (
          <Button
            type="button"
            variant="outline"
            className="rounded-xl"
            onClick={() => setProperties((current) => [...current, blankProperty()])}
          >
            Add another property
          </Button>
        ) : null}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="rec-next">Next step</Label>
            <Select
              value={nextStep}
              disabled={!canEdit}
              onValueChange={(value) => setNextStep(value as NextStep)}
            >
              <SelectTrigger id="rec-next" className="rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {NEXT_STEPS.map((step) => (
                  <SelectItem key={step.id} value={step.id}>
                    {step.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="rec-next-detail">Note for that step</Label>
            <Input
              id="rec-next-detail"
              className="rounded-xl"
              value={nextDetail}
              disabled={!canEdit}
              onChange={(event) => setNextDetail(event.target.value)}
            />
          </div>
        </div>
        {canEdit ? (
          <div className="flex flex-wrap gap-2">
            <Button className="rounded-xl" onClick={() => publish(true)}>
              Create link and copy
            </Button>
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => publish(false)}
            >
              Preview template
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            An agent or super admin creates the customer link.
          </p>
        )}
        {shareUrl ? (
          <p className="break-all text-xs text-muted-foreground">
            Latest link: {shareUrl}
          </p>
        ) : null}
        {links.length > 0 ? (
          <ul className="space-y-2">
            {links.map((link) => {
              const url = `${window.location.origin}${recommendationPath(link.token)}`;
              return (
                <li
                  key={link.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/[0.03] px-3 py-2 ring-1 ring-white/8"
                >
                  <div>
                    <p className="text-sm font-medium">{link.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {formatUkDateTime(link.createdAt)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-xl"
                      onClick={() => void copyText(url, "Link copied.")}
                    >
                      Copy
                    </Button>
                    <Button variant="outline" size="sm" className="rounded-xl" asChild>
                      <a href={url} target="_blank" rel="noreferrer">
                        Open
                      </a>
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
      </section>

      {preview ? (
        <section className="overflow-hidden rounded-2xl ring-1 ring-white/10">
          <RecommendationTemplate page={preview} />
        </section>
      ) : null}
    </div>
  );
}
