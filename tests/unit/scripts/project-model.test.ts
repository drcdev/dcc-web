// Unit tests for scripts/operations/project-model.ts (spec 056, T038, research R8 and R9).
// The EmDash API is a fake that keeps one field and one section in memory. Nothing here reaches a
// deployed site, and the token in these tests is a made-up value that must never be printed.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { applyProjectModel, NEW_LABEL, runModelStep, type ModelApi } from "../../../scripts/operations/project-model.ts";

const repoRoot = join(import.meta.dirname, "..", "..", "..");
const seed = JSON.parse(readFileSync(join(repoRoot, "seed", "seed.json"), "utf8")) as {
	sections: Array<Record<string, unknown>>;
};
const section = seed.sections.find((s) => s.slug === "project-story") as Record<string, unknown>;

const TOKEN = "MODEL-TOKEN-MUST-NOT-APPEAR";
const OLD_LABEL = "Problem";
const RULE = { maxLength: 140, pattern: "^(?![\\s\\S]*[.?!]\\s+\\S)[\\s\\S]*\\S[.?!]$" };

class ApiError extends Error {
	status: number;
	constructor(status: number, message: string) {
		super(message);
		this.status = status;
	}
}

interface FakeOptions {
	/** What a GET of the field returns for `validation` before any change (default: the rule). */
	storedValidation?: Record<string, unknown> | null;
	/** What the API stores when a PUT arrives: "verbatim" or a function that damages it. */
	onPut?: (body: Record<string, unknown>) => Record<string, unknown>;
	label?: string;
	hasSection?: boolean;
}

function fakeApi(options: FakeOptions = {}) {
	const field: Record<string, unknown> = {
		slug: "problem",
		label: options.label ?? OLD_LABEL,
		required: true,
		validation: options.storedValidation === undefined ? { ...RULE } : options.storedValidation,
	};
	let sectionStored: Record<string, unknown> | null = options.hasSection ? { slug: "project-story", title: "Project story" } : null;
	const calls: Array<{ method: string; path: string; body?: unknown }> = [];
	const api: ModelApi = {
		async request(method, path, body) {
			calls.push({ method, path, body });
			if (path === "/schema/collections/projects/fields/problem") {
				if (method === "GET") return { item: structuredClone(field) };
				const sent = body as Record<string, unknown>;
				const stored = options.onPut ? options.onPut(sent) : sent;
				if ("label" in stored) field.label = stored.label;
				field.validation = stored.validation;
				return { item: structuredClone(field) };
			}
			if (path === "/sections/project-story") {
				if (method === "GET" && !sectionStored) throw new ApiError(404, "Section not found");
				if (method === "GET") return sectionStored;
				throw new Error("a section is never updated");
			}
			if (path === "/sections" && method === "POST") {
				sectionStored = { ...(body as Record<string, unknown>) };
				return sectionStored;
			}
			throw new Error(`unexpected ${method} ${path}`);
		},
	};
	return { api, calls, field, section: () => sectionStored };
}

const puts = (calls: Array<{ method: string; path: string; body?: unknown }>) => calls.filter((c) => c.method === "PUT");

describe("applyProjectModel: the problem line label", () => {
	it("sends the new label with the stored validation unchanged, then reads the field back", async () => {
		const fake = fakeApi();
		const result = await applyProjectModel(fake.api, section);
		expect(result.label).toBe("changed");
		const sent = puts(fake.calls);
		expect(sent).toHaveLength(1);
		expect(sent[0].body).toEqual({ label: NEW_LABEL, validation: RULE });
		expect(Object.keys(sent[0].body as object)).not.toContain("required");
		// A read comes after the write.
		const writeAt = fake.calls.findIndex((c) => c.method === "PUT");
		expect(fake.calls.slice(writeAt + 1).some((c) => c.method === "GET" && c.path.endsWith("/fields/problem"))).toBe(true);
		expect(result.maxLength).toBe(140);
		expect(result.pattern).toBe(RULE.pattern);
	});

	it("states the rule in the label", () => {
		expect(NEW_LABEL).toBe("Problem: one sentence, at most 140 characters, ending in . ? or !");
	});

	it("refuses to send anything when the stored field has no validation", async () => {
		const fake = fakeApi({ storedValidation: null });
		await expect(applyProjectModel(fake.api, section)).rejects.toThrow(/validation|rule/i);
		expect(puts(fake.calls)).toEqual([]);
	});

	it("refuses when the stored rule is not the 140-character one-sentence rule", async () => {
		const fake = fakeApi({ storedValidation: { maxLength: 500, pattern: RULE.pattern } });
		await expect(applyProjectModel(fake.api, section)).rejects.toThrow(/140/);
		expect(puts(fake.calls)).toEqual([]);
	});

	it("fails loudly when the read-back shows the API dropped the validation", async () => {
		const fake = fakeApi({ onPut: (body) => ({ ...body, validation: null }) });
		await expect(applyProjectModel(fake.api, section)).rejects.toThrow(/not as before|changed|dropped|no longer/i);
	});

	it("fails loudly when the read-back differs in the limit or the pattern", async () => {
		const limit = fakeApi({ onPut: (body) => ({ ...body, validation: { ...(body.validation as object), maxLength: 255 } }) });
		await expect(applyProjectModel(limit.api, section)).rejects.toThrow(/maxLength|140/);
		const pattern = fakeApi({ onPut: (body) => ({ ...body, validation: { maxLength: 140 } }) });
		await expect(applyProjectModel(pattern.api, section)).rejects.toThrow(/pattern/);
	});

	it("fails loudly when the read-back label is not the new one", async () => {
		const fake = fakeApi({ onPut: (body) => ({ ...body, label: "Something else" }) });
		await expect(applyProjectModel(fake.api, section)).rejects.toThrow(/label/i);
	});

	it("does nothing to a field whose label is already the new one, and still checks the rule", async () => {
		const fake = fakeApi({ label: NEW_LABEL });
		const result = await applyProjectModel(fake.api, section);
		expect(result.label).toBe("already set");
		expect(puts(fake.calls)).toEqual([]);
		const broken = fakeApi({ label: NEW_LABEL, storedValidation: null });
		await expect(applyProjectModel(broken.api, section)).rejects.toThrow();
	});
});

