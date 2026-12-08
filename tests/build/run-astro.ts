// Runs one Astro build() for the fixture-site harness in its own Node
// process (Vitest's module graph does not expose the "astro" package's Node API).
// Usage: node tests/build/run-astro.ts <site root>
// On failure prints the error as one JSON line on stdout and exits with 1.
import { build } from "astro";
import { fixtureCaches } from "../../scripts/build-fixture-site.ts";

const [root] = process.argv.slice(2);
try {
  // Each fixture site keeps its own Astro cache (content data store, image cache) and Vite
  // dependency cache, so parallel builds never read one another's files or race on deps_temp.
  // They sit beside the site, not in it: a build scans its root for class names
  // (scripts/build-fixture-site.ts fixtureCaches).
  const { cacheDir, vite } = fixtureCaches(root!);
  await build({ root, logLevel: "silent" as const, cacheDir, vite });
} catch (error) {
  const extra = error as Error & { hint?: string; loc?: { file?: string } };
  const text = [extra.message, extra.hint, extra.loc?.file].filter(Boolean).join("\n");
  console.log(JSON.stringify({ error: text }));
  process.exit(1);
}
