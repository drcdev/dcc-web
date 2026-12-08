// The address reference for the posts switch (spec 054, FR-025). `capture` records how every public
// address answers while production still serves posts from files; `compare` checks the same addresses
// after the switch. Pure: every request goes through the injected fetcher, which must never follow
// redirects and must send no credential. Only public GET requests are made.
import { parseSitemap, type FetchResult } from "./crawl.ts";

export const REFERENCE_FILES = { index: "sitemap-index.xml", answers: "answers-before.tsv" } as const;
export const DEFAULT_SITEMAP = "/sitemap-index.xml";
/** The three sitemap addresses production served before slice 9; each now forwards to /sitemap.xml. */
const OLD_SITEMAP_ADDRESSES = ["/sitemap-index.xml", "/sitemap-0.xml", "/sitemap-writing.xml"];
export const SAMPLE_POST = "/writing/sample-everything/";
/** Addresses in the reference besides the sitemaps and the redirect rules. */
const EXTRA_ADDRESSES = ["/writing/rss.xml", "/sitemap-index.xml", "/robots.txt", SAMPLE_POST];
const HEADER = "address\tstatus\tlocation\tkind";

type Fetcher = (url: string) => Promise<FetchResult>;
type Sleep = (ms: number) => Promise<void>;

export interface Answer {
  address: string;
  status: number;
  /** Empty when the answer is not a redirect. */
  location: string;
  /** Recorded for a 200 only; empty otherwise. */
  kind: string;
}

export interface CaptureResult {
  /** File name to content: the index, each child sitemap by its own name, and the answers. */
  files: Record<string, string>;
  rows: Answer[];
  problems: string[];
}

export interface Mismatch {
  address: string;
  field: "status" | "location" | "kind" | "body";
  before: string;
  after: string;
}

export interface CompareResult {
  ok: boolean;
  checked: number;
  mismatches: Mismatch[];
  /** Faults in the reference itself. */
  problems: string[];
}

/** The source address of every rule in a Cloudflare `_redirects` file. */
export function parseRedirectSources(text: string): string[] {
  const sources: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) continue;
    sources.push(trimmed.split(/\s+/)[0]!);
  }
  return sources;
}

function pathOf(location: string, base: string): string | null {
  try {
    const url = new URL(location, base);
    return `${url.pathname}${url.search}`;
  } catch {
    return null;
  }
}

function headerValue(result: FetchResult, name: string): string {
  for (const [key, value] of Object.entries(result.headers)) {
    if (key.toLowerCase() === name) return value;
  }
  return "";
}

/** The kind of content a 200 response holds: page, feed, sitemap, text, xml or other. */
export function contentKind(result: FetchResult): string {
  const type = headerValue(result, "content-type").toLowerCase();
  if (type.includes("text/html")) return "page";
  if (type.includes("xml")) {
    if (/<rss\b/i.test(result.body)) return "feed";
    if (/<(sitemapindex|urlset)\b/i.test(result.body)) return "sitemap";
    return "xml";
  }
  if (type.includes("text/plain")) return "text";
  return "other";
}

async function answerFor(base: string, address: string, fetcher: Fetcher, sleep: Sleep): Promise<{ answer: Answer; res: FetchResult } | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetcher(`${base}${address}`);
      const location = res.status >= 300 && res.status < 400 && res.location ? (pathOf(res.location, base) ?? res.location) : "";
      return { answer: { address, status: res.status, location, kind: res.status === 200 ? contentKind(res) : "" }, res };
    } catch {
      if (attempt === 0) await sleep(1000);
    }
  }
  return null;
}

async function mapPool<T, R>(items: T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await work(items[i]!);
      }
    }),
  );
  return out;
}

