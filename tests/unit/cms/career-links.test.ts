// The one query that reads the live `career_posts` links of every published step (slice 11, research R2,
// SC6). EmDash's database handle is replaced by a recording fake: every builder call returns the fake, and
// each execution is counted. The rows come back in the order the query asks for. Layer: unit.
import { beforeEach, describe, expect, it, vi } from "vitest";

const executions: unknown[][] = [];
let rows: Array<{ parent_group: string; child_group: string; sort_order: number }> = [];
const calls: Array<{ method: string; args: unknown[] }> = [];
let failure: Error | undefined;

function builder(): unknown {
  const handler: ProxyHandler<object> = {
    get(_target, property) {
      if (property === "execute") {
        return async () => {
          executions.push([...calls.map((c) => c.method)]);
          if (failure) throw failure;
          return rows;
        };
      }
      if (property === "then") return undefined;
      return (...args: unknown[]) => {
        calls.push({ method: String(property), args });
        return new Proxy({}, handler);
      };
    },
  };
  return new Proxy({}, handler);
}

vi.mock("emdash/runtime", () => ({ getDb: async () => builder() }));

const { readCareerLinks } = await import("../../../src/lib/cms/career-links.ts");

beforeEach(() => {
  executions.length = 0;
  calls.length = 0;
  rows = [];
  failure = undefined;
});

describe("readCareerLinks", () => {
  it("returns each step group's post groups in the order the query returned them", async () => {
    rows = [
      { parent_group: "step-a", child_group: "post-2", sort_order: 0 },
      { parent_group: "step-a", child_group: "post-1", sort_order: 1 },
      { parent_group: "step-b", child_group: "post-3", sort_order: 0 },
    ];
    const links = await readCareerLinks(["step-a", "step-b", "step-c"]);
    expect(links.get("step-a")).toEqual(["post-2", "post-1"]);
    expect(links.get("step-b")).toEqual(["post-3"]);
    expect(links.has("step-c")).toBe(false);
  });

  it("makes one query for 50 steps (R2, SC6)", async () => {
    rows = [{ parent_group: "step-1", child_group: "post-1", sort_order: 0 }];
    await readCareerLinks(Array.from({ length: 50 }, (_, i) => `step-${i + 1}`));
    expect(executions).toHaveLength(1);
  });

  it("reads the career_posts relation and names the groups it was given", async () => {
    await readCareerLinks(["step-a", "step-b"]);
    const text = JSON.stringify(calls.map((call) => [call.method, call.args]));
    expect(text).toContain("_emdash_content_references");
    expect(text).toContain("career_posts");
    expect(text).toContain("step-a");
    expect(text).toContain("step-b");
  });

  it("makes no query and returns nothing for no steps", async () => {
    expect((await readCareerLinks([])).size).toBe(0);
    expect(executions).toHaveLength(0);
  });

  it("rejects with the database's error when the query fails", async () => {
    failure = new Error("link table unavailable");
    await expect(readCareerLinks(["step-a"])).rejects.toThrow("link table unavailable");
  });
});
