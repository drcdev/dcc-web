// Reading time arithmetic (research R6; FR-005, FR-021). Words are runs of characters between
// whitespace, and a reading time is 225 words a minute, rounded up, at least 1. This module imports
// nothing, so the Worker can use it: the Sätteri plugin that counts a file's words is in
// src/lib/markdown/reading-time.ts (slice 8, research R10).

const WORDS_PER_MINUTE = 225;

/** Words: runs of characters between whitespace. */
export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/** Whole minutes for a number of words: 225 a minute, rounded up, at least 1. */
export function minutesForWords(words: number): number {
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

/** Whole minutes to read this text. */
export function readingMinutes(text: string): number {
  return minutesForWords(countWords(text));
}
