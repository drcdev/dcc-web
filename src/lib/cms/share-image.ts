// The panel's share image (spec 058, FR-003, FR-004; plan Decision 3). The admin stores the picture as
// `/_emdash/api/media/file/<storageKey>`; a bare media id is also accepted. The record gives the size and alt
// text, and Astro's image endpoint sizes it to a 1200 px JPEG, as a post's feature picture is. A missing
// record, a record with no stored size or an address that is not EmDash media falls back as if the panel image
// were empty; a failed read throws. It lives in src/lib/cms/ because that is the one place that may import EmDash.
import { getImage } from "astro:assets";
import { MediaRepository } from "emdash";
import { getDb } from "emdash/runtime";
import { pixels } from "./media.ts";

const MEDIA_ROUTE = "/_emdash/api/media/file/";

/** The sized address and alt text of the panel image, or undefined when the entry should fall back. */
export async function readPanelImage(
  value: string | undefined,
  context: { origin: string; title: string },
): Promise<{ src: string; alt: string } | undefined> {
  const reference = value?.trim();
  if (!reference) return undefined;
  const repository = new MediaRepository(await getDb());
  let id: string | undefined;
  if (reference.startsWith(MEDIA_ROUTE)) {
    const key = decodeURIComponent(reference.slice(MEDIA_ROUTE.length));
    id = (await repository.findIdsByStorageKeys([key])).get(key);
  } else if (/^[A-Za-z0-9_-]+$/.test(reference)) {
    id = reference;
  }
  if (!id) return undefined;
  const item = await repository.findById(id);
  const width = pixels(item?.width);
  const height = pixels(item?.height);
  if (!item || !width || !height) return undefined;
  const source = new URL(`${MEDIA_ROUTE}${encodeURIComponent(item.storageKey)}`, context.origin).href;
  const sized = await getImage({ src: source, width: 1200, height: Math.round((1200 * height) / width), format: "jpeg" });
  return { src: sized.src, alt: item.alt?.trim() || context.title };
}
