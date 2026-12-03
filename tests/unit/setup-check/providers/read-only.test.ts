import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const providersDir = fileURLToPath(new URL("../../../../scripts/setup-check/providers/", import.meta.url));

function read(file: string): string {
  return readFileSync(`${providersDir}${file}`, "utf-8");
}

describe("providers/github.ts is read-only (FR-004)", () => {
  const source = read("github.ts");

  it("never constructs a gh api call using a mutating flag", () => {
    const forbidden = ["-X", "--method", "-f", "-F", "--field", "--raw-field", "--input"];
    for (const flag of forbidden) {
      expect(source, `github.ts must never pass ${flag} to gh api`).not.toContain(`"${flag}"`);
      expect(source, `github.ts must never pass ${flag} to gh api`).not.toContain(`'${flag}'`);
    }
  });

  it("only calls gh with the api subcommand", () => {
    const execCalls = [...source.matchAll(/execFile\(\s*"gh"/g)];
    expect(execCalls.length).toBeGreaterThan(0);
    expect(source).toMatch(/\["api",/);
  });
});

describe("providers/cloudflare.ts exposes only read (list/get/verify) SDK methods (FR-004)", () => {
  const source = read("cloudflare.ts");
  const mutatingVerbs = ["create", "update", "delete", "edit", "patch", "put", "post", "replace"];

  it("never calls a mutating Cloudflare SDK method", () => {
    for (const verb of mutatingVerbs) {
      const pattern = new RegExp(`client\\.[a-zA-Z0-9_.]*\\.${verb}\\(`);
      expect(source, `cloudflare.ts must never call .${verb}(...)`).not.toMatch(pattern);
    }
  });

  it("only calls list, get or verify SDK methods", () => {
    const calls = [...source.matchAll(/client\.[a-zA-Z0-9_.]+\.(\w+)\(/g)].map((m) => m[1]);
    expect(calls.length).toBeGreaterThan(0);
    for (const method of calls) {
      // `query` is only the D1 read endpoint; its SQL is the one fixed SELECT constant (see below).
      expect(["list", "get", "verify", "query"], `unexpected SDK method .${method}(...)`).toContain(method);
    }
  });

  it("only sends a fixed set of SELECT constants to the D1 query endpoint (S2)", () => {
    const queries = [...source.matchAll(/database\.query\(([^)]*)\)/g)];
    expect(queries.length).toBeGreaterThan(0);
    // The query call takes a bare constant or a `sql` parameter that only fixed constants reach.
    for (const q of queries) expect(q[1]).toMatch(/sql(: [A-Z_]+_SQL)?\b/);
    const constants = [...source.matchAll(/export const ([A-Z_]+_SQL)\s*=\s*"([^"]*)"/g)];
    expect(constants.map((c) => c[1])).toEqual(["APPLIED_MIGRATIONS_SQL", "EMDASH_SETUP_SQL", "EMDASH_USERS_SQL"]);
    for (const [, name, sql] of constants) {
      expect(sql, `${name} must be a SELECT`).toMatch(/^SELECT /);
      expect(sql, `${name} must not name an email column`).not.toMatch(/email/i);
    }
    // Every value reaching the endpoint is one of those constants, never built from a parameter.
    const sent = [...source.matchAll(/sql:\s*([A-Za-z_]+)/g)].map((m) => m[1]);
    expect(sent.length).toBeGreaterThan(0);
    for (const name of sent) expect(constants.map((c) => c[1]), `sql: ${name}`).toContain(name);
    expect(source).not.toMatch(/sql:\s*`/);
    expect(source).not.toMatch(/"(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE) /);
  });

  it("only uses the generic client.get for raw reads", () => {
    const raw = [...source.matchAll(/client\.(\w+)</g)].map((m) => m[1]);
    for (const verb of raw) expect(verb).toBe("get");
    expect(source).not.toMatch(/client\.(post|put|patch|delete)\b/);
  });
});

describe("providers/http.ts only issues GET/HEAD requests (FR-004)", () => {
  const source = read("http.ts");

  it("never sets a mutating HTTP method", () => {
    const forbidden = ["POST", "PUT", "DELETE", "PATCH"];
    for (const method of forbidden) {
      expect(source, `http.ts must never issue a ${method} request`).not.toMatch(
        new RegExp(`method:\\s*["']${method}["']`),
      );
    }
  });

  it("only sets method to GET or HEAD", () => {
    const methods = [...source.matchAll(/method:\s*["'](\w+)["']/g)].map((m) => m[1]);
    for (const method of methods) {
      expect(["GET", "HEAD"]).toContain(method);
    }
  });
});

describe("every provider module file exists", () => {
  it("providers/ contains github, cloudflare, dns, http, env, fs", () => {
    const files = readdirSync(providersDir);
    for (const name of ["github.ts", "cloudflare.ts", "dns.ts", "http.ts", "env.ts", "fs.ts"]) {
      expect(files, `missing scripts/setup-check/providers/${name}`).toContain(name);
    }
  });
});
