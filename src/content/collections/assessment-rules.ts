// The `assessments` collection's rules: its schema (specs/037-wayfinder-self-assessment/data-model.md
// section 1; contracts/assessment-data.md rows A1 to A3; specs/054-posts-from-emdash/data-model.md
// section 4: a required `post` address and no shift anchors) and the lookup of an assessment by id
// (row A4). Strict throughout, so an unknown or misspelled key fails the build, and Astro names the
// file. Zod comes from Astro's own re-export (docs.astro.build/en/reference/modules/astro-zod/).
// Pure; the reader in src/lib/assessment/ loads the collection.
import { z } from "astro/zod";
import { contentError } from "../../lib/content/errors.ts";

const text = z.string({ error: "Write this as text." }).trim().min(1, "This text cannot be empty.");
const slug = z
  .string({ error: "Write this as a lower-case id, for example see-the-whole-system." })
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lower-case letters, digits and single hyphens only.");

const shift = z.strictObject({
  id: slug,
  name: text,
  from: text,
  to: text,
  practicalApplication: text,
  statements: z.array(text).length(3, "Each shift needs exactly three statements."),
});

export const assessmentSchema = z
  .strictObject({
    title: text,
    intro: text,
    // The address of the post the assessment goes with, the one link its result and printable sheet carry.
    post: z
      .string({ error: "Write this as the post's address, for example /writing/a-post/." })
      .regex(/^\/writing\/[a-z0-9]+(-[a-z0-9]+)*\/$/, "Write the post's address as /writing/<slug>/, with lower-case letters, digits and single hyphens."),
    scale: z.array(text).length(5, "The scale needs exactly five labels, low to high."),
    shifts: z.array(shift).length(5, "An assessment needs exactly five shifts."),
  })
  .superRefine((value, context) => {
    if (value.scale[0] !== "Rarely" || value.scale[4] !== "Almost always") {
      context.addIssue({
        code: "custom",
        path: ["scale"],
        message: 'The scale must start with "Rarely" and end with "Almost always".',
      });
    }
    if (new Set(value.scale).size !== value.scale.length) {
      context.addIssue({ code: "custom", path: ["scale"], message: "The scale labels must all be different." });
    }
    const seen = new Set<string>();
    for (const item of value.shifts) {
      if (seen.has(item.id)) {
        context.addIssue({
          code: "custom",
          path: ["shifts"],
          message: `Two shifts share the id "${item.id}". Give each shift its own id.`,
        });
      }
      seen.add(item.id);
    }
  });

export type Assessment = z.infer<typeof assessmentSchema>;

export type Assessments = Readonly<Record<string, Assessment>>;

export function findAssessment(file: string, id: string, known: Assessments): Assessment {
  const found = known[id];
  if (found) return found;
  throw contentError(
    "assessment",
    file,
    `assessment="${id}" has no data file in src/content/assessments/. The known assessments are: ${Object.keys(known).join(", ") || "none"}.`,
  );
}
