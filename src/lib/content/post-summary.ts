// What cards, listings, the feed and the home section need from a post
// (data-model.md "PostSummary"). Types only, so components and pure functions can
// import it without the content layer. Slice 8 made this the one post summary: the feature
// picture is EmDash's image value, read through the media URL and the image endpoint.
import type { PostImageValue } from "../cms/media.ts";

export interface PostSummary {
  slug: string;
  /** `/writing/{slug}/` */
  href: string;
  title: string;
  summary: string;
  date: Date;
  updated?: Date;
  /** The first topic is the main topic. At most one series, so a post in two shows one series marker. */
  topics: string[];
  /**
   * Every category the post is in, a series included whichever it is. Lists read this, so a post in both
   * series is on both series pages; `topics` is what the post's pills show. Absent means `topics`.
   */
  categories?: string[];
  featureImage?: { value: PostImageValue; alt: string; caption?: string };
  featured: boolean;
  draft: boolean;
  minutesRead: number;
}
