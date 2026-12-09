// RSS 2.0 check for the served feed (issue #263, W4). Custom on purpose (constitution Principle III): no maintained
// npm RSS validator exists, and the W3C Feed Validation Service is online only. The rules come from the RSS 2.0
// specification, https://www.rssboard.org/rss-specification, section by section; the clause is named beside each.
// Parsed with `fast-xml-parser`, the parser `@astrojs/rss` itself uses.
import { XMLParser, XMLValidator } from "fast-xml-parser";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  isArray: (name) => ["channel", "item", "category"].includes(name),
});

type Node = Record<string, unknown>;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// RFC 822 date-time: optional weekday, day, month, year, hh:mm[:ss], zone.
const RFC822 =
  /^(?:([A-Za-z]{3}),\s*)?(\d{1,2})\s+([A-Za-z]{3})\s+(\d{2}|\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?\s+(GMT|UT|[ECMP][SD]T|[A-IK-Za-ik-z]|[+-]\d{4})$/;

const text = (value: unknown): string => {
  if (typeof value === "string") return value.trim();
  if (value && typeof value === "object" && "#text" in value) return String((value as Node)["#text"]).trim();
  return "";
};
const list = (value: unknown): unknown[] => (value === undefined ? [] : Array.isArray(value) ? value : [value]);
const isAbsoluteUrl = (value: string) => {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

// "Required channel elements" and "Optional channel elements": the elements RSS 2.0 defines for a channel (item is the
// channel's items). "Elements of <item>": the elements it defines for an item. "Extending RSS": anything else must be
// in a namespace, so an unprefixed child outside these lists is a problem.
const CHANNEL_ELEMENTS = new Set([
  "title", "link", "description", "language", "copyright", "managingEditor", "webMaster", "pubDate", "lastBuildDate",
  "category", "generator", "docs", "cloud", "ttl", "image", "rating", "textInput", "skipHours", "skipDays", "item",
]);
const ITEM_ELEMENTS = new Set(["title", "link", "description", "author", "category", "comments", "enclosure", "guid", "pubDate", "source"]);
const unknownElements = (node: Node, allowed: Set<string>) =>
  Object.keys(node).filter((key) => !key.startsWith("@_") && key !== "#text" && !key.includes(":") && !allowed.has(key));

/** Problems with one RFC 822 date, or `undefined` when it is a real date. */
function dateProblem(value: string): string | undefined {
  const match = RFC822.exec(value);
  if (!match) return "is not an RFC 822 date";
  const [, weekday, dayText, monthName, yearText, hour, minute, second] = match;
  const month = MONTHS.findIndex((name) => name.toLowerCase() === monthName!.toLowerCase());
  if (month < 0) return `has an unknown month "${monthName}"`;
  // The spec allows a two- or four-digit year (four preferred); a two-digit year is read as 19xx from 70, else 20xx.
  const year = yearText!.length === 2 ? (Number(yearText) >= 70 ? 1900 : 2000) + Number(yearText) : Number(yearText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month, day));
  if (date.getUTCMonth() !== month || date.getUTCDate() !== day) return "names a day that does not exist";
  if (Number(hour) > 23 || Number(minute) > 59 || (second !== undefined && Number(second) > 59)) return "has a time that does not exist";
  if (weekday && WEEKDAYS[date.getUTCDay()]!.toLowerCase() !== weekday.toLowerCase()) {
    return `has the weekday ${weekday}, but the date is a ${WEEKDAYS[date.getUTCDay()]}`;
  }
  return undefined;
}

/** One plain message per broken rule; `[]` for a valid RSS 2.0 feed. */
export function rssProblems(xml: string): string[] {
  const problems: string[] = [];
  const valid = XMLValidator.validate(xml);
  if (valid !== true) return [`the feed is not well-formed XML: ${valid.err.msg} (line ${valid.err.line})`];

  const root = parser.parse(xml) as Node;
  // "What is RSS?": the root is <rss>, and its version attribute must be 2.0.
  const rss = root["rss"] as Node | undefined;
  if (!rss) return ["the root element is not <rss>"];
  if (rss["@_version"] !== "2.0") problems.push(`the rss version attribute is "${String(rss["@_version"])}", not "2.0"`);

  // "What is RSS?": an <rss> element has a single <channel> sub-element.
  const channels = list(rss["channel"]) as Node[];
  if (channels.length !== 1) return [...problems, `the feed has ${channels.length} channel elements, not exactly one`];
  const channel = channels[0]!;

  // "Required channel elements": title, link (the URL to the website) and description.
  for (const name of ["title", "link", "description"]) {
    if (!text(channel[name])) problems.push(`the channel has no ${name}`);
  }
  for (const name of unknownElements(channel, CHANNEL_ELEMENTS)) {
    problems.push(`the channel has the element <${name}>, which RSS 2.0 does not define and which is not in a namespace`);
  }
  const channelLink = text(channel["link"]);
  if (channelLink && !isAbsoluteUrl(channelLink)) problems.push(`the channel link "${channelLink}" is not an absolute http or https URL`);

  // "Optional channel elements", language: a language code (W3C definitions allow a primary tag and subtags).
  const language = text(channel["language"]);
  if (channel["language"] !== undefined && !/^[a-z]{2,3}(-[a-z0-9]{1,8})*$/i.test(language)) {
    problems.push(`the channel language "${language}" is not a language tag`);
  }

  // "Optional channel elements": every date-time in RSS is an RFC 822 date (pubDate, lastBuildDate).
  for (const name of ["pubDate", "lastBuildDate"]) {
    if (channel[name] === undefined) continue;
    const problem = dateProblem(text(channel[name]));
    if (problem) problems.push(`the channel ${name} "${text(channel[name])}" ${problem}`);
  }

  const items = list(channel["item"]) as Node[];
  const guids = new Set<string>();
  items.forEach((item, index) => {
    const label = `item ${index + 1}`;
    // "Elements of <item>": all optional, but at least one of title or description must be present.
    if (!text(item["title"]) && !text(item["description"])) problems.push(`${label} has neither a title nor a description (needs title or description)`);
    for (const name of unknownElements(item, ITEM_ELEMENTS)) {
      problems.push(`${label} has the element <${name}>, which RSS 2.0 does not define and which is not in a namespace`);
    }
    // "Elements of <item>", link: the URL of the item.
    const link = text(item["link"]);
    if (item["link"] !== undefined && !isAbsoluteUrl(link)) problems.push(`${label} link "${link}" is not an absolute http or https URL`);
    if (item["pubDate"] !== undefined) {
      const problem = dateProblem(text(item["pubDate"]));
      if (problem) problems.push(`${label} pubDate "${text(item["pubDate"])}" ${problem}`);
    }
    // "<guid> sub-element of <item>": isPermaLink defaults to true, so the guid is then a URL; with false it is any
    // string. The guid is a string that identifies the item, so two items must not share one.
    if (item["guid"] !== undefined) {
      const guid = text(item["guid"]);
      const permaLink = (item["guid"] as Node)["@_isPermaLink"] !== "false";
      if (!guid) problems.push(`${label} has an empty guid`);
      else if (permaLink && !isAbsoluteUrl(guid)) problems.push(`${label} guid "${guid}" is a permalink but not an absolute URL`);
      if (guid && guids.has(guid)) problems.push(`${label} guid "${guid}" is not unique (duplicate guid)`);
      guids.add(guid);
    }
    // "<category> sub-element of <item>": a string naming the category.
    for (const category of list(item["category"])) {
      if (!text(category)) problems.push(`${label} has an empty category`);
    }
    // Extension: dcterms:modified is a W3C date-time (ISO 8601).
    if (item["dcterms:modified"] !== undefined) {
      const value = text(item["dcterms:modified"]);
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(value) || Number.isNaN(Date.parse(value))) {
        problems.push(`${label} dcterms:modified "${value}" is not an ISO 8601 date-time`);
      }
    }
  });

  // "Extending RSS": elements and attributes outside the page are allowed only in a namespace, so every prefix used
  // must be declared by an xmlns:<prefix> attribute on <rss>.
  const declared = new Set(Object.keys(rss).filter((key) => key.startsWith("@_xmlns:")).map((key) => key.slice(8)));
  const body = xml.replace(/<!--[\s\S]*?-->/g, "").replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "");
  const used = new Set<string>();
  for (const tag of body.matchAll(/<\/?([A-Za-z_][\w.-]*):[\w.-]+/g)) used.add(tag[1]!);
  for (const open of body.matchAll(/<[^!?\/>][^>]*>/g)) {
    for (const attr of open[0].matchAll(/\s([A-Za-z_][\w.-]*):[\w.-]+\s*=/g)) used.add(attr[1]!);
  }
  used.delete("xml");
  used.delete("xmlns");
  for (const prefix of used) {
    if (!declared.has(prefix)) problems.push(`the prefix "${prefix}:" is used but not declared by xmlns:${prefix} on <rss>`);
  }
  return problems;
}
