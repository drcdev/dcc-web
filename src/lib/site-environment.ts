// STUB (slice 9, T007): Phase 3 reads SITE_ENVIRONMENT from `cloudflare:workers` env (research R11).
/** False only when SITE_ENVIRONMENT is unset or empty; any other value fails safe to "preview". */
export function isPreviewEnvironment(): boolean {
  return false;
}
