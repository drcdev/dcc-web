import { describe, expect, it, vi } from "vitest";
import { ProviderAccessError } from "../../../../scripts/setup-check/types.ts";
import {
  APPLIED_MIGRATIONS_SQL,
  createCloudflareReader,
} from "../../../../scripts/setup-check/providers/cloudflare.ts";

const TOKEN = "cf-token-value";

async function* iterate<T>(items: T[]): AsyncGenerator<T> {
  for (const item of items) yield item;
}

class HttpError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`HTTP ${status}`);
    this.status = status;
  }
}

function reader(client: Record<string, unknown>) {
  return createCloudflareReader({ client: client as never, token: TOKEN });
}

describe("listD1Databases", () => {
  it("returns only uuid, name and region", async () => {
    const list = vi.fn(() =>
      iterate([{ uuid: "u1", name: "dcc-web", running_in_region: "WNAM", file_size: 5, secret: "leak", num_tables: 1 }]),
    );
    const result = await reader({ d1: { database: { list } } }).listD1Databases("acct", "dcc-web");
    expect(result).toEqual([{ uuid: "u1", name: "dcc-web", runningInRegion: "WNAM" }]);
    expect(list).toHaveBeenCalledWith({ account_id: "acct", name: "dcc-web" });
  });

  it("falls back to the per-database read when the list omits the region, and leaves it undefined when absent everywhere", async () => {
    const get = vi.fn(async (uuid: string) => (uuid === "u1" ? { uuid, running_in_region: "WNAM" } : { uuid }));
    const list = vi.fn(() =>
      iterate([
        { uuid: "u1", name: "dcc-web" },
        { uuid: "u2", name: "dcc-web-preview" },
      ]),
    );
    const result = await reader({ d1: { database: { list, get } } }).listD1Databases("acct");
    expect(result).toEqual([
      { uuid: "u1", name: "dcc-web", runningInRegion: "WNAM" },
      { uuid: "u2", name: "dcc-web-preview", runningInRegion: undefined },
    ]);
  });

  it("gives the permission hint on 403", async () => {
    const list = vi.fn(() => {
      throw new HttpError(403);
    });
    await expect(reader({ d1: { database: { list } } }).listD1Databases("acct")).rejects.toThrow(/D1: Read/);
  });
});

describe("listD1AppliedMigrations", () => {
  it("sends exactly the fixed SELECT and returns names only", async () => {
    const query = vi.fn(() => iterate([{ results: [{ name: "0001_create_messages.sql", id: 1 }], success: true }]));
    const result = await reader({ d1: { database: { query } } }).listD1AppliedMigrations("acct", "u1");
    expect(result).toEqual(["0001_create_messages.sql"]);
    expect(APPLIED_MIGRATIONS_SQL).toBe("SELECT name FROM d1_migrations ORDER BY id");
    expect(query).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledWith("u1", { account_id: "acct", sql: APPLIED_MIGRATIONS_SQL });
  });

  it("treats a missing d1_migrations table as no migrations applied", async () => {
    const query = vi.fn(() => {
      throw Object.assign(new Error("D1_ERROR: no such table: d1_migrations"), { status: 400 });
    });
    expect(await reader({ d1: { database: { query } } }).listD1AppliedMigrations("acct", "u1")).toEqual([]);
  });

  it("gives the permission hint on 403", async () => {
    const query = vi.fn(() => {
      throw new HttpError(403);
    });
    await expect(reader({ d1: { database: { query } } }).listD1AppliedMigrations("acct", "u1")).rejects.toThrow(
      /D1: Read/,
    );
  });
});

describe("listWorkerSecretNames", () => {
  it("returns names only, never a value", async () => {
    const list = vi.fn(() => iterate([{ name: "IP_HASH_SALT", type: "secret_text", text: "leaked-value" }]));
    const result = await reader({ workers: { scripts: { secrets: { list } } } }).listWorkerSecretNames(
      "acct",
      "dcc-web",
    );
    expect(result).toEqual(["IP_HASH_SALT"]);
    expect(JSON.stringify(result)).not.toContain("leaked-value");
  });

  it("returns [] for a Worker that does not exist and hints on 403", async () => {
    const missing = vi.fn(() => {
      throw new HttpError(404);
    });
    expect(
      await reader({ workers: { scripts: { secrets: { list: missing } } } }).listWorkerSecretNames("a", "x"),
    ).toEqual([]);
    const denied = vi.fn(() => {
      throw new HttpError(403);
    });
    await expect(
      reader({ workers: { scripts: { secrets: { list: denied } } } }).listWorkerSecretNames("a", "x"),
    ).rejects.toThrow(/Workers Scripts: Read/);
  });
});

