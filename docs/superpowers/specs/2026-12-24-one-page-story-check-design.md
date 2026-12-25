# One-page story check: design

Status: approved by the owner on 2026-12-24. Written against `main` at `cf822ce`. Tracked in #86.

## What we want and why

After Claude reads a resume, a new person should feel "yes, that's me", not "I have 22 things to approve". Today setup
step 5 shows their own resume as separate cards, each with Confirm, Edit and Drop: 73 buttons on a page four screens
tall. "Confirm all" already finishes it in one press, so the number of clicks isn't the problem. The page looks like a
chore, and once it is done it hides everything the person agreed to.

The new step shows one page that reads like their resume, puts the few doubtful lines first, and ends with one button.

**The rule that stays:** nothing reaches a resume or a fit score until the person confirmed it.

## Goals

- A person whose resume was read well finishes the step with one press.
- Lines that need a look are few, come first, and say why.
- Anything can be fixed, left out, brought back or added on the page.
- Setup is one step shorter: "Tell us more" becomes a link under each job.
- Setup and Profile > Your story use the same page, so there is one thing to learn and one to maintain.

## Non-goals

- Restarting setup where the person left off, and the "I don't have a resume" choice on step 4. Those stay in #80 and #81.
- The rest of #67 and #68: the footer, Finish, Main resume and Banned words.
- Changing how tailoring, fit scores or the truth check work.

**It would be a failure if** items were confirmed without the person pressing anything, or if the "to check" list were
long enough to feel like the old page.

## What the person sees

```
Step 5 of 8
Does this look right?
This came from your resume. Change anything that is off.

+- 1 line to check ------------------------------------------------+
| Harborview is a fast-growing regional chain with 23 stores       |
| This is about the company, not your work.  [Rewrite] [Leave out] |
+------------------------------------------------------------------+

+------------------------------------------------------------------+
| Shift Supervisor, Harborview Home & Garden                [Edit] |
| Tacoma WA | Mar 2021 - Present                                   |
|  - Cut stock shrinkage from 3.1% to 1.8% in a year          ...  |
|  - Trained 20+ new starters                                 ...  |
|  + Tell us more about this job                                   |
|------------------------------------------------------------------|
| Skills   (Cash handling x) (POS x) (Scheduling x) (Excel x)      |
|------------------------------------------------------------------|
| + Add something missing            Left out (2)  > show          |
+------------------------------------------------------------------+

[Back]                                        [Looks right, continue]
```

### The rules

1. **One press confirms.** "Looks right, continue" confirms every waiting item on the page, including the ones under
   "to check", and goes on. Before that press everything stays waiting, as it does now.
2. **Lines to check** come first, each with its reason. They also appear in their place on the page. The reasons:
   - *Not word for word:* "This isn't quite what your resume says." With the closest line from the resume, if there is one.
   - *About the company:* the note that exists today.
   - *A job with no start or end date:* "When was this?"
   - *Written from your answers:* a line Claude suggested after "Tell us more". If it would replace a line that is
     already there, the old line is shown with it, as today.

   With nothing to check, the box isn't shown.
3. **Leave out** replaces Drop. The line folds to "Left out - Undo" where it was. Everything left out can also be
   brought back later from "Left out (n)" at the bottom. Leaving out a job leaves out its lines too, and Undo brings
   them back together.
4. **Skills are small tags.** The x leaves one out, and the tag stays in place, crossed out, with Undo.
5. **Edit** opens the form in place, as now. A line the person wrote or edited is never listed "to check".
6. **Add something missing** can add a job, project, education, achievement, skill, headline or summary. An empty page
   offers "Add a job" first.
7. **Tell us more** opens the existing questions for that job. Closing the window keeps what was typed. While Claude is
   writing suggestions, the button says "Waiting for the lines you asked for", and the person can cancel that.
8. **After confirming**, the page keeps showing everything. Coming back to it looks the same, and the button only
   says "Continue" when nothing is waiting.
9. **In Profile**, the page is the same without the setup footer. The "Looks right" button appears only while something
   is waiting. The badges on every row go away.

## How it works

- **No new table, and no change to stored data.** Items still go from waiting to confirmed or left out.
- **Which lines to check** is worked out by plain code in `packages/core`, not by Claude. It compares each waiting item
  with the saved resume text, and ignores only what a reader wouldn't call a change: capitals, spaces, line breaks, kinds
  of dash and quote, and a full stop at the end. For a job, project or education it compares the title, organization and
  place. The server sends the answers as a short list (item, reason, closest line) next to `GET /api/story`.
