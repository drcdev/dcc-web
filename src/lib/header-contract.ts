// The header contract as one plain object, shared by the middleware and the tests. public/_headers carries
// the same rules for the static files Cloudflare's asset layer serves; tests/unit/site/header-contract.test.ts
// holds the two equal, byte for byte. Pure, with no Node imports and no Workers-only types, so the Worker
// bundle, `astro check` and the unit tests can all load it.

export type HeaderRules = Map<string, Map<string, string>>;

/**
 * Each rule of public/_headers in file order: the path or host pattern, then header name (as the file
 * writes it) to value. Three rules besides `/*` can reach an on-demand response: the question source, the
 * workers.dev host and `/_astro/*`, whose cache rule applies to a hit only (a miss keeps its own `no-store`).
 */
export const HEADER_RULES: Record<string, Record<string, string>> = {
  "/*": {
    "Content-Security-Policy": "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    "X-Frame-Options": "DENY",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  },
  "/_astro/*": {
    "Cache-Control": "public, max-age=31536000, immutable",
  },
  "/_astro/*.svg": {
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; font-src data:; sandbox",
  },
  "/writing/*/question-source.json": {
    "X-Robots-Tag": "noindex",
  },
  "https://:worker.:subdomain.workers.dev/*": {
    "X-Robots-Tag": "noindex",
  },
};

/** Header name (lowercase) → value for each rule, keyed by the rule's path or host pattern. */
export function headerRules(rules: Record<string, Record<string, string>> = HEADER_RULES): HeaderRules {
  return new Map(
    Object.entries(rules).map(([pattern, headers]) => [
      pattern,
      new Map(Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value])),
    ]),
  );
}

const escape = (s: string) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&");

// `*` is a splat; `:name` is a placeholder that stops at the next "/" (and, in a host, at ".").
function toRegExp(pattern: string, placeholder: string): RegExp {
  const source = pattern
    .split("*")
    .map((part) => escape(part).replace(/:[A-Za-z]\w*/g, placeholder))
    .join(".*");
  return new RegExp(`^${source}$`);
}

function matches(pattern: string, url: URL): boolean {
  const absolute = /^https?:\/\//.test(pattern);
  if (!absolute) return toRegExp(pattern, "[^/]+").test(url.pathname);
  const rest = pattern.replace(/^https?:\/\//, "");
  const slash = rest.indexOf("/");
  const hostPattern = slash === -1 ? rest : rest.slice(0, slash);
  const pathPattern = slash === -1 ? "/" : rest.slice(slash);
  return (
    pattern.startsWith(`${url.protocol}//`) &&
    toRegExp(hostPattern, "[^/.]+").test(url.host) &&
    toRegExp(pathPattern, "[^/]+").test(url.pathname)
  );
}

/**
 * The headers Cloudflare's `_headers` applies to a URL: rules matched in file order, and a header
 * set by two matching rules joined with ", ".
 */
export function headersFor(url: URL, rules: HeaderRules): Map<string, string> {
  const result = new Map<string, string>();
  for (const [pattern, headers] of rules) {
    if (!matches(pattern, url)) continue;
    for (const [name, value] of headers) {
      const existing = result.get(name);
      result.set(name, existing === undefined ? value : `${existing}, ${value}`);
    }
  }
  return result;
}

/**
 * Applies the contract to a server-rendered response: `content-security-policy` is appended, so a
 * policy the page already sent stays enforced beside the contract's; every other header is set,
 * so the contract wins, except `cache-control` on an error response, which keeps its own. Returns a copy when the response's headers are immutable.
 */
export function applyHeaderContract(response: Response, url: URL, rules: HeaderRules): Response {
  const apply = (headers: Headers) => {
    for (const [name, value] of headersFor(url, rules)) {
      if (name === "content-security-policy") headers.append(name, value);
      else if (name === "cache-control" && response.status >= 400) continue;
      else headers.set(name, value);
    }
  };
  try {
    apply(response.headers);
    return response;
  } catch {
    const copy = new Response(response.body, response);
    apply(copy.headers);
    return copy;
  }
}
