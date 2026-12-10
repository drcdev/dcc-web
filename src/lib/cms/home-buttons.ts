// The home card's buttons (page fields to built-ins, stages 1 and 3). The `home-buttons` menu is the only source; with no
// usable link the card draws no buttons.
// A link is usable with a label and an address that is one slash or https:// (LINK_TARGET); only two show.
import { LINK_TARGET } from "../content-model.ts";
import type { MenuLink } from "./navigation.ts";

export interface HomeButton {
  label: string;
  href: string;
}

export function chooseHomeButtons(menu: readonly MenuLink[] | undefined): HomeButton[] {
  const usable = (menu ?? []).flatMap((link) => {
    const label = link.label.trim();
    return label !== "" && LINK_TARGET.test(link.href) ? [{ label, href: link.href }] : [];
  });
  return usable.slice(0, 2);
}
