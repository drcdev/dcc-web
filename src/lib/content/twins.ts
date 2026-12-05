// The check that no two files in a collection folder make one address. It reads the file system,
// so it is kept apart from addresses.ts, which the Worker imports (slice 8, research R10).
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { addressFromPath, DIRS, idFromPath } from "./addresses.ts";
import { contentError } from "./errors.ts";

/**
 * Throws when another file in the collection folder would make the same id as `entry` (for
 * example pages `x.mdx` and `x/index.mdx`). The files are named in
 * sorted order, so the message is the same whichever one is loaded first. Run from `generateId`,
 * which sees every file before Astro's own duplicate check does.
 * @param base absolute path of the collection folder
 * @param entry path of the file below it
 */
export function assertNoTwin(kind: "page", base: string, entry: string): void {
  const id = idFromPath(entry);
  // Pages and projects reject `.md` before this runs.
  const twin = [`${id}.mdx`, `${id}/index.mdx`].find((name) => name !== entry && existsSync(resolve(base, name)));
  if (!twin) return;
  const [a, b] = [entry, twin].sort();
  throw contentError(kind, [`${DIRS[kind]}/${a}`, `${DIRS[kind]}/${b}`], `both make the address ${addressFromPath(entry)}. Keep one of them.`);
}
