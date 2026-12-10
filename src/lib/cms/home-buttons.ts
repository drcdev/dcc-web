// The home card's buttons (page fields to built-ins, stage 1; FR-001 to FR-007). The `home-buttons` menu wins when
// it holds at least one usable link; otherwise the four old `intro_*link*` fields, passed in unchanged, still draw.
// A link is usable with a label and an address that is one slash or https:// (LINK_TARGET); only two show.
import { LINK_TARGET } from "../content-model.ts";
import type { MenuLink } from "./navigation.ts";

export interface HomeButton {
  label: string;
  href: string;
}

export function chooseHomeButtons(menu: readonly MenuLink[] | undefined, fallback: HomeButton[]): HomeButton[] {
  const usable = (menu ?? []).flatMap((link) => {
    const label = link.label.trim();
    return label !== "" && LINK_TARGET.test(link.href) ? [{ label, href: link.href }] : [];
  });
  return usable.length > 0 ? usable.slice(0, 2) : fallback;
}
