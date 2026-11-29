/**
 * Print-document tokens.
 *
 * Print popups do not inherit the app's semantic CSS variables, so colors are
 * centralized here instead of scattered through generated HTML. These values
 * stay grayscale for reliable ink output.
 */
export const PRINT_THEME_CSS = `
  :root {
    --print-fg: #111827;
    --print-muted: #6b7280;
    --print-faint: #9ca3af;
    --print-border: #e5e7eb;
    --print-border-strong: #d1d5db;
    --print-surface: #f5f5f5;
    --print-paper: #ffffff;
  }
`;

export const PRINT_COLORS = {
  foreground: "var(--print-fg)",
  muted: "var(--print-muted)",
  faint: "var(--print-faint)",
  border: "var(--print-border)",
  borderStrong: "var(--print-border-strong)",
  surface: "var(--print-surface)",
  paper: "var(--print-paper)",
} as const;
