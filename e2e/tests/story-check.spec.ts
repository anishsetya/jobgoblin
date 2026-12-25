// Story 13 (#86; PRD P2): "What Claude found in my resume looks like my resume, and one press says it is right."
// The page puts the lines that need a look first, lets the person leave out, bring back and add anything, and
// confirms nothing before the button is pressed. Setup and Profile show the same page.
import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import { uploadResumeAndChooseFolder } from "../support/seed";
import type { TestServer } from "../support/server";
import { snap } from "../support/screenshots";
import { waitUntilNoRunIsActive } from "../support/waits";

const PROPOSED_ITEMS = 22;
const HALF_OF_THE_OLD_PAGE = 1618; // pixels at 1280x800: the page this replaced was 3,236
const ON_CALL = "Contributed to the on-call rotation and wrote 15 runbooks for incident response";
const ON_CALL_REWORDED = "Led the on-call rotation and wrote 15 runbooks for incident response";
const NORTHWIND = "Software Engineer, Northwind Logistics";
const TRACKING = "Built a shipment-tracking API in Python and PostgreSQL that serves 2M requests a day";

type Item = { id: string; status: string; data: { text: string } };

const looksRight = (page: Page) => page.getByRole("button", { name: "Looks right, continue" });

async function countByStatus(server: TestServer, status: string): Promise<number> {
  return (await server.api<Item[]>("/api/story")).filter((item) => item.status === status).length;
}

async function openStoryStep(page: Page, server: TestServer): Promise<void> {
  await uploadResumeAndChooseFolder(server);
  await waitUntilNoRunIsActive(server);
  await page.goto(`${server.origin}/setup/5#token=${server.token}`);
  await expect(page.getByRole("heading", { level: 1, name: "Does this look right?" })).toBeVisible();
  await expect(page.getByText(ON_CALL).or(page.getByText(ON_CALL_REWORDED)).first()).toBeVisible();
}

