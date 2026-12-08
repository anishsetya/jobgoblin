// A fingerprint of what a resume could be made from: every confirmed item in Your story, with its facts.
// Each draft stores the fingerprint it was made from, so Review can say "this resume was made before you
// changed Your story" and offer to make it again (epic #58, root cause 2: stale resumes stayed as they were).
// Pending and dropped items are left out: they never reach a resume, so deciding nothing changes nothing.
// Spec: ARCHITECTURE.md section 8.4.
import type { StoryItem } from "@jobgoblin/schemas";
import { canonicalJson, sha256Hex } from "./versionId";

const STORY_VERSION_LENGTH = 16; // hex characters; enough to tell two stories apart, short enough to read in a log

export function storyVersionOf(storyItems: readonly StoryItem[]): string {
  const confirmed = storyItems
    .filter((item) => item.status === "confirmed")
    .map((item) => ({ id: item.id, kind: item.kind, parentId: item.parentId, data: item.data }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return sha256Hex(canonicalJson(confirmed)).slice(0, STORY_VERSION_LENGTH);
}
