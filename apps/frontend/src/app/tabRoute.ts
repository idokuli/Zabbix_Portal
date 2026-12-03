// Tabbed pages now live at path-based URLs (/reports/availability), not ?tab= query strings.
// The active tab is the last path segment; an unknown segment falls back to the first tab.
export const lastSegment = (pathname: string | null): string =>
  (pathname ?? "").split("/").filter(Boolean).pop() ?? "";

export const tabIndex = (slugs: readonly string[], pathname: string | null): number =>
  Math.max(0, slugs.indexOf(lastSegment(pathname)));
