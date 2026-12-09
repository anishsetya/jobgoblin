// The master resume: built from Your story by code, ranked by evidence, shaped by the person's pins, hides and
// order, and filled to one page as the real template lays it out. Rebuilt when setup finishes, whenever Your
// story or the preferences change, and after a hunt (the jobs' must-haves weigh skills). Also the Main resume
// view in Profile (GET /api/master-resume, PUT /api/master-resume/preferences).
// Epic #58, root cause 4 (#55). Spec: ARCHITECTURE.md sections 6 (buildMasterResume) and 11.
import type { MasterPreferences, MasterResumeResponse, ResumeBody, StoryItem } from "@jobgoblin/schemas";
import { fitMasterToPage, type MasterOptions, type MeasurePage } from "@jobgoblin/core";
import {
  getMasterPreferences,
  getMasterResume,
  getProfileSection,
  listAllMustHaves,
  listStoryItemsByStatus,
  saveMasterPreferences,
  saveMasterResume,
} from "@jobgoblin/storage";
import type { ServerContext } from "../context";
import { announceProfileChange, saveChangesSoon } from "./changes";
import { buildResumeHeader, currentLook } from "./resumeVersions";

// Measuring needs a version id for the PDF metadata; nothing is saved from a measure, so any well-formed id does.
const MEASURE_VERSION_ID = `r-${"0".repeat(64)}`;

export function rebuildMasterResume(ctx: ServerContext): ResumeBody {
  const confirmed = listStoryItemsByStatus(ctx.db, "confirmed");
  const body = fitMasterToPage(confirmed, masterOptions(ctx), measurePageWith(ctx, confirmed));
  saveMasterResume(ctx.db, body, ctx.now().toISOString());
  return body;
}

export function masterOptions(ctx: ServerContext): MasterOptions {
  return { preferences: getMasterPreferences(ctx.db), demand: listAllMustHaves(ctx.db) };
}

function measurePageWith(ctx: ServerContext, storyItems: StoryItem[]): MeasurePage {
  const header = buildResumeHeader(getProfileSection(ctx.db, "contact"));
  const { templateVersion, style } = currentLook(ctx.db);
  return (body) => ctx.renderer.measureResume({ header, body, storyItems, versionId: MEASURE_VERSION_ID, templateVersion, style });
}

export function getMasterResumeView(ctx: ServerContext): MasterResumeResponse {
  const confirmed = listStoryItemsByStatus(ctx.db, "confirmed");
  const body = getMasterResume(ctx.db)?.body ?? rebuildMasterResume(ctx);
  const header = buildResumeHeader(getProfileSection(ctx.db, "contact"));
  const { templateVersion, style } = currentLook(ctx.db);
  const measure = ctx.renderer.measureResume({ header, body, storyItems: confirmed, versionId: MEASURE_VERSION_ID, templateVersion, style });
  return {
    body,
    header,
    storyItems: confirmed,
    preferences: getMasterPreferences(ctx.db),
    pageFill: measure.pageFill,
    pages: measure.pages,
  };
}

// Preferences name story items; an id that is not a confirmed item is dropped, so a stale pin can't linger.
export function updateMasterPreferences(ctx: ServerContext, preferences: MasterPreferences): MasterResumeResponse {
  const confirmedIds = new Set(listStoryItemsByStatus(ctx.db, "confirmed").map((item) => item.id));
  const known = (ids: readonly string[]): string[] => [...new Set(ids.filter((id) => confirmedIds.has(id)))];
  const order: MasterPreferences["order"] = {};
  for (const [key, ids] of Object.entries(preferences.order)) order[key] = known(ids);

  const hidden = known(preferences.hidden);
  const pinned = known(preferences.pinned).filter((id) => !hidden.includes(id)); // a hidden line can't also be pinned
  saveMasterPreferences(ctx.db, { pinned, hidden, order }, ctx.now().toISOString());
  rebuildMasterResume(ctx);
  announceProfileChange(ctx);
  saveChangesSoon(ctx);
  return getMasterResumeView(ctx);
}

// Lines the person hid: no resume may use them, so tailoring is not offered them (tailoringContext.ts) and a
// draft that cites one is refused (resumeChecks.ts).
export function hiddenItemIds(ctx: ServerContext): Set<string> {
  return new Set(getMasterPreferences(ctx.db).hidden);
}
