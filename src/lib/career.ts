// Reads the career collection for the About page's timeline (specs/041-career-timeline). This is
// the only reader of the collection (FR-019); CareerTimeline.astro is the only caller. The rules
// that span files run here, so a bad set fails the About page build naming the step file. The posts a
// step names are plain slugs, resolved when the page is drawn: a rename is followed and a post that is
// missing or unpublished is left out (slice 8, FR-003a).
import { getCollection } from "astro:content";
import { checkCareer, type StepFile } from "../content/collections/career-rules.ts";
import { buildTimeline, type StepEntry, type Timeline } from "./content/career-view.ts";
import { namedPostsForRequest } from "./cms/request-posts.ts";

export async function getCareerTimeline(request: Request): Promise<Timeline> {
  const entries = await getCollection("career");
  if (entries.length === 0) return { steps: [], categories: [] };
  const files: StepFile[] = entries.map((entry) => ({
    id: entry.id,
    file: entry.filePath ?? `src/content/career/${entry.id}.yaml`,
    data: entry.data,
  }));
  checkCareer(files);
  const named = await namedPostsForRequest(request, [...new Set(files.flatMap((file) => file.data.posts ?? []))]);
  const posts = new Map([...named].map(([slug, post]) => [slug, { title: post.title, href: post.href }] as const));
  // Temporary adapter until Phase 5 (T028) moves the pages onto src/lib/cms/career.ts: files become entries.
  const steps = files.map(({ id, data }): StepEntry => {
    const { nextMove, achievements, leadership, awards, posts: named, ...rest } = data;
    return {
      id,
      ...rest,
      ...(nextMove ? { next_move: nextMove } : {}),
      ...(achievements ? { achievements: achievements.map((item) => ({ item })) } : {}),
      ...(leadership ? { leadership: leadership.map((item) => ({ item })) } : {}),
      ...(awards ? { awards: awards.map(({ href, ...award }) => ({ ...award, ...(href ? { link: href } : {}) })) } : {}),
      posts: (named ?? []).flatMap((slug) => posts.get(slug) ?? []),
    };
  });
  return buildTimeline(steps);
}
