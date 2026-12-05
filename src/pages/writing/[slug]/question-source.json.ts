// The question source of one published post: `/writing/{slug}/question-source.json` (slice 8, FR-017,
// contracts/public-routes.md R7; contracts/post-rendering.md Q1 to Q4). Drawn on request from the post
// EmDash holds. The questions API reads it through the Worker's `ASSETS` stand-in
// (src/lib/worker-entry.ts) and sends only `{ slug, hash, fresh }`. A draft and an unknown slug answer the
// same 404; a `_preview` parameter is ignored, so a draft's source is never given out (Q1).
export const prerender = false;
import type { APIRoute } from "astro";
import { cacheForPosts } from "../../../lib/cms/cache.ts";
import { answerEndpointFailure, answerEndpointNotFound } from "../../../lib/cms/failure.ts";
import { getPostBySlug } from "../../../lib/cms/posts.ts";
import { buildQuestionSource } from "../../../lib/questions/source.ts";

export const GET: APIRoute = async ({ params, cache }) => {
  let read: Awaited<ReturnType<typeof getPostBySlug>>;
  try {
    read = await getPostBySlug(params.slug ?? "", { preview: false });
  } catch (error) {
    return answerEndpointFailure(error);
  }
  const { post, cacheHint } = read;
  if (!post) return answerEndpointNotFound();
  cacheForPosts(cache, cacheHint);
  const source = buildQuestionSource({ id: post.slug, data: { title: post.title, summary: post.summary, content: post.content } });
  return new Response(JSON.stringify(source), { headers: { "Content-Type": "application/json; charset=utf-8" } });
};