describe("applyProjectModel: the project-story section", () => {
	it("creates the section from the seed's entry only when it is absent", async () => {
		const fake = fakeApi();
		const result = await applyProjectModel(fake.api, section);
		expect(result.section).toBe("created");
		const posts = fake.calls.filter((c) => c.method === "POST");
		expect(posts).toHaveLength(1);
		expect(posts[0].body).toMatchObject({ slug: "project-story", title: "Project story", content: section.content });
	});

	it("leaves an existing section alone", async () => {
		const fake = fakeApi({ hasSection: true });
		const result = await applyProjectModel(fake.api, section);
		expect(result.section).toBe("present");
		expect(fake.calls.filter((c) => c.method === "POST")).toEqual([]);
	});

	it("a second run changes nothing", async () => {
		const fake = fakeApi();
		await applyProjectModel(fake.api, section);
		const before = fake.calls.length;
		const second = await applyProjectModel(fake.api, section);
		expect(second.label).toBe("already set");
		expect(second.section).toBe("present");
		expect(fake.calls.slice(before).filter((c) => c.method !== "GET")).toEqual([]);
	});

	it("passes an error that is not a 404 through instead of creating a section", async () => {
		const fake = fakeApi();
		const api: ModelApi = {
			async request(method, path, body) {
				if (path === "/sections/project-story") throw new ApiError(500, "boom");
				return fake.api.request(method, path, body);
			},
		};
		await expect(applyProjectModel(api, section)).rejects.toThrow(/boom/);
		expect(fake.calls.filter((c) => c.method === "POST")).toEqual([]);
	});
});

describe("runModelStep", () => {
	it("prints one line each for the label and the section, and never the token", async () => {
		const fake = fakeApi();
		let out = "";
		const code = await runModelStep({
			argv: [],
			env: { EMDASH_URL: "https://x-dcc-web.example.workers.dev", EMDASH_TOKEN: TOKEN },
			write: (text) => (out += text),
			makeApi: () => fake.api,
		});
		expect(code).toBe(0);
		expect(out).toMatch(/^Label: changed/m);
		expect(out).toMatch(/maxLength 140/);
		expect(out).toMatch(/^Section: created/m);
		expect(out).not.toContain(TOKEN);
	});

	it("exits 1 with a plain message that has no token when a check fails", async () => {
		const fake = fakeApi({ storedValidation: null });
		let out = "";
		const code = await runModelStep({
			argv: [],
			env: { EMDASH_URL: "https://x-dcc-web.example.workers.dev", EMDASH_TOKEN: TOKEN },
			write: (text) => (out += text),
			makeApi: () => fake.api,
		});
		expect(code).toBe(1);
		expect(out).toMatch(/Nothing was changed|no validation/i);
		expect(out).not.toContain(TOKEN);
	});

	it("refuses --dev-bypass against anything but a loopback address, and a missing token otherwise", async () => {
		let out = "";
		const write = (text: string) => (out += text);
		const makeApi = () => fakeApi().api;
		expect(await runModelStep({ argv: ["--dev-bypass"], env: { EMDASH_URL: "https://www.doncoleman.ca" }, write, makeApi })).toBe(1);
		expect(out).toMatch(/loopback|local/i);
		out = "";
		expect(await runModelStep({ argv: [], env: { EMDASH_URL: "https://x-dcc-web.example.workers.dev" }, write, makeApi })).toBe(1);
		expect(out).toMatch(/EMDASH_TOKEN/);
	});
});
