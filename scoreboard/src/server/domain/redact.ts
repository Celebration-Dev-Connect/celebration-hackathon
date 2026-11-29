// Redacts credentials from public team logs (FR-020c, research R9). Logs are public on purpose, so
// this is a safety net, not a licence to print secrets.

const PATTERNS: [RegExp, string][] = [
  // postgres://user:password@host → postgres://***@host (also postgresql://)
  [/\b(postgres(?:ql)?):\/\/[^\s/@]+@/gi, "$1://***@"],
  // Common token shapes.
  [/\bsk-[A-Za-z0-9_-]{8,}/g, "***"],
  [/\bghp_[A-Za-z0-9]{20,}/g, "***"],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}/g, "***"],
  [/\bAKIA[0-9A-Z]{16}\b/g, "***"],
  [/\bxox[bp]-[A-Za-z0-9-]{10,}/g, "***"],
];

export function redact(line: string): string {
  return PATTERNS.reduce((text, [re, replacement]) => text.replace(re, replacement), line);
}
