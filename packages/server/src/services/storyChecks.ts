// The waiting items of Your story that need a look, for the page the person confirms (GET /api/story/checks, #86).
// The rule is plain code in core (storyCheck.ts); this file only gathers what it compares: the items, and the text of
// the newest resume and LinkedIn PDF, which a setup run read.
import type { StoryCheck } from "@jobgoblin/schemas";
import { findStoryChecks } from "@jobgoblin/core";
import { listLatestUploads, listStoryItems } from "@jobgoblin/storage";
import type { ServerContext } from "../context";

export function listStoryChecks(ctx: ServerContext): StoryCheck[] {
  const readTexts = listLatestUploads(ctx.db).map((upload) => upload.redactedText);
  return findStoryChecks(listStoryItems(ctx.db), readTexts);
}
