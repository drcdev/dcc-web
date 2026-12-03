/**
 * Body converter for the content migration scripts (slices 8 to 11, deleted in slice 12).
 *
 * Turns a Markdown or MDX body into Portable Text with EmDash's own `markdownToPortableText`, then
 * repairs what that function does not do: MDX imports, code fence info strings, `<Figure>`
 * captions, image relinking and the site's custom components. Everything it cannot carry over is
 * returned in `report` for hand repair.
 */
import { markdownToPortableText, type PortableTextBlock } from "emdash/client";

export interface ResolvedImage {
	url: string;
	/** Media library id, when the image was uploaded. */
	mediaId?: string;
}

export interface ConvertOptions {
	/** Receives each image reference as written in the body; returns where it now lives. */
	resolveImage: (href: string, alt: string) => ResolvedImage;
}

export interface ReportLine {
	kind: "component" | "inline-html" | "code-caption";
	/** 1-based line in the source body. */
	line: number;
	message: string;
}

export interface ConvertResult {
	blocks: PortableTextBlock[];
	report: ReportLine[];
}

const FENCE = /^(\s*)(`{3,}|~{3,})(.*)$/;
const IMPORT_LINE = /^\s*import\s.+$/;
const FIGURE_OPEN = /^\s*<Figure\b([^>]*)>\s*$/;
const FIGURE_CLOSE = /^\s*<\/Figure>\s*$/;
const COMPONENT_LINE = /^\s*<(\/?)([A-Z][A-Za-z0-9]*)\b[^>]*>\s*$/;
const IMAGE_IN_LINE = /!\[[^\]]*\]\(\s*<?([^)\s>]+)/;
const INLINE_HTML = /<\/?[a-z][a-z0-9-]*(?:\s[^>]*)?>/gi;
const PATHLIKE = /^[\w@.~/-]+\.\w+$|\//;

function attribute(attrs: string, name: string): string | undefined {
	const match = new RegExp(`\\b${name}=(?:"([^"]*)"|'([^']*)')`).exec(attrs);
	return match ? (match[1] ?? match[2]) : undefined;
}

interface FenceMeta {
	filename?: string;
}

export function convertBody(source: string, options: ConvertOptions): ConvertResult {
	const report: ReportLine[] = [];
	const fences: FenceMeta[] = [];
	const figureCaptions = new Map<string, string>();
	const lines = source.split("\n");
	const out: string[] = [];

	let fence: { char: string; length: number } | undefined;
	let figureCaption: string | undefined;

	lines.forEach((line, index) => {
		const lineNumber = index + 1;
		const fenceMatch = FENCE.exec(line);

		if (fence) {
			if (
				fenceMatch &&
				fenceMatch[2][0] === fence.char &&
				fenceMatch[2].length >= fence.length &&
				fenceMatch[3].trim() === ""
			) {
				fence = undefined;
			}
			out.push(line);
			return;
		}

		if (fenceMatch) {
			fence = { char: fenceMatch[2][0], length: fenceMatch[2].length };
			const info = fenceMatch[3].trim();
			const language = info.split(/\s+/)[0] ?? "";
			const attrs = info.slice(language.length);
			const name =
				attribute(attrs, "filename") ?? attribute(attrs, "title") ?? attribute(attrs, "caption");
			if (name !== undefined) {
				if (!PATHLIKE.test(name)) {
					report.push({
						kind: "code-caption",
						line: lineNumber,
						message: `code caption "${name}" is not a file path; kept as the file name`,
					});
				}
				fences.push({ filename: name });
			} else {
				fences.push({});
			}
			out.push(`${fenceMatch[1]}${fenceMatch[2]}${language}`);
			return;
		}

		if (IMPORT_LINE.test(line)) {
			out.push("");
			return;
		}

		const figureOpen = FIGURE_OPEN.exec(line);
		if (figureOpen) {
			figureCaption = attribute(figureOpen[1], "caption");
			out.push("");
			return;
		}
		if (FIGURE_CLOSE.test(line)) {
			figureCaption = undefined;
			out.push("");
			return;
		}

		const component = COMPONENT_LINE.exec(line);
		if (component) {
			if (component[1] === "") {
				report.push({
					kind: "component",
					line: lineNumber,
					message: `component <${component[2]}> dropped`,
				});
			}
			out.push("");
			return;
		}

		if (figureCaption !== undefined) {
			const image = IMAGE_IN_LINE.exec(line);
			if (image) figureCaptions.set(image[1], figureCaption);
		}

		const withoutCode = line.replace(/`[^`]*`/g, "");
		const html = withoutCode.match(INLINE_HTML);
		if (html) {
			report.push({
				kind: "inline-html",
				line: lineNumber,
				message: `inline HTML becomes plain text: ${[...new Set(html)].join(" ")}`,
			});
		}
		out.push(line);
	});

	const blocks = markdownToPortableText(out.join("\n"));

	let codeIndex = 0;
	for (const block of blocks) {
		if (block._type === "code") {
			const meta = fences[codeIndex++];
			if (meta?.filename !== undefined) block.filename = meta.filename;
		} else if (block._type === "image") {
			const asset = block.asset as { url?: string } | undefined;
			const href = asset?.url ?? "";
			const alt = typeof block.alt === "string" ? block.alt : "";
			const resolved = options.resolveImage(href, alt);
			block.asset = {
				url: resolved.url,
				...(resolved.mediaId ? { _ref: resolved.mediaId } : {}),
			};
			const caption = figureCaptions.get(href);
			if (caption !== undefined) block.caption = caption;
		}
	}

	return { blocks, report };
}
