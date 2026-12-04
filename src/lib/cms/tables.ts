// Names the tables of a post body in the order they appear, so each drawn table sits in a region labelled
// "Table 1", "Table 2" and so on (slice 8, FR-010a; contracts/post-rendering.md P3). Pure: the Portable Text
// goes in and a copy comes out; the original is not changed. The label rides on the node as `label`, which
// the site's BlockTable reads, because the Portable Text renderer hands a block component only its node.

/** A copy of `content` with `label` set on every top-level `table` node, in body order. */
export function numberTables(content: readonly unknown[]): unknown[] {
  let count = 0;
  return content.map((block) => {
    if (typeof block !== "object" || block === null || (block as { _type?: unknown })._type !== "table") return block;
    count += 1;
    return { ...(block as object), label: `Table ${count}` };
  });
}