export interface CaptureOptions {
  /** Origin to request, e.g. https://www.example.org. */
  base: string;
  /** The text of the redirect file (the copy from origin/main once public/_redirects is deleted). Unused when `redirectSources` is given. */
  redirects?: string;
  /** The redirect sources taken from `src/config/redirects.ts`, in place of a file (slice 11, `--redirects-config`). */
  redirectSources?: string[];
  /** The sitemap address to read. Default `/sitemap-index.xml`; `/sitemap.xml` is the single sitemap production serves now. */
  sitemap?: string;
  fetcher: Fetcher;
  sleep?: Sleep;
}

export async function capture(options: CaptureOptions): Promise<CaptureResult> {
  const base = new URL(options.base).origin;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const files: Record<string, string> = {};
  const problems: string[] = [];

  const sitemap = options.sitemap ?? DEFAULT_SITEMAP;
  const single = sitemap !== DEFAULT_SITEMAP;
  const redirectSources = options.redirectSources ?? parseRedirectSources(options.redirects ?? "");
  // The fixed extras. With a single sitemap the address itself and the three old sitemap addresses are added.
  const extras = single ? [...new Set([sitemap, ...OLD_SITEMAP_ADDRESSES, "/writing/rss.xml", SAMPLE_POST, "/robots.txt"])] : EXTRA_ADDRESSES;

  const index = await answerFor(base, sitemap, options.fetcher, sleep);
  if (!index || index.res.status !== 200) {
    throw new Error(`${sitemap} did not answer 200 (${index ? index.res.status : "unreachable"}); nothing was recorded.`);
  }
  files[single ? sitemap.split("/").pop() || sitemap : REFERENCE_FILES.index] = index.res.body;

  const addresses: string[] = [];
  const children = parseSitemap(index.res.body);
  const isIndex = /<sitemapindex\b/i.test(index.res.body);
  const sitemaps = isIndex ? children : [];
  for (const loc of sitemaps) {
    const path = pathOf(loc, base);
    if (!path) {
      problems.push(`${loc} is not a valid address`);
      continue;
    }
    const child = await answerFor(base, path, options.fetcher, sleep);
    if (!child || child.res.status !== 200) {
      problems.push(`child sitemap ${path} did not answer 200`);
      continue;
    }
    files[path.split("/").pop() || path] = child.res.body;
    for (const pageLoc of parseSitemap(child.res.body)) {
      const p = pathOf(pageLoc, base);
      if (p) addresses.push(p);
      else problems.push(`${pageLoc} is not a valid address`);
    }
  }
  if (!isIndex) for (const loc of children) addresses.push(pathOf(loc, base) ?? loc);

  addresses.push(...redirectSources, ...extras);
  const unique = [...new Set(addresses)];

  const answered = await mapPool(unique, 4, (address) => answerFor(base, address, options.fetcher, sleep));
  const rows: Answer[] = [];
  answered.forEach((entry, i) => {
    const address = unique[i]!;
    if (!entry) {
      problems.push(`${address} could not be reached`);
      return;
    }
    rows.push(entry.answer);
    const { status } = entry.answer;
    const listedInSitemap = !extras.includes(address) && !redirectSources.includes(address);
    if (listedInSitemap && status !== 200) problems.push(`${address} is in a sitemap but answered ${status}`);
  });
  files[REFERENCE_FILES.answers] = [HEADER, ...rows.map((r) => [r.address, r.status, r.location, r.kind].join("\t"))].join("\n") + "\n";
  return { files, rows, problems };
}

/** Reads `answers-before.tsv`. An empty field stays an empty string. */
export function parseAnswers(tsv: string): Answer[] {
  const rows: Answer[] = [];
  for (const line of tsv.split(/\r?\n/)) {
    if (line === "" || line === HEADER) continue;
    const [address = "", status = "", location = "", kind = ""] = line.split("\t");
    rows.push({ address, status: Number(status), location, kind });
  }
  return rows;
}

/**
 * The differences `compare` may be told to accept, by name (specs/055, FR-021, GA2). Each is a closed list, not
 * a loosening: anything outside it still fails.
 * - `sitemap-move`: the three old sitemap addresses forward 301 to /sitemap.xml, and robots.txt names it.
 */
