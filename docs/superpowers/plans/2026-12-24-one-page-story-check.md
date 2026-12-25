# One-Page Story Check Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the 22 separate approvals in Your story with one page that reads like the resume, shows doubtful lines first, and is confirmed with one press.

**Architecture:** Plain code in `packages/core` decides which waiting items need a look, by comparing them with the saved resume text. The server adds three small routes (checks, leave out, bring back) and stops adding items it already has. One dashboard page, `StoryPage`, serves both setup step 5 and Profile, and the old cards go.

**Tech Stack:** TypeScript, zod, Hono, node:sqlite, React 19, TanStack Query and Router, i18next, Tailwind, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-24-one-page-story-check-design.md` (issue #86)

## Order and branches

| Part | Tasks | Branch | Starts from | Can start |
|---|---|---|---|---|
| A: rules and server | 1 to 4 | `feat/story-check-rules` | `main` | Now. #79 changes none of these files |
| B: the page | 5 to 8 | `feat/one-page-story` | `main` with part A and #79 merged | After #79. On 2026-12-24 it conflicts with `main` in 10 files, so it needs an update first |

Each part is one pull request. The first commit of part A adds the spec and this plan. Part A changes nothing a person can see, except that reading a resume twice stops making copies.

## Global Constraints

- Nothing reaches a resume or a fit score until the person confirmed it. No code path confirms an item without a press.
- No new table and no migration.
- Follow `docs/poc/CODE_STYLE.md`: a header comment on every file, one idea per file (about 250 lines), test names are sentences, product words only.
- Every string a person reads in the dashboard comes from `apps/dashboard/src/i18n/en/`. Plain, calm, second person, no exclamation marks.
- After #79, buttons use its looks: `primary`, `go`, `secondary`, `tertiary`, `quiet`, `danger-quiet`. No raw colors or sizes; use the names in the dashboard README, "The look".
- "Drop" becomes "Leave out" and "Dropped" becomes "Left out" everywhere a person reads it. The stored status stays `rejected`.
- Tests and examples use only invented people. The repository is public.

## Review Focus

1. A word split across two lines in a PDF ("ship-" / "ment") must not be flagged as reworded. (Task 1)
2. A short skill hidden inside another word ("Go" in "Google", "C" in "C++") must be flagged, not taken as found. (Task 1)
3. Two separate stints at one company with the same title are two jobs, and both survive a second reading. (Task 4)
4. Bringing back a line whose job was left out must bring the job back too, or the line belongs to nothing. (Task 3)
5. A suggestion that arrives while the person presses "Looks right" must not be confirmed unseen. (Tasks 6 and 7)

---

## Part A: rules and server

### Task 1: Which items need a look

**Files:**
- Modify: `packages/schemas/src/story.ts`
- Create: `packages/core/src/storyCheck.ts`
- Modify: `packages/core/src/index.ts`
- Test: `packages/core/src/storyCheck.test.ts`

**Interfaces:**
- Produces, in schemas:
  - `StoryCheckReason = z.enum(["noted", "no-dates", "reworded"])`
  - `StoryCheck = z.object({ itemId: z.string(), reason: StoryCheckReason, closestLine: z.string().nullable() })`
- Produces, in core:
  - `flattenForComparison(text: string): string`
  - `isInSource(text: string, source: string): boolean`
  - `findStoryChecks(items: readonly StoryItem[], sources: readonly string[]): StoryCheck[]`

- [ ] **Step 1: Write the failing tests**

```ts
describe("isInSource", () => {
  it.each([
    ["Go", "Worked at Google", false],
    ["C", "C++ and C#", false],
    ["C++", "Skills: C++, Rust", true],
    ["Pflege", "Pflegedokumentation", false],
    ["Built the shipment tracker for 40 carriers", "Built the ship-\nment tracker for 40 carriers", true],
    ["Added a read-through cache for orders", "Added a read-\nthrough cache for orders", true],
    ["Cut shrinkage by 31% in one year", "Cut shrinkage by 3.1% in one year", false],
    ["Managed 3-4 people on every late shift", "Managed 34 people on every late shift", false],
    ["Led the move to Kubernetes", "Contributed to the move to Kubernetes", false],
    ["trained “20+” starters", "• Trained \"20+\"  starters.", true],
  ])("%j in %j is %s", (text, source, expected) => {
    expect(isInSource(text, source)).toBe(expected);
  });
});
```

For `findStoryChecks`, with a helper `aWaitingItem(overrides)` whose `createdAt` equals `updatedAt`:

```ts
it("says nothing about lines copied from the resume");                         // -> []
it("flags a reworded line and gives the closest line of the resume");
// item "Led the on-call rotation and wrote 15 runbooks", source "Contributed to the on-call rotation and wrote 15 runbooks"
// -> [{ itemId, reason: "reworded", closestLine: "Contributed to the on-call rotation and wrote 15 runbooks" }]
it("does not flag a piece of a resume line");                                    // item "Wrote 15 runbooks", same source -> []
it("gives no closest line when none shares more than half of the words");      // closestLine: null
it("compares a job by its title, organization and place, not by its summary"); // -> []
it("flags a job with neither a start nor an end date");                        // reason "no-dates"
it("flags any waiting item with a note, and gives that reason first");         // reason "noted", one check per item
it("skips the comparison for an item changed after it was created");           // updatedAt later -> []
it("skips confirmed and left-out items");                                      // -> []
it("compares nothing when no resume was read");                                // sources [] -> no "reworded"
```

- [ ] **Step 2: Run them.** `pnpm vitest run packages/core/src/storyCheck.test.ts`. Expected: FAIL, the module doesn't exist.

- [ ] **Step 3: Implement.** The comparison is this, tried on 71 real and demo items on 2026-12-24 with no false flags:

```ts
// Only differences a reader would not call a change: case, spaces, kinds of dash and quote, bullets, an end mark.
export function flattenForComparison(text: string): string {
  return text.normalize("NFKC").toLowerCase()
    .replace(/[‐-―−]/g, "-").replace(/[“”„«»]/g, '"').replace(/[‘’]/g, "'").replace(/[•·▪]/g, " ")
    .replace(/\s+/g, " ").trim().replace(/[.;,]+$/, "");
}
const LETTERS_FOR_A_SPLIT_WORD_CHECK = 20; // shorter text could match by chance once the spaces are gone
// A hyphen between digits stays: "3-4" is not "34".
const withoutSpacesAndHyphens = (text: string): string => flattenForComparison(text).replace(/(?<!\d)-|-(?!\d)|\s/g, "");
```

`isInSource` is true for empty text; true when the flattened text stands in the flattened source as whole words (no letter or digit before it; no letter, digit, `+` or `#` after it, with the `u` flag); and true when it has at least 20 characters without spaces and hyphens and the source without them contains it.

