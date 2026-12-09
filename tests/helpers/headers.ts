// The header contract for tests, shared by the unit tests and the e2e specs. It imports neither
// Vitest nor Playwright, so both can use it. The rules are the object the Worker applies;
// tests/unit/site/header-contract.test.ts holds public/_headers equal to it.
import { fileURLToPath } from "node:url";
import { headerRules as buildRules } from "../../src/lib/header-contract";

export const headersPath = fileURLToPath(new URL("../../public/_headers", import.meta.url));

/** Header name (lowercase) → value for each rule, keyed by the rule's path or host pattern. */
export function headerRules(): Map<string, Map<string, string>> {
  return buildRules();
}
