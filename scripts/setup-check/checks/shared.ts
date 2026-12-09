// Shared helpers for per-item check implementations (scripts/setup-check/checks/*.ts).
// Keeps CheckResult construction, step/docs labelling and provider-error mapping
// consistent across items, per data-model.md "CheckResult" and FR-027/FR-028/FR-030.
import { ProviderAccessError } from "../types.ts";
import { redact } from "../redact.ts";
import { setupItems } from "../items.ts";
import type { CheckResult } from "../types.ts";

// The item count comes from the registry, so adding an item never leaves a stale "of N" label.
// items.ts imports the checks, which import this module; the registry is only read when a label
// is built (long after both modules have loaded), so the import cycle is safe.
export function stepLabel(order: number): string {
  return `Step ${order} of ${setupItems.length}`;
}

export function docsLink(): string {
  return "docs/operations.md#live-check";
}

export interface ItemLabel {
  id: string;
  order: number;
}

export function complete(item: ItemLabel, summary: string, details: string[] = []): CheckResult {
  return {
    id: item.id,
    status: "complete",
    summary,
    details,
    nextAction: null,
    step: stepLabel(item.order),
    docs: docsLink(),
    reason: null,
  };
}

export function missing(
  item: ItemLabel,
  summary: string,
  nextAction: string,
  details: string[] = [],
): CheckResult {
  return {
    id: item.id,
    status: "missing",
    summary,
    details,
    nextAction,
    step: stepLabel(item.order),
    docs: docsLink(),
    reason: null,
  };
}

export function pending(
  item: ItemLabel,
  summary: string,
  nextAction: string,
  details: string[] = [],
): CheckResult {
  return {
    id: item.id,
    status: "pending",
    summary,
    details,
    nextAction,
    step: stepLabel(item.order),
    docs: docsLink(),
    reason: null,
  };
}

export function couldNotCheck(
  item: ItemLabel,
  summary: string,
  reason: string,
  nextAction: string,
  details: string[] = [],
): CheckResult {
  return {
    id: item.id,
    status: "could-not-check",
    summary,
    details,
    nextAction,
    step: stepLabel(item.order),
    docs: docsLink(),
    reason,
  };
}

/** True when a caught error was thrown because the named credential is absent (never network/auth). */
export function isMissingCredentialReason(reason: string): boolean {
  return /not set in \.env/i.test(reason);
}

/**
 * Maps a thrown ProviderAccessError (or any other error) to a could-not-check
 * CheckResult, redacting the message first (defence in depth; providers
 * already redact known secret values before throwing). Re-throws anything
 * that is not an Error so a genuine bug is not swallowed as could-not-check.
 */
export function fromProviderError(item: ItemLabel, summary: string, err: unknown, nextAction: string): CheckResult {
  if (err instanceof ProviderAccessError) {
    return couldNotCheck(item, summary, redact(err.reason), nextAction);
  }
  if (err instanceof Error) {
    return couldNotCheck(item, summary, redact(err.message), nextAction);
  }
  throw err;
}
