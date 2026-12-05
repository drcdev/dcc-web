// Caps the display width of a wide body picture at the post column (slice 8, FR-009; contracts/post-rendering.md
// P4). EmDash's image block writes `sizes` from the display width, else the picture's own width, so a picture
// wider than the column would name a width the page never shows. Pure: the Portable Text goes in and a copy comes out.

const COLUMN_WIDTH = 1280;

const stored = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);

/** A copy of `content` where each top-level `image` wider than the column and with no display width gets 1280. */
export function capWideImages(content: readonly unknown[]): unknown[] {
  return content.map((block) => {
    if (typeof block !== "object" || block === null) return block;
    const node = block as { _type?: unknown; width?: unknown; displayWidth?: unknown; asset?: { width?: unknown } };
    if (node._type !== "image" || node.displayWidth !== undefined) return block;
    const width = stored(node.width) || stored(node.asset?.width);
    return width > COLUMN_WIDTH ? { ...node, displayWidth: COLUMN_WIDTH } : block;
  });
}

/** What EmDash's media provider returns for one media id; only the size is used. */
export type MediaSizeLookup = (id: string) => Promise<{ width?: number; height?: number } | null | undefined>;

type ImageNode = { _type?: unknown; width?: unknown; height?: unknown; asset?: { _ref?: unknown } };
const refOf = (block: unknown): string | undefined => {
  if (typeof block !== "object" || block === null) return undefined;
  const node = block as ImageNode;
  if (node._type !== "image" || (stored(node.width) && stored(node.height))) return undefined;
  const ref = node.asset?._ref;
  return typeof ref === "string" && ref ? ref : undefined;
};

/**
 * A copy of `content` where each top-level `image` that has a media id but no width or height gets the two
 * numbers from its media record (issue #244: the migration stored body pictures without them, and EmDash's image
 * block resizes only a picture whose size it knows). Only the size is copied: the placeholder fields would make the
 * image block write an inline style, which the content security policy forbids. A missing lookup, record, size or
 * a lookup that throws leaves the block as it was.
 */
export async function fillImageSizes(content: readonly unknown[], lookup: MediaSizeLookup | undefined): Promise<unknown[]> {
  if (!lookup) return [...content];
  const refs = [...new Set(content.map(refOf).filter((ref): ref is string => ref !== undefined))];
  const sizes = new Map<string, { width: number; height: number }>();
  await Promise.all(
    refs.map(async (ref) => {
      try {
        const record = await lookup(ref);
        const width = stored(record?.width);
        const height = stored(record?.height);
        if (width && height) sizes.set(ref, { width, height });
      } catch {
        // The picture stays as stored.
      }
    }),
  );
  return content.map((block) => {
    const ref = refOf(block);
    const size = ref ? sizes.get(ref) : undefined;
    return size ? { ...(block as object), ...size } : block;
  });
}
