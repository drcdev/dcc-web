// Unit tests for scripts/operations/page-model.ts (spec 055, T066, FR-015, research R8).
// The EmDash API is a fake that keeps one field in memory. Nothing here reaches a deployed site, and
// the token in these tests is a made-up value that must never be printed.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { applyPageModel, OLD_RULES, runPageModelStep, type ModelApi } from "../../../scripts/operations/page-model.ts";
import { PAGE_PATH } from "../../../src/lib/content-model.ts";

const repoRoot = join(import.meta.dirname, "..", "..", "..");
const seed = JSON.parse(readFileSync(join(repoRoot, "seed", "seed.json"), "utf8")) as {
	collections: Array<{ slug: string; fields: Array<{ slug: string; validation?: Record<string, unknown> }> }>;
};
const SEED_RULE = seed.collections.find((c) => c.slug === "pages")!.fields.find((f) => f.slug === "path")!.validation!;

const TOKEN = "PAGE-MODEL-TOKEN-MUST-NOT-APPEAR";
// The two earlier committed rules (git show aeddbb98:seed/seed.json and 2f32aa34:seed/seed.json).
const SLICE_6 = { pattern: String.raw`^\/(?!(?:writing|projects|api|files|404)(?:\/|$))(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)*$` };
const SLICE_8 = { pattern: String.raw`^\/(?!(?:writing|projects|interactive|api|files|404)(?:\/|$))(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)*$` };
const FIELD_PATH = "/schema/collections/pages/fields/path";

interface FakeOptions {
	stored?: Record<string, unknown> | null;
	onPut?: (body: Record<string, unknown>) => Record<string, unknown>;
}

function fakeApi(options: FakeOptions = {}) {
	const field: Record<string, unknown> = {
		slug: "path",
		label: "Path",
		required: true,
		unique: true,
		validation: options.stored === undefined ? { ...SLICE_8 } : options.stored,
	};
	const calls: Array<{ method: string; path: string; body?: unknown }> = [];
	const api: ModelApi = {
		async request(method, path, body) {
			calls.push({ method, path, body });
			if (path !== FIELD_PATH) throw new Error(`unexpected ${method} ${path}`);
			if (method === "GET") return { item: structuredClone(field) };
			const sent = body as Record<string, unknown>;
			const stored = options.onPut ? options.onPut(sent) : sent;
			field.validation = stored.validation;
			return { item: structuredClone(field) };
		},
	};
	return { api, calls, field };
}

const puts = (calls: Array<{ method: string; path: string; body?: unknown }>) => calls.filter((c) => c.method === "PUT");

describe("the rules the script knows", () => {
	it("holds the new rule equal to seed/seed.json and to PAGE_PATH, and the two earlier rules as committed", () => {
		expect(SEED_RULE.pattern).toBe(PAGE_PATH.source);
		expect(OLD_RULES.map((r) => r.rule)).toEqual([SLICE_6, SLICE_8]);
		for (const old of OLD_RULES) expect(old.source).toMatch(/[0-9a-f]{8}/);
	});
});

describe("applyPageModel", () => {
	it("changes slice 8's rule: sends the whole new validation, reads it back, and says it changed", async () => {
		const fake = fakeApi();
		const result = await applyPageModel(fake.api);
		expect(result.path).toBe("changed");
		const sent = puts(fake.calls);
		expect(sent).toHaveLength(1);
		expect(sent[0].body).toEqual({ validation: SEED_RULE });
		const writeAt = fake.calls.findIndex((c) => c.method === "PUT");
		expect(fake.calls.slice(writeAt + 1).some((c) => c.method === "GET")).toBe(true);
		expect(fake.field.validation).toEqual(SEED_RULE);
	});

	it("also changes slice 6's rule (a database that never had interactive)", async () => {
		const fake = fakeApi({ stored: { ...SLICE_6 } });
		expect((await applyPageModel(fake.api)).path).toBe("changed");
		expect(fake.field.validation).toEqual(SEED_RULE);
	});

	it("a second run changes nothing", async () => {
		const fake = fakeApi();
		await applyPageModel(fake.api);
		const before = fake.calls.length;
		const second = await applyPageModel(fake.api);
		expect(second.path).toBe("already set");
		expect(fake.calls.slice(before).filter((c) => c.method !== "GET")).toEqual([]);
	});

	it("refuses, without sending anything, a stored rule that is not one it knows", async () => {
		for (const stored of [null, {}, { pattern: "^.*$" }, { ...SLICE_8, maxLength: 5 }, { pattern: "" }]) {
			const fake = fakeApi({ stored });
			await expect(applyPageModel(fake.api), JSON.stringify(stored)).rejects.toThrow(/stored|found|rule/i);
			expect(puts(fake.calls)).toEqual([]);
		}
	});

	it("says what it found when it refuses", async () => {
		const fake = fakeApi({ stored: { pattern: "^.*$" } });
		await expect(applyPageModel(fake.api)).rejects.toThrow(/\^\.\*\$/);
	});

	it("stops the round when the read-back differs from the new rule", async () => {
		const erased = fakeApi({ onPut: (body) => ({ ...body, validation: null }) });
		await expect(applyPageModel(erased.api)).rejects.toThrow(/read back|dropped|not the new/i);
		const other = fakeApi({ onPut: () => ({ validation: SLICE_8 }) });
		await expect(applyPageModel(other.api)).rejects.toThrow(/read back|not the new/i);
		const extra = fakeApi({ onPut: (body) => ({ validation: { ...(body.validation as object), maxLength: 3 } }) });
		await expect(applyPageModel(extra.api)).rejects.toThrow(/read back|not the new/i);
	});
});

describe("runPageModelStep", () => {
	const env = { EMDASH_URL: "https://x-dcc-web.example.workers.dev", EMDASH_TOKEN: TOKEN };

	it("prints one line saying what it did, and never the token", async () => {
		const fake = fakeApi();
		let out = "";
		const code = await runPageModelStep({ argv: [], env, write: (t) => (out += t), makeApi: () => fake.api });
		expect(code).toBe(0);
		expect(out).toMatch(/^Path rule: changed/m);
		expect(out).toMatch(/seed\/seed\.json/);
		expect(out).not.toContain(TOKEN);
		out = "";
		expect(await runPageModelStep({ argv: [], env, write: (t) => (out += t), makeApi: () => fake.api })).toBe(0);
		expect(out).toMatch(/^Path rule: already set/m);
	});

	it("exits 1 with a plain message, no token, when the stored rule is unknown", async () => {
		const fake = fakeApi({ stored: null });
		let out = "";
		const code = await runPageModelStep({ argv: [], env, write: (t) => (out += t), makeApi: () => fake.api });
		expect(code).toBe(1);
		expect(out).toMatch(/Model step failed/);
		expect(out).toMatch(/Nothing was changed/);
		expect(out).not.toContain(TOKEN);
	});

	it("refuses --dev-bypass against anything but a loopback address, and a missing token otherwise", async () => {
		let out = "";
		const write = (t: string) => (out += t);
		const makeApi = () => fakeApi().api;
		expect(await runPageModelStep({ argv: ["--dev-bypass"], env: { EMDASH_URL: "https://www.doncoleman.ca" }, write, makeApi })).toBe(1);
		expect(out).toMatch(/loopback|local/i);
		out = "";
		expect(await runPageModelStep({ argv: [], env: { EMDASH_URL: "https://x-dcc-web.example.workers.dev" }, write, makeApi })).toBe(1);
		expect(out).toMatch(/EMDASH_TOKEN/);
	});
});
