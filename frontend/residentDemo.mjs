// Run against the isolated synthetic demo only, never a private deployment.
// TEST_URL=http://localhost:3000 CHROMIUM=/path/to/chrome-headless-shell node residentDemo.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = new URL(process.env.TEST_URL || "http://localhost:3000");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
try {
  for (const width of [1366, 375]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (
        url.origin === base.origin &&
        (req.method() === "GET" ||
          (req.method() === "POST" && url.pathname === "/api/renter"))
      )
        return route.continue();
      return route.abort();
    });
    await page.goto(new URL("/?demo=renter", base).href);
    await page.getByRole("heading", { name: "Current balance" }).waitFor();
    const nav = page.locator("aside nav");
    assert.doesNotMatch(await nav.textContent(), /Management|Contact Us|Help/);
    assert.match(
      await nav.textContent(),
      /Home huntingFind a homeApplications/
    );
    assert.equal(await page.evaluate(() => document.body.scrollWidth), width);
    for (const [name, title] of [
      [/Request maintenance/i, "New request"],
      [/Property details/i, "Property details"],
      [/View lease/i, "Lease details"],
      [/Make a payment|Pay early|View receipt/i, "Payment details"],
    ]) {
      await page.getByRole("button", { name }).first().click();
      await page.getByRole("dialog", { name: title }).waitFor();
      await page.keyboard.press("Escape");
    }
    const button = name => page.getByRole("button", { name, exact: true });
    await button("Set up autopay").click();
    await page.getByLabel("Recurring payment day").selectOption("5");
    await button("Confirm autopay").click();
    await page.reload();
    await button("Edit").click();
    assert.equal(await page.getByLabel("Recurring payment day").inputValue(), "5");
    await page.getByLabel("Recurring payment day").selectOption("1");
    await button("Save autopay").click();
    await button("Cancel autopay").click();
    await button("Set up autopay").waitFor();
    if (width < 600)
      await page.getByRole("button", { name: "Menu", exact: true }).click();
    await nav.getByRole("button", { name: "Find a home" }).click();
    await page.getByRole("heading", { name: "Find a home" }).waitFor();
    assert.deepEqual(errors, []);
    await page.close();
    console.log(`Renter demo passed at ${width}px`);
  }
} finally {
  await browser.close();
}
