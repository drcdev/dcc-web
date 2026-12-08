// The posts one page draw reads, shared between the page and the sections on it (slice 8, T057; FR-002c,
// FR-024e). Home and About draw their text from page files, and the sections inside that text (Recent
// writing, Start here, the career timeline) need posts. The page calls `postsForRequest()` first, so a
// failed read reaches its error path before anything is drawn; the sections call it with the same request
// and get the same answer, so a draw makes one posts query however many sections ask. The redirect record
// is read at most once per draw, and only when a named post or project is missing.
import { getCareerTimeline } from "./career.ts";
import { getNow } from "./now.ts";
import { getReadingPaths } from "./reading-paths.ts";
import { getPublishedPosts, type CmsCacheHint, type CmsPostSummary } from "./posts.ts";
import { getPublishedProjects, type ProjectSummary } from "./projects.ts";
import { readPostRedirects, type RedirectRow } from "./redirects.ts";
import { resolveNamedPostMap } from "./resolve-posts.ts";

interface Draw {
  read: Promise<{ posts: CmsPostSummary[]; cacheHint: CmsCacheHint }>;
  projects?: Promise<{ projects: ProjectSummary[]; cacheHint: CmsCacheHint }>;
  rows?: Promise<readonly RedirectRow[]>;
  now?: Promise<Awaited<ReturnType<typeof getNow>>>;
  paths?: Promise<Awaited<ReturnType<typeof getReadingPaths>>>;
  career?: Promise<Awaited<ReturnType<typeof getCareerTimeline>>>;
}

const draws = new WeakMap<Request, Draw>();

function drawFor(request: Request): Draw {
  let draw = draws.get(request);
  if (!draw) {
    draw = { read: getPublishedPosts() };
    // A failed read is handled by whoever awaits it; this keeps an early rejection from going unhandled.
    draw.read.catch(() => undefined);
    draws.set(request, draw);
  }
  return draw;
}

/** The published posts for this request, newest first, with the cache hint. Throws when the read fails. */
export function postsForRequest(request: Request): Promise<{ posts: CmsPostSummary[]; cacheHint: CmsCacheHint }> {
  return drawFor(request).read;
}

/** The one project read this draw makes, started on the first ask. The early catch keeps a rejection nobody awaits yet from going unhandled. */
function projectsRead(draw: Draw): NonNullable<Draw["projects"]> {
  if (!draw.projects) {
    draw.projects = getPublishedProjects();
    draw.projects.catch(() => undefined);
  }
  return draw.projects;
}

/** The published projects for this request, newest first, with the cache hint. Throws when the read fails. */
export function projectsForRequest(request: Request): Promise<{ projects: ProjectSummary[]; cacheHint: CmsCacheHint }> {
  return projectsRead(drawFor(request));
}

/** Each named slug mapped to its current published post: a rename is followed, a missing or unpublished post is left out. */
export async function namedPostsForRequest(request: Request, slugs: readonly string[]): Promise<Map<string, CmsPostSummary>> {
  const draw = drawFor(request);
  const { posts } = await draw.read;
  return resolveNamedPostMap(slugs, posts, () => (draw.rows ??= readPostRedirects()));
}

/** Each named project slug mapped to its current published project: a rename under /projects/ is followed, a missing or unpublished one is left out. */
export async function namedProjectsForRequest(request: Request, slugs: readonly string[]): Promise<Map<string, ProjectSummary>> {
  const draw = drawFor(request);
  const { projects } = await projectsRead(draw);
  return resolveNamedPostMap(slugs, projects, () => (draw.rows ??= readPostRedirects()), "/projects/");
}

/** The Now entry for this request, read once however many sections ask (slice 11, FR-002a). The early catch keeps a rejection nobody awaits yet from going unhandled. */
export function nowForRequest(request: Request): Promise<Awaited<ReturnType<typeof getNow>>> {
  const draw = drawFor(request);
  if (!draw.now) {
    draw.now = getNow(request);
    draw.now.catch(() => undefined);
  }
  return draw.now;
}

/** The reading paths for this request, read once per draw. */
export function readingPathsForRequest(request: Request): Promise<Awaited<ReturnType<typeof getReadingPaths>>> {
  const draw = drawFor(request);
  if (!draw.paths) {
    draw.paths = getReadingPaths(request);
    draw.paths.catch(() => undefined);
  }
  return draw.paths;
}

/** The career timeline for this request, read once per draw. */
export function careerForRequest(request: Request): Promise<Awaited<ReturnType<typeof getCareerTimeline>>> {
  const draw = drawFor(request);
  if (!draw.career) {
    draw.career = getCareerTimeline(request);
    draw.career.catch(() => undefined);
  }
  return draw.career;
}