export const ACCEPTANCES = ["sitemap-move"] as const;
const OLD_SITEMAPS = ["/sitemap-index.xml", "/sitemap-0.xml", "/sitemap-writing.xml"];
const NEW_SITEMAP = "/sitemap.xml";

/** Whether a robots.txt body names the new sitemap, and no other. */
function robotsNamesNewSitemap(body: string, base: string): boolean {
  const lines = body.split(/\r?\n/).flatMap((line) => {
    const match = /^\s*sitemap:\s*(\S+)\s*$/i.exec(line);
    return match ? [match[1]!] : [];
  });
  return lines.length === 1 && pathOf(lines[0]!, base) === NEW_SITEMAP;
}

export interface CompareOptions {
  base: string;
  /** Names from ACCEPTANCES. An unknown name is refused. */
  accept?: readonly string[];
  /** The text of `answers-before.tsv`. */
  answers: string;
  fetcher: Fetcher;
  sleep?: Sleep;
}

export async function compare(options: CompareOptions): Promise<CompareResult> {
  const base = new URL(options.base).origin;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const accepted = new Set(options.accept ?? []);
  for (const name of accepted) {
    if (!(ACCEPTANCES as readonly string[]).includes(name)) throw new Error(`Unknown acceptance "${name}"; known: ${ACCEPTANCES.join(", ")}.`);
  }
  const sitemapMove = accepted.has("sitemap-move");
  const before = parseAnswers(options.answers).map((row): Answer =>
    sitemapMove && OLD_SITEMAPS.includes(row.address) && row.status === 200
      ? { ...row, status: 301, location: NEW_SITEMAP, kind: "" }
      : row,
  );
  const problems: string[] = [];
  const mismatches: Mismatch[] = [];

  for (const required of EXTRA_ADDRESSES) {
    if (!before.some((r) => r.address === required)) problems.push(`the reference has no answer for ${required}`);
  }
  const sample = before.find((r) => r.address === SAMPLE_POST);
  if (sample && sample.status !== 404) {
    problems.push(`the reference records ${SAMPLE_POST} as ${sample.status}; the sample post must be recorded as 404`);
  }

  const after = await mapPool(before, 4, (row) => answerFor(base, row.address, options.fetcher, sleep));
  before.forEach((row, i) => {
    const got = after[i];
    if (!got) {
      mismatches.push({ address: row.address, field: "status", before: String(row.status), after: "unreachable" });
      return;
    }
    const now = got.answer;
    if (now.status !== row.status) {
      mismatches.push({ address: row.address, field: "status", before: String(row.status), after: String(now.status) });
      return;
    }
    const wasLocation = row.location ? (pathOf(row.location, base) ?? row.location) : "";
    if (now.location !== wasLocation) {
      mismatches.push({ address: row.address, field: "location", before: row.location, after: now.location });
    }
    if (now.kind !== row.kind) {
      mismatches.push({ address: row.address, field: "kind", before: row.kind, after: now.kind });
    }
    if (sitemapMove && row.address === "/robots.txt" && now.status === 200 && !robotsNamesNewSitemap(got.res.body, base)) {
      mismatches.push({ address: row.address, field: "body", before: "a sitemap line", after: `not ${NEW_SITEMAP}` });
    }
  });
  return { ok: mismatches.length === 0 && problems.length === 0, checked: before.length, mismatches, problems };
}

/** One plain line per mismatch or reference fault, then a summary line. */
export function formatComparison(result: CompareResult): string[] {
  const lines = [
    ...result.mismatches.map((m) => `${m.address}  ${m.field} was "${m.before}", now "${m.after}"`),
    ...result.problems,
  ];
  const faults = result.problems.length > 0 ? `, ${result.problems.length} reference problem${result.problems.length === 1 ? "" : "s"}` : "";
  lines.push(
    result.ok
      ? `All ${result.checked} addresses answer as before.`
      : `${result.checked} addresses checked, ${result.mismatches.length} mismatch${result.mismatches.length === 1 ? "" : "es"}${faults}.`,
  );
  return lines;
}