describe("listWorkerCrons", () => {
  it("returns cron expressions", async () => {
    const get = vi.fn(async () => ({ schedules: [{ cron: "17 3 * * *", created_on: "x" }] }));
    expect(await reader({ workers: { scripts: { schedules: { get } } } }).listWorkerCrons("acct", "dcc-web")).toEqual([
      "17 3 * * *",
    ]);
    expect(get).toHaveBeenCalledWith("dcc-web", { account_id: "acct" });
  });

  it("returns [] for a Worker that does not exist and hints on 403", async () => {
    const missing = vi.fn(async () => {
      throw new HttpError(404);
    });
    expect(await reader({ workers: { scripts: { schedules: { get: missing } } } }).listWorkerCrons("a", "x")).toEqual(
      [],
    );
    const denied = vi.fn(async () => {
      throw new HttpError(403);
    });
    await expect(
      reader({ workers: { scripts: { schedules: { get: denied } } } }).listWorkerCrons("a", "x"),
    ).rejects.toThrow(/Workers Scripts: Read/);
  });
});

describe("getBuildSettings", () => {
  const scripts = {
    list: vi.fn(() =>
      iterate([
        { id: "dcc-web", tag: "tag123" },
        { id: "other", tag: "zzz" },
      ]),
    ),
  };
  const body = {
    result: {
      script_tag: "tag123",
      git_repository: { repo_name: "dcc-web", grant_id: "secret-grant" },
      auto_build_enabled: true,
      previews_enabled: true,
      production_settings: {
        build_command: "pnpm run build",
        deploy_command: "pnpm run deploy:production",
        build_token_uuid: "secret-token-uuid",
        environment_variables: { PUBLIC_TURNSTILE_SITE_KEY: { is_secret: false, value: "leaked-site-key" } },
      },
      previews_base_config: {
        build_command: "pnpm run build",
        deploy_command: "pnpm run deploy:preview",
        environment_variables: { PUBLIC_TURNSTILE_SITE_KEY: { is_secret: false, value: "leaked-preview-key" }, OTHER: { value: "x" } },
      },
    },
  };

  it("keeps production and previews apart and drops every variable value", async () => {
    const get = vi.fn(async () => body);
    const result = await reader({ workers: { scripts }, get }).getBuildSettings("acct", "dcc-web");
    expect(result).toEqual({
      productionDeployCommand: "pnpm run deploy:production",
      previewsEnabled: true,
      previewsDeployCommand: "pnpm run deploy:preview",
      productionVariableNames: ["PUBLIC_TURNSTILE_SITE_KEY"],
      previewsVariableNames: ["PUBLIC_TURNSTILE_SITE_KEY", "OTHER"],
    });
    expect(get).toHaveBeenCalledWith("/accounts/acct/builds/workers/tag123");
    expect(JSON.stringify(result)).not.toMatch(/leaked|secret-token|secret-grant/);
  });

  it("reads previews as off with no commands or variables when the settings omit them", async () => {
    const get = vi.fn(async () => ({ result: { production_settings: { deploy_command: "x" } } }));
    expect(await reader({ workers: { scripts }, get }).getBuildSettings("acct", "dcc-web")).toEqual({
      productionDeployCommand: "x",
      previewsEnabled: false,
      previewsDeployCommand: null,
      productionVariableNames: [],
      previewsVariableNames: [],
    });
  });

  it("returns null when the Worker is not in the account or has no build configuration", async () => {
    const get = vi.fn();
    expect(await reader({ workers: { scripts }, get }).getBuildSettings("acct", "nope")).toBeNull();
    expect(get).not.toHaveBeenCalled();
    const missing = vi.fn(async () => {
      throw new HttpError(404);
    });
    expect(await reader({ workers: { scripts }, get: missing }).getBuildSettings("acct", "dcc-web")).toBeNull();
  });

  it("gives the permission hint on 403", async () => {
    const get = vi.fn(async () => {
      throw new HttpError(403);
    });
    await expect(reader({ workers: { scripts }, get }).getBuildSettings("acct", "dcc-web")).rejects.toThrow(
      /Workers Builds Configuration/,
    );
  });
});

describe("listPreviewBaseSecretNames", () => {
  const path = "/accounts/acct/workers/workers/dcc-web";

  it("returns only the names of secret_text entries in previews_base_config", async () => {
    const get = vi.fn(async () => ({
      result: {
        id: "w1",
        previews_base_config: {
          env: {
            TURNSTILE_SECRET_KEY: { type: "secret_text", text: "leaked-secret" },
            PLAIN: { type: "plain_text", text: "leaked-plain" },
          },
        },
      },
    }));
    const result = await reader({ get }).listPreviewBaseSecretNames("acct", "dcc-web");
    expect(result).toEqual(["TURNSTILE_SECRET_KEY"]);
    expect(JSON.stringify(result)).not.toContain("leaked");
    expect(get).toHaveBeenCalledWith(path);
  });

  it("returns [] when there is no previews_base_config or the Worker does not exist, and hints on 403", async () => {
    expect(await reader({ get: vi.fn(async () => ({ result: { id: "w1" } })) }).listPreviewBaseSecretNames("acct", "dcc-web")).toEqual([]);
    const missing = vi.fn(async () => {
      throw new HttpError(404);
    });
    expect(await reader({ get: missing }).listPreviewBaseSecretNames("acct", "dcc-web")).toEqual([]);
    const denied = vi.fn(async () => {
      throw new HttpError(403);
    });
    await expect(reader({ get: denied }).listPreviewBaseSecretNames("acct", "dcc-web")).rejects.toThrow(/Workers Scripts: Read/);
  });
});

