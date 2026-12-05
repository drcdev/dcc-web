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
