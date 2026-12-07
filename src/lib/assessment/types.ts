// The self-assessment's shape (specs/057-last-content-from-emdash/data-model.md section 4). STUB: the type is
// final; Phase 6 (T033) writes `checkAssessment`.

type Text = string;

export interface Shift {
  id: string;
  name: Text;
  from: Text;
  to: Text;
  practicalApplication: Text;
  statements: readonly [Text, Text, Text];
}

export interface Assessment {
  title: Text;
  intro: Text;
  post: `/writing/${string}/`;
  scale: readonly [Text, Text, Text, Text, Text];
  shifts: readonly [Shift, Shift, Shift, Shift, Shift];
}

/** One message per broken rule, naming the rule; an empty list when the value is valid. */
export function checkAssessment(value: unknown): string[] {
  void value;
  throw new Error("not implemented: slice 11 Phase 6 (T033)");
}
