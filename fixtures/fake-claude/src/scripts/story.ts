// The "story" run, scripted (#54). Claude would turn the person's interview answers into resume lines. The fake
// takes each line of the "What did you build or change?" answer as one achievement, word for word, with the tools
// from the "What did you build it with?" answer that the line itself names, and the numbers written in it. So it
// never says more than the person did, and the server's truth check passes.
//
// The calls, in order:
//   1. get_story_interview    the jobs and projects asked about, with the person's answers
//   2. propose_story_items    one pending achievement per line of "built", under its job; none when nothing was built
// Spec: ARCHITECTURE.md section 14 (story).
import type { GetStoryInterviewOutput } from "@jobgoblin/schemas";
import type { RunScript } from "../session";
import { mentionsTerm } from "../textMatching";

const NUMBER_IN_TEXT = /\$?\d[\d,.]*(?:%|x|k|m|b)?/gi;

type Proposal = {
  tempId: string;
  kind: "achievement";
  parentTempId: null;
  parentId: string;
  editOf: null;
  note: null;
  data: { text: string; tools: string[]; numbers: string[] };
  keywords: string[];
};

export const runStoryScript: RunScript = async (session) => {
  const interview = await session.callForData("get_story_interview", {});
  const items = proposalsFrom(interview.roles);
  if (items.length === 0) return "There was nothing in the answers to turn into a line.";

  const { created } = await session.callForData("propose_story_items", { items });
  return `Suggested ${created.length} lines from your answers.`;
};

function proposalsFrom(roles: GetStoryInterviewOutput["roles"]): Proposal[] {
  const proposals: Proposal[] = [];
  for (const role of roles) {
    const tools = splitList(role.answers.tools);
    const lines = role.answers.built.split("\n").map((line) => line.trim()).filter((line) => line !== "");
    lines.forEach((line, index) => {
      proposals.push({
        tempId: `${role.item.id}-${index}`,
        kind: "achievement",
        parentTempId: null,
        parentId: role.item.id,
        editOf: null,
        note: null,
        data: {
          text: line,
          tools: tools.filter((tool) => mentionsTerm(line, tool)),
          numbers: [...line.matchAll(NUMBER_IN_TEXT)].map((match) => match[0]),
        },
        keywords: [],
      });
    });
  }
  return proposals;
}

function splitList(text: string): string[] {
  return text.split(/[,\n]/).map((part) => part.trim()).filter((part) => part !== "");
}
