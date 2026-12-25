import { afterEach, describe, expect, it } from "vitest";
import type { ProposedStoryItem, UploadKind } from "@jobgoblin/schemas";
import { insertUpload, listStoryItems } from "@jobgoblin/storage";
import type { ServerContext } from "../context";
import { confirmStoryItems } from "./story";
import { listStoryChecks } from "./storyChecks";
import { proposeStoryItems } from "./storyProposals";
import { closeTestContexts, createTestContext } from "./testSupport";

afterEach(closeTestContexts);

function aReadDocument(ctx: ServerContext, kind: UploadKind, redactedText: string, uploadedAt: string): void {
  insertUpload(ctx.db, { id: `${kind}-${uploadedAt}`, kind, fileName: `${kind}.pdf`, redactedText, uploadedAt });
}

function aProposedSkill(text: string): ProposedStoryItem {
  return { tempId: text, kind: "skill", parentTempId: null, parentId: null, editOf: null, note: null, data: { text, tools: [], numbers: [] }, keywords: [] };
}

describe("the lines that need a look", () => {
  it("compares waiting items with the newest resume and the LinkedIn text", () => {
    const ctx = createTestContext({ withAlexRivera: false });
    aReadDocument(ctx, "resume", "Skills: Fax machines", "2026-12-01T00:00:00.000Z");
    aReadDocument(ctx, "resume", "Skills: Cash handling", "2026-12-02T00:00:00.000Z");
    aReadDocument(ctx, "linkedin", "Top Skills\nMerchandising", "2026-12-02T00:00:00.000Z");
    proposeStoryItems(ctx, [aProposedSkill("Cash handling"), aProposedSkill("Merchandising"), aProposedSkill("Fax machines")]);

    const fax = listStoryItems(ctx.db).find((item) => item.data.text === "Fax machines");

    expect(listStoryChecks(ctx)).toEqual([{ itemId: fax?.id, reason: "reworded", closestLine: null }]);
  });

  it("has nothing to say once everything is confirmed", () => {
    const ctx = createTestContext({ withAlexRivera: false });
    aReadDocument(ctx, "resume", "Skills: Cash handling", "2026-12-02T00:00:00.000Z");
    proposeStoryItems(ctx, [aProposedSkill("Something else")]);
    expect(listStoryChecks(ctx)).toHaveLength(1);

    confirmStoryItems(ctx, listStoryItems(ctx.db).map((item) => item.id));

    expect(listStoryChecks(ctx)).toEqual([]);
  });
});
