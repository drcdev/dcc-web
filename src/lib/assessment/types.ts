// The self-assessment's shape (specs/057-last-content-from-emdash/data-model.md section 4) and the check of the
// rules the former YAML schema enforced (specs/037 contracts/assessment-data.md rows A1 to A3). Pure.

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

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const POST = /^\/writing\/[a-z0-9]+(-[a-z0-9]+)*\/$/;
const TOP_KEYS = ["title", "intro", "post", "scale", "shifts"];
const SHIFT_KEYS = ["id", "name", "from", "to", "practicalApplication", "statements"];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

/** One message per broken rule, naming the rule; an empty list when the value is valid. */
export function checkAssessment(value: unknown): string[] {
  if (!isRecord(value)) return ["The assessment must be an object with title, intro, post, scale and shifts."];
  const problems: string[] = [];
  for (const key of Object.keys(value)) {
    if (!TOP_KEYS.includes(key)) problems.push(`Unknown key "${key}" in the assessment: remove it.`);
  }
  for (const key of ["title", "intro"] as const) {
    if (!isText(value[key])) problems.push(`The ${key} must be text and cannot be empty.`);
  }
  if (typeof value.post !== "string" || !POST.test(value.post)) {
    problems.push("The post must be the post's address as /writing/<slug>/, with lower-case letters, digits and single hyphens.");
  }

  const scale = value.scale;
  if (!Array.isArray(scale) || scale.length !== 5) {
    problems.push("The scale needs exactly five labels, low to high.");
  } else {
    if (!scale.every(isText)) problems.push("Every scale label must be text and cannot be empty.");
    if (scale[0] !== "Rarely") problems.push('The scale must start with "Rarely" (the first label).');
    if (scale[4] !== "Almost always") problems.push('The scale must end with "Almost always" (the last label).');
    if (new Set(scale).size !== scale.length) problems.push("The scale labels must all be different: one is repeated.");
  }

  const shifts = value.shifts;
  if (!Array.isArray(shifts) || shifts.length !== 5) {
    problems.push("An assessment needs exactly five shifts.");
  } else {
    const seen = new Set<string>();
    shifts.forEach((shift: unknown, index) => {
      const at = `Shift ${index + 1}`;
      if (!isRecord(shift)) {
        problems.push(`${at} must be an object.`);
        return;
      }
      for (const key of Object.keys(shift)) {
        if (!SHIFT_KEYS.includes(key)) problems.push(`Unknown key "${key}" in ${at}: remove it.`);
      }
      if (typeof shift.id !== "string" || !SLUG.test(shift.id)) {
        problems.push(`${at} has an id that is not lower-case letters, digits and single hyphens.`);
      } else if (seen.has(shift.id)) {
        problems.push(`Two shifts share the id "${shift.id}". Give each shift its own id.`);
      } else {
        seen.add(shift.id);
      }
      for (const key of ["name", "from", "to"] as const) {
        if (!isText(shift[key])) problems.push(`${at} needs ${key} text.`);
      }
      if (!isText(shift.practicalApplication)) problems.push(`${at} needs practical application text.`);
      const statements = shift.statements;
      if (!Array.isArray(statements) || statements.length !== 3) {
        problems.push(`${at} needs exactly three statements.`);
      } else if (!statements.every(isText)) {
        problems.push(`Every statement in ${at} must be text and cannot be empty.`);
      }
    });
  }
  return problems;
}
