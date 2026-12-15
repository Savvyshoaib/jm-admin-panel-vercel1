import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

vi.mock("wouter", () => ({
  useParams: () => ({}),
  useLocation: () => ["/admin/properties/new", vi.fn()],
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ admin: { role: "super_admin" }, can: () => true }),
}));
vi.mock("@/store/hooks", () => ({
  useAppDispatch: () => () => ({ unwrap: () => Promise.resolve({}), catch: () => undefined, then: (a: () => void) => a?.() }),
  useAppSelector: (sel: (s: unknown) => unknown) =>
    sel({ properties: { items: [], units: {}, loading: false }, regions: { items: [] }, content: { items: [] }, investors: { items: [] }, developments: { items: [] } }),
}));
vi.mock("@/store/slices/propertiesSlice", () => ({ upsertProperty: vi.fn() }));
vi.mock("@/store/slices/developmentsSlice", () => ({ ensureDevelopments: vi.fn(() => () => {}) }));
vi.mock("@/store/slices/regionsSlice", () => ({ ensureRegions: vi.fn(() => () => {}) }));
vi.mock("@/store/slices/investorsSlice", () => ({ invalidateInvestors: vi.fn() }));
vi.mock("@/store/slices/contentSlice", () => ({ ensureContent: vi.fn(() => () => {}) }));
vi.mock("@/store/thunkUtils", () => ({ isThunkConditionError: () => false }));
vi.mock("@/services/api", () => ({
  applyInsightPresetToUnit: vi.fn(),
  assignPropertyToInvestor: vi.fn(),
  getDevelopment: vi.fn().mockResolvedValue({ development: null }),
  getProperty: vi.fn().mockResolvedValue({ property: null }),
  getPropertyInsightPreset: vi.fn().mockResolvedValue(null),
  removePropertyImages: vi.fn(),
  saveProperty: vi.fn(),
  syncDevelopmentFromProperty: vi.fn(),
}));


describe("PropertyForm decimal steps", () => {
  it("decimal money/rate inputs have step=any; integer fields do not", async () => {
    const mod = await import("@/pages/PropertyForm");
    const Component = mod.PropertyFormPage;
    const { container, unmount } = render(<Component />);
    const numeric = Array.from(container.querySelectorAll('input[type="number"]')) as HTMLInputElement[];
    // FormField renders <div.form-field><label/><div.form-control><input/></div></div>,
    // so the label is not in the input's nearest div: walk up to the first ancestor
    // that contains a label and use that label's text.
    const nearestLabel = (el: Element): string => {
      let node: Element | null = el.parentElement;
      for (let depth = 0; node && depth < 6; depth += 1, node = node.parentElement) {
        const lbl = node.querySelector("label, p, span");
        if (lbl?.textContent) return lbl.textContent;
      }
      return "";
    };
    const byLabel = (re: RegExp) =>
      numeric.find((i) => {
        const lbl = i.id ? container.querySelector(`label[for="${i.id}"]`)?.textContent : "";
        return re.test(`${i.name} ${i.id} ${lbl} ${nearestLabel(i)}`);
      });
    for (const re of [
      /occupancy/i, /purchase price/i, /current value|value/i, /rental|rent/i,
      /service charge/i, /ground rent/i, /management fee/i, /gross yield/i,
      /capital growth/i, /annual rental growth/i, /deposit/i, /reservation fee/i,
      /loan amount/i, /interest rate/i, /monthly payment/i, /ltv/i,
    ]) {
      const input = byLabel(re);
      expect(input, String(re)).toBeTruthy();
      expect(input!.step).toBe("any");
    }
    for (const re of [/bedroom/i, /bathroom/i, /no\. of units|unit count/i, /term/i]) {
      const input = byLabel(re);
      if (input) expect(input.step).not.toBe("any");
    }
    unmount();
  }, 20000);
});
