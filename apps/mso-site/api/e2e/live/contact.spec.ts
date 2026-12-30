import { contactForm, fillEnquiry } from "../support/contact-form";
import { enquiriesFrom, outside, setServices } from "../support/deployment";
import { declineAnalytics, expect, point, test } from "../support/test";

const CLOUDFLARE = "https://challenges.cloudflare.com/**";

test.beforeEach(({ page }) => declineAnalytics(page));
test.afterEach(() => setServices({ email: "up", database: "up" }));

test("sends an enquiry and confirms it", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/contact");
  const email = await fillEnquiry(page);
  await point(contactForm(page).send);

  const confirmation = page.getByRole("heading", {
    name: "Thanks, Thandi Nkosi. We have your enquiry.",
  });
  await expect(confirmation).toBeFocused({ timeout: 30_000 });
  await expect(page.getByText("Demo:")).toHaveCount(0);
  await page.waitForTimeout(1200);

  const { emails, leads } = await enquiriesFrom(email);
  expect(leads).toMatchObject([
    { name: "Thandi Nkosi", service: "mobile-apps", status: "notified", locale: "en" },
  ]);
  expect(emails).toMatchObject([
    { to: "leads@malusi.test", subject: "New enquiry from Thandi Nkosi" },
  ]);
  const visitorMail = (await outside()).emails.filter((sent) => [sent.to].flat().includes(email));
  expect(visitorMail).toMatchObject([{ subject: "Malusi Solutions has your enquiry" }]);
  expect(visitorMail[0]?.html ?? "").toContain("Got it.");
  expect(visitorMail[0]?.html ?? "").not.toContain("Thandi");
  expect(visitorMail[0]?.html ?? "").not.toContain("We count stock");
  expect((await outside()).refused).toEqual([]);
});

test("French contact stores locale and sends a French confirmation", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/fr/contact");
  const email = await fillEnquiry(page, undefined, "fr");
  await point(contactForm(page, "fr").send);
  await expect(page.getByRole("heading", { name: /^Merci,/ })).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(800);

  const { leads } = await enquiriesFrom(email);
  expect(leads).toMatchObject([{ locale: "fr", status: "notified" }]);
  const visitorMail = (await outside()).emails.filter((sent) => [sent.to].flat().includes(email));
  expect(visitorMail).toMatchObject([{ subject: "Malusi Solutions a bien reçu votre demande" }]);
  expect(visitorMail[0]?.html ?? "").toMatch(/C.est noté/);
});

test("Chinese contact stores locale zh and sends a Chinese confirmation", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/zh/contact");
  const email = await fillEnquiry(page, undefined, "zh");
  await point(contactForm(page, "zh").send);
  await expect(page.getByRole("heading", { name: /^谢谢，/ })).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(800);

  const { leads } = await enquiriesFrom(email);
  expect(leads).toMatchObject([{ locale: "zh", status: "notified" }]);
  const visitorMail = (await outside()).emails.filter((sent) => [sent.to].flat().includes(email));
  expect(visitorMail).toMatchObject([{ subject: "Malusi Solutions 已收到你的咨询" }]);
  expect(visitorMail[0]?.html ?? "").toContain("收到了。");
  expect(visitorMail[0]?.html ?? "").not.toContain("Got it.");
});

test("points out what needs fixing, then lets it through", async ({ page }) => {
  let posts = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/api/contact")) posts += 1;
  });
  await page.goto("/contact");
  const { form, name, email, message, consent, send } = contactForm(page);

  await point(send);
  await expect(form.getByRole("alert")).toHaveText("4 answers need another look.");
  await expect(name).toBeFocused();
  await expect(name).toHaveAccessibleDescription("Enter your name.");
  await expect(consent).toHaveAccessibleDescription(/Tick the box/);
  await page.waitForTimeout(800);

  await name.pressSequentially("Sipho", { delay: 50 });
  await point(email);
  await email.pressSequentially("sipho@example", { delay: 40 });
  await expect(email).toHaveAccessibleDescription(/name@example\.com/);
  await email.pressSequentially(".com", { delay: 80 });
  await expect(email).toHaveAttribute("aria-invalid", "false");
  await point(message);
  await message.pressSequentially("Our spreadsheet gave up.", { delay: 30 });
  await expect(form.getByRole("alert")).toHaveText("1 answer needs another look.");
  expect(posts).toBe(0);

  await point(consent);
  await expect(form.getByRole("alert")).toHaveCount(0);
  await point(send);
  await expect(page.getByRole("heading", { name: /^Thanks, Sipho/ })).toBeVisible();
  expect(posts).toBe(1);
});

test("can be completed with the keyboard alone", async ({ page }) => {
  await page.goto("/contact");
  await contactForm(page).name.focus();
  await page.keyboard.type("Lerato");
  await page.keyboard.press("Tab");
  await page.keyboard.type("lerato@example.com");
  for (let skipped = 0; skipped < 4; skipped += 1) await page.keyboard.press("Tab");
  await page.keyboard.type("A booking tool for our workshop.");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await expect(contactForm(page).consent).toBeChecked();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(contactForm(page).send).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: /^Thanks, Lerato/ })).toBeFocused();
});

