// "I approved a resume, then something changed, and I want a new one before I apply." An approved resume that was
// not sent yet says when it is out of date and can be made again; the old approval stops counting until I approve
// the new one. Before this, the only way out of an old approved resume was to withdraw the application.
// Spec: ARCHITECTURE.md section 8.3 (Stale resumes).
import { expect, test } from "../support/fixtures";
import { ACME, findJobsAndWaitForReview, goToToday, needsYouItem, openReview } from "../support/flows";

test("As a job seeker, I can make an approved resume again before I send it", async ({ page, startServer }) => {
  const server = await startServer({ seed: "alex-rivera", seedOptions: { usageNoticeSeen: true } });
  await page.goto(server.url);
  await findJobsAndWaitForReview(page);

  const applicationId = await openReview(page, ACME);
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page).not.toHaveURL(new RegExp(`/review/${applicationId}$`));
  await goToToday(page);
  await expect(needsYouItem(page, ACME)).toContainText("Ready to send");

  const outOfDate = page.getByRole("status").filter({ hasText: "This resume was made before Your story or Jobgoblin last changed" });

  await test.step("After I add to Your story, Today and Open application say the approved resume is older", async () => {
    await server.api("/api/story", {
      body: { kind: "skill", parentId: null, data: { text: "Terraform", tools: [], numbers: [] }, keywords: [] },
    });
    await page.reload();
    await expect(needsYouItem(page, ACME)).toContainText("Open it to make the resume again");
    await needsYouItem(page, ACME).getByRole("link", { name: "Open application" }).click();
    await expect(outOfDate).toContainText("Making it again cancels your approval");
    await expect(page.getByRole("button", { name: "I submitted" })).toBeEnabled(); // still my choice
  });

  await test.step("Make it again takes the approval back, and the new resume waits for my review", async () => {
    await outOfDate.getByRole("button", { name: "Make it again" }).click();
    await expect(page).toHaveURL(new RegExp(`/apps/${applicationId}$`));
    await expect(page.getByText("You asked for a new resume after approving this one.")).toBeVisible();

    await goToToday(page);
    await expect(needsYouItem(page, ACME)).toContainText("Ready to review");
    await openReview(page, ACME);
    await expect(page.getByRole("button", { name: "Approve" })).toBeEnabled();
    await expect(outOfDate).toHaveCount(0);
  });
});
