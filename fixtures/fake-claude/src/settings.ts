// The switches a test turns on through environment variables, read once at the start of a run.
// They make the fake sign out, hit a usage limit, crash and so on, so every failure path of the runner
// can be exercised without a real Claude plan. The README lists what each one does.
// Spec: ARCHITECTURE.md section 14 (switches through env).

export const FAKE_CLAUDE_MODES = [
  "normal",
  "signed-out",
  "usage-limit",
  "crash",
  "slow",
  "max-turns",
  "extra-tools",
  "not-installed", // `--version` fails, so the runner counts the program as not installed
  "outdated", // `--version` prints a version below the runner's minimum
] as const;

export type FakeClaudeMode = (typeof FAKE_CLAUDE_MODES)[number];

export type FakeSettings = {
  mode: FakeClaudeMode;
  askFirst: boolean; // FAKE_CLAUDE_ASK_FIRST=1: ask the person about the first application
  inventBullet: boolean; // FAKE_CLAUDE_INVENT_BULLET=1: first submit a resume with made-up parts
  rewordOneBullet: boolean; // FAKE_CLAUDE_REWORD=1: reword one bullet without changing a single fact
  rewordStory: boolean; // FAKE_CLAUDE_REWORD_STORY=1: the setup run words one line of the resume more strongly (#86)
  noQuestions: boolean; // FAKE_CLAUDE_NO_QUESTIONS=1: a job with no screening questions gets no answers, as the playbook says
  unreadableDraftCalls: number; // FAKE_CLAUDE_UNREADABLE_CALLS=<n>: n unreadable submit_resume_draft calls before the first real one (#27); more than the run has turns: never a real one
};

function isFakeClaudeMode(value: string): value is FakeClaudeMode {
  return FAKE_CLAUDE_MODES.some((mode) => mode === value);
}

export function readFakeSettings(env: NodeJS.ProcessEnv): FakeSettings {
  const requestedMode = env.FAKE_CLAUDE_MODE ?? "normal";
  if (!isFakeClaudeMode(requestedMode)) {
    // A typo must not silently turn into a normal run: the test would pass for the wrong reason.
    throw new Error(`FAKE_CLAUDE_MODE must be one of: ${FAKE_CLAUDE_MODES.join(", ")}. Got "${requestedMode}".`);
  }

  return {
    mode: requestedMode,
    askFirst: env.FAKE_CLAUDE_ASK_FIRST === "1",
    inventBullet: env.FAKE_CLAUDE_INVENT_BULLET === "1",
    rewordOneBullet: env.FAKE_CLAUDE_REWORD === "1",
    rewordStory: env.FAKE_CLAUDE_REWORD_STORY === "1",
    noQuestions: env.FAKE_CLAUDE_NO_QUESTIONS === "1",
    unreadableDraftCalls: Number.parseInt(env.FAKE_CLAUDE_UNREADABLE_CALLS ?? "0", 10) || 0,
  };
}