`findStoryChecks` gives at most one check per waiting item, in item order. Reasons in order: `noted` (it has a note), `no-dates` (an experience with neither date), `reworded` (a part is in none of the sources). The last two apply only while `updatedAt === createdAt`. The parts are title, organization and location for an experience, project or education, and `text` for the rest. `closestLine` is the source line holding the largest share of the item's words, if that is more than half.

- [ ] **Step 4: Run them again.** Expected: PASS.
- [ ] **Step 5: Commit.** `git add packages/schemas/src/story.ts packages/core/src && git commit -m "feat(story): tell which lines differ from the resume"`

### Task 2: Serve the checks, and keep notes honest

**Files:**
- Create: `packages/server/src/services/storyChecks.ts`
- Modify: `packages/server/src/http/routes/story.ts`, `packages/server/src/services/storyProposals.ts`, `packages/storage/src/tables/story.ts`
- Test: `packages/server/src/services/storyChecks.test.ts`, `packages/server/src/services/storyInterview.test.ts`, `packages/storage/src/tables/story.test.ts`

**Interfaces:**
- Consumes: `findStoryChecks`, `StoryCheck` (Task 1); `listStoryItems`, `listLatestUploads` (storage)
- Produces: `listStoryChecks(ctx: ServerContext): StoryCheck[]`; `GET /api/story/checks` returning `StoryCheck[]`; `FROM_ANSWERS_NOTE = "Claude wrote this from your answers."`

- [ ] **Step 1: Write the failing tests**

```ts
it("compares waiting items with the newest resume and LinkedIn text");   // one reworded item -> one check
it("has nothing to say once everything is confirmed");                  // -> []
// storyInterview.test.ts
it("marks a line written from the person's answers");                   // proposed by a story run -> note === FROM_ANSWERS_NOTE
it("keeps the note about the company on such a line");                  // EMPLOYER_LINE_NOTE wins
// storage story.test.ts
it("clears the note when the person edits the item");                   // updateStoryItem -> note undefined
```

