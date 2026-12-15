import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

vi.stubEnv("VITE_API_BASE_URL", "https://api.test");
vi.stubEnv("VITE_USE_API_PROXY", "false");
vi.stubEnv("VITE_USE_MOCK_DATA", "false");

class RO {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal("ResizeObserver", RO);
if (!("scrollIntoView" in Element.prototype)) {
  (Element.prototype as { scrollIntoView?: () => void }).scrollIntoView = () => {};
}
