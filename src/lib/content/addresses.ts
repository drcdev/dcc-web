// Addresses and slugs from file paths, and the address helpers the components use. The path helpers
// (`addressFromPath`, `idFromPath`, `slugFromPath`, `slugFromPostPath`) are read by the migration tool
// (scripts/migrate-content, kept until slice 12), which reads the old files from `main` in git. Nothing here
// reads the file system, so pages drawn on request by the Worker can import the href helpers.
import { contentError } from "./errors.ts";

const PAGE_DIR = "src/content/pages";
const PROJECT_DIR = "src/content/projects";
const NAME = /^[a-z0-9-]+$/;
const NAME_RULE = "lower-case letters, digits and hyphens";

/** The address of a page file, given its path below src/content/pages/ (for example `legal/index.mdx`). */
export function addressFromPath(path: string): string {
  const segments = path.replace(/\.mdx?$/, "").split("/");
  if (segments.at(-1) === "index") segments.pop();
  if (!segments.every((segment) => NAME.test(segment))) {
    throw contentError("page", `${PAGE_DIR}/${path}`, `file and folder names may use only ${NAME_RULE}. Rename the file.`);
  }
  return segments.length === 0 ? "/" : `/${segments.join("/")}/`;
}

/** The collection entry id for a page file: `index` for the home page, else the address without its slashes. */
export function idFromPath(path: string): string {
  const address = addressFromPath(path);
  return address === "/" ? "index" : address.slice(1, -1);
}

/**
 * The slug of a post file, given its path below src/content/posts/: the file name without `.mdx`. Only the
 * migration script (scripts/migrate-content, deleted in slice 12) reads post files now.
 */
export function slugFromPostPath(path: string): string {
  return (path.split("/").at(-1) ?? path).replace(/\.mdx?$/, "");
}

/** The address of a post: `/writing/{slug}/`. */
export function postHref(slug: string): string {
  return `/writing/${slug}/`;
}

/** The address of a project's story: `/projects/{slug}/`. */
export function projectHref(slug: string): string {
  return `/projects/${slug}/`;
}

/**
 * The slug of a project file, given its path below src/content/projects/. Only the migration script
 * (scripts/migrate-content, deleted in slice 12) reads project files now, from `main` in git.
 */
export function slugFromPath(path: string): string {
  const file = `${PROJECT_DIR}/${path}`;
  if (path.includes("/")) {
    throw contentError("project", file, "project files must sit directly in the projects folder, not in a subfolder. Move the file.");
  }
  const slug = path.replace(/\.mdx?$/, "");
  if (!/^[a-z0-9-]{1,64}$/.test(slug)) {
    throw contentError("project", file, `file names may use only ${NAME_RULE} (up to 64 characters). Rename the file.`);
  }
  return slug;
}
