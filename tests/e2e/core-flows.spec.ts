import { expect, test } from "@playwright/test";

test.describe("Right Advisors — Stage A core E2E flows", () => {
  test("dashboard loads with zero page errors and opens pipeline board", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/dashboard/");
    await expect(
      page.getByRole("link", { name: /Registered Nurse/i }).first(),
    ).toBeVisible();

    await page.getByRole("link", { name: /Registered Nurse/i }).first().click();
    await expect(page).toHaveURL(/\/jobs\/job-nursing-de\/?/);
    await expect(
      page.getByRole("heading", { name: /Registered Nurse/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Submit for client review/i }),
    ).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("pipeline enforces stage transition rules (blocks invalid skip, allows valid move)", async ({
    page,
  }) => {
    await page.goto("/jobs/job-nursing-de/");

    // Neha Jose starts in "sourced" in the mock seed.
    const nehaSelect = page.getByLabel("Move Neha Jose to stage");
    await expect(nehaSelect).toHaveValue("sourced");

    // Attempt disallowed skip sourced -> offer.
    await nehaSelect.selectOption("offer");
    await expect(page.getByRole("alert").first()).toBeVisible();
    await expect(nehaSelect).toHaveValue("sourced");

    // Perform allowed move sourced -> screened.
    await nehaSelect.selectOption("screened");
    await expect(nehaSelect).toHaveValue("screened");
  });

  test("client shortlist toggles views and submits decisions", async ({
    page,
  }) => {
    await page.goto("/s/demo-shortlist-01/");

    await expect(
      page.getByRole("heading", { name: /Your hiring order is on the way!/i }),
    ).toBeVisible();

    // Toggle Table view and back to Cards view.
    await page.getByRole("button", { name: "Table" }).click();
    await expect(page.getByRole("table")).toBeVisible();
    await page.getByRole("button", { name: "Cards" }).click();

    // Confirm all pending candidates and submit.
    await page.getByRole("button", { name: /Confirm all pending/i }).click();
    await page.getByRole("button", { name: /Submit decisions/i }).click();

    await expect(
      page.getByRole("status").filter({ hasText: /Feedback saved/i }),
    ).toBeVisible();

    // Open notifications bell, verify decision alert exists, and clear queue.
    await page.getByRole("button", { name: /Notifications/i }).click();
    await expect(page.getByRole("button", { name: "Clear all" })).toBeVisible();
    await page.getByRole("button", { name: "Clear all" }).click();
    await expect(page.getByText("No updates yet")).toBeVisible();
  });

  test("candidate portal gates sign-in on consent, rejects invalid file, and saves profile", async ({
    page,
  }) => {
    await page.goto("/portal/");

    const googleBtn = page.getByRole("button", {
      name: /Continue with Google \(demo\)/i,
    });
    await expect(googleBtn).toBeDisabled();

    await page.locator("input[type='checkbox']").first().check();
    await expect(googleBtn).toBeEnabled();
    await googleBtn.click();

    await expect(
      page.getByRole("heading", { name: /Welcome,/i }),
    ).toBeVisible();

    // Reject disallowed file type (.txt).
    const fileInput = page.locator("input[type='file']");
    await fileInput.setInputFiles({
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("not a resume"),
    });
    await expect(page.getByText(/PDF|DOCX/i).last()).toBeVisible();

    // Confirm and save parsed profile.
    await page.locator("#portal-city").fill("Munich");
    await page.getByRole("button", { name: /Confirm & save profile/i }).click();
    await expect(page.getByText(/Profile confirmed & saved/i)).toBeVisible();
  });

  test("jobs discovery, candidate search, and admin deletion request work", async ({
    page,
  }) => {
    // Job discovery + Applied Jobs tab.
    await page.goto("/jobs/");
    await expect(
      page.getByRole("heading", { name: /Find your next opportunity/i }),
    ).toBeVisible();
    await page.getByRole("tab", { name: /Applied Jobs/i }).click();
    await expect(page).toHaveURL(/tab=applied/);

    // Candidate directory loads.
    await page.goto("/candidates/");
    await expect(page.getByRole("heading").first()).toBeVisible();

    // Admin governance logs demo deletion request and populates outbox queue.
    await page.goto("/admin/");
    await page.getByRole("button", { name: "Queue deletion request" }).click();
    await expect(page.getByText(/Deletion request logged/i)).toBeVisible();
    await expect(page.getByText("privacy.deletion_requested")).toBeVisible();

    // Reports & analytics renders funnel and supports mandate filter.
    await page.goto("/reports/");
    await expect(
      page.getByRole("heading", { name: /Hiring funnel & mandate health/i }),
    ).toBeVisible();
    await expect(page.getByText(/Pipeline funnel & conversion/i)).toBeVisible();
    await page.getByLabel("Filter report by mandate").selectOption("job-nursing-de");
    await expect(
      page.getByRole("link", { name: "Registered Nurse (GNM) — Germany" }),
    ).toBeVisible();
    await expect(page.getByText("Mandate fill progress (1)")).toBeVisible();
  });

  test("mobile viewport has no horizontal overflow on shortlist and portal", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    for (const route of ["/s/demo-shortlist-01/", "/portal/"]) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `${route} horizontal overflow`).toBeLessThanOrEqual(1);
    }
  });
});
