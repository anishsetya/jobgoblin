// A fingerprint of what a resume could be made from: every confirmed item in Your story, with its facts.
// Each draft stores the fingerprint it was made from, so Review can say "this resume was made before you
// changed Your story" and offer to make it again (epic #58, root cause 2: stale resumes stayed as they were).
// Pending and dropped items are left out: they never reach a resume, so deciding nothing changes nothing.
// The fingerprint also covers the rules resumes are made by, so an update that changes them marks older drafts too.
// Spec: ARCHITECTURE.md section 8.4.
import type { StoryItem } from "@jobgoblin/schemas";
import { canonicalJson, sha256Hex } from "./versionId";

// Raise this when an update changes what a good resume looks like (a new check a draft must pass, a new section), so
// resumes made before it are offered "Make it again". Without it, a person who updated kept the old resumes and was
// never told: drafts that left out a job were still shown as ready after drafts like that began to be refused.
//   2  no job is left out, and a summary has its own section instead of standing in for the headline
export const RESUME_RULES_VERSION = 2;

const STORY_VERSION_LENGTH = 16; // hex characters; enough to tell two stories apart, short enough to read in a log

export function storyVersionOf(storyItems: readonly StoryItem[]): string {
  const confirmed = storyItems
    .filter((item) => item.status === "confirmed")
    .map((item) => ({ id: item.id, kind: item.kind, parentId: item.parentId, data: item.data }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return sha256Hex(canonicalJson({ rules: RESUME_RULES_VERSION, confirmed })).slice(0, STORY_VERSION_LENGTH);
}
