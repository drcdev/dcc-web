// Parser for public/_headers, shared by the unit test and the e2e spec. It imports neither
// Vitest nor Playwright, so both can use it.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseHeaderRules } from "../../src/lib/header-contract";

export const headersPath = fileURLToPath(new URL("../../public/_headers", import.meta.url));

/** Header name (lowercase) → value for each rule, keyed by the rule's path or host pattern. */
export function headerRules(): Map<string, Map<string, string>> {
  return parseHeaderRules(readFileSync(headersPath, "utf-8"));
}