test.describe("As a new user, I check my story on one page", () => {
  test("a resume that was read well takes one press, and nothing is confirmed before it", async ({ page, startServer }) => {
    const server = await startServer({ seed: "none" });
    await openStoryStep(page, server);

    await expect(page.getByRole("region", { name: /to check$/ })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(HALF_OF_THE_OLD_PAGE);
    expect(await countByStatus(server, "confirmed")).toBe(0);
    await snap(page, "05-setup-5-story-check");

    await looksRight(page).click();

    await expect(page.getByRole("heading", { level: 1, name: "Form answers" })).toBeVisible();
    expect(await countByStatus(server, "confirmed")).toBe(PROPOSED_ITEMS);
  });

  test("a line Claude reworded comes first, with what my resume says", async ({ page, startServer }) => {
    const server = await startServer({ seed: "none", fakeClaudeEnv: { FAKE_CLAUDE_REWORD_STORY: "1" } });
    await openStoryStep(page, server);

    const toCheck = page.getByRole("region", { name: "1 line to check" });
    await expect(toCheck).toContainText(ON_CALL_REWORDED);
    await expect(toCheck).toContainText("This isn't quite what your resume says.");
    await expect(toCheck).toContainText(`Your resume says: ${ON_CALL}`);
    await snap(page, "05b-setup-5-line-to-check");

    await test.step("I put it right, and it no longer needs a look", async () => {
      await toCheck.getByRole("button", { name: `Edit: ${ON_CALL_REWORDED}` }).click();
      await expect(looksRight(page)).toBeDisabled();
      await expect(page.getByText("Save or cancel your edit first.")).toBeVisible();
      await toCheck.getByLabel("What you did").fill(ON_CALL);
      await toCheck.getByRole("button", { name: "Save", exact: true }).click();
      await expect(toCheck).toHaveCount(0);
      await expect(page.getByText(ON_CALL)).toBeVisible();
      await expect(looksRight(page)).toBeEnabled();
    });
  });

  test("a form open twice for one line does not hold the button after saving", async ({ page, startServer }) => {
    const server = await startServer({ seed: "none", fakeClaudeEnv: { FAKE_CLAUDE_REWORD_STORY: "1" } });
    await openStoryStep(page, server);
    const edit = page.getByRole("button", { name: `Edit: ${ON_CALL_REWORDED}` });

    await edit.first().click(); // in the lines to check
    await edit.click(); // the same line, in its job
    await page.getByLabel("What you did").last().fill(ON_CALL);
    await page.getByRole("button", { name: "Save", exact: true }).last().click();

    await expect(page.getByText(ON_CALL)).toBeVisible();
    await expect(looksRight(page)).toBeEnabled();
  });

  test("two quick Undo presses bring both skills back", async ({ page, startServer }) => {
    const server = await startServer({ seed: "none" });
    await openStoryStep(page, server);
    await page.getByRole("button", { name: "Leave out: React" }).click();
    await page.getByRole("button", { name: "Leave out: Docker" }).click();
    await expect.poll(() => countByStatus(server, "rejected")).toBe(2);

    await page.evaluate(() => {
      for (const name of ["Undo: React", "Undo: Docker"]) document.querySelector<HTMLButtonElement>(`[aria-label="${name}"]`)?.click();
    });

    await expect(page.getByRole("button", { name: "Leave out: React" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Leave out: Docker" })).toBeVisible();
  });

  test("I leave out a skill, a line and a job, and bring each one back", async ({ page, startServer }) => {
    const server = await startServer({ seed: "none" });
    await openStoryStep(page, server);

    await test.step("a skill: it stays in place, crossed out, with Undo", async () => {
      await page.getByRole("button", { name: "Leave out: React" }).click();
      await page.getByRole("button", { name: "Undo: React" }).click();
      await expect(page.getByRole("button", { name: "Leave out: React" })).toBeVisible();
      expect(await countByStatus(server, "rejected")).toBe(0);
    });

    await test.step("a line: from its edit form, then Undo where it was", async () => {
      await page.getByRole("button", { name: `Edit: ${TRACKING}` }).click();
      await page.getByRole("button", { name: `Leave out: ${TRACKING}` }).click();
      await expect(page.getByRole("button", { name: `Edit: ${TRACKING}` })).toHaveCount(0);
      await page.getByRole("button", { name: `Undo: ${TRACKING}` }).click();
      await expect(page.getByRole("button", { name: `Edit: ${TRACKING}` })).toBeVisible();
    });

    await test.step("a job takes its lines with it, and Undo brings them all back", async () => {
      await page.getByRole("button", { name: `Edit: ${NORTHWIND}` }).click();
      await page.getByRole("button", { name: `Leave out: ${NORTHWIND}` }).click();
      await expect(page.getByText(TRACKING)).toHaveCount(0);
      expect(await countByStatus(server, "rejected")).toBe(5); // the job and its four lines
      await page.getByRole("button", { name: `Undo: ${NORTHWIND}` }).click();
      await expect(page.getByText(TRACKING)).toBeVisible();
      expect(await countByStatus(server, "rejected")).toBe(0);
    });

    await test.step("later, everything I left out waits in a list at the end", async () => {
      await page.getByRole("button", { name: "Leave out: React" }).click();
      await expect(page.getByRole("button", { name: "Undo: React" })).toBeVisible();
      await page.reload();
      await page.getByText("Left out (1)").click();
      await page.getByRole("button", { name: "Bring back: React" }).click();
      await expect(page.getByRole("button", { name: "Leave out: React" })).toBeVisible();
      await expect(page.getByText(/^Left out \(/)).toHaveCount(0);
    });
  });

  test("what I confirmed stays on the page when I come back", async ({ page, startServer }) => {
    const server = await startServer({ seed: "none" });
    await openStoryStep(page, server);
    await looksRight(page).click();
    await expect(page.getByRole("heading", { level: 1, name: "Form answers" })).toBeVisible();

    await page.getByRole("button", { name: "Back" }).click();

    await expect(page.getByText(TRACKING)).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue", exact: true })).toBeEnabled();
    await expect(looksRight(page)).toHaveCount(0);
  });

  test("with no resume read, I add a job by hand and finish setup", async ({ page, startServer }) => {
    const server = await startServer({ seed: "none" });
    await server.api("/api/settings/folder", { body: { path: server.personFolder } });
    await page.goto(`${server.origin}/setup/5#token=${server.token}`);
    await expect(page.getByRole("heading", { name: "Nothing here yet" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue", exact: true })).toBeDisabled();
    await expect(page.getByText("Add at least one thing to continue.")).toBeVisible();

    await page.getByRole("button", { name: "Add a job" }).click();
    const dialog = page.getByRole("dialog", { name: "Add to your story" });
    await expect(dialog.getByLabel("What are you adding?")).toHaveValue("experience");
    await dialog.getByRole("button", { name: "Add", exact: true }).click();
    await expect(dialog.getByText("Give it a title.")).toBeVisible();
    await dialog.getByLabel("Title").fill("Shift Supervisor");
    await dialog.getByLabel("Company or school").fill("Harborview");
    await dialog.getByLabel("Start date").fill("2021-03");
    await dialog.getByLabel("End date").fill("present");
    await dialog.getByRole("button", { name: "Add", exact: true }).click();

    await expect(page.getByRole("heading", { level: 3, name: "Shift Supervisor, Harborview" })).toBeVisible();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Form answers" })).toBeVisible();
    await page.goto(`${server.origin}/setup/8`);
    await page.getByRole("button", { name: "Finish setup" }).click();
    await expect(page).toHaveURL(/\/today$/);
  });
});

test.describe("As a new user, I tell more about a job without leaving the page", () => {
  test("closing Tell us more keeps what I typed", async ({ page, startServer }) => {
    const server = await startServer({ seed: "none" });
    await openStoryStep(page, server);
    const open = page.getByRole("button", { name: `Tell us more about this: ${NORTHWIND}` });
    const dialog = page.getByRole("dialog", { name: `Tell us more about ${NORTHWIND}` });

    await open.click();
    await dialog.getByLabel("What did you use to do it?").fill("Go, Kafka");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await page.reload();
    await open.click();

    await expect(dialog.getByLabel("What did you use to do it?")).toHaveValue("Go, Kafka");
  });

  test("a line from my answers waits for me at the top, and is confirmed with the rest", async ({ page, startServer }) => {
    const server = await startServer({ seed: "none", fakeClaudeEnv: { FAKE_CLAUDE_MODE: "slow" } });
    const newLine = "Built the carrier rate importer in Go for 40 carriers";
    await openStoryStep(page, server);
    await page.getByRole("button", { name: `Tell us more about this: ${NORTHWIND}` }).click();
    const dialog = page.getByRole("dialog", { name: `Tell us more about ${NORTHWIND}` });
    await dialog.getByLabel("What did you do or improve?").fill(newLine);
    await dialog.getByLabel("What did you use to do it?").fill("Go, Kafka");
    await dialog.getByRole("button", { name: "Suggest lines from these answers" }).click();
    await expect(dialog.getByTestId("run-card")).toBeVisible();
    await page.keyboard.press("Escape");

    await test.step("while it is being written, the button waits and says why", async () => {
      await expect(looksRight(page)).toBeDisabled();
      await expect(page.getByText("Waiting for the lines you asked for.")).toBeVisible();
    });

    const toCheck = page.getByRole("region", { name: "1 line to check" });
    await expect(toCheck).toContainText(newLine);
    await expect(toCheck).toContainText("Claude wrote this from your answers.");
    await looksRight(page).click();
    await expect(page.getByRole("heading", { level: 1, name: "Form answers" })).toBeVisible();
    expect(await countByStatus(server, "pending")).toBe(0);
  });
});

test.describe("As a job seeker, I find the same page in Profile", () => {
  test("there is no button while nothing waits, and one press confirms a line I edited", async ({ page, startServer }) => {
    const server = await startServer({ seed: "alex-rivera" });
    await page.goto(`${server.origin}/profile/story#token=${server.token}`);
    await expect(page.getByText(TRACKING)).toBeVisible();
    await expect(page.getByRole("button", { name: "Looks right" })).toHaveCount(0);
    await snap(page, "13-profile-story");

    await page.getByRole("button", { name: `Edit: ${ON_CALL}` }).click();
    await page.getByLabel("What you did").fill("Contributed to the on-call rotation and wrote 16 runbooks");
    await page.getByRole("button", { name: "Save", exact: true }).click();

    await expect(page.getByText("1 item is waiting for you to confirm it.")).toBeVisible();
    await page.getByRole("button", { name: "Looks right" }).click();
    await expect(page.getByRole("button", { name: "Looks right" })).toHaveCount(0);
    expect(await countByStatus(server, "pending")).toBe(0);
  });

  test("undoing a line I left out puts it back as it was", async ({ page, startServer }) => {
    const server = await startServer({ seed: "alex-rivera" });
    await page.goto(`${server.origin}/profile/story#token=${server.token}`);
    const confirmedBefore = await countByStatus(server, "confirmed");

    await page.getByRole("button", { name: `Edit: ${TRACKING}` }).click();
    await page.getByRole("button", { name: `Leave out: ${TRACKING}` }).click();
    await page.getByRole("button", { name: `Undo: ${TRACKING}` }).click();

    await expect(page.getByRole("button", { name: `Edit: ${TRACKING}` })).toBeVisible();
    expect(await countByStatus(server, "confirmed")).toBe(confirmedBefore);
  });
});
