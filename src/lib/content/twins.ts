// The check that no two files in a collection folder make one address. It reads the file system,
// so it is kept apart from addresses.ts, which the Worker imports (slice 8, research R10).
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { addressFromPath, DIRS, idFromPath, postHref, slugFromPostPath } from "./addresses.ts";
import { contentError } from "./errors.ts";

/**
 * Throws when another file in the collection folder would make the same id as `entry` (for
 * example posts `x.md` and `x.mdx`, or pages `x.mdx` and `x/index.mdx`). The files are named in
 * sorted order, so the message is the same whichever one is loaded first. Run from `generateId`,
 * which sees every file before Astro's own duplicate check does.
 * @param base absolute path of the collection folder
 * @param entry path of the file below it
 */
export function assertNoTwin(kind: "page" | "post", base: string, entry: string): void {
  const id = kind === "page" ? idFromPath(entry) : slugFromPostPath(entry);
  // Pages and projects reject `.md` before this runs; posts reject it later, at build.
  const names = kind === "page" ? [`${id}.mdx`, `${id}/index.mdx`] : [`${id}.md`, `${id}.mdx`];
  const twin = names.find((name) => name !== entry && existsSync(resolve(base, name)));
  if (!twin) return;
  const what = kind === "page" ? `address ${addressFromPath(entry)}` : `address ${postHref(id)}`;
  const [a, b] = [entry, twin].sort();
  throw contentError(kind, [`${DIRS[kind]}/${a}`, `${DIRS[kind]}/${b}`], `both make the ${what}. Keep one of them.`);
}