test("counts an impatient double click once", async ({ page }) => {
  await page.goto("/contact");
  const email = await fillEnquiry(page);
  await contactForm(page).send.dblclick();
  await expect(page.getByRole("heading", { name: /^Thanks/ })).toBeVisible();
  const { emails, leads } = await enquiriesFrom(email);
  expect([emails.length, leads.length]).toEqual([1, 1]);
});

test("still accepts an enquiry it could store but not email", async ({ page }) => {
  await setServices({ email: "down" });
  await page.goto("/contact");
  const email = await fillEnquiry(page);
  await contactForm(page).send.click();
  await expect(page.getByRole("heading", { name: /^Thanks/ })).toBeVisible();
  expect((await enquiriesFrom(email)).leads).toMatchObject([{ status: "undelivered" }]);
});

test("admits it when nothing worked, keeps the answers, and recovers", async ({
  page,
  expectedProblems,
}) => {
  expectedProblems.push(/503/);
  await setServices({ email: "down", database: "down" });
  await page.goto("/contact");
  const email = await fillEnquiry(page);
  const { form, message, send } = contactForm(page);
  await point(send);
  const failure = form.getByRole("alert").filter({ hasText: "didn’t get through" });
  await expect(failure).toBeFocused();
  await expect(failure).toContainText("[Email address — to be supplied]");
  await expect(message).toHaveValue("We count stock on paper in three shops.");

  await setServices({ email: "up", database: "up" });
  await point(send);
  await expect(page.getByRole("heading", { name: /^Thanks/ })).toBeVisible();
  const { emails, leads } = await enquiriesFrom(email);
  expect([emails.length, leads.length]).toEqual([1, 1]);
});

test("closes the form and tells the team when the spam check can't load", async ({
  page,
  expectedProblems,
}) => {
  test.setTimeout(90_000);
  expectedProblems.push(/Failed to load resource/);
  await page.route(CLOUDFLARE, (route) => route.abort());
  const reported = page.waitForResponse("**/api/contact/widget-failure");
  await page.goto("/contact");
  const email = await fillEnquiry(page);

  const { form, message, send } = contactForm(page);
  await expect(send).toBeDisabled();
  await message.press("Control+Enter");
  await form.getByLabel("Name").press("Enter");
  const notice = form.getByRole("alert").filter({ hasText: "The spam check isn’t working" });
  await notice.scrollIntoViewIfNeeded();
  await expect(notice).toContainText("[Email address — to be supplied]");
  await expect(form).not.toContainText("complete it again");
  await page.waitForTimeout(1500);

  const request = (await reported).request();
  expect([(await reported).status(), request.postData()]).toEqual([204, null]);
  expect((await enquiriesFrom(email)).leads).toEqual([]);
  // One alert for the whole run, however many browsers have reported by now.
  const alerts = (await outside()).alerts.filter((alert) => alert.reason === "widget");
  expect(alerts).toEqual([
    { event: "contact_alert", kind: "challenge_unavailable", reason: "widget" },
  ]);
});

test("opens the form again when a failed spam check recovers", async ({ page }) => {
  await page.route(CLOUDFLARE, (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `window.turnstile = {
        render: (_, options) => {
          setTimeout(() => options["error-callback"](), 50);
          window.recover = () => options.callback("test-token");
        },
        remove: () => {},
      };`,
    }),
  );
  await page.goto("/contact");
  const { form, send } = contactForm(page);
  await expect(send).toBeDisabled();
  await expect(form.getByRole("alert")).toContainText("The spam check isn’t working");

  await page.evaluate("window.recover()");
  await expect(send).toBeEnabled();
  await expect(form.getByRole("alert")).toHaveCount(0);
  await fillEnquiry(page);
  await point(send);
  await expect(page.getByRole("heading", { name: /^Thanks/ })).toBeVisible();
});

test("explains the limit after too many enquiries", async ({ page, expectedProblems }) => {
  expectedProblems.push(/429/);
  await page.goto("/contact");
  await fillEnquiry(page);
  await page.evaluate(async () => {
    for (let sent = 0; sent < 5; sent += 1) {
      await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Burst",
          email: "burst@example.com",
          message: "Again",
          consent: true,
          website: "",
          elapsedMs: 5000,
          submissionId: crypto.randomUUID(),
          challenge: "test-token",
        }),
      });
    }
  });
  await contactForm(page).send.click();
  await expect(contactForm(page).form).toContainText(/try again in \d+ minutes?/);
});

test("the daily job stays hidden without its secret", async ({ request }) => {
  expect((await request.get("/api/cron/leads")).status()).toBe(404);
  const authorized = await request.get("/api/cron/leads", {
    headers: { authorization: "Bearer e2e-only-cron-secret" },
  });
  expect(await authorized.json()).toEqual({ deleted: 0 });
});
