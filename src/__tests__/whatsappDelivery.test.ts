import { beforeEach, describe, expect, it } from "vitest";
import {
  DEMO_BRIEFING,
  DELIVERY_SEQUENCE,
  TEST_CASES,
  TEST_GROUPS,
  briefingText,
  buildRecommendation,
  decodeRecommendation,
  recommendationPath,
} from "@/lib/whatsappDelivery";

const sample = {
  name: "Amélie",
  properties: [
    {
      name: "Manchester waterfront",
      area: "Manchester",
      why: "Discussed on the call as a UK purchase, not a rental.",
      checkedFact: "",
    },
  ],
  nextStep: "consultation" as const,
  nextDetail: "Your consultant will suggest a time.",
  preparedBy: "Jordan Lee",
};

describe("recommendation links", () => {
  it("round-trips a personalised page, including a blank checked fact", () => {
    const built = buildRecommendation(sample);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const decoded = decodeRecommendation(built.token);
    expect(decoded?.name).toBe("Amélie");
    expect(decoded?.properties[0]?.checkedFact).toBe("");
    expect(decoded?.properties[0]?.why).toContain("not a rental");
    expect(recommendationPath(built.token)).toBe(`/r/${built.token}`);
  });

  it("gives each page its own link", () => {
    const first = buildRecommendation(sample);
    const second = buildRecommendation(sample);
    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(first.page.id).not.toBe(second.page.id);
    expect(first.token).not.toBe(second.token);
  });

  it("rejects a page with no property and a broken token", () => {
    const empty = buildRecommendation({ ...sample, properties: [] });
    expect(empty.ok).toBe(false);
    expect(decodeRecommendation("not-a-page")).toBeNull();
    expect(decodeRecommendation("")).toBeNull();
  });
});

describe("delivery plan", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("covers happy paths, open questions, handoffs, and customer outcomes", () => {
    const groups = new Set(TEST_CASES.map((test) => test.group));
    for (const group of TEST_GROUPS) expect(groups.has(group.id)).toBe(true);
    expect(new Set(TEST_CASES.map((test) => test.id)).size).toBe(TEST_CASES.length);
  });

  it("states limits, risks, and gaps, and leaves remaining work undated", () => {
    expect(briefingText()).toContain("Scope limitations");
    expect(briefingText()).toContain("Delivery risks");
    expect(briefingText()).toContain("Functional gaps");
    expect(DEMO_BRIEFING.some((item) => item.kind === "risk")).toBe(true);
    const remaining = DELIVERY_SEQUENCE.filter((phase) => phase.state === "Remaining");
    expect(remaining.length).toBeGreaterThan(0);
    for (const phase of remaining) {
      expect(phase.when).toBe("No date committed");
      expect(phase.dependsOn.length).toBeGreaterThan(10);
    }
  });
});
