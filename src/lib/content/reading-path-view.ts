// The pure view of the home page's reading paths (slice 11, FR-006; data-model.md section 3, lost rules 26 to 28).
// It holds no query: src/lib/cms/reading-paths.ts reads the entries and resolves the named posts and
// projects, and passes them in, so these functions need no EmDash runtime.
import { MAX_PATHS } from "../content-model.ts";

export type ItemKind = "post" | "project";

export interface ResolvedItem {
  kind: ItemKind;
  title: string;
  href: string;
  minutesRead: number;
}

export interface ResolvedPath {
  id: string;
  title: string;
  description: string;
  items: ResolvedItem[];
}

/** A reading-path entry as the reader hands it over: the slug as `id`, the stored fields beside it. */
export interface PathEntry {
  id: string;
  title: string;
  description: string;
  position?: number | null;
  items: ReadonlyArray<{ kind: string; entry: string }>;
}

interface Visible {
  title: string;
  href: string;
  minutesRead: number;
}

/** A position that is not a whole number sorts after every whole one. */
const rank = (position: number | null | undefined): number => (typeof position === "number" && Number.isInteger(position) ? position : Number.POSITIVE_INFINITY);

/**
 * The paths the home page shows: sorted by position, then title, then slug; items in the order named, with
 * any item that is not in `visible` (missing, draft, looping or of an unknown kind) left out, an address
 * shown once per path, and any path left empty dropped before the cut at four.
 */
export function resolveReadingPaths(
  entries: readonly PathEntry[],
  visible: { posts: ReadonlyMap<string, Visible>; projects: ReadonlyMap<string, Visible> },
): ResolvedPath[] {
  return [...entries]
    .sort((a, b) => {
      const byPosition = rank(a.position) === rank(b.position) ? 0 : rank(a.position) < rank(b.position) ? -1 : 1;
      return byPosition || a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
    })
    .map((entry): ResolvedPath => {
      const shown = new Set<string>();
      const items = entry.items.flatMap((item): ResolvedItem[] => {
        if (item.kind !== "post" && item.kind !== "project") return [];
        const found = (item.kind === "post" ? visible.posts : visible.projects).get(item.entry);
        if (!found || shown.has(found.href)) return [];
        shown.add(found.href);
        return [{ kind: item.kind, title: found.title, href: found.href, minutesRead: found.minutesRead }];
      });
      return { id: entry.id, title: entry.title, description: entry.description, items };
    })
    .filter((path) => path.items.length > 0)
    .slice(0, MAX_PATHS);
}
