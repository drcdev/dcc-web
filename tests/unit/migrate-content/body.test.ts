import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { convertBody } from "../../../scripts/migrate-content/body.ts";

const resolveImage = (href: string) => ({ url: `/uploaded/${href.split("/").pop()}`, mediaId: "m1" });
const convert = (source: string) => convertBody(source, { resolveImage });

describe("convertBody", () => {
	it("removes MDX import lines and keeps the prose", () => {
		const { blocks } = convert("import Figure from '../components/Figure.astro';\n\nA plain sentence.\n");
		expect(blocks).toHaveLength(1);
		expect(blocks[0].children?.[0].text).toBe("A plain sentence.");
	});

	it("splits a code fence info string into language and file name", () => {
		const { blocks, report } = convert('```ts caption="src/answer.ts"\nconst a = 1;\n```\n');
		expect(blocks[0]).toMatchObject({ _type: "code", language: "ts", filename: "src/answer.ts", code: "const a = 1;" });
		expect(report).toEqual([]);
	});

	it("keeps a caption that is not a path as the file name and reports it", () => {
		const { blocks, report } = convert('```ts caption="A short code sample"\nlet a;\n```\n');
		expect(blocks[0]).toMatchObject({ language: "ts", filename: "A short code sample" });
		expect(report).toEqual([expect.objectContaining({ kind: "code-caption", line: 1 })]);
	});

	it("leaves a plain fence without a file name", () => {
		const { blocks } = convert("```sh\nls\n```\n");
		expect(blocks[0]).toMatchObject({ _type: "code", language: "sh" });
		expect(blocks[0]).not.toHaveProperty("filename");
	});

	it("does not read fence-like or component-like lines inside code", () => {
		const { blocks, report } = convert("```md\n<Widget />\nimport x from 'y';\n```\n");
		expect(blocks[0].code).toBe("<Widget />\nimport x from 'y';");
		expect(report).toEqual([]);
	});

	it("turns a Figure around one image into an image block with the caption", () => {
		const { blocks } = convert(
			'<Figure caption="Two boxes, joined">\n\n![Two plain boxes](./images/a/two.png)\n\n</Figure>\n',
		);
		expect(blocks).toHaveLength(1);
		expect(blocks[0]).toMatchObject({
			_type: "image",
			alt: "Two plain boxes",
			caption: "Two boxes, joined",
			asset: { url: "/uploaded/two.png", _ref: "m1" },
		});
	});

	it("hands every image to resolveImage and writes the result into the block", () => {
		const seen: Array<[string, string]> = [];
		const { blocks } = convertBody("![Alt text](./images/x/one.png)\n", {
			resolveImage: (href, alt) => {
				seen.push([href, alt]);
				return { url: "https://media.example/one.png" };
			},
		});
		expect(seen).toEqual([["./images/x/one.png", "Alt text"]]);
		expect(blocks[0].asset).toEqual({ url: "https://media.example/one.png" });
	});

	it("drops other components and reports their name and line", () => {
		const { blocks, report } = convert(
			"Before.\n\n<SelfAssessment />\n\n<PracticalApplication>\n\nInside.\n\n</PracticalApplication>\n",
		);
		expect(blocks.map((b) => b.children?.[0].text)).toEqual(["Before.", "Inside."]);
		expect(report).toEqual([
			{ kind: "component", line: 3, message: "component <SelfAssessment> dropped" },
			{ kind: "component", line: 5, message: "component <PracticalApplication> dropped" },
		]);
	});

	it("reports inline HTML that becomes plain text", () => {
		const { report } = convert("Press <kbd>Ctrl</kbd> now, or `<b>` in code.\n");
		expect(report).toEqual([expect.objectContaining({ kind: "inline-html", line: 1 })]);
		expect(report[0].message).toContain("<kbd>");
		expect(report[0].message).not.toContain("<b>");
	});

	it("converts the every-part fixture: code with its caption and the table", () => {
		const source = readFileSync("tests/fixtures/migrate-content/posts/valid/every-part.mdx", "utf8").replace(/^---[\s\S]*?\n---\n/, "");
		const { blocks, report } = convert(source);
		const types = blocks.map((b) => b._type);
		expect(types).toContain("code");
		expect(types).toContain("table");
		expect(blocks.find((b) => b._type === "code")).toMatchObject({
			language: "ts",
			filename: "A short code sample",
		});
		expect(report.map((r) => r.kind)).toEqual(expect.arrayContaining(["code-caption", "inline-html"]));
	});
});