- [ ] **Step 2: Run them.** `pnpm vitest run packages/server/src/services/storyChecks.test.ts packages/server/src/services/storyInterview.test.ts packages/storage/src/tables/story.test.ts`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** `updateStoryItem` also sets `note = NULL`. `proposeStoryItems` uses, in order, the run's own note, the employer note, and for a story run `FROM_ANSWERS_NOTE`. `EMPLOYER_LINE_NOTE` ends "then edit this line or leave it out."
- [ ] **Step 4: Run them again.** Expected: PASS, with the other tests of those files.
- [ ] **Step 5: Commit.** `git commit -am "feat(story): serve the lines that need a look"` (add the new files first)

### Task 3: Leave out and bring back

**Files:**
- Modify: `packages/schemas/src/draftReport.ts` (`ConfirmStoryItemsRequest` is renamed `StoryItemIdsRequest`, with its users), `packages/server/src/services/story.ts`, `packages/server/src/http/routes/story.ts`
- Test: `packages/server/src/services/story.test.ts`

**Interfaces:**
- Produces:
  - `RestoreStoryItemsRequest = z.object({ items: z.array(z.object({ id: z.string().min(1), status: z.enum(["pending", "confirmed"]) })).min(1).max(500) })`
  - `rejectStoryItems(ctx: ServerContext, itemIds: readonly string[]): StoryItem[]`, all items it changed
  - `restoreStoryItems(ctx: ServerContext, items: RestoreStoryItemsRequest["items"]): StoryItem[]`, all items it changed
  - `POST /api/story/reject` (`StoryItemIdsRequest`) and `POST /api/story/restore` (`RestoreStoryItemsRequest`), both returning `StoryItem[]`

- [ ] **Step 1: Write the failing tests**, using `createTestContext()` (Alex Rivera, all confirmed)

```ts
it("leaves out a job together with its lines");
// rejectStoryItems(ctx, ["exp-northwind"]) returns the job and its achievements, all "rejected"
it("does not report a line that was already left out");       // so Undo can't bring back an older choice
it("brings items back as they were");                         // one to "confirmed", one to "pending"
it("brings back the job of a line whose job was left out");    // restoring one achievement also returns its parent
it("leaves an item that was never left out as it is");         // restore on a confirmed item with "pending" -> unchanged, []
it("puts a confirmed line back on the main resume");           // getMasterResume has the bullet again
```

- [ ] **Step 2: Run them.** `pnpm vitest run packages/server/src/services/story.test.ts`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** One transaction and one `finishStoryChange` per call, like `confirmStoryItems`. A parent that comes back takes the status asked for its line. `rejectStoryItem` calls `rejectStoryItems` and returns the item, so the old route behaves the same way.
- [ ] **Step 4: Run them again**, then `pnpm typecheck`. Expected: PASS, no errors.
- [ ] **Step 5: Commit.** `git commit -am "feat(story): leave out and bring back several items at once"`

### Task 4: Reading a resume again adds only what is new

**Files:**
- Create: `packages/core/src/knownStoryItem.ts`
- Modify: `packages/core/src/index.ts`, `packages/server/src/services/storyProposals.ts`
- Test: `packages/core/src/knownStoryItem.test.ts`, `packages/server/src/services/story.test.ts`

**Interfaces:**
- Consumes: `flattenForComparison` (Task 1)
- Produces: `findKnownStoryItem(proposed: Pick<StoryItem, "kind" | "data" | "parentId">, existing: readonly StoryItem[]): StoryItem | null`

Two items are the same when their kind is the same and, after flattening:

| Kind | Same when |
|---|---|
| experience | same organization, and the same start date, or the same title when either start date is missing. If several match, the one with the same title |
| project | same title |
| education | same title and organization |
| achievement | same text and same `parentId` |
| skill, headline, summary | same text |

- [ ] **Step 1: Write the failing tests**

```ts
// core
it("knows a job again after the person changed its title");                  // same organization and start date
it("keeps two stints at one company with the same title apart");             // 2018 and 2022 -> null
it("keeps the same line under two different jobs apart");
// server, proposeStoryItems with source { kind: "setup" }
it("adds nothing when the same resume is read twice");                       // 22 items stay 22, whatever their status
it("puts a new line of a known job under that job");
it("does not bring back an item the person left out");
it("adds no line under a job the person left out");
it("answers with the existing id for an item it already had");               // created: [{ tempId, id: existing }]
```

