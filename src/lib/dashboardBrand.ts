/**
 * Joseph Mews dashboard palette.
 * Change these values to restyle the dashboard without hunting through components.
 *
 * Sourced from the investor app swatches:
 *   rgb(199, 164, 117) champagne — primary
 *   rgb(242, 236, 228) cream — secondary / text
 *   rgb(114, 184, 117) sage — positive movement
 *   rgb(184, 114, 82) terracotta — accent and declines
 *
 * Background stays the admin shell ink so the dashboard sits in the existing
 * navigation. Set `background` and `text` together if the canvas should change.
 * Headlines use New Spirit; everything else uses Sharp Sans (loaded globally).
 */
export const dashboardBrand = {
  primary: "#C7A475",
  secondary: "#F2ECE4",
  accent: "#B87252",
  positive: "#72B875",
  background: "#1D1D1F",
  card: "rgba(242, 236, 228, 0.045)",
  text: "#F2ECE4",
  muted: "rgba(242, 236, 228, 0.55)",
  border: "rgba(242, 236, 228, 0.10)",
  grid: "rgba(242, 236, 228, 0.08)",
  fontSans: '"Sharp Sans", -apple-system, BlinkMacSystemFont, sans-serif',
  fontSerif: '"New Spirit", Georgia, serif',
} as const;

export const dashboardBrandStyle = {
  "--jm-primary": dashboardBrand.primary,
  "--jm-secondary": dashboardBrand.secondary,
  "--jm-accent": dashboardBrand.accent,
  "--jm-positive": dashboardBrand.positive,
  "--jm-card": dashboardBrand.card,
  "--jm-text": dashboardBrand.text,
  "--jm-muted": dashboardBrand.muted,
  "--jm-border": dashboardBrand.border,
  "--jm-font": dashboardBrand.fontSans,
  color: dashboardBrand.text,
  fontFamily: dashboardBrand.fontSans,
} as const;
