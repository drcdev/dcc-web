// The `assessments` collection's rules: its schema (specs/037-wayfinder-self-assessment/data-model.md
// section 1; contracts/assessment-data.md rows A1 to A3; specs/054-posts-from-emdash/data-model.md
// section 4: a required `post` address and no shift anchors) and the build-time checks on a post that
// renders it (rows A4, A5, A7, A10; the file posts go in slice 8). Strict throughout, so an unknown or misspelled key fails the build,
// and Astro names the file. Zod comes from Astro's own re-export
// (docs.astro.build/en/reference/modules/astro-zod/). Pure; the reader in src/lib/assessment/
// loads the collection and the post route calls the checks.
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
export type AssessmentShift = Assessment["shifts"][number];

/**
 * A10: a Practical Application text that moved to the data file must not stay in the post's prose
 * (FR-004), so the text lives in one place.
 */
export function checkNoMovedText({ file, body, assessment }: { file: string; body: string; assessment: Assessment }): void {
  const stillThere = (text: string) => body.includes(text);
  for (const shift of assessment.shifts) {
    if (stillThere(shift.practicalApplication)) {
      throw contentError(
        "post",
        file,
        `the practicalApplication text of "${shift.name}" is still in the post. Replace it with <PracticalApplication shift="${shift.id}" />.`,
      );
    }
  }
}

/**
 * The assessment ids a post body names: `used` for either component, `withBlock` for
 * those it renders a `SelfAssessment` block for (the A9 check applies to those only).
 */
export function assessmentsNamedIn(body: string): { used: string[]; withBlock: string[] } {
  const ids = (pattern: RegExp) => [...new Set([...body.matchAll(pattern)].map((match) => match[1]!))];
  return {
    used: ids(/<(?:PracticalApplication|SelfAssessment)\b[^>]*\bassessment="([^"]*)"/g),
    withBlock: ids(/<SelfAssessment\b[^>]*\bassessment="([^"]*)"/g),
  };
}

export type Assessments = Readonly<Record<string, Assessment>>;

export function findAssessment(file: string, id: string, known: Assessments): Assessment {
  const found = known[id];
  if (found) return found;
  throw contentError(
    "post",
    file,
    `assessment="${id}" has no data file in src/content/assessments/. The known assessments are: ${Object.keys(known).join(", ") || "none"}.`,
  );
}

export function findShift(file: string, assessment: Assessment, id: string): AssessmentShift {
  const found = assessment.shifts.find((shift) => shift.id === id);
  if (found) return found;
  throw contentError(
    "post",
    file,
    `shift="${id}" is not a shift of this assessment. The known shifts are: ${assessment.shifts.map((shift) => shift.id).join(", ")}.`,
  );
}

/** A7: the post renders the block for an assessment once. */
export function checkBlockTargets({ file, id, blockCount }: { file: string; id: string; blockCount: number }): void {
  if (blockCount > 1) {
    throw contentError("post", file, `the self-assessment "${id}" is rendered ${blockCount} times. Render <SelfAssessment assessment="${id}" /> once.`);
  }
}
