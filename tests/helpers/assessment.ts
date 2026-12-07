// Test-owned assessment data for the unit and component tests of specs/037. It is not the site's
// real assessment: the tests never name real content, so editing the data file needs no test edit.
import type { Assessment } from "../../src/lib/assessment/types.ts";

/** The module's type with its readonly tuples made writable, so a test can edit a copy. */
type Writable<T> = { -readonly [K in keyof T]: Writable<T[K]> };
export type SampleAssessment = Writable<Assessment>;

const shiftNames = ["Alpha", "Bravo", "Charlie", "Delta", "Echo"];

export function sampleAssessment(): SampleAssessment {
  return {
    title: "Sample assessment",
    intro: "Three statements for each shift.",
    post: "/writing/sample-post/",
    scale: ["Rarely", "Sometimes", "Often", "Usually", "Almost always"],
    shifts: shiftNames.map((name) => ({
      id: name.toLowerCase(),
      name,
      from: `${name} from wording`,
      to: `${name} to wording`,
      practicalApplication: `Practise ${name} by doing the first thing. Ask: "What next?"`,
      statements: [0, 1, 2].map((n) => `${name} statement ${n + 1}.`),
    })),
  } as unknown as SampleAssessment;
}
