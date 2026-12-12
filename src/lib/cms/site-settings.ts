// The site settings the pages draw (spec 066, E5 part 2 stage 1; plan Decisions 3 to 5): Site Title, Tagline, the
// GitHub and LinkedIn profiles and the Default Social Image, read through EmDash's own reader. Each value falls back
// on its own to the code value in src/config, so with nothing filled in every page is what it was. `resolveSiteSettings`
// is pure and holds every rule; `readSiteSettings` is the one read. A failed read throws, so the route answers its error
// page (the 500 page draws `codeSiteSettings`, which stays for good). It lives in src/lib/cms/ because that is the one
// place that may import EmDash.
import { getImage } from "astro:assets";
import { getSiteSettingsWithCacheHint, type SiteSettings } from "emdash";
import { socialNavigation, type NavigationItem } from "../../config/navigation.ts";
import { site } from "../../config/site.ts";
import { pixels, shareImageTransform } from "./media.ts";

const MEDIA_ROUTE = "/_emdash/api/media/file/";

export interface SiteSettingsView {
  /** Site Title, trimmed, else the code name. */
  name: string;
  /** Tagline, trimmed, else the code default description. */
  description: string;
  /** GitHub then LinkedIn; labels, icons and order are fixed in code. */
  social: readonly NavigationItem[];
  /** The Default Social Image when it is usable (media address and stored size), else undefined. */
  shareImage?: { source: string; width: number; height: number; alt: string };
}

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** A username or an `https://` address to a safe `https://` link; empty means the code address. */
function profileHref(value: unknown, base: string): string | undefined {
  let entry = text(value);
  if (entry.startsWith("@")) entry = entry.slice(1).trim();
  if (entry === "") return undefined;
  if (entry.startsWith("https://")) {
    try {
      return new URL(entry).href;
    } catch {
      // not an address after all: treat it as a username below
    }
  }
  return `${base}${encodeURIComponent(entry)}`;
}

function shareImageOf(settings: Partial<SiteSettings>, name: string): SiteSettingsView["shareImage"] {
  const image = settings.seo?.defaultOgImage;
  const url = image?.url;
  const width = pixels(image?.width);
  const height = pixels(image?.height);
  if (!image || typeof url !== "string" || !url.startsWith(MEDIA_ROUTE) || !width || !height) return undefined;
  let key: string;
  try {
    key = decodeURIComponent(url.slice(MEDIA_ROUTE.length));
  } catch {
    return undefined;
  }
  if (key === "") return undefined;
  return { source: `${MEDIA_ROUTE}${encodeURIComponent(key)}`, width, height, alt: text(image.alt) || name };
}

/** The settings as the pages draw them. Pure: `undefined` gives the code values. */
export function resolveSiteSettings(data: Partial<SiteSettings> | undefined): SiteSettingsView {
  const settings = data ?? {};
  const name = text(settings.title) || site.name;
  const [codeGithub, codeLinkedin] = socialNavigation;
  const github = profileHref(settings.social?.github, "https://github.com/");
  const linkedin = profileHref(settings.social?.linkedin, "https://www.linkedin.com/in/");
  const view: SiteSettingsView = {
    name,
    description: text(settings.tagline) || site.defaultDescription,
    social: [
      { ...codeGithub!, href: github ?? codeGithub!.href },
      { ...codeLinkedin!, href: linkedin ?? codeLinkedin!.href },
    ],
  };
  const shareImage = shareImageOf(settings, name);
  if (shareImage) view.shareImage = shareImage;
  return view;
}

/** What every page draws when nothing is filled in, and what the 500 page draws when the read fails. */
export const codeSiteSettings: SiteSettingsView = resolveSiteSettings(undefined);

/** The one settings read, with EmDash's cache hint (`emdash:settings`). Throws when the read fails. */
export async function readSiteSettings(): Promise<{ settings: SiteSettingsView; cacheHint: { tags: string[] } }> {
  const { data, cacheHint } = await getSiteSettingsWithCacheHint();
  return { settings: resolveSiteSettings(data), cacheHint: { tags: [...(cacheHint.tags ?? [])] } };
}

/** The share image for a page that passed none: the CMS picture sized as the panel image is, else the code pair. */
export async function defaultShareImage(view: SiteSettingsView, origin: string): Promise<{ src: string; alt: string }> {
  const image = view.shareImage;
  if (!image) return { src: site.defaultImage, alt: site.defaultImageAlt };
  const source = new URL(image.source, origin).href;
  const sized = await getImage(shareImageTransform(source, image.width, image.height));
  return { src: sized.src, alt: image.alt };
}
