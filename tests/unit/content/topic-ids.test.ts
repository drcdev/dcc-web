// Pure helpers for topic ids (data-model.md "Free-form topic" and "Post";
// FR-011, FR-012). No framework needed.
import { describe, expect, it } from "vitest";
import { orderTopics } from "../../../src/lib/content/topic-ids.ts";

describe("orderTopics", () => {
  it("puts the series first and keeps the others in written order", () => {
    expect(orderTopics(["agentic-ai", "drift", "cloud-cost"])).toEqual(["drift", "agentic-ai", "cloud-cost"]);
  });
  it("keeps the written order when there is no series", () => {
    expect(orderTopics(["cloud-cost", "agentic-ai"])).toEqual(["cloud-cost", "agentic-ai"]);
  });
  it("does not change its input", () => {
    const input = ["agentic-ai", "convergence"];
    orderTopics(input);
    expect(input).toEqual(["agentic-ai", "convergence"]);
  });
});
