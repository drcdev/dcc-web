// Content collections (docs.astro.build/en/guides/content-collections/). Pages, project stories and posts live in
// EmDash; the collections left here are the assessment, the Now file, the reading paths and the career steps (slice 11).
import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { assertFileFormat } from "./lib/content/file-format.ts";
import { careerSchema } from "./content/collections/career-rules.ts";
import { assessmentSchema } from "./content/collections/assessment-rules.ts";
import { assertNowDate, nowSchema } from "./content/collections/now-rules.ts";
import { readingPathSchema } from "./content/collections/reading-path-rules.ts";

// `assessments`: one YAML file per self-assessment in src/content/assessments/; the file name is
// the id a post names in its components (specs/037-wayfinder-self-assessment/data-model.md).
const assessments = defineCollection({
  loader: glob({
    pattern: "*.{yaml,yml}",
    base: "./src/content/assessments",
    generateId: ({ entry }) => {
      assertFileFormat("assessment", `src/content/assessments/${entry}`);
      return entry.replace(/\.yaml$/, "");
    },
  }),
  schema: assessmentSchema,
});

// `now`: the one Now file, src/content/now/now.mdx: the date and four topics in its front matter and
// the "open to" line as its body. The date check reads the raw text (specs/040-home-now-start-here).
const now = defineCollection({
  loader: glob({
    pattern: "*.{md,mdx}",
    base: "./src/content/now",
    generateId: ({ entry, base }) => {
      assertFileFormat("now", `src/content/now/${entry}`);
      assertNowDate(`src/content/now/${entry}`, readFileSync(resolve(fileURLToPath(base), entry), "utf-8"));
      return entry.replace(/\.mdx$/, "");
    },
  }),
  schema: nowSchema(),
});

// `readingPaths`: one YAML file per "Start here" path in src/content/reading-paths/. The id is the file
// name. Rules that span files (duplicates, the four-path limit) run in
// src/lib/reading-paths.ts when the home page is built (contracts/build-errors.md R04 to R07).
const readingPaths = defineCollection({
  loader: glob({
    pattern: "*.{yaml,yml}",
    base: "./src/content/reading-paths",
    generateId: ({ entry }) => {
      assertFileFormat("reading path", `src/content/reading-paths/${entry}`);
      return entry.replace(/\.yaml$/, "");
    },
  }),
  schema: readingPathSchema(),
});

// `career`: one YAML file per career step in src/content/career/; the file name is the id. Rules that
// span files (the current role, missing and draft posts) live in src/content/collections/career-rules.ts
// and run when the About page builds (specs/041-career-timeline/contracts/build-errors.md). No files means no steps.
const career = defineCollection({
  loader: glob({
    pattern: "*.{yaml,yml}",
    base: "./src/content/career",
    generateId: ({ entry }) => {
      assertFileFormat("career step", `src/content/career/${entry}`);
      return entry.replace(/\.yaml$/, "");
    },
  }),
  schema: careerSchema(),
});

export const collections = { assessments, now, readingPaths, career };
