import { describe, expect, it } from "vitest";
import { EEO_DEFAULT_ANSWER } from "@jobgoblin/schemas";
import { standardEeoAnswer } from "./eeoAnswers";

describe("standardEeoAnswer", () => {
  it("matches short answers to the choices a form offers", () => {
    expect(standardEeoAnswer("veteranStatus", "Not")).toBe("I am not a protected veteran");
    expect(standardEeoAnswer("disability", "Not")).toBe("No, I do not have a disability and have not had one in the past");
    expect(standardEeoAnswer("gender", "male")).toBe("Male");
  });

  it("reads Indian as Asian, but American Indian as its own choice", () => {
    expect(standardEeoAnswer("raceEthnicity", "Indian or Asian")).toBe("Asian");
    expect(standardEeoAnswer("raceEthnicity", "American Indian")).toBe("American Indian or Alaska Native");
  });

  it("reads any way of declining as declining", () => {
    expect(standardEeoAnswer("gender", "I'd prefer not to say")).toBe(EEO_DEFAULT_ANSWER);
  });

  it("keeps an answer that matches no choice as written", () => {
    expect(standardEeoAnswer("gender", "Agender")).toBe("Agender");
  });
});