- **Leaving out and bringing back** work on several items in one request, like `POST /api/story/confirm` does.
  Undo, pressed while the page is still open, puts an item back as it was, confirmed or waiting. An item brought back
  later from "Left out (n)" is waiting, so the button appears again. Nothing extra has to be stored for this.
- **Lines written from answers** are marked when the story run proposes them, using the note every item can already have.
- **An edit by the person** clears that note; today it stays. As now, an edited item is waiting until the button is
  pressed. The comparison skips a waiting item that was changed after it was created: the person has already looked at it.
- **Reading a resume again adds only what is new.** An item that says the same thing as one already there, including one
  the person left out, isn't added a second time. A new line of a known job goes under that job.
- **Adding a job, project or education** needs only a screen. The server already accepts them.
- **Setup steps** become 1 Welcome, 2 Connect Claude, 3 Folder, 4 Resume, 5 Your story, 6 Form answers, 7 Targets, 8 Finish.
- **Accessibility:** one h1, then h2 for sections and h3 for jobs, with no level skipped. Every x and Undo has its own name
  ("Leave out Python") and is at least 24 px. Undo is also announced to screen readers.
- **Removed:** `InterviewStep`, `StoryList`, `StoryGroupCard`, `StoryItemCard` and `ConfirmAllButton`, once nothing uses them.

## Approaches we considered

| Approach | For | Against |
|---|---|---|
| **One-page check** (chosen by the owner, 2026-12-24) | Feels like checking, not approving. Keeps the rule. Everything stays visible | A new page to build |
| Ask only about doubtful lines, else skip the step | Fastest setup | People never see what the app believes, so mistakes turn up later in real resumes |
| Approve each line when a resume first uses it | Shortest setup | Fit scores and tailoring use confirmed items only, so it is a much bigger rebuild, and it adds work just when someone wants to apply |

## What we tested first

The page only works if Claude copies most lines as they are. On 2026-12-24 real Claude Code read three invented
one-page resumes, one run each:

| Resume | Items | Word for word | To check | Time |
|---|---|---|---|---|
| Tidy engineer resume (PDF) | 22 | 22 | 0 | 18 s |
| Messy retail resume (Word) | 16 | 16 | 1 (about the company) | 16 s |
| Nurse's resume in German (Word) | 11 | 11 | 0 | 15 s |

No line of any resume was lost, and every achievement was under the right job. This is a small sample: long, two-column
and scanned-then-converted resumes weren't tried.

## How we will know it works

- [ ] The demo person finishes step 5 with one press, and the page is under half its height today (3,236 px).
- [ ] A line Claude reworded shows up under "to check", with the closest line from the resume.
- [ ] A line, a skill, and a job with its lines can each be left out and brought back, in setup and in Profile.
- [ ] A job can be added by hand on an empty page, and setup can then be finished.
- [ ] Nothing is confirmed before the person presses the button.
- [ ] Reading the same resume twice leaves the number of items unchanged.
- [ ] Answers typed in "Tell us more" are still there after closing the window.
- [ ] axe finds nothing on the page, in light and dark.

Tests: unit tests for the comparison (including German text and wrapped lines), service tests for bringing back and
for reading twice, and the Playwright setup story rewritten for 8 steps. The fake `claude` needs a switch that rewords one
line. `setup-wizard`, `accessibility` and `form-answers-are-checked` name steps by number and must follow. `docs/USER_GUIDE.md`
and `docs/poc/ARCHITECTURE.md` describe the old steps.

## Issues

- #86 becomes this work.
- Finished here: the duplicates in #80, adding by hand in #81, "Tell us more" in #67, Your story in #68, and the
  heading order on these two screens in #76. Each issue stays open for its other parts.

## My calls, please check

- The button also confirms the lines under "to check" without asking again. Asking again would bring back the chore.
- "Drop" becomes "Leave out" everywhere, because it can now be undone.
- A line the person left out stays out when the same resume is read again.
- There is no automatic "Claude skipped this line" warning. It didn't happen in the test, and section headings would
  set it off by mistake. "Add something missing" covers it.

## Order

The owner chose to build this after #79 is merged. That pull request restyles every screen and renames the button styles,
including the files this work replaces.