- [ ] **Step 2: Run them.** `pnpm vitest run packages/core/src/knownStoryItem.test.ts packages/server/src/services/story.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**, for the setup source only. Parents are matched first, so a known parent's `tempId` points at its existing id. A line under a left-out job is skipped and isn't in `created`.
- [ ] **Step 4: Run them again**, then all of part A: `pnpm typecheck`, `pnpm test`, `pnpm lint:deps`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(setup): read a resume again without making copies`, then open the pull request for part A. It says "Part of #86" and "Part of #80".

**Known limit:** a line whose words the person edited comes back as a new waiting line when the same resume is read again, because its original words aren't kept.

---

## Part B: the page (after #79)

### Task 5: One form for every kind of item

**Files:**
- Create: `apps/dashboard/src/lib/storyItemDraft.ts`, `apps/dashboard/src/components/StoryItemFields.tsx`
- Modify: `apps/dashboard/src/components/StoryItemForm.tsx`, `apps/dashboard/src/components/AddStoryItemDialog.tsx`, `apps/dashboard/src/i18n/en/common.json`
- Test: `apps/dashboard/src/lib/storyItemDraft.test.ts`

**Interfaces:**
- Produces:
  - `type StoryItemDraft` and `FIELDS_OF_KIND: Record<StoryItemKind, readonly DraftField[]>`, moved from `StoryItemForm`
  - `emptyDraft(): StoryItemDraft`, `draftFrom(item: StoryItem): StoryItemDraft`
  - `readDraft(draft: StoryItemDraft, kind: StoryItemKind, t: TFunction): { data: StoryItemData } | { errors: Partial<Record<keyof StoryItemDraft, string>> }`
  - `<StoryItemFields kind draft errors onChange />`, used by both the edit form and the dialog
  - `<AddStoryItemDialog items openLabel? initialKind? />`

- [ ] **Step 1: Write the failing tests**

```ts
it("needs a title for a job, project or education");             // errors.title === "Give it a title."
it("writes a job's summary from its title and company when it is empty"); // "Shift Supervisor at Harborview"
it("takes present in any case");                                 // "present" -> "Present"
it("explains a date it can't read");                             // "June 2024" -> errors.startDate
it("splits tools and numbers at commas");
```

