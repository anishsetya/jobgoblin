import { describe, expect, it } from "vitest";
import { draftInputFromResumeBody, draftInputPath, resumeBodyFromDraftInput } from "./draftInput";
import { alexMasterBody, readAlexRivera } from "./testSupport";

describe("the flat draft a run sends (#27)", () => {
  it("becomes the same ResumeBody, with each skill's text from Your story", () => {
    const body = alexMasterBody();

    const roundTrip = resumeBodyFromDraftInput(draftInputFromResumeBody("app-1", body), readAlexRivera().storyItems);

    expect(roundTrip).toEqual(body);
  });

  it("keeps an unknown skill id as its text, so the truth trace can name it", () => {
    const input = { ...draftInputFromResumeBody("app-1", alexMasterBody()), skillIds: ["no-such-skill"] };

    expect(resumeBodyFromDraftInput(input, []).skills).toEqual([{ src: "no-such-skill", text: "no-such-skill" }]);
  });

  it("names places the way the run wrote them", () => {
    expect(draftInputPath("sections.experience[0].bullets[2]")).toBe("experience[0].bullets[2]");
    expect(draftInputPath("skills[3]")).toBe("skillIds[3]");
    expect(draftInputPath("headline")).toBe("headline");
  });
});