describe("listTurnstileWidgets", () => {
  it("drops sitekey and secret", async () => {
    const list = vi.fn(() =>
      iterate([
        { name: "dcc-web contact", domains: ["doncoleman.ca"], mode: "managed", sitekey: "0xSITE", secret: "0xSECRET" },
      ]),
    );
    const result = await reader({ turnstile: { widgets: { list } } }).listTurnstileWidgets("acct");
    expect(result).toEqual([{ name: "dcc-web contact", domains: ["doncoleman.ca"], mode: "managed" }]);
    expect(JSON.stringify(result)).not.toMatch(/0xSITE|0xSECRET|sitekey|secret/);
  });

  it("gives the permission hint on 403", async () => {
    const list = vi.fn(() => {
      throw new HttpError(403);
    });
    await expect(reader({ turnstile: { widgets: { list } } }).listTurnstileWidgets("acct")).rejects.toThrow(
      /Turnstile Sites: Read/,
    );
  });
});

describe("listEmailRoutingAddresses", () => {
  it("returns email and verified timestamp only, null when unverified", async () => {
    const list = vi.fn(() =>
      iterate([
        { email: "contact@doncoleman.ca", verified: "2026-10-10T12:00:00Z", tag: "t", id: "i" },
        { email: "other@example.com" },
      ]),
    );
    const result = await reader({ emailRouting: { addresses: { list } } }).listEmailRoutingAddresses("acct");
    expect(result).toEqual([
      { email: "contact@doncoleman.ca", verified: "2026-10-10T12:00:00Z" },
      { email: "other@example.com", verified: null },
    ]);
    expect(list).toHaveBeenCalledWith({ account_id: "acct" });
  });

  it("gives the permission hint on 403", async () => {
    const list = vi.fn(() => {
      throw new HttpError(403);
    });
    await expect(reader({ emailRouting: { addresses: { list } } }).listEmailRoutingAddresses("acct")).rejects.toThrow(
      /Email Routing Addresses: Read/,
    );
  });
});

describe("getEmailRoutingSettings", () => {
  it("returns only enabled and status for the zone", async () => {
    const get = vi.fn(async () => ({ id: "x", tag: "t", name: "drc.dev", enabled: true, status: "ready", skip_wizard: true }));
    const result = await reader({ emailRouting: { get } }).getEmailRoutingSettings("zone-drc");
    expect(result).toEqual({ enabled: true, status: "ready" });
    expect(get).toHaveBeenCalledWith({ zone_id: "zone-drc" });
  });

  it("treats a missing status as null", async () => {
    const get = vi.fn(async () => ({ enabled: false }));
    expect(await reader({ emailRouting: { get } }).getEmailRoutingSettings("z")).toEqual({ enabled: false, status: null });
  });

  it("gives the permission hint on 403", async () => {
    const get = vi.fn(async () => {
      throw new HttpError(403);
    });
    await expect(reader({ emailRouting: { get } }).getEmailRoutingSettings("z")).rejects.toThrow(/Zone Settings: Read/);
  });
});

describe("new reader failures are ProviderAccessError", () => {
  it("wraps a generic failure and redacts the token", async () => {
    const get = vi.fn(async () => {
      throw new Error(`boom ${TOKEN}`);
    });
    const err = await reader({ get })
      .listPreviewBaseSecretNames("a", "t")
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ProviderAccessError);
    expect((err as Error).message).not.toContain(TOKEN);
  });
});

describe("getLatestVersionId", () => {
  const path = "/accounts/acct/workers/scripts/dcc-web/deployments";

  it("returns only the id of the version taking most traffic in the newest deployment", async () => {
    const get = vi.fn(async () => ({
      result: {
        deployments: [
          { id: "d2", versions: [{ version_id: "v-small", percentage: 10 }, { version_id: "v-big", percentage: 90 }], annotations: { secret: "x" } },
          { id: "d1", versions: [{ version_id: "v-old", percentage: 100 }] },
        ],
      },
    }));
    expect(await reader({ get }).getLatestVersionId("acct", "dcc-web")).toBe("v-big");
    expect(get).toHaveBeenCalledWith(path);
  });

  it("returns null for no deployments or a missing Worker, and hints on 403", async () => {
    expect(await reader({ get: vi.fn(async () => ({ result: { deployments: [] } })) }).getLatestVersionId("acct", "dcc-web")).toBeNull();
    const missing = vi.fn(async () => {
      throw new HttpError(404);
    });
    expect(await reader({ get: missing }).getLatestVersionId("acct", "dcc-web")).toBeNull();
    const denied = vi.fn(async () => {
      throw new HttpError(403);
    });
    await expect(reader({ get: denied }).getLatestVersionId("acct", "dcc-web")).rejects.toThrow(/Workers Scripts: Read/);
  });
});