- [ ] **Step 2: Run them.** `pnpm vitest run apps/dashboard/src/lib/storyItemDraft.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** The dialog offers, in this order: Job, Achievement, Skill, Project, Education, Headline, Summary. Its default is Skill, or `initialKind`. The server already accepts every kind. New words in `common.json`: `story.form.titleMissing` "Give it a title." and `story.form.titleAt` "{{title}} at {{organization}}".
- [ ] **Step 4: Run them again**, then `pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(story): add a job, project or education by hand`

### Task 6: The page, in setup

**Files:**
- Create in `apps/dashboard/src/components/`: `StoryPage.tsx`, `StoryChecks.tsx`, `StoryEntry.tsx`, `StoryLine.tsx`, `SkillTags.tsx`, `LeftOutList.tsx`
- Create: `apps/dashboard/src/i18n/en/story.json` (and register it in `i18n/index.ts`)
- Modify: `apps/dashboard/src/api/story.ts`, `apps/dashboard/src/lib/storyGroups.ts`, `apps/dashboard/src/screens/setup/steps/StoryStep.tsx`
- Modify: `fixtures/fake-claude/src/settings.ts`, `fixtures/fake-claude/src/scripts/setup.ts`, `fixtures/fake-claude/README.md`
- Test: `apps/dashboard/src/lib/storyGroups.test.ts`, `e2e/tests/story-check.spec.ts`, `e2e/tests/setup-wizard.spec.ts`, `e2e/tests/accessibility.spec.ts`

**Interfaces:**
- Consumes: the routes of Tasks 2 and 3; `AddStoryItemDialog`, `StoryItemForm` (Task 5)
- Produces:
  - `useStoryChecks()` with key `["story", "checks"]`, so refreshing the story refreshes it too; `useRejectStoryItems()`; `useRestoreStoryItems()`
  - `groupStory(items: StoryItem[], keptInPlace?: ReadonlySet<string>): GroupedStory`, which keeps those left-out items where they were
  - `<StoryPage items={StoryItem[]} renderEntryFooter?={(item: StoryItem) => ReactNode} />`, the page without a confirm button

**Exact words** (`story.json`):

| Key | Text |
|---|---|
| `title` | Does this look right? |
| `description` | This came from your resume. Change anything that is off. |
| `looksRight` | Looks right, continue |
| `checks.title_one` / `_other` | 1 line to check / {{count}} lines to check |
| `checks.reworded` | This isn't quite what your resume says. |
| `checks.closest` | Your resume says: {{line}} |
| `checks.no-dates` | When was this? |
| `edit` / `editLabel` | Edit / Edit: {{name}} |
| `leaveOut` / `leaveOutLabel` | Leave out / Leave out: {{name}} |
| `leftOutHere` / `undo` / `undoLabel` | Left out / Undo / Undo: {{name}} |
| `leftOut_one` / `_other` | Left out (1) / Left out ({{count}}) |
| `bringBack` / `bringBackLabel` | Bring back / Bring back: {{name}} |
| `addMissing` / `addJob` | Add something missing / Add a job |
| `empty.title` / `empty.description` | Nothing here yet / Add your first job, or go back and add a resume. |
| `hint.empty` | Add at least one thing to continue. |
| `hint.writing` | Waiting for the lines you asked for. |

- [ ] **Step 1: Write the failing tests.** Unit: `groupStory` keeps a left-out line in its job when its id is in `keptInPlace`, and leaves it out otherwise. End to end, in `story-check.spec.ts`, starting from `uploadResumeAndChooseFolder`:

```ts
test("a resume that was read well takes one press");
// no "to check" region; press "Looks right, continue"; the API then has 22 confirmed items and none before the press;
// document.documentElement.scrollHeight < 1618 at 1280x800
test("a reworded line comes first, with what my resume says");
// FAKE_CLAUDE_REWORD_STORY=1 -> region "1 line to check" holds "Led the on-call rotation and wrote 15 runbooks for incident response"
// and "Your resume says: Contributed to the on-call rotation and wrote 15 runbooks for incident response"
test("I leave out a skill, a line and a job, and bring each back");
// Undo in place; after a reload, "Left out (n)" and Bring back; the job's lines go and come with it
test("what I confirmed stays on the page");       // Back to step 5: all lines are there, the button says "Continue"
test("with no resume read, I add a job by hand and can go on");
// "Add a job" -> title, company, 2021-03, present -> Continue works, and Finish setup reaches Today
```

- [ ] **Step 2: Run them.** `pnpm --filter @jobgoblin/e2e exec playwright test story-check`. Expected: FAIL.
- [ ] **Step 3: Implement the fake's switch.** `FAKE_CLAUDE_REWORD_STORY=1` makes the setup run propose "Led the on-call rotation and wrote 15 runbooks for incident response" in place of "Contributed to the on-call rotation and wrote 15 runbooks for incident response".
- [ ] **Step 4: Implement the page.** Decisions the tests don't settle:
  - Order: lines to check, headline and summary, jobs, projects, skills, education, then "Add something missing" and "Left out (n)". The h1 is the step's title, sections are h2, and jobs, projects and education entries are h3.
  - One control per line: a `quiet` pencil button named "Edit: ...", which opens `StoryItemForm` in place with Save, Cancel and "Leave out". Lines under "to check" show Edit and Leave out as words. A check with reason `noted` shows the item's own note, and one with `editOf` also shows the line it would replace.
  - A skill is a tag with an x of at least 32 px named "Leave out: Python". Left out here, it stays in place, crossed out, with Undo.
  - `StoryPage` remembers what was left out while it is open, with the status each item had, and sends that status on Undo. "Bring back" sends `pending`. Both say so in a polite live region.
  - `StoryStep` gives `SetupFrame` the label: "Looks right, continue" while something waits, else "Continue". It confirms exactly the waiting ids that are on the screen, then goes on. It is off, with its hint, when nothing is kept or a story run is active (`useToday().running`, kind `story`, queued or running).
- [ ] **Step 5: Follow the change in the old specs.** `setup-wizard` edits the headline, leaves out React, then presses once. `accessibility` waits for "Does this look right?" on step 5.
- [ ] **Step 6: Run** `pnpm --filter @jobgoblin/e2e exec playwright test story-check setup-wizard accessibility`. Expected: PASS.
- [ ] **Step 7: Commit.** `feat(setup): check your story on one page`

### Task 7: "Tell us more" under each job, and 8 steps

**Files:**
- Modify: `TellUsMoreDialog.tsx`, `StoryInterviewForm.tsx`, `StorySuggestionsButton.tsx` in `apps/dashboard/src/components/`; `setupSteps.ts`, `SetupScreen.tsx`, `steps/WelcomeStep.tsx`, `steps/StoryStep.tsx` in `apps/dashboard/src/screens/setup/`; `i18n/en/setup.json`, `i18n/en/common.json`
- Delete: `apps/dashboard/src/screens/setup/steps/InterviewStep.tsx`
- Test: `setup-wizard`, `accessibility`, `form-answers-are-checked` and `story-check` in `e2e/tests/`

**Interfaces:**
- Consumes: `StoryPage`'s `renderEntryFooter` (Task 6)
- Produces: `SETUP_STEP = { welcome: 1, connect: 2, folder: 3, resume: 4, story: 5, answers: 6, targets: 7, finish: 8 }`; `<StoryInterviewForm item answers onChange headingLevel? />`, with its text held by the dialog

- [ ] **Step 1: Write the failing tests** in `story-check.spec.ts`

```ts
test("closing Tell us more keeps what I typed");           // type, press Escape, open again -> the text is there
test("a line from my answers waits for me at the top");
// answer two questions, "Suggest lines from these answers" -> region "1 line to check" with
// "Claude wrote this from your answers."; while it is written, the button is off and says "Waiting for the lines you asked for."
```

  In `setup-wizard`: "Step 1 of 8", no Tell us more step, and Form answers, Targets and Finish are 6, 7 and 8. In `form-answers-are-checked`: `/setup/6`. In `accessibility`: the list of 8 steps.
- [ ] **Step 2: Run those four specs.** Expected: FAIL.
- [ ] **Step 3: Implement.** Closing the dialog saves changed answers first; if saving fails, it stays open and shows why. "Suggest lines" saves, then starts the run. "Save answers" goes. In setup the link shows under waiting jobs too, since the server already allows it. Welcome lists 6 things to do.
- [ ] **Step 4: Run them again.** Expected: PASS.
- [ ] **Step 5: Commit.** `feat(setup): ask for more under each job, in 8 steps`

### Task 8: The same page in Profile, and the old parts go

**Files:**
- Modify: `apps/dashboard/src/screens/profile/StoryTab.tsx`; the "drop" words in `common.json`, `review.json`, `setup.json` and `packages/server/src/services/setup.ts`; `docs/USER_GUIDE.md`; `docs/poc/ARCHITECTURE.md` (the story routes, the story run, `/setup/:step`)
- Delete: `StoryList.tsx`, `StoryGroupCard.tsx`, `StoryItemCard.tsx`, `ConfirmAllButton.tsx`, and the hooks and strings only they used
- Test: `e2e/tests/truthful-resumes.spec.ts`, `e2e/tests/story-check.spec.ts`

- [ ] **Step 1: Write the failing tests.** In `truthful-resumes`, the person leaves out the shipment-tracking line through its edit form. In `story-check`:

```ts
test("Profile shows the same page, with no button while nothing waits");
test("in Profile, undoing a line I left out puts it back on my main resume");
test("after I edit a line in Profile, one press confirms it again");   // the button there says "Looks right"
```

- [ ] **Step 2: Run both specs.** Expected: FAIL.
- [ ] **Step 3: Implement**, then delete the old parts. `git grep -nE 'Dropped|"Drop"|dropLabel' -- apps/dashboard/src` finds nothing.
- [ ] **Step 4: Run everything:** `pnpm typecheck`, `pnpm test`, `pnpm lint:deps`, `pnpm test:e2e`. Expected: PASS.
- [ ] **Step 5: Look at it.** Screenshots of step 5 and Profile at 1280 and 900 px, light and dark, with demo data, go in the pull request.
- [ ] **Step 6: Commit** `feat(profile): one page for your story`, then open the pull request for part B: "Closes #86", "Part of #67, #68, #76, #80, #81".

## Before calling it done

With the owner's OK (it uses their Claude plan), read one long, two-column resume of an invented person with real Claude and count the lines to check. The three readings in the spec were all short, one-page resumes. More than three lines to check on a well-read resume means the comparison needs another look.
