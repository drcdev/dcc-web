// The six controlled Category terms as they hold today's wording, for tests that draw a topic name or
// description. The site reads these from the CMS; tests pass them as `locals` (spec Assumptions table).
// Layer: test data.
import type { TopicTerm } from "../../src/lib/cms/topics.ts";

export const TODAY_TOPIC_TERMS: readonly TopicTerm[] = [
  { slug: "compliant-data", label: "High-compliance data and integration", description: "Moving and protecting data where the rules are strict: integration patterns, audit trails and the trade-offs that regulated systems force." },
  { slug: "technology-teams", label: "High-performing technology teams", description: "What makes a technology team effective over years, not sprints: how they decide, how they hand work over and how they keep learning." },
  { slug: "agentic-ai", label: "Agentic AI in legacy environments", description: "Putting AI agents to work next to systems that nobody wants to touch: where they help, where they get in the way and how to keep them safe." },
  { slug: "healthtech-leadership", label: "Healthcare technology leadership", description: "Leading technology in healthcare: working with clinicians, earning trust and delivering change in organisations that cannot stop." },
  { slug: "drift", label: "Drift", description: "Hands-on exploration of emerging technology: trying new tools, building real projects and writing up what worked and what didn't." },
  { slug: "convergence", label: "Convergence", description: "Systems leadership: how to create alignment, work through complexity and lead change when the path forward isn't clear." },
];

/** A `locals` value for the Astro container's `locals` option. */
export const topicLocals = { topicTerms: [...TODAY_TOPIC_TERMS] };

/** A `locals` value with every today term except the named slugs, as a site where those terms do not exist. */
export function topicLocalsWithout(...slugs: string[]): App.Locals {
  return { topicTerms: TODAY_TOPIC_TERMS.filter((term) => !slugs.includes(term.slug)) } as unknown as App.Locals;
}

/** The term holding today's wording for a controlled id. */
export function todayTerm(id: string): { label: string; description: string } {
  const term = TODAY_TOPIC_TERMS.find((candidate) => candidate.slug === id);
  if (!term?.label || !term.description) throw new Error(`No today term with wording for "${id}".`);
  return { label: term.label, description: term.description };
}
