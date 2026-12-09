// The RSS 2.0 checker used on the served feed (issue #263, W4). The valid sample is the real generator's output
// (`@astrojs/rss` over `feedOptions`), so no server is needed. Each rule is shown to reject a broken feed.
import { getRssString } from "@astrojs/rss";
import { describe, expect, it } from "vitest";
import { feedOptions } from "../../../src/lib/feed.ts";
import { rssProblems } from "../../helpers/rss-feed.ts";

const site = "https://example.test";
const posts = [
  { slug: "one", title: "One & <two>", summary: "The first post.", date: new Date("2026-06-01T00:00:00Z"), updated: new Date("2026-06-02T00:00:00Z"), draft: false },
  { slug: "two", title: "Two", summary: "The second post.", date: new Date("2026-05-01T00:00:00Z"), draft: false },
];

const valid = await getRssString(feedOptions(posts, site));

const item = (inner: string) => `<item>${inner}</item>`;
const feed = (channelExtra = "", items = "", rssAttrs = 'version="2.0"') =>
  `<?xml version="1.0" encoding="UTF-8"?><rss ${rssAttrs}><channel><title>T</title><link>https://example.test/</link><description>D</description>${channelExtra}${items}</channel></rss>`;
const okItem = item("<title>A</title><link>https://example.test/a/</link>");

describe("rssProblems", () => {
  it("accepts the feed @astrojs/rss writes", () => {
    expect(rssProblems(valid)).toEqual([]);
  });

  it("accepts a minimal feed", () => {
    expect(rssProblems(feed("", okItem))).toEqual([]);
  });

  const broken: [string, string, RegExp][] = [
    ["malformed XML", valid.replace("</channel>", ""), /well-formed/],
    ["a root that is not rss", feed().replace(/rss/g, "feed"), /root/],
    ["a wrong version", feed("", "", 'version="0.91"'), /version/],
    ["two channels", valid.replace("</rss>", "<channel><title>x</title></channel></rss>"), /channel/],
    ["a missing channel description", valid.replace(/<description>[^<]*<\/description>/, ""), /channel.*description/],
    ["an empty channel title", feed().replace("<title>T</title>", "<title></title>"), /channel.*title/],
    ["a relative channel link", feed().replace("https://example.test/", "/"), /channel.*link/],
    ["a bad language", feed("<language>english please</language>"), /language/],
    ["a relative item link", feed("", item("<title>A</title><link>/a/</link>")), /item.*link/],
    ["a pubDate of 2026-01-01", feed("", item("<title>A</title><pubDate>2026-01-01</pubDate>")), /pubDate/],
    ["a wrong weekday", feed("", item("<title>A</title><pubDate>Tue, 01 Jun 2026 00:00:00 GMT</pubDate>")), /weekday/],
    ["a day that does not exist", feed("", item("<title>A</title><pubDate>Tue, 31 Feb 2026 00:00:00 GMT</pubDate>")), /pubDate/],
    ["a bad lastBuildDate", feed("<lastBuildDate>yesterday</lastBuildDate>"), /lastBuildDate/],
    ["a duplicate guid", feed("", item("<title>A</title><guid>https://example.test/a/</guid>") + item("<title>B</title><guid>https://example.test/a/</guid>")), /guid.*unique|duplicate/i],
    ["a relative permalink guid", feed("", item("<title>A</title><guid>a</guid>")), /guid/],
    ["an item with neither title nor description", feed("", item("<link>https://example.test/a/</link>")), /title or description/],
    ["an empty category", feed("", item("<title>A</title><category></category>")), /category/],
    ["an undeclared dc: prefix", feed("", item("<title>A</title><dc:creator>Don</dc:creator>")), /dc/],
    ["an unprefixed element RSS 2.0 does not define in an item", feed("", item("<title>A</title><thumbnail>x</thumbnail>")), /item 1.*thumbnail/],
    ["an unprefixed element RSS 2.0 does not define in the channel", feed("<thumbnail>x</thumbnail>"), /channel.*thumbnail/],
    ["a bad dcterms:modified", feed("", item('<title>A</title><dcterms:modified>last week</dcterms:modified>'), 'version="2.0" xmlns:dcterms="http://purl.org/dc/terms/"'), /dcterms:modified/],
  ];

  it.each(broken)("rejects %s", (_name, xml, message) => {
    const problems = rssProblems(xml);
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.join("\n")).toMatch(message);
  });

  it("accepts a non-permalink guid that is not a URL, and a 2-digit year", () => {
    const xml = feed("", item('<title>A</title><guid isPermaLink="false">abc-1</guid><pubDate>Tue, 02 Jun 26 10:00 EST</pubDate>'));
    expect(rssProblems(xml)).toEqual([]);
  });
});
