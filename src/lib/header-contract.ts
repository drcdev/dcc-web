// The header contract in public/_headers, parsed so the site and the tests read it one way.
// Pure, with no Node imports and no Workers-only types, so the Worker bundle, `astro check` and
// the unit tests can all load it.

export type HeaderRules = Map<string, Map<string, string>>;

/** Header name (lowercase) → value for each rule, keyed by the rule's path or host pattern. */
export function parseHeaderRules(text: string): HeaderRules {
  const result: HeaderRules = new Map();
  let current: Map<string, string> | undefined;
  for (const line of text.split("\n")) {
    if (line.trim() === "" || line.trim().startsWith("#")) continue;
    if (!/^\s/.test(line)) {
      current = new Map();
      result.set(line.trim(), current);
      continue;
    }
    const colon = line.indexOf(":");
    current!.set(line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim());
  }
  return result;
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
 * so the contract wins. Returns a copy when the response's headers are immutable.
 */
export function applyHeaderContract(response: Response, url: URL, rules: HeaderRules): Response {
  const apply = (headers: Headers) => {
    for (const [name, value] of headersFor(url, rules)) {
      if (name === "content-security-policy") headers.append(name, value);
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
