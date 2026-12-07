// The ids the self-assessment block draws (moved from lookup.ts, slice 11 T033). Pure.

/**
 * The id of the block's own level-2 heading, made from the title (lower-case, punctuation dropped, spaces
 * to hyphens). The section's aria-labelledby names it.
 */
export function headingId(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, "")
    .replace(/\s/g, "-");
}

/**
 * The id of the block's content inside its collapsed `<details>` (FR-001a). Following a link to something
 * inside a closed `<details>` opens it, with JavaScript off too.
 */
export function assessmentContentId(title: string): string {
  return `${headingId(title)}-content`;
}
