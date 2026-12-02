// Astro's live content collections file. EmDash reads its content through this loader. Slice 5
// installs the CMS and moves no page onto it, so no public route calls it yet (N1 in
// specs/053-emdash-install/contracts/configuration.md; tests/unit/site/no-content-reads.test.ts).
import { defineLiveCollection } from "astro:content";
import { emdashLoader } from "emdash/runtime";

export const collections = {
  _emdash: defineLiveCollection({ loader: emdashLoader() }),
};
